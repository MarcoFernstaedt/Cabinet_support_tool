// The alerts engine (docs/spec/05-server-spec.md "Alerts engine" and "Offline handling").
// Each new event is checked against the live rules; a match raises or updates the issue's alert,
// anything else becomes a minor unrecognized alert. Repeats fold into one active alert per
// cabinet; the same issue on several cabinets at one site within an hour is a site-wide pattern.
import { scannerUsedFor } from "./client-scanner.js";
import { platformSettings } from "./settings.js";
import { createHash } from "node:crypto";
import type { AlertFilter, Event } from "../contracts.js";
import { audit, auditMany, isUniqueViolation, lock, LOCK_TIMEOUT_MS, Pool, transaction, type Queryable, type Tx } from "../db/db.js";
import { OFFLINE_AFTER_MS } from "./cabinets.js";
import { Refused } from "./errors.js";
import { checkRetentionCutoff, inBatches, RETENTION_BATCH, type BatchOptions } from "../db/batches.js";
import { countRuleHits, decide, ISSUE, liveNow, ruleConfig, type RuleConfig } from "./rules.js";
import { isBootRecord, recordBoot } from "./crashes.js";
import { insertNote } from "./case-notes.js";
import { CRASH_ISSUES, syncCrashIncident } from "./crash-incidents.js";
import { CLOSED_OUTPUT, closeAutomatically } from "./automatic-close.js";
import { CLOCK_OFF_SQL, FIREWALL_PROFILES, firewallDiffersSql, ZONE_WRONG_SQL } from "./cabinet-conditions.js";
import { resolutionNoteText } from "./resolutions.js";
import { saveKnownFix } from "./known-fixes.js";

export const SITE_PATTERN_WINDOW_MS = 60 * 60 * 1000;

/** What one event led to, for tests and logs. */
export type Outcome =
  | { kind: "issue"; alertId: string; issueTypeId: string; created: boolean }
  | { kind: "unrecognized"; alertId: string; created: boolean }
  | { kind: "suppressed"; ruleId: string }
  | { kind: "resolved"; alertIds: string[] }
  | { kind: "platform_change" }
  /** A warning (or lower) that matches no rule: kept on its cabinet, where it can be mapped, but not an alert. */
  | { kind: "stored" };

/**
 * The signature that folds repeats together. An unrecognized error is known by where it came from; an application crash or hang also by
 * which program (appended after "~"), so different programs crashing never fold into one alert or one fleet pattern (D29). Only the
 * program: the agent sends an event's first line, and the faulting module and exception code are on later lines of a crash's message.
 */
export function unrecognizedSignature(e: Pick<Event, "kind" | "source"> & { detail?: Event["detail"] }): string {
  if (!(e.kind === "error" && e.source)) return normalizeSignature(`unrecognized:${e.kind}`);
  const base = `unrecognized:${e.source.log}|${e.source.source.toLowerCase()}|${e.source.eventId}`;
  const app = appFault(e.source, e.detail?.message);
  return normalizeSignature(app ? `${base}~${app.program.toLowerCase()}` : base);
}

/** Field values from a message, read by their labels (never by a pattern): "Faulting application name: X.exe, version: …". */
function labelled(message: string, label: string): string | null {
  const at = message.toLowerCase().indexOf(label.toLowerCase());
  if (at < 0) return null;
  const rest = message.slice(at + label.length);
  let end = rest.length;
  for (const stop of [",", "\n", "\r"]) { const i = rest.indexOf(stop); if (i >= 0 && i < end) end = i; }
  // The value goes into a signature: no separator characters, bounded, and nothing at all if it is empty.
  const v = rest.slice(0, end).trim().replaceAll("|", "").replaceAll("~", "").slice(0, 80);
  return v.length > 0 ? v : null;
}

/**
 * The program of an Application Error 1000 or Application Hang 1002 event, from the first line of its message, which is what the agent
 * sends ("Faulting application name: X.exe, version: …"; "The program X.exe version … stopped interacting with Windows").
 */
export function appFault(source: { log: string; source: string; eventId: number }, message: string | undefined): { program: string; hang: boolean } | null {
  if (!message || source.log !== "Application") return null;
  const src = source.source.toLowerCase();
  if (src === "application error" && source.eventId === 1000) {
    const program = labelled(message, "Faulting application name:");
    return program ? { program, hang: false } : null;
  }
  if (src === "application hang" && source.eventId === 1002) {
    // "The program CabinetUI.exe version 7.2.1.0 stopped interacting with Windows and was closed."
    const lower = message.toLowerCase(), at = lower.indexOf("the program "), ver = lower.indexOf(" version ", at + 12);
    const program = at >= 0 && ver > at ? message.slice(at + 12, ver).trim().replaceAll("|", "").replaceAll("~", "").slice(0, 80) : "";
    return program ? { program, hang: true } : null;
  }
  return null;
}

/** The alerts table keeps a signature in 450 characters (an index key). A longer one is cut and ends in a hash of the whole, so two long ones stay apart. */
export const SIGNATURE_MAX = 450;
export function normalizeSignature(signature: string): string {
  if (signature.length <= SIGNATURE_MAX) return signature;
  return `${signature.slice(0, SIGNATURE_MAX - 17)}#${createHash("sha256").update(signature).digest("hex").slice(0, 16)}`;
}

function unrecognizedTitle(e: Pick<Event, "kind" | "source"> & { detail?: Event["detail"] }): string {
  const app = e.kind === "error" && e.source ? appFault(e.source, e.detail?.message) : null;
  if (app) return (app.hang ? `${app.program} stopped responding` : `${app.program} crashed`).slice(0, 300);
  if (e.kind === "error" && e.source) return `Unrecognized ${e.source.level}: ${e.source.source || "(no source)"} event ${e.source.eventId} in ${e.source.log}`.slice(0, 300);
  return `Unrecognized ${e.kind.replace("_", " ")} event`;
}

/** What one batch led to: an outcome per event, and how often each rule matched (counted into memory once the batch committed). */
/** An event and the alert it raised, joined or resolved, and the rule that matched it; events.ts writes these (linkEventsToAlerts). */
export interface EventLink { e: string; a: string | null; r: string | null }
export interface Processed { outcomes: Outcome[]; ruleHits: Map<string, number>; links: EventLink[] }

// One step of a batch, in event order. Alert writes between two resolves are folded per signature and written together.
type Step =
  | { kind: "write"; index: number; write: AlertWrite; outcome: "issue" | "unrecognized"; issueTypeId: string | null; sitePattern: boolean }
  | { kind: "resolve"; index: number; by: "issue" | "signature"; key: string; resolution: string };

/**
 * The engine, set-based: the rules come from memory (rules.ts ruleConfig), each event is judged in memory, repeats of one signature in the
 * batch become one write, the alerts of a run of writes are written in one statement (locks, fold, insert and the site pattern), and the
 * events learn their alert and rule in one more. Semantics are those of judging the events one by one in order.
 */
export async function processBatch(c: Tx, cabinetId: string, events: readonly Event[], rulesVersion?: string | null): Promise<Processed> {
  const ruleHits = new Map<string, number>();
  if (events.length === 0) return { outcomes: [], ruleHits, links: [] };
  const config = await ruleConfig(c, rulesVersion);
  const rules = liveNow(config);
  const outcomes: (Outcome | undefined)[] = new Array(events.length);
  const links = new Map<string, EventLink>();
  const steps: Step[] = [];
  const hit = (ruleId: string) => ruleHits.set(ruleId, (ruleHits.get(ruleId) ?? 0) + 1);
  const now = Date.now();
  // An agent clock far in the future cannot push last_seen past now.
  const seenAt = (e: Event) => new Date(Math.min(new Date(e.occurredAt).getTime(), now));

  // A client that uses no fingerprint scanner: an agent that still reports one (built before the setting) opens no alert about it.
  const scannerUsed = events.some(e => e.kind === "scanner") ? await scannerUsedFor(c, cabinetId) : true;
  for (const [index, e] of events.entries()) {
    if (e.kind === "scanner" && !scannerUsed) { outcomes[index] = { kind: "stored" }; continue; }
    // A firewall change carrying a platform command's ID is an approved change, not an alert.
    if (e.kind === "firewall_changed" && e.commandId) { outcomes[index] = { kind: "platform_change" }; continue; }
    // The scanner watcher says when the scanner works again; its alert resolves itself.
    if (e.kind === "scanner" && e.device?.state === "recovered") {
      steps.push({ kind: "resolve", index, by: "issue", key: ISSUE.scanner, resolution: "The scanner recovered on its own." });
      continue;
    }
    if (e.kind === "service") {
      // Events from the broker's service watcher (docs/spec/05-server-spec.md "Watched services"): an automatic restart opens a minor alert per service,
      // 3 failed restarts a major one, recovery resolves it, and a missing or disabled watched service a minor one.
      const service = e.detail?.fields?.service, change = e.detail?.fields?.change;
      if (!service || !SERVICE_NAME.test(service) || !change) { outcomes[index] = { kind: "stored" }; continue; }
      if (change === "recovered") {
        steps.push({ kind: "resolve", index, by: "signature", key: normalizeSignature(`service:failing:${service}`), resolution: "The service is running again." });
        continue;
      }
      const kind = change === "restarted" ? { issue: ISSUE.serviceRestarted, key: "restarted" } : change === "failing" ? { issue: ISSUE.serviceFailing, key: "failing" }
        : change === "missing" || change === "disabled" ? { issue: ISSUE.serviceWatch, key: "watch" } : null;
      const issue = kind ? config.issues.get(kind.issue) : undefined;
      if (!kind || !issue) { outcomes[index] = { kind: "stored" }; continue; }
      steps.push({ kind: "write", index, outcome: "issue", issueTypeId: issue.id, sitePattern: false, write: { cabinetId, issueTypeId: issue.id, severity: issue.severity,
        signature: `service:${kind.key}:${service}`, title: `${issue.name}: ${service}`, seenAt: seenAt(e), ruleId: null, eventId: e.eventId } });
      continue;
    }
    // A short run the agent measured (decision-log D20): both of its starts are boots, so a reboot loop is seen even when the heartbeats
    // and the start records were missed. The event itself raises no alert; the reboot-loop alert speaks for repeated short runs.
    if (e.kind === "short_uptime") {
      for (const key of ["previousStartedAt", "startedAt"]) {
        const t = Date.parse(e.detail?.fields?.[key] ?? "");
        if (Number.isFinite(t) && t <= now + 5 * 60_000 && t >= now - 3 * 86_400_000) await recordBoot(c, cabinetId, new Date(t), "event");
      }
      outcomes[index] = { kind: "stored" };
      continue;
    }
    // A new crash dump is a blue screen: it joins the alert the BugCheck event usually raises (the same signature), and raises one
    // when that event never arrived.
    if (e.kind === "crash_dump") {
      const issue = config.issues.get(ISSUE.crash);
      if (!issue) { outcomes[index] = { kind: "stored" }; continue; }
      steps.push({ kind: "write", index, outcome: "issue", issueTypeId: issue.id, sitePattern: true, write: { cabinetId, issueTypeId: issue.id, severity: issue.severity,
        signature: `issue:${issue.id}`, title: issue.name, seenAt: seenAt(e), ruleId: null, eventId: e.eventId } });
      continue;
    }
    // A system change is kept for the crash timeline and the fleet comparison; it never raises an alert. Windows starting is a boot.
    if (e.kind === "change") {
      if (e.source && isBootRecord(e.source.source, e.source.eventId)) await recordBoot(c, cabinetId, new Date(e.occurredAt), "event");
      outcomes[index] = { kind: "stored" };
      continue;
    }
    const rule = decide(rules, e);
    if (rule?.kind === "suppress") {
      links.set(e.eventId, { e: e.eventId, a: null, r: rule.id });
      hit(rule.id);
      outcomes[index] = { kind: "suppressed", ruleId: rule.id };
      continue;
    }
    // Warnings are collected because they are often the first sign of a failing drive or controller, but only one a rule
    // recognizes raises an alert; the rest stay on the cabinet's event list, where anyone can map them to an issue.
    if (!rule && e.kind === "error" && e.source && e.source.level !== "error" && e.source.level !== "critical") { outcomes[index] = { kind: "stored" }; continue; }
    if (rule) hit(rule.id);
    const issue = rule?.issueTypeId ? config.issues.get(rule.issueTypeId) : undefined;
    steps.push({ kind: "write", index, outcome: issue ? "issue" : "unrecognized", issueTypeId: issue?.id ?? null, sitePattern: !!issue, write: {
      // The rule's own severity overrides the issue type's: an early sign of an issue can be minor, a real failure major.
      cabinetId, issueTypeId: issue?.id ?? null, severity: (issue && rule?.severity) || issue?.severity || "minor", signature: issue ? `issue:${issue.id}` : unrecognizedSignature(e),
      title: issue?.name ?? unrecognizedTitle(e), seenAt: seenAt(e), ruleId: rule?.id ?? null, eventId: e.eventId } });
  }

  // The steps in order: a run of writes is one statement; a resolve is its own (a write after it must open a new alert).
  for (let i = 0; i < steps.length;) {
    const step = steps[i]!;
    if (step.kind === "resolve") {
      const closed = await closeAutomatically(c, "event-rule",
        `UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $3
           ${CLOSED_OUTPUT}
          WHERE cabinet_id = $1 AND state <> 'resolved' AND ${step.by === "issue" ? "issue_type_id = CAST($2 AS uniqueidentifier)" : "signature = $2"}`,
        [cabinetId, step.key, step.resolution]);
      const e = events[step.index]!;
      links.set(e.eventId, { e: e.eventId, a: closed[0]?.id ?? null, r: null });
      outcomes[step.index] = { kind: "resolved", alertIds: closed.map(x => x.id) };
      i++;
      continue;
    }
    const run: Extract<Step, { kind: "write" }>[] = [];
    while (i < steps.length && steps[i]!.kind === "write") run.push(steps[i++] as Extract<Step, { kind: "write" }>);
    const written = await writeAlerts(c, cabinetId, run.map(s => ({ write: s.write, sitePattern: s.sitePattern })), config);
    for (const [k, s] of run.entries()) {
      const a = written[k]!;
      const e = events[s.index]!;
      links.set(e.eventId, { e: e.eventId, a: a.id, r: s.write.ruleId });
      outcomes[s.index] = s.outcome === "issue" ? { kind: "issue", alertId: a.id, issueTypeId: s.issueTypeId!, created: a.created } : { kind: "unrecognized", alertId: a.id, created: a.created };
    }
  }

  // Every event that got an alert or a rule: its caller, events.ts, the events' owner, records them in one statement (D112).
  return { outcomes: outcomes.map(o => o ?? { kind: "stored" }), ruleHits, links: [...links.values()].filter(l => l.a !== null || l.r !== null) };
}

const SERVICE_NAME = /^[A-Za-z0-9_.$-](?:[A-Za-z0-9_.$ -]{0,78}[A-Za-z0-9_.$-])?$/;

const alertLockName = (cabinetId: string, signature: string) => `alert:${cabinetId}:${createHash("sha256").update(signature).digest("hex").slice(0, 32)}`;

/**
 * Writes a run of alert writes for one cabinet in one statement. Writes with the same signature (compared as SQL Server does, ignoring case)
 * fold into one: as many occurrences, the earliest first and latest last time, the latest event and rule, major if any was. The statement
 * takes the alert locks (and the site-pattern locks) in name order, folds into the active alerts, inserts the rest, and flags site patterns.
 * Returns, for each write in order, its alert and whether this write created it (only the first write of a new alert did).
 */
async function writeAlerts(c: Tx, cabinetId: string, writes: readonly { write: AlertWrite; sitePattern: boolean }[], config: RuleConfig): Promise<{ id: string; created: boolean }[]> {
  interface Group { n: number; lock: string; site: string | null; issue_type_id: string | null; severity: string; signature: string; title: string; first_seen: string;
    last_seen: string; rule_id: string | null; event_id: string | null; occurrences: number; scope: string; members: number[] }
  const groups = new Map<string, Group>();
  for (const [k, { write: w, sitePattern }] of writes.entries()) {
    const signature = normalizeSignature(w.signature);
    const key = signature.toLowerCase();
    const seen = w.seenAt.toISOString();
    const g = groups.get(key);
    if (!g) {
      groups.set(key, { n: 0, lock: alertLockName(w.cabinetId, signature), site: sitePattern ? createHash("sha256").update(signature).digest("hex").slice(0, 32) : null,
        issue_type_id: w.issueTypeId, severity: w.severity, signature, title: w.title, first_seen: seen, last_seen: seen, rule_id: w.ruleId, event_id: w.eventId, occurrences: 1,
        scope: (w.issueTypeId && config.issues.get(w.issueTypeId)?.scope) || "fleet", members: [k] });
      continue;
    }
    g.occurrences++;
    if (seen < g.first_seen) g.first_seen = seen;
    if (seen > g.last_seen) g.last_seen = seen;
    if (w.eventId) g.event_id = w.eventId;
    if (w.ruleId) g.rule_id = w.ruleId;
    if (w.severity === "major") g.severity = "major";
    g.members.push(k);
  }
  // Locks are taken in name order, so two batches never wait for each other in a circle.
  const list = [...groups.values()].sort((a, b) => (a.lock < b.lock ? -1 : a.lock > b.lock ? 1 : 0));
  list.forEach((g, n) => { g.n = n; });
  const rows = (await c.query<{ n: number; id: string; created: boolean }>(WRITE_ALERTS,
    [cabinetId, JSON.stringify(list.map(({ members: _m, ...g }) => g)), LOCK_TIMEOUT_MS, SITE_PATTERN_WINDOW_MS / 1000])).rows;
  const byN = new Map(rows.map(r => [Number(r.n), r]));
  const out: { id: string; created: boolean }[] = new Array(writes.length);
  for (const g of list) {
    const r = byN.get(g.n);
    if (!r) throw new Error("an alert write returned no alert");
    g.members.forEach((k, i) => { out[k] = { id: r.id, created: !!r.created && i === 0 }; });
  }
  return out;
}

// Fixed text: the groups arrive as JSON ($2), nothing here is built from input.
const WRITE_ALERTS = `

  DECLARE @g TABLE (n int PRIMARY KEY, lock_name nvarchar(255) NOT NULL, site_hash nvarchar(32) NULL, issue_type_id uniqueidentifier NULL, severity nvarchar(64) NOT NULL,
    signature nvarchar(450) NOT NULL, title nvarchar(max) NOT NULL, first_seen datetime2(3) NOT NULL, last_seen datetime2(3) NOT NULL, rule_id uniqueidentifier NULL,
    event_id uniqueidentifier NULL, occurrences int NOT NULL, scope nvarchar(64) NOT NULL);
  INSERT INTO @g SELECT * FROM OPENJSON($2) WITH (n int '$.n', lock_name nvarchar(255) '$.lock', site_hash nvarchar(32) '$.site', issue_type_id uniqueidentifier '$.issue_type_id',
    severity nvarchar(64) '$.severity', signature nvarchar(450) '$.signature', title nvarchar(max) '$.title', first_seen datetime2(3) '$.first_seen', last_seen datetime2(3) '$.last_seen',
    rule_id uniqueidentifier '$.rule_id', event_id uniqueidentifier '$.event_id', occurrences int '$.occurrences', scope nvarchar(64) '$.scope');
  DECLARE @r int, @i int = 0, @count int = (SELECT COUNT(*) FROM @g), @name nvarchar(255);
  WHILE @i < @count
  BEGIN
    SELECT @name = lock_name FROM @g WHERE n = @i;
    EXEC @r = sp_getapplock @Resource = @name, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = $3;
    IF @r = -3 THROW 50003, 'deadlock while waiting for the lock', 1;
    IF @r < 0 THROW 50001, 'could not take the lock', 1;
    SET @i = @i + 1;
  END
  DECLARE @res TABLE (n int NOT NULL, id uniqueidentifier NOT NULL, created bit NOT NULL);
  DECLARE @ins TABLE (signature nvarchar(450) NOT NULL, id uniqueidentifier NOT NULL);
  UPDATE a SET occurrences = a.occurrences + g.occurrences,
         first_seen = CASE WHEN g.first_seen < a.first_seen THEN g.first_seen ELSE a.first_seen END,
         last_seen = CASE WHEN g.last_seen > a.last_seen THEN g.last_seen ELSE a.last_seen END,
         last_event_id = COALESCE(g.event_id, a.last_event_id), rule_id = COALESCE(g.rule_id, a.rule_id),
         -- A more serious symptom of the same issue makes the alert major; it never drops back on its own.
         severity = CASE WHEN g.severity = 'major' OR a.severity = 'major' THEN 'major' ELSE 'minor' END
    OUTPUT g.n, inserted.id, 0 INTO @res
    FROM alerts a JOIN @g g ON a.signature = g.signature
   WHERE a.cabinet_id = $1 AND a.state <> 'resolved';
  BEGIN TRY
    INSERT INTO alerts (cabinet_id, issue_type_id, severity, signature, title, occurrences, first_seen, last_seen, rule_id, last_event_id, scope)
      OUTPUT inserted.signature, inserted.id INTO @ins
      SELECT $1, g.issue_type_id, g.severity, g.signature, g.title, g.occurrences, g.first_seen, g.last_seen, g.rule_id, g.event_id, g.scope
        FROM @g g WHERE NOT EXISTS (SELECT 1 FROM @res r WHERE r.n = g.n);
  END TRY
  BEGIN CATCH
    IF ERROR_NUMBER() NOT IN (2601, 2627) THROW;
    -- A writer outside the locks raised one of these alerts first: fold into it.
    UPDATE a SET occurrences = a.occurrences + g.occurrences,
           first_seen = CASE WHEN g.first_seen < a.first_seen THEN g.first_seen ELSE a.first_seen END,
           last_seen = CASE WHEN g.last_seen > a.last_seen THEN g.last_seen ELSE a.last_seen END,
           last_event_id = COALESCE(g.event_id, a.last_event_id), rule_id = COALESCE(g.rule_id, a.rule_id),
           severity = CASE WHEN g.severity = 'major' OR a.severity = 'major' THEN 'major' ELSE 'minor' END
      OUTPUT g.n, inserted.id, 0 INTO @res
      FROM alerts a JOIN @g g ON a.signature = g.signature
     WHERE a.cabinet_id = $1 AND a.state <> 'resolved' AND NOT EXISTS (SELECT 1 FROM @res r WHERE r.n = g.n);
  END CATCH
  INSERT INTO @res (n, id, created) SELECT g.n, i.id, 1 FROM @ins i JOIN @g g ON g.signature = i.signature;
  -- The same issue on two or more cabinets of the site within the window: every active alert for it there is a site pattern.
  DECLARE @site uniqueidentifier = (SELECT site_id FROM cabinets WHERE id = $1);
  IF @site IS NOT NULL AND EXISTS (SELECT 1 FROM @g WHERE site_hash IS NOT NULL)
  BEGIN
    DECLARE @s TABLE (k int IDENTITY(0, 1) PRIMARY KEY, lock_name nvarchar(255) NOT NULL);
    INSERT INTO @s (lock_name) SELECT DISTINCT CONCAT(N'site-pattern:', LOWER(CONVERT(nvarchar(36), @site)), N':', site_hash) FROM @g WHERE site_hash IS NOT NULL ORDER BY 1;
    SELECT @i = 0, @count = COUNT(*) FROM @s;
    WHILE @i < @count
    BEGIN
      SELECT @name = lock_name FROM @s WHERE k = @i;
      EXEC @r = sp_getapplock @Resource = @name, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = $3;
      IF @r = -3 THROW 50003, 'deadlock while waiting for the lock', 1;
      IF @r < 0 THROW 50001, 'could not take the lock', 1;
      SET @i = @i + 1;
    END
    UPDATE a SET site_pattern = 1
      FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id JOIN @g g ON g.signature = a.signature AND g.site_hash IS NOT NULL
     WHERE k.site_id = @site AND a.state <> 'resolved' AND a.site_pattern = 0 AND a.last_seen > DATEADD(second, -$4, SYSUTCDATETIME())
       AND (SELECT COUNT(DISTINCT p.cabinet_id) FROM alerts p JOIN cabinets pk ON pk.id = p.cabinet_id
             WHERE pk.site_id = @site AND p.signature = g.signature AND p.state <> 'resolved' AND p.last_seen > DATEADD(second, -$4, SYSUTCDATETIME())) >= 2;
  END
  SELECT n, id, created FROM @res;`;

type AlertWrite = { cabinetId: string; issueTypeId: string | null; severity: string; signature: string; title: string; seenAt: Date; ruleId: string | null; eventId: string | null };

// How a repeat folds into the active alert. Fixed statements: nothing here is built from input.
const FOLD_EVENT = `
  UPDATE alerts SET occurrences = occurrences + 1,
         first_seen = CASE WHEN $6 < first_seen THEN $6 ELSE first_seen END,
         last_seen = CASE WHEN $6 > last_seen THEN $6 ELSE last_seen END,
         last_event_id = COALESCE(CAST($8 AS uniqueidentifier), last_event_id),
         rule_id = COALESCE(CAST($7 AS uniqueidentifier), rule_id),
         -- A more serious symptom of the same issue makes the alert major; it never drops back on its own.
         severity = CASE WHEN $3 = 'major' OR severity = 'major' THEN 'major' ELSE 'minor' END
    OUTPUT inserted.id INTO @o
   WHERE cabinet_id = $1 AND signature = $4 AND state <> 'resolved'`;
const FOLD_SEEN = `
  UPDATE alerts SET last_seen = $6 OUTPUT inserted.id INTO @o WHERE cabinet_id = $1 AND signature = $4 AND state <> 'resolved'`;
const FOLD_REGROUP = `
  UPDATE alerts SET occurrences = occurrences + $9,
         first_seen = CASE WHEN $5 < first_seen THEN $5 ELSE first_seen END,
         last_seen = CASE WHEN $6 > last_seen THEN $6 ELSE last_seen END
    OUTPUT inserted.id INTO @o
   WHERE cabinet_id = $1 AND signature = $4 AND state <> 'resolved'`;
const INSERT_ALERT = (scope: string) => `
  INSERT INTO alerts (cabinet_id, issue_type_id, severity, signature, title, occurrences, first_seen, last_seen, rule_id, last_event_id, scope)
    OUTPUT inserted.id INTO @o
  VALUES ($1, CAST($2 AS uniqueidentifier), $3, $4, $10, $9, $5, $6, CAST($7 AS uniqueidentifier), CAST($8 AS uniqueidentifier), ${scope})`;
const SCOPE_OF_ISSUE = `COALESCE((SELECT scope FROM issue_types WHERE id = CAST($2 AS uniqueidentifier)), 'fleet')`;

/**
 * One active alert per cabinet and signature. SQL Server has no ON CONFLICT: the repeat is folded in with an UPDATE, and when
 * there is none the alert is inserted, all under a lock named for the cabinet and signature. Anything that still collides
 * with the unique index (a writer outside the lock) is retried once.
 */
export async function foldAlert(tx: Tx, a: { cabinetId: string; issueTypeId: string | null; severity: string; signature: string; title: string; firstSeen: Date; lastSeen: Date;
  ruleId: string | null; eventId: string | null; occurrences: number }, how: "event" | "seen" | "regroup"): Promise<{ id: string; created: boolean }> {
  const signature = normalizeSignature(a.signature);
  await lock(tx, `alert:${a.cabinetId}:${createHash("sha256").update(signature).digest("hex").slice(0, 32)}`);
  const params = [a.cabinetId, a.issueTypeId, a.severity, signature, a.firstSeen, a.lastSeen, a.ruleId, a.eventId, a.occurrences, a.title];
  const fold = how === "event" ? FOLD_EVENT : how === "seen" ? FOLD_SEEN : FOLD_REGROUP;
  const insert = INSERT_ALERT(how === "event" ? SCOPE_OF_ISSUE : "'fleet'");
  for (let attempt = 1; ; attempt++) {
    const updated = await tx.query<{ id: string }>(`DECLARE @o TABLE (id uniqueidentifier); ${fold}; SELECT id FROM @o;`, params);
    if (updated.rows[0]) return { id: updated.rows[0].id, created: false };
    try {
      const inserted = await tx.query<{ id: string }>(`DECLARE @o TABLE (id uniqueidentifier); ${insert}; SELECT id FROM @o;`, params);
      return { id: inserted.rows[0]!.id, created: true };
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= 2) throw e;
    }
  }
}

export async function upsertAlert(c: Queryable, a: AlertWrite): Promise<{ id: string; created: boolean }> {
  // An agent clock far in the future cannot push last_seen past now.
  const seen = new Date(Math.min(a.seenAt.getTime(), Date.now()));
  return inTransaction(c, tx => foldAlert(tx, { ...a, firstSeen: seen, lastSeen: seen, occurrences: 1 }, "event"));
}

/** Runs fn in the caller's transaction, or in a new one when the caller holds only the pool (the alert locks need a transaction). */
export function inTransaction<T>(db: Queryable, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db instanceof Pool ? db.transaction(fn) : fn(db as Tx);
}

// ---- Listing ---------------------------------------------------------------------------

const ALERT_SELECT = `
  SELECT a.id, a.cabinet_id, k.name AS cabinet_name, s.id AS site_id, s.name AS site_name, c.id AS client_id, c.name AS client_name,
         a.scope, a.issue_type_id, a.severity, a.title, a.state, a.occurrences, a.first_seen, a.last_seen, a.site_pattern, a.rule_id,
         a.last_event_id, a.claimed_by, cu.name AS claimed_by_name, a.claimed_at, a.resolved_by, ru.name AS resolved_by_name, a.resolved_at, a.resolution, a.resolution_cause, a.resolution_fix
    FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id JOIN sites s ON s.id = k.site_id JOIN clients c ON c.id = s.client_id
    LEFT JOIN users cu ON cu.id = a.claimed_by LEFT JOIN users ru ON ru.id = a.resolved_by`;

interface AlertRow {
  id: string; cabinet_id: string; cabinet_name: string; site_id: string; site_name: string; client_id: string; client_name: string;
  issue_type_id: string | null; severity: string; title: string; state: string; occurrences: number; first_seen: Date; last_seen: Date;
  scope: string; site_pattern: boolean; rule_id: string | null; last_event_id: string | null; claimed_by: string | null; claimed_by_name: string | null;
  claimed_at: Date | null; resolved_by: string | null; resolved_by_name: string | null; resolved_at: Date | null; resolution: string | null;
  resolution_cause: string | null; resolution_fix: string | null;
}

export const alertView = (r: AlertRow) => ({
  id: r.id, scope: r.scope, cabinet: { id: r.cabinet_id, name: r.cabinet_name }, site: { id: r.site_id, name: r.site_name }, client: { id: r.client_id, name: r.client_name },
  issueTypeId: r.issue_type_id, unrecognized: r.issue_type_id === null, severity: r.severity, title: r.title, state: r.state, occurrences: r.occurrences,
  firstSeen: r.first_seen.toISOString(), lastSeen: r.last_seen.toISOString(), sitePattern: r.site_pattern, ruleId: r.rule_id, lastEventId: r.last_event_id,
  claimedBy: r.claimed_by ? { id: r.claimed_by, name: r.claimed_by_name } : null, claimedAt: r.claimed_at?.toISOString() ?? null,
  resolvedBy: r.resolved_by ? { id: r.resolved_by, name: r.resolved_by_name } : null, resolvedAt: r.resolved_at?.toISOString() ?? null, resolution: r.resolution,
  resolutionCause: r.resolution_cause, resolutionFix: r.resolution_fix,
});

export async function listAlerts(db: Queryable, f: AlertFilter, me: string) {
  // Only the filters given, so each combination has a plan of its own that can seek its index (D140).
  const params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const state = f.state ?? "active";
  const where = [state === "active" ? "a.state <> 'resolved'" : `a.state = ${p(state)}`];
  if (f.severity !== undefined) where.push(`a.severity = ${p(f.severity)}`);
  if (f.issueTypeId !== undefined) where.push(`a.issue_type_id = CAST(${p(f.issueTypeId)} AS uniqueidentifier)`);
  if (f.unrecognized !== undefined) where.push(f.unrecognized === "true" ? "a.issue_type_id IS NULL" : "a.issue_type_id IS NOT NULL");
  if (f.clientId !== undefined) where.push(`c.id = CAST(${p(f.clientId)} AS uniqueidentifier)`);
  if (f.siteId !== undefined) where.push(`s.id = CAST(${p(f.siteId)} AS uniqueidentifier)`);
  if (f.cabinetId !== undefined) where.push(`k.id = CAST(${p(f.cabinetId)} AS uniqueidentifier)`);
  else where.push("a.scope = 'fleet'");
  if (f.claimedBy !== undefined) where.push(`a.claimed_by = CAST(${p(f.claimedBy === "me" ? me : f.claimedBy)} AS uniqueidentifier)`);
  const rows = (await db.query<AlertRow>(`${ALERT_SELECT}
     WHERE ${where.join(" AND ")}
     ORDER BY a.severity, a.last_seen DESC
     OFFSET 0 ROWS FETCH NEXT 500 ROWS ONLY`, params)).rows;
  return rows.map(alertView);
}

export async function alertById(db: Queryable, id: string) {
  const r = (await db.query<AlertRow>(`${ALERT_SELECT} WHERE a.id = $1`, [id])).rows[0];
  return r ? alertView(r) : null;
}

/** The badge count: open (unclaimed) major alerts. */
export async function summary(db: Queryable) {
  const r = (await db.query<{ open_major: string; active: string; unrecognized: string }>(
    `SELECT COALESCE(SUM(CASE WHEN state = 'open' AND severity = 'major' THEN 1 ELSE 0 END), 0) AS open_major,
            COALESCE(SUM(CASE WHEN state <> 'resolved' THEN 1 ELSE 0 END), 0) AS active,
            COALESCE(SUM(CASE WHEN state <> 'resolved' AND issue_type_id IS NULL THEN 1 ELSE 0 END), 0) AS unrecognized FROM alerts WHERE scope = 'fleet'`)).rows[0]!;
  return { openMajor: Number(r.open_major), active: Number(r.active), unrecognized: Number(r.unrecognized) };
}

type EventRow = { event_id: string; cabinet_id: string; kind: string; occurred_at: Date; received_at: Date; source: Event["source"] | null;
  detail: Event["detail"] | null; device: Event["device"] | null; severity_hint: string | null; alert_id: string | null; matched_rule: string | null; issue_name: string | null };

const EVENT_SELECT = `SELECT e.event_id, e.cabinet_id, e.kind, e.occurred_at, e.received_at, e.source, e.detail, e.device, e.severity_hint, e.alert_id, e.matched_rule, t.name AS issue_name
  FROM events e LEFT JOIN symptom_rules r ON r.id = e.matched_rule LEFT JOIN issue_types t ON t.id = r.issue_type_id`;

const eventView = (e: EventRow) => ({ eventId: e.event_id, cabinetId: e.cabinet_id, kind: e.kind, occurredAt: e.occurred_at.toISOString(), receivedAt: e.received_at.toISOString(),
  source: e.source, detail: e.detail, device: e.device, severityHint: e.severity_hint, alertId: e.alert_id, ruleId: e.matched_rule, issueName: e.issue_name });

/** One stored event with its alert and rule, for the detail view and Map to issue. */
export async function eventById(db: Queryable, eventId: string) {
  const e = (await db.query<EventRow>(`${EVENT_SELECT} WHERE e.event_id = $1`, [eventId])).rows[0];
  return e ? eventView(e) : null;
}

/** A cabinet's latest events, newest first, in one query. */
export async function cabinetEvents(db: Queryable, cabinetId: string, limit = 100) {
  return (await db.query<EventRow>(`${EVENT_SELECT} WHERE e.cabinet_id = $1 ORDER BY e.occurred_at DESC OFFSET 0 ROWS FETCH NEXT $2 ROWS ONLY`, [cabinetId, limit])).rows.map(eventView);
}

/** How many other cabinets reported the same log, source and event ID in the last 30 days (the event detail view). */
export async function sameErrorElsewhere(db: Queryable, cabinetId: string, log: string, source: string, eventId: number) {
  const r = (await db.query<{ cabinets: string; events: string }>(
    `SELECT COUNT(DISTINCT CASE WHEN cabinet_id <> CAST($1 AS uniqueidentifier) THEN cabinet_id END) AS cabinets, COUNT(*) AS events FROM events e WITH (INDEX(events_error_key))
      WHERE e.err_event_id = $4 AND e.err_source = $3 AND e.occurred_at > DATEADD(day, -30, SYSUTCDATETIME()) AND e.source IS NOT NULL
        AND e.kind = 'error' AND JSON_VALUE(e.source, '$.log') COLLATE Latin1_General_100_BIN2 = $2`, [cabinetId, log, source, eventId])).rows[0]!;
  const rule = (await db.query<{ name: string }>(
    `SELECT TOP (1) t.name FROM events e WITH (INDEX(events_error_key)) JOIN symptom_rules r ON r.id = e.matched_rule JOIN issue_types t ON t.id = r.issue_type_id
      WHERE e.err_event_id = $3 AND e.err_source = $2 AND e.occurred_at > DATEADD(day, -30, SYSUTCDATETIME()) AND e.source IS NOT NULL
        AND e.kind = 'error' AND JSON_VALUE(e.source, '$.log') COLLATE Latin1_General_100_BIN2 = $1
      ORDER BY e.occurred_at DESC`, [log, source, eventId])).rows[0];
  return { otherCabinets: Number(r.cabinets), events: Number(r.events), issueName: rule?.name ?? null, days: 30 };
}

// ---- Claim and resolve -----------------------------------------------------------------

/** Atomic: the first claim wins; a later one is told who has it. Refused claims are audited too. */
export async function claimAlert(pool: Pool, userId: string, alertId: string) {
  const outcome = await transaction(pool, async c => {
    const won = await c.query("UPDATE alerts SET state = 'claimed', claimed_by = $2, claimed_at = SYSUTCDATETIME() WHERE id = $1 AND state = 'open'", [alertId, userId]);
    const now = await alertById(c, alertId);
    if (!now) return null;
    await audit(c, { actorKind: "user", actorId: userId, action: "alert.claim", targetKind: "alert", targetId: alertId,
      outcome: won.rowCount === 1 ? "succeeded" : "refused", ...(won.rowCount === 1 ? {} : { details: { state: now.state, claimedBy: now.claimedBy?.id ?? null } }) });
    return { won: won.rowCount === 1, alert: now };
  });
  if (!outcome) throw new Refused("not_found", 404, "no such alert");
  if (outcome.won) return outcome.alert;
  if (outcome.alert.state === "claimed") throw new Refused("already_claimed", 409, "someone else claimed it first", { claimedBy: outcome.alert.claimedBy });
  throw new Refused("already_resolved", 409, "the alert is resolved");
}

/** What a person says when resolving: what was wrong, what fixed it, and whether to keep a typed fix for every cabinet. */
export interface ResolveDetails {
  cause?: string | undefined;
  fix?: { kind: "known"; fixId: string } | { kind: "text"; text: string } | undefined;
  saveFix?: boolean | undefined;
  /** Whether the person may approve fixes (their saved fix is then approved at once). */
  canApproveFixes?: boolean | undefined;
}

/**
 * The person who claimed an alert resolves it; an Admin may resolve any active alert. The cause and the fix are kept on the alert (they feed
 * "usually fixed by" for its issue type) and a case note on the cabinet says who fixed what, how.
 */
export async function resolveAlert(pool: Pool, user: { userId: string; role: string }, alertId: string, note: string | undefined, details: ResolveDetails = {}) {
  const cause = details.cause?.trim() || undefined;
  const saved = await transaction(pool, async c => {
    const a = (await c.query<{ cabinet_id: string; issue_type_id: string | null; title: string }>("SELECT cabinet_id, issue_type_id, title FROM alerts WHERE id = $1", [alertId])).rows[0];
    if (!a) throw new Refused("not_found", 404, "no such alert");
    // The fix: one of this issue type's approved known fixes (by its ID), or the person's own words.
    let fixText: string | undefined, fixId: string | null = null;
    if (details.fix?.kind === "known") {
      const f = (await c.query<{ title: string }>("SELECT title FROM known_fixes WHERE id = $1 AND removed_at IS NULL AND status = 'approved' AND issue_type_id = $2", [details.fix.fixId, a.issue_type_id])).rows[0];
      if (!a.issue_type_id || !f) throw new Refused("fix_not_for_this_issue", 409, "that fix is not an approved fix for this alert's issue");
      fixText = f.title.slice(0, 256); fixId = details.fix.fixId;
    } else if (details.fix?.kind === "text") fixText = details.fix.text.trim().slice(0, 256) || undefined;
    if (details.saveFix && !(details.fix?.kind === "text" && fixText && a.issue_type_id)) throw new Refused("invalid_request", 400, "only a typed fix on an alert with an issue type can be kept for every cabinet");
    // No note typed: a fix this person saved from this alert is what fixed it, so its text becomes the resolution.
    if (!note && !fixText) {
      const fix = (await c.query<{ solution: string }>("SELECT TOP (1) solution FROM known_fixes WHERE alert_id = $1 AND created_by = $2 AND removed_at IS NULL ORDER BY created_at DESC", [alertId, user.userId])).rows[0];
      if (fix) note = [...fix.solution].map(ch => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch)).join("").trim().slice(0, 256) || undefined;
    }
    const resolution = note ?? fixText ?? null;
    const r = await c.query(
      `UPDATE alerts SET state = 'resolved', resolved_by = $2, resolved_at = SYSUTCDATETIME(), resolution = $3, resolution_cause = $5, resolution_fix = $6, resolution_fix_id = $7
        WHERE id = $1 AND (state = 'claimed' AND claimed_by = $2 OR $4 = 1 AND state <> 'resolved')`,
      [alertId, user.userId, resolution, user.role === "admin", cause ?? null, fixText ?? null, fixId]);
    if (r.rowCount !== 1) {
      const now = await alertById(c, alertId);
      if (!now) throw new Refused("not_found", 404, "no such alert");
      throw new Refused(now.state === "resolved" ? "already_resolved" : "claim_first", 409, "only the person who claimed it can resolve it",
        now.claimedBy ? { claimedBy: now.claimedBy } : undefined);
    }
    if (cause || fixText || note)
      await insertNote(c, { cabinetId: a.cabinet_id, alertId, authorId: user.userId, kind: "resolution", body: resolutionNoteText({ cause, fix: fixText, note, title: a.title.slice(0, 200) }) });
    await audit(c, { actorKind: "user", actorId: user.userId, action: "alert.resolve", targetKind: "alert", targetId: alertId, outcome: "succeeded",
      details: { note: note ?? null, ...(cause ? { cause } : {}), ...(fixText ? { fix: fixText } : {}), ...(fixId ? { fixId } : {}) } });
    return details.saveFix && fixText && a.issue_type_id ? { cabinetId: a.cabinet_id, issueTypeId: a.issue_type_id, title: a.title, solution: fixText } : null;
  });
  // Keeping the typed fix for every cabinet is its own record (known_fixes.ts): approved at once only for someone who may approve fixes.
  if (saved)
    await saveKnownFix(pool, { userId: user.userId, canApproveFixes: details.canApproveFixes === true },
      { title: ([...saved.title].map(ch => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch)).join("").trim().slice(0, 120)) || "Fix", solution: saved.solution,
        symptom: { kind: "issue", issueTypeId: saved.issueTypeId }, cabinetId: saved.cabinetId, alertId });
  const resolved = (await alertById(pool, alertId))!;
  // Resolving the last crash alert closes the cabinet's crash incident (D21); the one-minute sweep catches anything this misses.
  if (resolved.issueTypeId && CRASH_ISSUES.includes(resolved.issueTypeId.toLowerCase())) await syncCrashIncident(pool, resolved.cabinet.id).catch(() => undefined);
  return resolved;
}

// ---- Offline ---------------------------------------------------------------------------

export async function offlineAlertDays(db: Queryable): Promise<number> {
  return (await platformSettings(db)).offlineAlertDays;
}

/** The longest an agent waits between attempts to reach the server (docs/spec/03-protocol.md: backoff capped at 5 minutes). */
export const MAX_AGENT_BACKOFF_MS = 5 * 60_000;

/** How the fleet is reaching the server right now (simulated demo cabinets left out): what the offline judgements are weighed against. */
export interface ContactReading { recent: number; newestAgeMs: number | null }

export async function readFleetContact(db: Queryable): Promise<ContactReading> {
  const r = (await db.query<{ recent: number | null; newest_age_ms: string | null }>(
    `SELECT SUM(CASE WHEN last_heartbeat_at > DATEADD(second, -$1, SYSUTCDATETIME()) THEN 1 ELSE 0 END) AS recent,
            DATEDIFF_BIG(millisecond, MAX(last_heartbeat_at), SYSUTCDATETIME()) AS newest_age_ms
       FROM cabinets WHERE status = 'active' AND demo_scenario IS NULL`, [OFFLINE_AFTER_MS / 1000])).rows[0];
  return { recent: Number(r?.recent ?? 0), newestAgeMs: r?.newest_age_ms === null || r?.newest_age_ms === undefined ? null : Number(r.newest_age_ms) };
}

/**
 * Whether "not heard from" can be trusted as "offline" right now. When the server or its database was down, every cabinet looks silent
 * when it comes back, though nothing happened at the cabinets: offline and site-outage alerts would fire across the fleet. So judgements
 * are held after this process last saw the fleet normally (its start, a gap in its own checks, no heartbeat from anyone, or fleet-wide
 * contact falling below half of what it was in the last hour) until the offline window plus the agents' longest backoff has passed, so
 * every cabinet has had the chance to report again. Simulated demo cabinets are judged regardless. Fleet-wide signals need a fleet of at
 * least minFleet cabinets, so a small installation (and a test database) is judged as before.
 */
export interface FleetContactOptions {
  /** The offline window, and the agents' longest backoff: how long judgements wait after the fleet was last seen normally. */
  windowMs: number; backoffMs: number;
  /** Fleet-wide signals (no heartbeat at all, contact halved) count only with at least this many cabinets reporting in the last hour. */
  minFleet: number;
  /** A gap this long between two checks means the server or its database was away (only once start() was called). */
  maxRunGapMs: number;
  /** No heartbeat from any cabinet for this long means heartbeats are not getting through. */
  quietIngestMs: number;
  /** How far back the usual contact (the highest count) is remembered. */
  baselineMs: number;
}

export class FleetContact {
  private holdUntil = 0;
  private armed = false;
  private lastRun = 0;
  private history: { at: number; recent: number }[] = [];
  /** Why judgements are held (null when they are not); for logs and tests. */
  reason: string | null = null;

  constructor(private readonly overrides: Partial<FleetContactOptions> = {}) {}

  /** Read when used, not when the module loads (cabinets.ts, which defines the offline window, imports this module in a cycle). */
  get options(): FleetContactOptions {
    return { windowMs: OFFLINE_AFTER_MS, backoffMs: MAX_AGENT_BACKOFF_MS, minFleet: 20, maxRunGapMs: 3 * 60_000, quietIngestMs: 3 * 60_000, baselineMs: 60 * 60_000,
      ...this.overrides };
  }

  /** The server process started: hold, and from now on treat a gap in the checks (the database was away) as an outage too. */
  start(now = Date.now()): void {
    this.armed = true;
    this.lastRun = now;
    this.hold(now, "the server started");
  }

  private hold(now: number, reason: string): void {
    this.holdUntil = Math.max(this.holdUntil, now + this.options.windowMs + this.options.backoffMs);
    this.reason = reason;
  }

  /** Called by each judging job with what it just read. True when offline judgements may be made now. */
  judge(reading: ContactReading, now = Date.now()): boolean {
    const o = this.options;
    if (this.armed && now - this.lastRun > o.maxRunGapMs) this.hold(now, "the checks did not run (the server or its database was away)");
    this.lastRun = now;
    this.history = this.history.filter(h => now - h.at <= o.baselineMs);
    const baseline = this.history.reduce((m, h) => Math.max(m, h.recent), 0);
    if (baseline >= o.minFleet && reading.newestAgeMs !== null && reading.newestAgeMs > o.quietIngestMs) this.hold(now, "no cabinet has reported for minutes");
    else if (baseline >= o.minFleet && reading.recent < baseline / 2) this.hold(now, "fleet-wide contact fell by more than half");
    else this.history.push({ at: now, recent: reading.recent });
    if (now >= this.holdUntil) { this.reason = null; return true; }
    return false;
  }
}

/** The one guard of this server process (main.ts starts it). */
export const fleetContact = new FleetContact();

/**
 * The threshold job: a cabinet offline longer than the setting gets a real alert; one that is back
 * resolves its own. Runs every minute, and the resolve half also runs on each heartbeat. While the
 * fleet's contact is in doubt (FleetContact) no new alert is raised, except on simulated cabinets.
 */
export async function checkOffline(pool: Pool, guard: FleetContact = fleetContact): Promise<{ raised: number; resolved: number }> {
  return transaction(pool, async c => {
    const days = await offlineAlertDays(c);
    const judge = guard.judge(await readFleetContact(c));
    const issue = (await c.query<{ name: string; severity: string }>("SELECT name, severity FROM issue_types WHERE id = $1", [ISSUE.offline])).rows[0]!;
    // An open alert is only kept up to date (one statement for the fleet); a cabinet without one gets one.
    await c.query(
      `UPDATE a SET last_seen = SYSUTCDATETIME() FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id
        WHERE a.issue_type_id = $1 AND a.state <> 'resolved' AND k.status = 'active' AND COALESCE(k.last_heartbeat_at, k.created_at) < DATEADD(day, -$2, SYSUTCDATETIME())`,
      [ISSUE.offline, days]);
    const due = (await c.query<{ id: string; since: Date }>(
      `SELECT k.id, COALESCE(k.last_heartbeat_at, k.created_at) AS since FROM cabinets k
        WHERE k.status = 'active' AND COALESCE(k.last_heartbeat_at, k.created_at) < DATEADD(day, -$1, SYSUTCDATETIME())
          AND ($2 = 1 OR k.demo_scenario IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM alerts a WHERE a.issue_type_id = $3 AND a.cabinet_id = k.id AND a.state <> 'resolved')`, [days, judge, ISSUE.offline])).rows;
    const now = new Date();
    let raised = 0;
    for (const k of due) {
      const a = await foldAlert(c, { cabinetId: k.id, issueTypeId: ISSUE.offline, severity: issue.severity, signature: `issue:${ISSUE.offline}`, title: issue.name,
        firstSeen: k.since, lastSeen: now, ruleId: null, eventId: null, occurrences: 1 }, "seen");
      if (a.created) raised++;
    }
    const resolved = await resolveOfflineFor(c, null);
    return { raised, resolved };
  });
}

const ALERT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOSER = /^[a-z][a-z0-9-]{0,63}$/;

/**
 * Closes a cabinet's open alert of one issue type, because the check that raises it found the condition gone (F21.R2, decision-log D92):
 * the network diagnosis's baseline alert and the file-version alert. Audited as alert.resolve by `by` through closeAutomatically, in the
 * caller's transaction or a new one. The closer, the cabinet, the issue type and the resolution are checked before the database is
 * touched. Returns the alerts closed.
 */
export async function closeIssueAlert(db: Queryable, by: string, cabinetId: string, issueTypeId: string, resolution: string): Promise<{ id: string; cabinetId: string }[]> {
  if (typeof by !== "string" || !CLOSER.test(by)) throw new Error("an alert closer is a lower-case name of 1 to 64 letters, digits and hyphens");
  if (typeof cabinetId !== "string" || !ALERT_ID.test(cabinetId)) throw new Error("a cabinet id is required to close its alert");
  if (typeof issueTypeId !== "string" || !ALERT_ID.test(issueTypeId)) throw new Error("an issue type id is required to close its alert");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  return closeAutomatically(db, by, `UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $3
    ${CLOSED_OUTPUT} WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved'`, [cabinetId, issueTypeId, resolution]);
}

/**
 * Sets an open alert's title to the latest reading's (F21.R2, decision-log D94). The fold keeps an alert's first title; the checks that
 * name what they found (service recovery, peer differences, firmware drift) call this right after upsertAlert so the title follows the
 * latest reading. Changes nothing when the title is already that. The id and the title are checked before the database is touched; the
 * title has no upper bound here because it is the one upsertAlert has just stored, which has none.
 */
export async function retitleAlert(db: Queryable, alertId: string, title: string): Promise<void> {
  if (typeof alertId !== "string" || !ALERT_ID.test(alertId)) throw new Error("an alert id is required to retitle it");
  if (typeof title !== "string" || title.trim().length === 0) throw new Error("an alert title is required");
  await db.query("UPDATE alerts SET title = $2 WHERE id = $1 AND title <> $2", [alertId, title]);
}

/**
 * Closes a cabinet's unresolved alert of one signature, because the check that raises it found the condition gone (F21.R2, D94): service
 * recovery, peer differences and firmware drift. Audited as alert.resolve by `by` through closeAutomatically, in the caller's transaction
 * or a new one. The closer, the cabinet, the signature and the resolution are checked before the database is touched. Returns the
 * alerts closed.
 */
export async function closeSignatureAlert(db: Queryable, by: string, cabinetId: string, signature: string, resolution: string): Promise<{ id: string; cabinetId: string }[]> {
  if (typeof by !== "string" || !CLOSER.test(by)) throw new Error("an alert closer is a lower-case name of 1 to 64 letters, digits and hyphens");
  if (typeof cabinetId !== "string" || !ALERT_ID.test(cabinetId)) throw new Error("a cabinet id is required to close its alert");
  if (typeof signature !== "string" || signature.trim().length === 0 || signature.length > 450 || /[\u0000-\u001f\u007f]/.test(signature))
    throw new Error("an alert signature must be 1 to 450 characters with no control characters");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  return closeAutomatically(db, by, `UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $2 ${CLOSED_OUTPUT}
      WHERE cabinet_id = $1 AND signature = $3 AND state <> 'resolved'`, [cabinetId, resolution, signature]);
}

/**
 * Resolves offline alerts for cabinets heard from again (one cabinet, or all when null). Two fixed statements, so the one-cabinet case
 * (every heartbeat after a silence) never runs with the plan made for the whole fleet; both use the open-alerts index.
 */
export async function resolveOfflineFor(db: Queryable, cabinetId: string | null): Promise<number> {
  const closed = cabinetId === null
    ? await closeAutomatically(db, "offline-check",
      `UPDATE a SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = 'The cabinet is back online.' ${CLOSED_OUTPUT}
         FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id WHERE a.issue_type_id = $1 AND a.state <> 'resolved'
          AND k.last_heartbeat_at > DATEADD(second, -$2, SYSUTCDATETIME())`, [ISSUE.offline, OFFLINE_AFTER_MS / 1000])
    : await closeAutomatically(db, "offline-check",
      `UPDATE a SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = 'The cabinet is back online.' ${CLOSED_OUTPUT}
         FROM alerts a WITH (FORCESEEK) JOIN cabinets k ON k.id = a.cabinet_id WHERE a.issue_type_id = $1 AND a.cabinet_id = $3 AND a.state <> 'resolved'
          AND k.last_heartbeat_at > DATEADD(second, -$2, SYSUTCDATETIME())`, [ISSUE.offline, OFFLINE_AFTER_MS / 1000, cabinetId]);
  return closed.length;
}

/** The offline filter: clients with offline cabinets, then one client's sites, then one site's cabinets. */
export async function offline(db: Queryable, f: { clientId?: string; siteId?: string }) {
  const days = await offlineAlertDays(db);
  const secs = OFFLINE_AFTER_MS / 1000;
  const offlineWhere = `k.status = 'active' AND (k.last_heartbeat_at IS NULL OR k.last_heartbeat_at < DATEADD(second, -${secs}, SYSUTCDATETIME()))`;
  if (f.siteId) {
    const rows = (await db.query<{ id: string; name: string; last_heartbeat_at: Date | null; created_at: Date }>(
      `SELECT k.id, k.name, k.last_heartbeat_at, k.created_at FROM cabinets k WHERE k.site_id = $1 AND ${offlineWhere} ORDER BY k.last_heartbeat_at`, [f.siteId])).rows;
    return { level: "cabinets", thresholdDays: days, items: rows.map(r => ({ id: r.id, name: r.name, lastHeartbeatAt: r.last_heartbeat_at?.toISOString() ?? null,
      pastThreshold: Date.now() - (r.last_heartbeat_at ?? r.created_at).getTime() > days * 86_400_000 })) };
  }
  const [group, join, where, params] = f.clientId
    ? ["s.id, s.name", "", "WHERE s.client_id = $1", [f.clientId]]
    : ["c.id, c.name", "JOIN clients c ON c.id = s.client_id", "", []];
  const rows = (await db.query<{ id: string; name: string; offline: string; total: string }>(
    `SELECT ${group}, SUM(CASE WHEN ${offlineWhere} THEN 1 ELSE 0 END) AS offline, SUM(CASE WHEN k.status = 'active' THEN 1 ELSE 0 END) AS total
       FROM cabinets k JOIN sites s ON s.id = k.site_id ${join} ${where}
      GROUP BY ${group} HAVING SUM(CASE WHEN ${offlineWhere} THEN 1 ELSE 0 END) > 0 ORDER BY offline DESC, name`, params)).rows;
  return { level: f.clientId ? "sites" : "clients", thresholdDays: days, items: rows.map(r => ({ id: r.id, name: r.name, offline: Number(r.offline), cabinets: Number(r.total) })) };
}

/**
 * Removes resolved alerts last seen before `cutoff` that no event still points at (retention, decision-log D75); an open or claimed alert
 * is never removed. In batches, each batch audited. A cut-off that is not a past time is refused; a repeat removes nothing more.
 */
export async function pruneResolvedAlerts(db: Queryable, cutoff: Date, o: BatchOptions = RETENTION_BATCH): Promise<number> {
  checkRetentionCutoff(cutoff);
  return inBatches(db, `DELETE TOP ($1) FROM alerts WHERE state = 'resolved' AND last_seen < $2
                         AND NOT EXISTS (SELECT 1 FROM events e WHERE e.alert_id = alerts.id)`, [cutoff], o, { table: "alerts", cutoff });
}


/**
 * Closes one alert by its id, because a rule going live folded it into an issue's alert (F21.R2, decision-log D95). Audited as
 * alert.resolve by `by` through closeAutomatically, in the caller's transaction or a new one. The statement is the one rules.ts ran:
 * by id alone, as the caller has just read the alert as unresolved in the same transaction. The closer, the id and the resolution are
 * checked before the database is touched. Returns the alerts closed.
 */
export async function closeAlertById(db: Queryable, by: string, alertId: string, resolution: string): Promise<{ id: string; cabinetId: string }[]> {
  if (typeof by !== "string" || !CLOSER.test(by)) throw new Error("an alert closer is a lower-case name of 1 to 64 letters, digits and hyphens");
  if (typeof alertId !== "string" || !ALERT_ID.test(alertId)) throw new Error("an alert id is required to close it");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  return closeAutomatically(db, by, `UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $2 ${CLOSED_OUTPUT} WHERE id = $1`,
    [alertId, resolution]);
}

/** At most this many alerts are closed by one site-outage statement, each id one parameter; the caller closes a larger set in slices. */
export const SITE_OUTAGE_CLOSE_SLICE = 500;

/**
 * Closes site-outage alerts by id where the alert's site has an active cabinet heard from within `liveWithinSeconds` (F21.R2, decision-log
 * D99). The statement is the one site-outage.ts ran. The site's liveness is checked again in the statement itself: between the caller's
 * snapshot read and this close a heartbeat can have arrived or gone stale, and an alert about a site that is not live again stays open.
 * Audited as alert.resolve by `by` through closeAutomatically, in the caller's transaction or a new one. The closer, every id, the window
 * and the resolution are checked before the database is touched. Returns the alerts closed.
 */
export async function closeSiteOutageAlerts(db: Queryable, by: string, alertIds: readonly string[], liveWithinSeconds: number, resolution: string): Promise<{ id: string; cabinetId: string }[]> {
  if (typeof by !== "string" || !CLOSER.test(by)) throw new Error("an alert closer is a lower-case name of 1 to 64 letters, digits and hyphens");
  if (!Array.isArray(alertIds) || alertIds.length === 0 || alertIds.length > SITE_OUTAGE_CLOSE_SLICE || !alertIds.every(id => typeof id === "string" && ALERT_ID.test(id)))
    throw new Error(`1 to ${SITE_OUTAGE_CLOSE_SLICE} alert ids are required to close site-outage alerts`);
  if (!Number.isInteger(liveWithinSeconds) || liveWithinSeconds < 1 || liveWithinSeconds > 86_400)
    throw new Error("the window a site must have been heard from in is 1 to 86400 whole seconds");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  const n = alertIds.length;
  // Only the placeholders are composed, from the count; every value is a parameter.
  const ids = alertIds.map((_, i) => `$${i + 1}`).join(", ");
  return closeAutomatically(db, by, `UPDATE a SET a.state = 'resolved', a.resolved_at = SYSUTCDATETIME(), a.resolution = $${n + 2} ${CLOSED_OUTPUT}
       FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id
      WHERE a.state <> 'resolved' AND a.id IN (${ids})
        AND EXISTS (SELECT 1 FROM cabinets y WHERE y.site_id = k.site_id AND y.status = 'active' AND y.last_heartbeat_at > DATEADD(second, -$${n + 1}, SYSUTCDATETIME()))`,
    [...alertIds, liveWithinSeconds, resolution]);
}

/**
 * Closes the unresolved alerts of one issue type on every cabinet of a client, because the user who switched what raises them off for
 * that client left nothing to close them later (F21.R2, decision-log D100): the fingerprint scanner switched off. The statement is the
 * one client-scanner.ts ran. Each close is audited as alert.resolve by that user, in the caller's transaction, as it was: the user's
 * choice closed them, so the actor is the user and not the system, and closeAutomatically (actor system) is not used. The user, the
 * client, the issue type and the resolution are checked before the database is touched. Returns the alerts closed.
 */
export async function closeClientIssueAlerts(db: Queryable, userId: string, clientId: string, issueTypeId: string, resolution: string): Promise<{ id: string }[]> {
  if (typeof userId !== "string" || !ALERT_ID.test(userId)) throw new Error("the id of the user closing the alerts is required");
  if (typeof clientId !== "string" || !ALERT_ID.test(clientId)) throw new Error("a client id is required to close its alerts");
  if (typeof issueTypeId !== "string" || !ALERT_ID.test(issueTypeId)) throw new Error("an issue type id is required to close its alerts");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  // alerts carries a trigger, so the changed ids come back through a table variable.
  const closed = (await db.query<{ id: string }>(
    `DECLARE @o TABLE (id uniqueidentifier);
     UPDATE a SET a.state = 'resolved', a.resolved_at = SYSUTCDATETIME(), a.resolution = $2
      OUTPUT inserted.id INTO @o (id)
       FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id JOIN sites s ON s.id = k.site_id
      WHERE s.client_id = $1 AND a.issue_type_id = $3 AND a.state <> 'resolved';
     SELECT id FROM @o;`, [clientId, resolution, issueTypeId])).rows;
  if (closed.length > 0)
    await auditMany(db, closed.map(r => ({ actorKind: "user" as const, actorId: userId, action: "alert.resolve", targetKind: "alert", targetId: r.id, outcome: "succeeded" as const,
      details: { issueTypeId, resolution, automatic: true } })));
  return closed;
}

/**
 * Closes every unresolved alert of a cabinet that another cabinet has replaced (F21.R2, decision-log D101): the old cabinet is retired,
 * so nothing would close them later. The statement is the one replacement.ts ran. Each close is audited as alert.resolve by the user who
 * replaced the cabinet, in the caller's transaction, with the alert's issue type and the replacing cabinet, as it was: the user's
 * replacement closed them, so the actor is the user and closeAutomatically (actor system) is not used. The user, both cabinets and the
 * resolution are checked before the database is touched. Returns the alerts closed.
 */
export async function closeReplacedCabinetAlerts(db: Queryable, userId: string, cabinetId: string, replacedBy: string, resolution: string): Promise<{ id: string; issue: string | null }[]> {
  if (typeof userId !== "string" || !ALERT_ID.test(userId)) throw new Error("the id of the user replacing the cabinet is required");
  if (typeof cabinetId !== "string" || !ALERT_ID.test(cabinetId)) throw new Error("the replaced cabinet's id is required to close its alerts");
  if (typeof replacedBy !== "string" || !ALERT_ID.test(replacedBy)) throw new Error("the replacing cabinet's id is required");
  if (cabinetId.toLowerCase() === replacedBy.toLowerCase()) throw new Error("a cabinet does not replace itself");
  if (typeof resolution !== "string" || resolution.trim().length === 0 || resolution.length > 500 || /[\u0000-\u001f\u007f]/.test(resolution))
    throw new Error("an alert resolution must be 1 to 500 characters with no control characters");
  const closed = (await db.query<{ id: string; issue: string | null }>(
    `DECLARE @o TABLE (id uniqueidentifier, issue uniqueidentifier);
     UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $2
      OUTPUT inserted.id, inserted.issue_type_id INTO @o (id, issue)
      WHERE cabinet_id = $1 AND state <> 'resolved';
     SELECT id, issue FROM @o;`, [cabinetId, resolution])).rows;
  await auditMany(db, closed.map(a => ({ actorKind: "user" as const, actorId: userId, action: "alert.resolve", targetKind: "alert", targetId: a.id, outcome: "succeeded" as const,
    details: { issueTypeId: a.issue, resolution, automatic: true, replacedBy } })));
  return closed;
}

/** A cabinet condition alerts.ts raises and clears alerts for (cabinet-conditions.ts), named by its caller. */
export type CabinetConditionName = "timeZone" | "clock" | "firewall";
/** Which cabinets a condition is judged for: one, a site's, a client's, or every cabinet. */
export type CabinetScope = { cabinetId: string } | { siteId: string } | { clientId: string } | "all";
/** The values a condition is judged with: the firewall condition needs the fleet's policy, the others nothing. */
export interface ConditionValues { fleetPolicy?: { domain: "on" | "off"; private: "on" | "off"; public: "on" | "off" } }

interface CabinetCondition {
  issueTypeId: string;
  /** The condition over cabinet k, its site s and client cl; its own parameters, if any, start at placeholder `n`. */
  sql: (n: number) => string;
  /** Its own parameters, from the checked values, in placeholder order. */
  params: (v: ConditionValues) => unknown[];
  /** Whether only a cabinet heard from within the offline window gets an alert (the time checks), or any active one (the firewall). */
  recentOnly: boolean;
  closer: string;
  fixed: string;
}
// Built when first used, not when this module loads: alerts.ts and rules.ts import each other, and ISSUE is rules.ts's (D104).
let cabinetConditions: Readonly<Record<CabinetConditionName, CabinetCondition>> | null = null;
const conditionsTable = (): Readonly<Record<CabinetConditionName, CabinetCondition>> => cabinetConditions ??= {
  timeZone: { issueTypeId: ISSUE.timeZone, sql: () => ZONE_WRONG_SQL, params: () => [], recentOnly: true, closer: "time-check",
    fixed: "The cabinet is in its site's time zone again." },
  clock: { issueTypeId: ISSUE.clock, sql: () => CLOCK_OFF_SQL, params: () => [], recentOnly: true, closer: "time-check",
    fixed: "The cabinet's clock is within its site's tolerance of the server's again." },
  // Only the three profiles are passed on, whatever else the stored policy holds.
  firewall: { issueTypeId: ISSUE.firewallPolicy, sql: firewallDiffersSql, recentOnly: false, closer: "firewall-policy", fixed: "The firewall matches its policy again.",
    params: v => [JSON.stringify(Object.fromEntries(FIREWALL_PROFILES.map(k => [k, v.fleetPolicy![k]])))] },
};
const isFleetPolicy = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v)
  && FIREWALL_PROFILES.every(k => (v as Record<string, unknown>)[k] === "on" || (v as Record<string, unknown>)[k] === "off");

/**
 * Opens the condition's minor alert on each active cabinet in scope that has it, and closes it on each that no longer has it or is no
 * longer active (F21.R2, decision-log D106, D107). The offline window narrows the opening to the conditions that ask for it, and the
 * statements are the ones time.ts and firewall-policy.ts ran; the caller says which of the two to run (a heartbeat's lock-free read
 * usually finds neither is needed). Opening folds into the cabinet's unresolved alert of the issue; each close is audited through
 * closeAutomatically. The condition is named, never SQL: its text comes from cabinet-conditions.ts. The name, the scope and its id, and
 * what to run are checked before the database is touched.
 */
export async function foldCabinetCondition(db: Queryable, name: CabinetConditionName, scope: CabinetScope, run: { open: boolean; close: boolean },
  values: ConditionValues = {}): Promise<{ opened: number; resolved: number }> {
  const table = conditionsTable();
  if (typeof name !== "string" || !Object.prototype.hasOwnProperty.call(table, name)) throw new Error("not a cabinet condition alerts.ts knows");
  const c = table[name];
  const id = scope === "all" ? null : typeof scope === "object" && scope !== null
    ? ("cabinetId" in scope ? scope.cabinetId : "siteId" in scope ? scope.siteId : "clientId" in scope ? scope.clientId : undefined) : undefined;
  if (id === undefined || (id !== null && (typeof id !== "string" || !ALERT_ID.test(id)))) throw new Error("a condition's scope is one cabinet, site or client by id, or all");
  if (!run || typeof run !== "object" || typeof run.open !== "boolean" || typeof run.close !== "boolean") throw new Error("say whether to open and whether to close");
  if (name === "firewall" && !isFleetPolicy(values?.fleetPolicy)) throw new Error("the firewall condition needs the fleet's policy, each profile on or off");
  if (!run.open && !run.close) return { opened: 0, resolved: 0 };
  // The scope's id, then the condition's own values, follow each statement's fixed parameters, so their numbers are given here.
  const at = (n: number) => scope === "all" ? "1 = 1" : "cabinetId" in scope ? `k.id = $${n}` : "siteId" in scope ? `k.site_id = $${n}` : `s.client_id = $${n}`;
  const scopeArgs = id === null ? [] : [id];
  const own = c.params(values);
  const issue = (await db.query<{ name: string; severity: string }>("SELECT name, severity FROM issue_types WHERE id = $1", [c.issueTypeId])).rows[0];
  if (!issue) return { opened: 0, resolved: 0 };
  const recent = c.recentOnly ? "AND k.last_heartbeat_at > DATEADD(second, -$4, SYSUTCDATETIME())" : "";
  // alerts has triggers (they announce new alerts), so what the MERGE did is read through a table variable.
  const o = !run.open ? { rows: [] as { act: string }[] } : await db.query<{ act: string }>(
    `DECLARE @o TABLE (act nvarchar(10));
     MERGE alerts WITH (HOLDLOCK, FORCESEEK) AS t
     USING (SELECT k.id AS cabinet_id FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients cl ON cl.id = s.client_id
             WHERE k.status = 'active' AND ${at(6)} ${recent} AND ${c.sql(6 + scopeArgs.length)}) AS src
        ON t.cabinet_id = src.cabinet_id AND t.signature = $3 AND t.state <> 'resolved'
      WHEN MATCHED THEN UPDATE SET last_seen = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (cabinet_id, issue_type_id, severity, signature, title, first_seen, last_seen)
           VALUES (src.cabinet_id, CAST($1 AS uniqueidentifier), $2, $3, $5, SYSUTCDATETIME(), SYSUTCDATETIME())
      OUTPUT $action INTO @o (act);
     SELECT act FROM @o;`, [c.issueTypeId, issue.severity, `issue:${c.issueTypeId}`, Math.round(OFFLINE_AFTER_MS / 1000), issue.name, ...scopeArgs, ...own]);
  const r = !run.close ? [] : await closeAutomatically(db, c.closer,
    `UPDATE a SET state = 'resolved', resolved_at = SYSUTCDATETIME(), resolution = $2 ${CLOSED_OUTPUT}
       FROM alerts a JOIN cabinets k ON a.cabinet_id = k.id JOIN sites s ON s.id = k.site_id JOIN clients cl ON cl.id = s.client_id
      WHERE a.issue_type_id = CAST($1 AS uniqueidentifier) AND a.state <> 'resolved' AND ${at(3)}
        AND (k.status <> 'active' OR NOT (${c.sql(3 + scopeArgs.length)}))`, [c.issueTypeId, c.fixed, ...scopeArgs, ...own]);
  return { opened: o.rows.filter(x => x.act === "INSERT").length, resolved: r.length };
}

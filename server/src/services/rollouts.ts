// Staged rollouts (docs/spec/07-upgrade-channel.md "Staged rollout"): an Admin starts one, with step-up, for one
// ready release, which is one version of one Windows architecture (docs/spec/01-architecture.md "The second Windows architecture (32-bit)"). Batch 1 is
// the canaries the person names, all of which must succeed; batch 2 the in-office cabinets, batch 3 about 5 percent
// of the rest, batch 4 everyone else. The server offers the version in its heartbeat answer to cabinets in the
// batches reached so far; each agent reports how its upgrade ended. A batch must reach the success rate before the next starts, and failures above the
// limit pause the rollout on their own. Offers are data: the agent installs only a release that passes its own checks
// against keys the server never holds.
//
// Only cabinets that can run the release are targets: an x86 package is never offered to an x64 cabinet, which Windows
// could not run, and the ones left out are counted in the audit next to the cabinets that are too old for it.
import { randomInt, randomUUID } from "node:crypto";
import { consumeStepUpToken } from "../auth/stepup.js";
import type { UpgradeStatus } from "../contracts.js";
import { audit, auditMany, isUniqueViolation, lock, transaction, tryLock, type Pool, type Queryable } from "../db/db.js";
import { catalog } from "../contracts.js";
import { queueBulkCommand } from "./commands.js";
import { assertUnderWriteLimit, fleetPause, pauseOnWriteLimit } from "./writes.js";
import { OFFLINE_AFTER_MS } from "./cabinets.js";
import { shortfalls } from "./capabilities.js";
import { holds, requireAbility, roleOf, type ClientScope } from "./grants.js";
import { Refused } from "./errors.js";
import type { Architecture } from "./package-architecture.js";
import { compareVersions, isVersion } from "./releases.js";

export const BATCH_NAMES = ["", "One cabinet", "In-office cabinets", "About 5% of the field", "Everyone else"] as const;
/** An offered cabinet that has not reported within this long is counted as failed. */
export const OUTCOME_TIMEOUT_MINUTES = 30;
/** Cabinets still offline this long after their batch started are skipped, so they cannot hold the rollout. */
export const OFFLINE_SKIP_HOURS = 24;

export type Authority = string | null | { approvalId: string };
const viaCli = (a: Authority) => (a === null ? { via: "cli" } : typeof a === "object" ? { via: "approval", approvalId: a.approvalId } : {});

/** Which cabinets a rollout is for (plan item 2.11, D161); the whole fleet when none is given. */
export type RolloutTarget = { kind: "fleet" } | { kind: "client" | "site"; id: string } | { kind: "cabinets"; cabinetIds: string[] };
/** One batch after the canary: a number of cabinets, or a share of those left after the canary. */
export type BatchSpec = { cabinets: number } | { percent: number };
/** What a rollout was planned as: kept with it for the console and the audit (migration 0042). */
export interface RolloutPlan { target: RolloutTarget; batches: { batch: number; label: string; cabinets: number }[]; notApplicable?: number }
export const MAX_BATCHES = 10;
export const MAX_CANARIES = 20;

export interface RolloutRequest {
  version: string; architecture: Architecture; pilotCabinetIds: string[]; successRatePercent: number; failureLimitPercent: number;
  target?: RolloutTarget | undefined; batches?: BatchSpec[] | undefined;
}

/** A batch's name: from the rollout's plan, or the four fixed batches of a rollout from before it had one. */
export const batchLabel = (plan: RolloutPlan | null | undefined, batch: number): string =>
  plan?.batches.find(b => b.batch === batch)?.label ?? BATCH_NAMES[batch] ?? `Batch ${batch}`;

/**
 * The batches after the canary as asked: in-office cabinets first, then the field in an order nobody can predict; each spec takes
 * its number or its share of all of them, and whatever is left is one more batch.
 */
export function plannedBatches<T extends { in_office: boolean }>(rest: readonly T[], specs: readonly BatchSpec[], order: (list: T[]) => T[] = list => list): [number, T[], string][] {
  const ordered = order([...rest.filter(k => k.in_office), ...shuffle(rest.filter(k => !k.in_office))]);
  const out: [number, T[], string][] = [];
  let at = 0;
  for (const s of specs) {
    const n = "cabinets" in s ? s.cabinets : Math.max(1, Math.ceil(rest.length * s.percent / 100));
    const members = ordered.slice(at, at + n);
    if (members.length === 0) break;
    const count = members.length;
    const label = "percent" in s && count === n ? `${s.percent}% of the rest` : `${count} cabinet${count === 1 ? "" : "s"}`;
    out.push([out.length + 2, members, label]);
    at += count;
  }
  if (at < ordered.length) out.push([out.length + 2, ordered.slice(at), "Everyone else"]);
  return out;
}

/** Fisher-Yates with a cryptographic source, so nobody can predict or steer which cabinets land in batch 3. */
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) { const j = randomInt(i + 1); [items[i], items[j]] = [items[j]!, items[i]!]; }
  return items;
}

interface Candidate {
  id: string; name: string; agent_version: string | null; in_office: boolean; architecture: string; site_id: string; client_id: string;
  role: string; sync_cabinet_id: string | null;
}

/**
 * The active cabinets a rollout's target holds (D161), before any kind's own filters: a client or site that does not exist, a chosen
 * cabinet that is not active, and a canary outside the target are refused here, for both kinds of rollout.
 */
async function targetCabinets(c: Queryable, target: RolloutTarget, pilotCabinetIds: readonly string[]) {
  if (!Array.isArray(pilotCabinetIds) || pilotCabinetIds.length === 0 || pilotCabinetIds.length > MAX_CANARIES)
    throw new Refused("invalid_request", 400, `name between 1 and ${MAX_CANARIES} canary cabinets`);
  const canaryIds = new Set(pilotCabinetIds.map(x => x.toLowerCase()));
  if (canaryIds.size !== pilotCabinetIds.length) throw new Refused("duplicate_row", 400, "the same cabinet is named twice as a canary");
  if ((target.kind === "client" || target.kind === "site")
      && !(await c.query(`SELECT 1 FROM ${target.kind === "client" ? "clients" : "sites"} WHERE id = $1`, [target.id])).rows[0])
    throw new Refused("not_found", 404, `no such ${target.kind}`);
  // No row locks: holding them would stall every heartbeat while the rollout is written.
  const all = (await c.query<Candidate>(
    `SELECT k.id, k.name, k.agent_version, k.in_office, COALESCE(k.architecture, 'windows-x64') AS architecture, k.site_id, s.client_id, k.role, k.sync_cabinet_id
       FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.status = 'active' AND k.demo_scenario IS NULL`)).rows;
  const chosen = target.kind === "cabinets" ? new Set(target.cabinetIds.map(x => x.toLowerCase())) : null;
  if (chosen) {
    const known = new Set(all.map(k => k.id.toLowerCase()));
    const unknown = [...chosen].filter(x => !known.has(x));
    if (unknown.length) throw new Refused("target_not_found", 404, `${unknown.length} of the chosen cabinets ${unknown.length === 1 ? "is" : "are"} not an active cabinet`);
  }
  const inTarget = (k: Candidate) => target.kind === "fleet" ? true : target.kind === "client" ? k.client_id.toLowerCase() === target.id.toLowerCase()
    : target.kind === "site" ? k.site_id.toLowerCase() === target.id.toLowerCase() : chosen!.has(k.id.toLowerCase());
  const isPilot = (k: Candidate) => canaryIds.has(k.id.toLowerCase());
  const cabinets = all.filter(inTarget);
  const outside = all.find(k => isPilot(k) && !inTarget(k));
  if (outside) throw new Refused("pilot_outside_target", 409, `every canary must be one of the cabinets the rollout is for, and ${outside.name} is not`);
  const names = new Map(all.map(k => [k.id.toLowerCase(), k.name]));
  const nameOf = (id: string) => names.get(id) ?? null;
  return { cabinets, isPilot, canaryIds, nameOf };
}

const canaryNamed = (name: string | null) => (name ? `canary ${name}` : "every canary");

const missingCanary = (canaryIds: ReadonlySet<string>, eligible: readonly Candidate[]) =>
  [...canaryIds].find(id => !eligible.some(k => k.id.toLowerCase() === id)) ?? null;

function syncOf(k: Candidate, byId: ReadonlyMap<string, Candidate>): Candidate | null {
  if (k.role !== "satellite" || !k.sync_cabinet_id) return null;
  const sync = byId.get(k.sync_cabinet_id.toLowerCase());
  return sync && sync.role === "sync" ? sync : null;
}

function syncFirst(list: Candidate[], byId: ReadonlyMap<string, Candidate>): Candidate[] {
  const inList = new Set(list.map(k => k.id.toLowerCase()));
  const placed = new Set<string>();
  const out: Candidate[] = [];
  const place = (k: Candidate) => { if (!placed.has(k.id.toLowerCase())) { placed.add(k.id.toLowerCase()); out.push(k); } };
  for (const k of list) { const sync = syncOf(k, byId); if (sync && inList.has(sync.id.toLowerCase())) place(sync); place(k); }
  return out;
}

/** Batch 1 is the canaries. Later batches use the requested sizes (D161) or the default grouping, sync cabinets never after their satellites (D172). */
function batchPlan(pilots: Candidate[], cabinets: Candidate[], target: RolloutTarget, specs: readonly BatchSpec[] | undefined) {
  const byId = new Map(cabinets.map(k => [k.id.toLowerCase(), k]));
  const canary = new Set(pilots.map(k => k.id.toLowerCase()));
  const blocked = pilots.find(k => { const sync = syncOf(k, byId); return sync && !canary.has(sync.id.toLowerCase()); });
  if (blocked) throw new Refused("canary_behind_sync", 409,
    `canary ${blocked.name} is a satellite whose sync cabinet ${syncOf(blocked, byId)!.name} is in the rollout but not a canary; satellites go only after their sync cabinet, so name it as a canary too`);
  const rest = cabinets.filter(k => !canary.has(k.id.toLowerCase()));
  const order = (list: Candidate[]) => syncFirst(list, byId);
  const planned: [number, Candidate[], string][] = [[1, pilots, pilots.length === 1 ? BATCH_NAMES[1] : `${pilots.length} canaries`]];
  if (specs && specs.length > 0) {
    if (specs.length > MAX_BATCHES - 2) throw new Refused("invalid_request", 400, `at most ${MAX_BATCHES - 2} batches after the canaries`);
    planned.push(...plannedBatches(rest, specs, order));
  } else {
    const office = rest.filter(k => k.in_office).length;
    const ordered = order([...rest.filter(k => k.in_office), ...shuffle(rest.filter(k => !k.in_office))]);
    const field = rest.length - office;
    const slice = field === 0 ? 0 : Math.max(1, Math.ceil(field * 0.05));
    planned.push([2, ordered.slice(0, office), BATCH_NAMES[2]], [3, ordered.slice(office, office + slice), BATCH_NAMES[3]], [4, ordered.slice(office + slice), BATCH_NAMES[4]]);
  }
  const populated = planned.filter(([, members]) => members.length > 0);
  const plan: RolloutPlan = { target, batches: populated.map(([batch, members, label]) => ({ batch, label, cabinets: members.length })) };
  return { batches: populated, plan };
}

export async function startRollout(pool: Pool, adminId: string, req: RolloutRequest, stepUpToken: Authority): Promise<string> {
  return transaction(pool, async c => {
    if (typeof stepUpToken === "string") await consumeStepUpToken(c, stepUpToken, adminId, "rollout.start", "fleet");
    const release = (await c.query<{ state: string; minimum_version: string }>("SELECT state, minimum_version FROM agent_releases WHERE version = $1 AND architecture = $2", [req.version, req.architecture])).rows[0];
    if (!release) throw new Refused("not_found", 404, `no ${req.architecture} release ${req.version}`);
    if (release.state !== "ready") throw new Refused("release_not_ready", 409, "this release has no verified package yet");
    if ((await c.query("SELECT 1 FROM rollouts WHERE kind = 'agent' AND state IN ('running', 'paused')")).rows[0])
      throw new Refused("rollout_active", 409, "another agent rollout is running or paused; finish or stop it first");

    // Every active cabinet in the target whose agent is older than the release (or has not reported a version yet), except those older
    // than the release's minimum version: they would refuse it, and those refusals would pause the rollout for nothing.
    // Neither are cabinets built for the other architecture, which cannot run this package at all; a cabinet whose agent
    // never reported an architecture is treated as windows-x64, which is what it is (see releases.ts cabinetArchitecture).
    const target: RolloutTarget = req.target ?? { kind: "fleet" };
    await requireRolloutAbility(c, adminId, target);
    const { cabinets: scopedCabinets, isPilot, canaryIds, nameOf } = await targetCabinets(c, target, req.pilotCabinetIds);
    const older = scopedCabinets
      .filter(k => k.agent_version === null || !isVersion(k.agent_version) || compareVersions(k.agent_version, req.version) < 0);
    const belowMinimum = (k: { agent_version: string | null }): boolean =>
      k.agent_version !== null && isVersion(k.agent_version) && isVersion(release.minimum_version) && compareVersions(k.agent_version, release.minimum_version) < 0;
    const sameArchitecture = older.filter(k => k.architecture === req.architecture);
    const wrongArchitecture = older.length - sameArchitecture.length;
    const cabinets = sameArchitecture.filter(k => !belowMinimum(k));
    const missing = missingCanary(canaryIds, cabinets);
    if (missing) {
      const rejected = older.find(k => k.id.toLowerCase() === missing);
      throw new Refused("pilot_not_eligible", 409, rejected && rejected.architecture !== req.architecture
        ? `canary ${rejected.name}'s agent is built for ${rejected.architecture}, not ${req.architecture}`
        : rejected
          ? `canary ${rejected.name} runs an agent older than this release's minimum version (${release.minimum_version})`
          : `${canaryNamed(nameOf(missing))} must be an active cabinet running an older agent`);
    }
    const pilots = cabinets.filter(isPilot);
    const { batches, plan } = batchPlan(pilots, cabinets, target, req.batches);

    const id = randomUUID();
    await c.query(`INSERT INTO rollouts (id, version, architecture, state, current_batch, success_rate_percent, failure_limit_percent, started_by, [plan])
                   VALUES ($1, $2, $3, 'running', 1, $4, $5, $6, $7)`, [id, req.version, req.architecture, req.successRatePercent, req.failureLimitPercent, adminId, JSON.stringify(plan)]);
    const targets = batches.flatMap(([batch, members]) => members.map(k => ({ batch, id: k.id, from: k.agent_version })));
    await c.query(`INSERT INTO rollout_targets (rollout_id, cabinet_id, batch, state, from_version)
                   SELECT $1, t.cabinet_id, t.batch, 'pending', t.from_version
                     FROM OPENJSON($2) WITH (cabinet_id uniqueidentifier '$.id', batch int '$.batch', from_version nvarchar(max) '$.from') AS t`,
      [id, targets.map(t => ({ id: t.id, batch: t.batch, from: t.from }))]);
    // Audited on its own (docs/spec/07-upgrade-channel.md step 4).
    await audit(c, { actorKind: "user", actorId: adminId, action: "rollout.start", targetKind: "rollout", targetId: id, outcome: "succeeded",
      details: { rolloutId: id, version: req.version, architecture: req.architecture, pilotCabinetIds: pilots.map(k => k.id.toLowerCase()), successRatePercent: req.successRatePercent, failureLimitPercent: req.failureLimitPercent,
        target, batches: plan.batches, belowMinimumVersion: sameArchitecture.length - cabinets.length, wrongArchitecture, ...viaCli(stepUpToken) } });
    return id;
  });
}

/** pause (running → paused), resume (paused → running) and stop (running or paused → stopped). Each with step-up. */
export async function targetRoster(db: Queryable, target: RolloutTarget): Promise<{ id: string; role: string }[]> {
  const scope = target.kind === "fleet" ? "1 = 1"
    : target.kind === "client" ? "s.client_id = $1"
    : target.kind === "site" ? "k.site_id = $1"
    : "k.id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))";
  const param = target.kind === "fleet" ? null : target.kind === "cabinets" ? target.cabinetIds : target.id;
  return (await db.query<{ id: string; role: string }>(
    `SELECT LOWER(CONVERT(nvarchar(36), k.id)) AS id, k.role FROM cabinets k JOIN sites s ON s.id = k.site_id
      WHERE k.status = 'active' AND k.demo_scenario IS NULL AND ${scope} ORDER BY k.id`, [param])).rows;
}

export async function targetClients(db: Queryable, target: RolloutTarget): Promise<ClientScope> {
  if (target.kind === "fleet") return "all";
  if (target.kind === "client") return [target.id.toLowerCase()];
  const rows = target.kind === "cabinets"
    ? (await db.query<{ id: string }>(`SELECT DISTINCT LOWER(CONVERT(nvarchar(36), s.client_id)) AS id FROM cabinets k JOIN sites s ON s.id = k.site_id
                                        WHERE k.id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))`, [target.cabinetIds])).rows
    : (await db.query<{ id: string }>("SELECT LOWER(CONVERT(nvarchar(36), client_id)) AS id FROM sites WHERE id = $1", [target.id])).rows;
  return rows.map(r => r.id);
}

async function requireRolloutAbility(c: Queryable, userId: string, target: RolloutTarget): Promise<void> {
  const role = await roleOf(c, userId);
  if (!role) throw new Refused("forbidden", 403, "unknown or disabled user");
  await requireAbility(c, { userId, role }, "runRollouts", await targetClients(c, target));
}

async function storedTarget(c: Queryable, rolloutId: string): Promise<RolloutTarget | null> {
  const r = (await c.query<{ plan: RolloutPlan | null }>("SELECT [plan] FROM rollouts WHERE id = $1", [rolloutId])).rows[0];
  return r ? r.plan?.target ?? { kind: "fleet" } : null;
}

async function pauseIfStarterCannot(c: Queryable, rolloutId: string): Promise<boolean> {
  const r = (await c.query<{ started_by: string; plan: RolloutPlan | null }>("SELECT started_by, [plan] FROM rollouts WHERE id = $1", [rolloutId])).rows[0];
  if (!r) return true;
  const role = await roleOf(c, r.started_by);
  if (role && await holds(c, { userId: r.started_by, role }, "runRollouts", await targetClients(c, r.plan?.target ?? { kind: "fleet" }))) return false;
  const reason = "Paused automatically: the person who started it can no longer run rollouts for its target.";
  await c.query("UPDATE rollouts SET state = 'paused', paused_reason = $2 WHERE id = $1 AND state = 'running'", [rolloutId, reason]);
  await audit(c, { actorKind: "system", actorId: "rollout", action: "rollout.auto_pause", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
    details: { rolloutId, reason } });
  return true;
}

export async function changeRollout(pool: Pool, adminId: string, rolloutId: string, action: "pause" | "resume" | "stop", stepUpToken: Authority): Promise<void> {
  await transaction(pool, async c => {
    if (typeof stepUpToken === "string") await consumeStepUpToken(c, stepUpToken, adminId, `rollout.${action}`, rolloutId);
    const target = await storedTarget(c, rolloutId);
    if (!target) throw new Refused("not_found", 404, "no such rollout");
    await requireRolloutAbility(c, adminId, target);
    const from = action === "resume" ? ["paused"] : action === "pause" ? ["running"] : ["running", "paused"];
    const to = action === "resume" ? "running" : action === "pause" ? "paused" : "stopped";
    const r = await c.query(`UPDATE rollouts SET state = $3, changed_by = $2, paused_reason = CASE WHEN $3 = 'paused' THEN 'Paused by an Admin.' ELSE NULL END,
                               finished_at = CASE WHEN $3 = 'stopped' THEN SYSUTCDATETIME() ELSE finished_at END,
                               batch_started_at = CASE WHEN $3 = 'running' THEN SYSUTCDATETIME() ELSE batch_started_at END
                              WHERE id = $1 AND state IN (SELECT value FROM OPENJSON($4))`, [rolloutId, adminId, to, from]);
    if (r.rowCount !== 1) throw new Refused("not_allowed", 409, `the rollout cannot be ${action === "stop" ? "stopped" : action + "d"} in its current state`);
    await audit(c, { actorKind: "user", actorId: adminId, action: `rollout.${action}`, targetKind: "rollout", targetId: rolloutId, outcome: "succeeded", details: { rolloutId, ...viaCli(stepUpToken) } });
    if (action === "resume") {
      await c.query(`UPDATE t SET state = 'pending', outcome = NULL, message = NULL
                       FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id
                      WHERE r.id = $1 AND r.kind = 'package' AND r.current_batch = 1
                        AND t.batch = 1 AND t.state = 'skipped' AND t.outcome = 'refused'`, [rolloutId]);
      await c.query(`UPDATE r SET accepted_failures = (SELECT COUNT(*) FROM rollout_targets t WHERE t.rollout_id = r.id AND t.batch = r.current_batch
                                                         AND (t.state = 'failed' OR (r.current_batch = 1 AND t.state = 'skipped')))
                      FROM rollouts r WHERE r.id = $1`, [rolloutId]);
      await evaluate(c, rolloutId);
    }
  });
}

let running: { at: number; value: Promise<boolean> } | null = null;
/**
 * Whether any rollout is running, looked up at most every 5 seconds per server process. A failed lookup answers false (no offer this
 * time: the next heartbeat asks again) and is not remembered, so a struggling database is not handed a rollout transaction per heartbeat.
 */
export function anyRolloutRunning(pool: Queryable): Promise<boolean> {
  if (!running || Date.now() - running.at > 5_000) {
    const value = pool.query("SELECT TOP (1) 1 FROM rollouts WHERE kind = 'agent' AND state = 'running'", [], { timeoutMs: 3_000 }).then(r => r.rows.length > 0, () => {
      if (running?.value === value) running = null;
      return false;
    });
    running = { at: Date.now(), value };
  }
  return running.value;
}

const groupOf = (k: string) => `COALESCE(CASE WHEN ${k}.role = 'satellite' THEN ${k}.sync_cabinet_id END, ${k}.id)`;

const MAY_SEND = `NOT EXISTS (SELECT 1 FROM rollout_targets st JOIN cabinets ks ON ks.id = st.cabinet_id
                    WHERE st.rollout_id = t.rollout_id AND k.role = 'satellite' AND ks.id = k.sync_cabinet_id AND ks.role = 'sync'
                      AND NOT (st.state = 'succeeded' AND ks.last_heartbeat_at >= DATEADD(second, -${OFFLINE_AFTER_MS / 1000}, SYSUTCDATETIME())))
              AND NOT EXISTS (SELECT 1 FROM rollout_targets ot JOIN rollouts orr ON orr.id = ot.rollout_id JOIN cabinets ko ON ko.id = ot.cabinet_id
                    WHERE orr.id <> t.rollout_id AND ot.state = 'offered' AND ${groupOf("ko")} = ${groupOf("k")}
                      AND (orr.state IN ('running', 'paused')
                        OR EXISTS (SELECT 1 FROM commands cm WHERE cm.id = ot.command_id
                                     AND ((cm.status = 'queued' AND cm.expires_at > SYSUTCDATETIME())
                                       OR (cm.status = 'delivered' AND cm.expires_at > DATEADD(minute, -${OUTCOME_TIMEOUT_MINUTES}, SYSUTCDATETIME()))))
                        OR (orr.kind = 'agent' AND COALESCE(ot.download_wait_until, ot.offered_at) > DATEADD(minute, -${OUTCOME_TIMEOUT_MINUTES}, SYSUTCDATETIME()))))`;

async function claimGroup(db: Queryable, rolloutId: string, cabinetId: string, wait: boolean): Promise<boolean> {
  const group = (await db.query<{ g: string }>(`SELECT LOWER(CONVERT(nvarchar(36), ${groupOf("k")})) AS g FROM cabinets k WHERE k.id = $1`, [cabinetId])).rows[0]?.g;
  if (!group) return false;
  if (wait) await lock(db, `rollout-group:${group}`);
  else if (!(await tryLock(db, `rollout-group:${group}`))) return false;
  return !!(await db.query(`SELECT 1 FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id WHERE t.rollout_id = $1 AND t.cabinet_id = $2 AND ${MAY_SEND}`,
    [rolloutId, cabinetId])).rows[0];
}

/**
 * The heartbeat's part: a cabinet already running the version has succeeded; one in a batch the running rollout has
 * reached, and still older, is offered the version. Returns the version to offer, or null.
 */
export async function offerFor(pool: Pool, cabinetId: string, reportedVersion: string): Promise<string | null> {
  return transaction(pool, async db => {
    const t = (await db.query<{ rollout_id: string; version: string; state: string }>(
      `SELECT t.rollout_id, r.version, t.state FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id
        WHERE t.cabinet_id = $1 AND r.kind = 'agent' AND r.state = 'running' AND t.batch <= r.current_batch AND t.state IN ('pending', 'offered', 'skipped')`, [cabinetId])).rows[0];
    if (!t) return null;
    if (isVersion(reportedVersion) && compareVersions(reportedVersion, t.version) >= 0) {
      await finish(db, t.rollout_id, cabinetId, { outcome: "succeeded", message: `Running ${reportedVersion}.` });
      return null;
    }
    if (t.state !== "offered" && !(await claimGroup(db, t.rollout_id, cabinetId, false))) return null;
    await db.query(`UPDATE rollout_targets SET state = 'offered', offered_at = COALESCE(offered_at, SYSUTCDATETIME()) WHERE rollout_id = $1 AND cabinet_id = $2 AND state IN ('pending', 'skipped')`,
      [t.rollout_id, cabinetId]);
    return t.version;
  });
}

interface Finish { outcome: "succeeded" | "refused" | "rolled_back" | "failed" | "timed_out"; check?: string | null; message: string }

/** Records how a cabinet's upgrade ended (once), then re-evaluates its rollout. */
async function finish(db: Queryable, rolloutId: string, cabinetId: string, f: Finish): Promise<boolean> {
  // The rollout row first, then the target, in every path, so concurrent heartbeats and reports never deadlock.
  await db.query("SELECT 1 FROM rollouts WITH (UPDLOCK, ROWLOCK) WHERE id = $1", [rolloutId]);
  const r = await db.query(`UPDATE rollout_targets SET state = $3, outcome = $4, check_name = $5, message = $6, finished_at = SYSUTCDATETIME()
                             WHERE rollout_id = $1 AND cabinet_id = $2 AND state IN ('pending', 'offered', 'skipped')`,
    [rolloutId, cabinetId, f.outcome === "succeeded" ? "succeeded" : "failed", f.outcome, f.check ?? null, f.message.slice(0, 1024)]);
  if (r.rowCount !== 1) return false;
  const kind = (await db.query<{ kind: string }>("SELECT kind FROM rollouts WHERE id = $1", [rolloutId])).rows[0]?.kind;
  await audit(db, { actorKind: "agent", actorId: cabinetId, action: kind === "package" ? "package.outcome" : "upgrade.outcome", targetKind: "cabinet", targetId: cabinetId, outcome: f.outcome === "succeeded" ? "succeeded" : "failed",
    details: { rolloutId, outcome: f.outcome, check: f.check ?? null, message: f.message.slice(0, 256) } });
  await evaluate(db, rolloutId);
  return true;
}

/** POST /agent/v1/upgrade-status: the agent's report. Returns false when no rollout offered this cabinet that version. */
export async function recordUpgradeStatus(pool: Pool, cabinetId: string, s: UpgradeStatus): Promise<boolean> {
  return transaction(pool, async c => {
    const t = (await c.query<{ rollout_id: string; state: string }>(
      `SELECT TOP (1) t.rollout_id, t.state FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id
        WHERE t.cabinet_id = $1 AND r.kind = 'agent' AND r.version = $2 ORDER BY r.started_at DESC`, [cabinetId, s.version])).rows[0];
    if (!t) return false;
    await finish(c, t.rollout_id, cabinetId, { outcome: s.outcome, check: s.check ?? null, message: s.message });
    return true;
  });
}

/**
 * Applies the rollout's rules to its current batch: failures above the limit pause it (automatically, audited);
 * otherwise, once the batch's success rate is reached, the next non-empty batch starts, or the rollout completes.
 * Offline cabinets do not count against the rate; after OFFLINE_SKIP_HOURS they are skipped (and still offered the
 * version if they come back while the rollout runs).
 */
export async function evaluate(db: Queryable, rolloutId: string): Promise<void> {
  const r = (await db.query<{ state: string; current_batch: number; success_rate_percent: number; failure_limit_percent: number; batch_started_at: Date; accepted_failures: number; plan: RolloutPlan | null }>(
    "SELECT state, current_batch, success_rate_percent, failure_limit_percent, batch_started_at, accepted_failures, [plan] FROM rollouts WITH (UPDLOCK, ROWLOCK) WHERE id = $1", [rolloutId])).rows[0];
  if (!r || r.state !== "running") return;
  if (await pauseIfStarterCannot(db, rolloutId)) return;
  const batch = r.current_batch;
  await db.query(`UPDATE t SET state = 'skipped', message = 'Not sent: its sync cabinet did not take this rollout, and a satellite goes only after its sync cabinet.'
                   FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id JOIN cabinets ks ON ks.id = k.sync_cabinet_id
                   JOIN rollout_targets st ON st.rollout_id = t.rollout_id AND st.cabinet_id = ks.id
                  WHERE t.rollout_id = $1 AND t.batch <= $2 AND t.state = 'pending' AND k.role = 'satellite' AND ks.role = 'sync' AND st.state IN ('failed', 'skipped')`,
    [rolloutId, batch]);
  if (batch > 1 && Date.now() - r.batch_started_at.getTime() > OFFLINE_SKIP_HOURS * 3_600_000)
    await db.query(`UPDATE t SET state = 'skipped', outcome = 'offline', message = 'Offline for the whole batch.'
                     FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id WHERE t.rollout_id = $1 AND t.batch = $2 AND t.state = 'pending'
                      AND (k.last_heartbeat_at IS NULL OR k.last_heartbeat_at < DATEADD(second, -$3, SYSUTCDATETIME()))`, [rolloutId, batch, OFFLINE_AFTER_MS / 1000]);
  const n = (await db.query<{ total: string; succeeded: string; failed: string; offered: string; waiting_offline: string; skipped: string }>(
    `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN t.state = 'succeeded' THEN 1 ELSE 0 END), 0) AS succeeded, COALESCE(SUM(CASE WHEN t.state = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
            COALESCE(SUM(CASE WHEN t.state = 'offered' THEN 1 ELSE 0 END), 0) AS offered, COALESCE(SUM(CASE WHEN t.state = 'skipped' THEN 1 ELSE 0 END), 0) AS skipped,
            COALESCE(SUM(CASE WHEN t.state = 'pending' AND (k.last_heartbeat_at IS NULL OR k.last_heartbeat_at < DATEADD(second, -$3, SYSUTCDATETIME())) THEN 1 ELSE 0 END), 0) AS waiting_offline
       FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id WHERE t.rollout_id = $1 AND t.batch = $2`, [rolloutId, batch, OFFLINE_AFTER_MS / 1000])).rows[0]!;
  const total = Number(n.total), succeeded = Number(n.succeeded), failed = Number(n.failed), offered = Number(n.offered);
  const counted = total - Number(n.waiting_offline) - Number(n.skipped);

  if (batch === 1) {
    const unsettled = Number(n.skipped) + failed - r.accepted_failures;
    if (unsettled > 0) {
      const bad = (await db.query<{ name: string; state: string; message: string | null }>(
        `SELECT TOP (1) k.name, t.state, t.message FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id
          WHERE t.rollout_id = $1 AND t.batch = 1 AND t.state IN ('failed', 'skipped') ORDER BY t.finished_at DESC, k.name`, [rolloutId])).rows[0];
      const reason = `Paused automatically: canary ${bad?.name ?? "cabinet"} ${bad?.state === "failed" ? "failed" : "was skipped"}${bad?.message ? `: ${bad.message}` : "."} Every canary must succeed before batch 2.`;
      await db.query("UPDATE rollouts SET state = 'paused', paused_reason = $2 WHERE id = $1", [rolloutId, reason.slice(0, 1000)]);
      await audit(db, { actorKind: "system", actorId: "rollout", action: "rollout.auto_pause", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
        details: { rolloutId, batch, failed, skipped: Number(n.skipped), total, canary: bad?.name ?? null } });
      return;
    }
    if (succeeded + r.accepted_failures < total) return;
  }
  const newFailures = failed - r.accepted_failures;
  if (batch > 1 && newFailures > 0 && newFailures * 100 > r.failure_limit_percent * total) {
    const reason = `Paused automatically: ${failed} of ${total} cabinet${total === 1 ? "" : "s"} in batch ${batch} (${batchLabel(r.plan, batch)}) failed, above the ${r.failure_limit_percent}% limit.`;
    await db.query("UPDATE rollouts SET state = 'paused', paused_reason = $2 WHERE id = $1", [rolloutId, reason]);
    await audit(db, { actorKind: "system", actorId: "rollout", action: "rollout.auto_pause", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
      details: { rolloutId, batch, failed, total, failureLimitPercent: r.failure_limit_percent } });
    return;
  }
  // A batch whose every cabinet was skipped (offline for the whole batch) has no rate to reach: none of it can be counted. It moves on
  // rather than holding the rollout open for good, which would also refuse every later rollout (D82). While any cabinet is still
  // waiting out its day offline, the batch waits as before.
  const allSkipped = counted <= 0 && Number(n.waiting_offline) === 0 && Number(n.skipped) > 0;
  if (batch > 1 && !allSkipped && (counted <= 0 || succeeded * 100 < r.success_rate_percent * counted)) {
    const outstanding = total - succeeded - failed - Number(n.skipped);
    if (outstanding > 0) return;
    if (newFailures > 0) {
      const reason = `Paused automatically: batch ${batch} (${batchLabel(r.plan, batch)}) ended with ${succeeded} of ${counted} cabinet${counted === 1 ? "" : "s"} succeeded, below the ${r.success_rate_percent}% rate.`;
      await db.query("UPDATE rollouts SET state = 'paused', paused_reason = $2 WHERE id = $1", [rolloutId, reason]);
      await audit(db, { actorKind: "system", actorId: "rollout", action: "rollout.auto_pause", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
        details: { rolloutId, batch, succeeded, counted, successRatePercent: r.success_rate_percent } });
      return;
    }
  }

  const next = (await db.query<{ batch: number }>("SELECT MIN(batch) AS batch FROM rollout_targets WHERE rollout_id = $1 AND batch > $2", [rolloutId, batch])).rows[0]?.batch;
  if (next) {
    await db.query("UPDATE rollouts SET current_batch = $2, batch_started_at = SYSUTCDATETIME(), accepted_failures = 0 WHERE id = $1", [rolloutId, next]);
    await audit(db, { actorKind: "system", actorId: "rollout", action: "rollout.batch", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
      details: { rolloutId, finishedBatch: batch, succeeded, counted, nextBatch: next } });
    await issuePackageCommands(db, rolloutId);
    await evaluate(db, rolloutId); // an empty or already-upgraded batch moves on at once
  } else if (offered === 0 && !(await offeredEarlier(db, rolloutId, batch)) && !(await waitingForSlot(db, rolloutId))) {
    // The rollout ends here, so nothing is left waiting (D80): every target still pending, in any batch the rollout reached, is closed
    // as skipped, saying whether the cabinet was offline. An offer still open in an earlier batch is waited for first: it gets its
    // outcome, or times out after OUTCOME_TIMEOUT_MINUTES (checkRollouts), before the rollout completes. So is a cabinet sent back to
    // wait for a download slot: it gets its second try once its wait is over.
    const closed = (await db.query<{ outcome: string | null }>(
      `UPDATE t SET state = 'skipped',
               outcome = CASE WHEN k.last_heartbeat_at IS NULL OR k.last_heartbeat_at < DATEADD(second, -$2, SYSUTCDATETIME()) THEN 'offline' ELSE NULL END,
               message = CASE WHEN k.last_heartbeat_at IS NULL OR k.last_heartbeat_at < DATEADD(second, -$2, SYSUTCDATETIME())
                              THEN 'Offline when the rollout completed: not upgraded.' ELSE 'The rollout completed before this cabinet took the version.' END,
               finished_at = SYSUTCDATETIME()
         OUTPUT inserted.outcome
         FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id WHERE t.rollout_id = $1 AND t.state = 'pending'`, [rolloutId, OFFLINE_AFTER_MS / 1000])).rows;
    await db.query("UPDATE rollouts SET state = 'completed', finished_at = SYSUTCDATETIME() WHERE id = $1", [rolloutId]);
    await audit(db, { actorKind: "system", actorId: "rollout", action: "rollout.complete", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
      details: { rolloutId, lastBatch: batch, succeeded, counted, closedOffline: closed.filter(c => c.outcome === "offline").length, closedNotReached: closed.filter(c => c.outcome === null).length } });
  }
}

/**
 * Whether a cabinet sent back to wait for a download slot has yet to be sent its install again: still waiting, or done waiting and
 * online, so the next send reaches it. One that went offline does not hold the rollout open; completion closes it as offline.
 */
const waitingForSlot = async (db: Queryable, rolloutId: string) =>
  !!(await db.query(`SELECT TOP (1) 1 FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id
                      WHERE t.rollout_id = $1 AND t.state = 'pending' AND t.download_wait_until IS NOT NULL
                        AND (t.download_wait_until > SYSUTCDATETIME() OR k.last_heartbeat_at >= DATEADD(second, -$2, SYSUTCDATETIME()))`,
    [rolloutId, OFFLINE_AFTER_MS / 1000])).rows[0];

/** Whether an offer made in an earlier batch than `batch` still has no outcome. */
const offeredEarlier = async (db: Queryable, rolloutId: string, batch: number) =>
  !!(await db.query("SELECT TOP (1) 1 FROM rollout_targets WHERE rollout_id = $1 AND batch < $2 AND state = 'offered'", [rolloutId, batch])).rows[0];

/**
 * Every minute: offers with no outcome after OUTCOME_TIMEOUT_MINUTES (counted from the offer, or from the time a cabinet refused a
 * download slot was told to come back) count as failed, and running rollouts are re-evaluated.
 */
export async function checkRollouts(pool: Pool): Promise<void> {
  await transaction(pool, async c => {
    const stale = (await c.query<{ rollout_id: string; cabinet_id: string }>(
      `SELECT t.rollout_id, t.cabinet_id FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id
        WHERE r.kind = 'agent' AND r.state IN ('running', 'paused') AND t.state = 'offered'
          AND COALESCE(t.download_wait_until, t.offered_at) < DATEADD(minute, -$1, SYSUTCDATETIME())`, [OUTCOME_TIMEOUT_MINUTES])).rows;
    for (const s of stale)
      await finish(c, s.rollout_id, s.cabinet_id, { outcome: "timed_out", check: null,
        message: `No outcome reported within ${OUTCOME_TIMEOUT_MINUTES} minutes of the offer or of the last wait for a download slot.` });
    await packageOutcomes(c);
    for (const r of (await c.query<{ id: string }>("SELECT id FROM rollouts WHERE state = 'running'")).rows) { await evaluate(c, r.id); await issuePackageCommands(c, r.id); }
  });
}

/**
 * The first agent that waits when it is refused a download slot. An older one treats the refusal as a failed download (an upgrade it
 * then does not try again until it restarts), so it is never refused: it is served even past the slots, as before them.
 */
export const DOWNLOAD_SLOTS_FROM_AGENT = "0.5.0-0";

/** Whether an agent of this version may be refused a download slot. */
export function knowsDownloadSlots(agentVersion: string | null | undefined): boolean {
  if (typeof agentVersion !== "string") return false;
  try { return compareVersions(agentVersion, DOWNLOAD_SLOTS_FROM_AGENT) >= 0; } catch { return false; }
}

/** How long a cabinet refused a download slot is told to wait before it asks again, in seconds: spread so the waiting ones do not return together. */
export const DOWNLOAD_RETRY_SECONDS: readonly [number, number] = [60, 180];

/**
 * A cabinet was refused a download slot until `until`: its offered target in a running or paused rollout of that kind waits until then.
 * The rollout view shows it waiting, and an upgrade's outcome timeout counts from it.
 */
export async function recordDownloadWait(db: Queryable, cabinetId: string, kind: "agent" | "package", until: Date): Promise<void> {
  await db.query(`UPDATE t SET download_wait_until = $3 FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id
                   WHERE t.cabinet_id = $1 AND t.state = 'offered' AND r.kind = $2 AND r.state IN ('running', 'paused')`, [cabinetId, kind, until]);
}

/** One batch's counts, as the list gives them. */
interface BatchCounts { batch: number; total: number; succeeded: number; failed: number; offered: number; pending: number; skipped: number }

const REACHED_CLIENTS = `SELECT TRY_CAST(JSON_VALUE(r.[plan], '$.target.id') AS uniqueidentifier) AS client_id WHERE JSON_VALUE(r.[plan], '$.target.kind') = 'client'
  UNION SELECT s.client_id FROM sites s WHERE JSON_VALUE(r.[plan], '$.target.kind') = 'site' AND s.id = TRY_CAST(JSON_VALUE(r.[plan], '$.target.id') AS uniqueidentifier)
  UNION SELECT s.client_id FROM cabinets k JOIN sites s ON s.id = k.site_id
         WHERE JSON_VALUE(r.[plan], '$.target.kind') = 'cabinets' AND k.id IN (SELECT TRY_CAST([value] AS uniqueidentifier) FROM OPENJSON(r.[plan], '$.target.cabinetIds'))`;

export async function listRollouts(db: Queryable, scope: ClientScope = "all", only?: string) {
  if (scope !== "all" && scope.length === 0) return [];
  const scoped = scope === "all" ? "" : `AND EXISTS (SELECT 1 FROM (${REACHED_CLIENTS}) rc)
    AND NOT EXISTS (SELECT 1 FROM (${REACHED_CLIENTS}) rc WHERE rc.client_id IS NULL OR rc.client_id NOT IN (SELECT TRY_CAST([value] AS uniqueidentifier) FROM OPENJSON($1)))`;
  const rows = (await db.query<{ id: string; version: string; architecture: string; state: string; current_batch: number; success_rate_percent: number; failure_limit_percent: number;
    started_by: string; started_by_name: string; started_at: Date; paused_reason: string | null; finished_at: Date | null; counts: string; plan: RolloutPlan | null;
    kind: string; package_id: string | null; package_name: string | null; package_version: string | null }>(
    `SELECT TOP (100) r.id, r.version, r.architecture, r.state, r.current_batch, r.success_rate_percent, r.failure_limit_percent, r.started_by, u.name AS started_by_name, r.started_at,
            r.paused_reason, r.finished_at, r.[plan], r.kind, r.package_id, p.name AS package_name, p.version AS package_version,
            COALESCE((SELECT x.batch, COUNT(*) AS total, SUM(CASE WHEN x.state = 'succeeded' THEN 1 ELSE 0 END) AS succeeded, SUM(CASE WHEN x.state = 'failed' THEN 1 ELSE 0 END) AS failed,
                             SUM(CASE WHEN x.state = 'offered' THEN 1 ELSE 0 END) AS offered, SUM(CASE WHEN x.state = 'pending' THEN 1 ELSE 0 END) AS pending,
                             SUM(CASE WHEN x.state = 'skipped' THEN 1 ELSE 0 END) AS skipped
                        FROM rollout_targets x WHERE x.rollout_id = r.id GROUP BY x.batch ORDER BY x.batch FOR JSON PATH), '[]') AS counts
       FROM rollouts r JOIN users u ON u.id = r.started_by LEFT JOIN packages p ON p.id = r.package_id
      WHERE ($2 IS NULL OR r.id = TRY_CAST($2 AS uniqueidentifier)) ${scoped} ORDER BY r.started_at DESC`, [scope === "all" ? null : scope, only ?? null])).rows;
  return rows.map(r => ({
    id: r.id, version: r.version, architecture: r.architecture, state: r.state, currentBatch: r.current_batch, successRatePercent: r.success_rate_percent, failureLimitPercent: r.failure_limit_percent,
    startedBy: { id: r.started_by, name: r.started_by_name }, startedAt: r.started_at.toISOString(), pausedReason: r.paused_reason, finishedAt: r.finished_at?.toISOString() ?? null,
    // Each batch's counts, with its name: a rollout from before migration 0042 has no plan and the four fixed names.
    batches: (JSON.parse(r.counts) as BatchCounts[]).map(b => ({ ...b, label: batchLabel(r.plan, b.batch) })),
    target: r.plan?.target ?? { kind: "fleet" },
    notApplicable: r.plan?.notApplicable ?? 0,
    kind: r.kind, package: r.package_id ? { id: r.package_id.toLowerCase(), name: r.package_name, version: r.package_version } : null,
  }));
}

/** Per-cabinet results of one rollout. */
export async function rolloutTargets(db: Queryable, rolloutId: string) {
  return (await db.query<{ cabinet_id: string; cabinet: string; site: string; client: string; batch: number; state: string; from_version: string | null;
    agent_version: string | null; offered_at: Date | null; finished_at: Date | null; outcome: string | null; check_name: string | null; message: string | null; in_office: boolean;
    waiting_until: Date | null }>(
    `SELECT TOP (20000) t.cabinet_id, k.name AS cabinet, s.name AS site, cl.name AS client, t.batch, t.state, t.from_version, k.agent_version, t.offered_at, t.finished_at,
            t.outcome, t.check_name, t.message, k.in_office,
            CASE WHEN t.state IN ('pending', 'offered') AND t.download_wait_until > DATEADD(minute, -2, SYSUTCDATETIME()) THEN t.download_wait_until END AS waiting_until
       FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id JOIN sites s ON s.id = k.site_id JOIN clients cl ON cl.id = s.client_id
      WHERE t.rollout_id = $1 ORDER BY t.batch, cl.name, s.name, k.name`, [rolloutId])).rows.map(r => ({
    cabinetId: r.cabinet_id, cabinet: r.cabinet, site: r.site, client: r.client, batch: r.batch, state: r.state, fromVersion: r.from_version, agentVersion: r.agent_version,
    offeredAt: r.offered_at?.toISOString() ?? null, finishedAt: r.finished_at?.toISOString() ?? null, outcome: r.outcome, check: r.check_name, message: r.message, inOffice: r.in_office,
    downloadWaitUntil: r.waiting_until?.toISOString() ?? null,
  }));
}

/** Marks a cabinet as in the office (batch 2 of every rollout), with step-up. */
export async function setInOffice(pool: Pool, adminId: string, cabinetId: string, inOffice: boolean, stepUpToken: Authority): Promise<void> {
  await transaction(pool, async c => {
    if (typeof stepUpToken === "string") await consumeStepUpToken(c, stepUpToken, adminId, "cabinet.in_office", cabinetId);
    const r = await c.query("UPDATE cabinets SET in_office = $2 WHERE id = $1 AND status = 'active'", [cabinetId, inOffice]);
    if (r.rowCount !== 1) throw new Refused("not_found", 404, "no such active cabinet");
    await audit(c, { actorKind: "user", actorId: adminId, action: "cabinet.in_office", targetKind: "cabinet", targetId: cabinetId, outcome: "succeeded",
      details: { inOffice, ...viaCli(stepUpToken) } });
  });
}

/** Active cabinets with their agent version, architecture and in-office flag, for choosing batch 1. */
export async function upgradeCandidates(db: Queryable, scope: ClientScope = "all") {
  if (scope !== "all" && scope.length === 0) return [];
  return (await db.query<{ id: string; name: string; site: string; client: string; agent_version: string | null; architecture: string; in_office: boolean; last_heartbeat_at: Date | null }>(
    `SELECT TOP (20000) k.id, k.name, s.name AS site, cl.name AS client, k.agent_version, COALESCE(k.architecture, 'windows-x64') AS architecture, k.in_office, k.last_heartbeat_at
       FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients cl ON cl.id = s.client_id
      WHERE k.status = 'active' ${scope === "all" ? "" : "AND s.client_id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))"}
      ORDER BY k.in_office DESC, cl.name, s.name, k.name`, scope === "all" ? [] : [scope])).rows.map(r => ({
    id: r.id, name: r.name, site: r.site, client: r.client, agentVersion: r.agent_version, architecture: r.architecture, inOffice: r.in_office,
    online: r.last_heartbeat_at !== null && Date.now() - r.last_heartbeat_at.getTime() < OFFLINE_AFTER_MS,
  }));
}

// ---- Package rollouts (plan item 2.12, decision-log D164) -------------------------------------------------------------------

export interface PackageRolloutRequest {
  packageId: string; pilotCabinetIds: string[]; successRatePercent: number; failureLimitPercent: number;
  target?: RolloutTarget | undefined; batches?: BatchSpec[] | undefined;
}

const packageRolloutActive = () => new Refused("rollout_active", 409, "another package rollout is running or paused; finish or stop it first");

async function packageCabinet(c: Queryable, cabinetId: string) {
  return (await c.query<{ name: string; status: string; write_paused: boolean; read_only: boolean | null; in_contact: number }>(
    `SELECT k.name, k.status, cl.write_paused, k.read_only,
            CASE WHEN k.last_heartbeat_at >= DATEADD(second, -$2, SYSUTCDATETIME()) THEN 1 ELSE 0 END AS in_contact
       FROM cabinets k WITH (HOLDLOCK) JOIN sites s WITH (HOLDLOCK) ON s.id = k.site_id
       JOIN clients cl WITH (HOLDLOCK) ON cl.id = s.client_id WHERE k.id = $1`, [cabinetId, OFFLINE_AFTER_MS / 1000])).rows[0];
}

/**
 * A software-library package to a target, the same engine as an agent release: batch 1 is the canary, the next waits for the success
 * rate, failures above the limit pause it. Only an approved package is rolled out. Each cabinet of a batch reached is sent package.install
 * with the package's type and hash from the library; the cabinet still checks the file's hash, signature and publisher itself before
 * anything runs. One package rollout is active at a time, beside at most one agent rollout.
 */
export async function startPackageRollout(pool: Pool, userId: string, req: PackageRolloutRequest, stepUpToken: Authority): Promise<string> {
  // The whole rollout counts as one write against the person's hourly limit (its commands share its id as their bulk id), as a
  // fleet job does; going over the limit pauses the person's writes.
  return pauseOnWriteLimit(pool, userId, () => transaction(pool, async c => {
    if (typeof stepUpToken === "string") await consumeStepUpToken(c, stepUpToken, userId, "rollout.start", "fleet");
    await lock(c, `writes:${userId}`);
    await assertUnderWriteLimit(c, userId);
    const pkg = (await c.query<{ name: string; version: string; state: string; type: string; w10: boolean; w11: boolean }>(
      "SELECT name, version, state, type, supports_windows10 AS w10, supports_windows11 AS w11 FROM packages WHERE id = $1", [req.packageId])).rows[0];
    if (!pkg || pkg.state !== "approved") throw new Refused("package_not_approved", 409, "that package is not approved, or was retired");
    if ((await c.query("SELECT 1 FROM rollouts WHERE kind = 'package' AND state IN ('running', 'paused')")).rows[0])
      throw packageRolloutActive();
    if ((await fleetPause(c)).paused) throw new Refused("writes_paused", 409, "writes are paused fleet-wide");
    const target: RolloutTarget = req.target ?? { kind: "fleet" };
    await requireRolloutAbility(c, userId, target);
    const { cabinets: inTarget, isPilot, canaryIds, nameOf } = await targetCabinets(c, target, req.pilotCabinetIds);
    const supportedProducts = [...(pkg.w10 ? ["windows10"] : []), ...(pkg.w11 ? ["windows11"] : [])];
    const unsupported = await shortfalls(c, inTarget.map(k => k.id), { operation: "package.install", packageType: pkg.type, supportedProducts });
    const unable = inTarget.find(k => isPilot(k) && unsupported.has(k.id.toLowerCase()));
    if (unable) throw new Refused("operation_unsupported", 409, `canary ${unable.name} cannot install it: ${unsupported.get(unable.id.toLowerCase())}`);
    const cabinets = inTarget.filter(k => !unsupported.has(k.id.toLowerCase()));
    const missing = missingCanary(canaryIds, cabinets);
    if (missing) throw new Refused("pilot_not_eligible", 409, `${canaryNamed(nameOf(missing))} must be an active cabinet`);
    const pilots = cabinets.filter(isPilot);
    for (const pilot of pilots) {
      const cabinet = await packageCabinet(c, pilot.id);
      if (cabinet?.status !== "active") throw new Refused("pilot_not_eligible", 409, `canary ${pilot.name} must be an active cabinet`);
      if (cabinet.write_paused) throw new Refused("writes_paused", 409, `writes are paused for the client of canary ${pilot.name}`);
      if (cabinet.read_only !== false) throw new Refused("read_only_cabinet", 409, `canary ${pilot.name} was installed read-only`);
    }
    const { batches, plan: batchesPlan } = batchPlan(pilots, cabinets, target, req.batches);
    const plan: RolloutPlan = unsupported.size ? { ...batchesPlan, notApplicable: unsupported.size } : batchesPlan;
    const rolloutId = randomUUID();
    await c.query(`INSERT INTO rollouts (id, kind, package_id, state, current_batch, success_rate_percent, failure_limit_percent, started_by, [plan])
                   VALUES ($1, 'package', $2, 'running', 1, $3, $4, $5, $6)`, [rolloutId, req.packageId, req.successRatePercent, req.failureLimitPercent, userId, JSON.stringify(plan)])
      .catch(e => { throw isUniqueViolation(e) ? packageRolloutActive() : e; });
    const targets = batches.flatMap(([batch, members]) => members.map(k => ({ batch, id: k.id })));
    await c.query(`INSERT INTO rollout_targets (rollout_id, cabinet_id, batch, state)
                   SELECT $1, t.cabinet_id, t.batch, 'pending' FROM OPENJSON($2) WITH (cabinet_id uniqueidentifier '$.id', batch int '$.batch') AS t`,
      [rolloutId, targets.map(t => ({ id: t.id, batch: t.batch }))]);
    await audit(c, { actorKind: "user", actorId: userId, action: "rollout.start", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
      details: { rolloutId, kind: "package", packageId: req.packageId, package: `${pkg.name} ${pkg.version}`.slice(0, 200), pilotCabinetIds: pilots.map(k => k.id.toLowerCase()),
        successRatePercent: req.successRatePercent, failureLimitPercent: req.failureLimitPercent, target, batches: plan.batches, notApplicable: unsupported.size, ...viaCli(stepUpToken) } });
    await issuePackageCommands(c, rolloutId);
    return rolloutId;
  }));
}

/**
 * Sends package.install to each cabinet still waiting in a batch the package rollout has reached and in contact now; one that is
 * offline waits, and is skipped once offline for the whole batch (evaluate). Checked as a fleet job checks each batch: nothing is sent
 * while writes are paused fleet-wide, or once the starter cannot make changes; a cabinet whose client is paused, or that is read-only
 * or removed, is skipped with the reason.
 */
async function issuePackageCommands(c: Queryable, rolloutId: string): Promise<number> {
  const r = (await c.query<{ kind: string; state: string; current_batch: number; package_id: string; started_by: string }>(
    "SELECT kind, state, current_batch, package_id, started_by FROM rollouts WHERE id = $1", [rolloutId])).rows[0];
  if (!r || r.kind !== "package" || r.state !== "running") return 0;
  if (await pauseIfStarterCannot(c, rolloutId)) return 0;
  const waiting = (await c.query<{ cabinet_id: string; batch: number }>(
    `SELECT t.cabinet_id, t.batch
       FROM rollout_targets t JOIN cabinets k ON k.id = t.cabinet_id
      WHERE t.rollout_id = $1 AND t.batch <= $2 AND t.state = 'pending' AND t.command_id IS NULL
        AND (t.download_wait_until IS NULL OR t.download_wait_until <= SYSUTCDATETIME())
        AND k.last_heartbeat_at >= DATEADD(second, -$3, SYSUTCDATETIME()) AND ${MAY_SEND}
      ORDER BY ${groupOf("k")}`, [rolloutId, r.current_batch, OFFLINE_AFTER_MS / 1000])).rows;
  if (waiting.length === 0) return 0;
  const skipAll = async (why: string) => { await c.query("UPDATE rollout_targets SET state = 'skipped', message = $2 WHERE rollout_id = $1 AND state = 'pending'", [rolloutId, why]); return 0; };
  if ((await fleetPause(c)).paused) return 0; // nothing sent while paused; the next check tries again
  const starter = (await c.query<{ status: string; writes_paused: boolean; role: string }>("SELECT status, writes_paused, role FROM users WHERE id = $1", [r.started_by])).rows[0];
  if (!starter || starter.status !== "active" || starter.writes_paused) return skipAll("The person who started the rollout can no longer make changes.");
  const pkg = (await c.query<{ type: string; sha256: string | null; state: string }>("SELECT type, sha256, state FROM packages WHERE id = $1", [r.package_id])).rows[0];
  if (!pkg || pkg.state !== "approved" || !pkg.sha256) return skipAll("The package was retired, so the rest was not sent.");
  const entry = catalog.get("package.install")!;
  const issuedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  const expiresAt = new Date(issuedAt.getTime() + entry.expirySeconds * 1000);
  const params = { packageId: r.package_id.toLowerCase(), packageType: pkg.type, sha256: pkg.sha256 };
  const sent: { cabinetId: string; commandId: string }[] = [];
  for (const t of waiting) {
    const cabinet = await packageCabinet(c, t.cabinet_id);
    if (cabinet && !cabinet.in_contact) continue;
    if (cabinet && !(await claimGroup(c, rolloutId, t.cabinet_id, true))) continue;
    const policy = !cabinet || cabinet.status === "removed" ? "The cabinet was removed."
      : cabinet.status !== "active" ? "The cabinet is not active."
      : cabinet.write_paused ? "Writes are paused for this client."
      : cabinet.read_only !== false ? "The cabinet was installed read-only." : null;
    const commandId = randomUUID();
    const gap = policy ? null
      : await queueBulkCommand(c, { commandId, cabinetId: t.cabinet_id, operation: "package.install", params, issuedBy: r.started_by, issuedAt, expiresAt, bulkId: rolloutId });
    const reason = policy ?? (gap ? `Not applicable: ${gap}.` : null);
    if (reason) {
      await c.query("UPDATE rollout_targets SET state = 'skipped', outcome = 'refused', message = $3 WHERE rollout_id = $1 AND cabinet_id = $2",
        [rolloutId, t.cabinet_id, reason]);
      if (t.batch === 1) {
        const pausedReason = `Paused automatically: canary ${cabinet?.name ?? "cabinet"} was in contact but could not accept the install. ${reason}`;
        await c.query("UPDATE rollouts SET state = 'paused', paused_reason = $2 WHERE id = $1", [rolloutId, pausedReason]);
        await audit(c, { actorKind: "system", actorId: "rollout", action: "rollout.auto_pause", targetKind: "rollout", targetId: rolloutId, outcome: "succeeded",
          details: { rolloutId, batch: t.batch, cabinetId: t.cabinet_id, reason } });
        return 0;
      }
      continue;
    }
    await c.query("UPDATE rollout_targets SET state = 'offered', offered_at = SYSUTCDATETIME(), command_id = $3, message = NULL, download_wait_until = NULL WHERE rollout_id = $1 AND cabinet_id = $2",
      [rolloutId, t.cabinet_id, commandId]);
    sent.push({ cabinetId: t.cabinet_id, commandId });
  }
  await auditMany(c, sent.map(s => ({ actorKind: "user" as const, actorId: r.started_by, action: "command.write", targetKind: "cabinet" as const, targetId: s.cabinetId,
    outcome: "succeeded" as const, details: { commandId: s.commandId, operation: "package.install", params, bulkId: rolloutId } })));
  return sent.length;
}

/** A package target's outcome is its command's: succeeded, refused by the cabinet (its own checks), failed, or expired unanswered. */
async function packageOutcomes(c: Queryable): Promise<void> {
  const done = (await c.query<{ rollout_id: string; cabinet_id: string; status: string; code: string | null; message: string | null }>(
    `SELECT t.rollout_id, t.cabinet_id, cm.status, JSON_VALUE(cm.result, '$.error.code') AS code, JSON_VALUE(cm.result, '$.error.message') AS message
       FROM rollout_targets t JOIN rollouts r ON r.id = t.rollout_id JOIN commands cm ON cm.id = t.command_id
      WHERE r.kind = 'package' AND r.state IN ('running', 'paused') AND t.state = 'offered' AND cm.status IN ('succeeded', 'failed', 'rejected', 'expired')`)).rows;
  for (const d of done) {
    // Refused a download slot, the cabinet changed nothing: the target waits and is sent a new install once its wait is over.
    if (d.status === "failed" && d.code === "busy") {
      await c.query(`UPDATE rollout_targets SET state = 'pending', command_id = NULL, message = 'Waiting for a download slot.',
                       download_wait_until = COALESCE(download_wait_until, DATEADD(second, $3, SYSUTCDATETIME()))
                     WHERE rollout_id = $1 AND cabinet_id = $2 AND state = 'offered'`, [d.rollout_id, d.cabinet_id, DOWNLOAD_RETRY_SECONDS[1]]);
      continue;
    }
    const outcome = d.status === "succeeded" ? "succeeded" : d.status === "rejected" ? "refused" : d.status === "expired" ? "timed_out" : "failed";
    await finish(c, d.rollout_id, d.cabinet_id, { outcome, check: d.code ? d.code.slice(0, 64) : null,
      message: d.status === "succeeded" ? "Installed." : d.status === "expired" ? "The install was not answered before it expired." : (d.message ?? d.code ?? "The install failed.") });
  }
}

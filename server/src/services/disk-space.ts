// Low disk space on every drive (plan-to-completion PR 1; owner's decision 2026-12-07: threshold alerts only, no trend). The agent sends
// each fixed drive's size and free space about once an hour; the latest reading per drive is kept in cabinet_volumes. Once an hour every
// cabinet with a fresh reading is checked against its thresholds and gets one alert per drive that is low: a warning when the drive is
// below both the warning percent and the warning size, major when it is below either the major percent or the major size. An agent from
// before the per-drive reading is judged by the system drive's free percent from its load samples alone. The alert observes and links
// the "Low disk space" runbook; nothing is ever cleaned up on a cabinet. Thresholds are set for the fleet, with client, site and cabinet
// exceptions, stored as settings keys the way enforcement modes are.
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { closeSignatureAlert, upsertAlert } from "./alerts.js";
import { Refused } from "./errors.js";
import { ISSUE } from "./rules.js";
import { removeSetting, upsertSetting } from "./settings.js";

const GIB = 1024 ** 3;

/** One level's thresholds: percents of the drive, and sizes in whole gigabytes (GiB, as Windows shows them). */
export interface DiskThresholds { warnPercent: number; warnFreeGb: number; majorPercent: number; majorFreeGb: number }
export type ThresholdLevel = "cabinet" | "site" | "client" | "fleet";

/** The built-in thresholds: warn below 10% and below 10 GB, major below 5% or below 2 GB. */
export const DEFAULT_DISK_THRESHOLDS: DiskThresholds = { warnPercent: 10, warnFreeGb: 10, majorPercent: 5, majorFreeGb: 2 };

/** A reading older than this is not judged: the cabinet is offline or stopped sending, which the offline alert covers. */
export const FRESH_HOURS = 3;

const FLEET_KEY = "disk.thresholds";
const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Where one client's, site's or cabinet's own thresholds are stored. The id is lower-cased, as SQL Server returns uniqueidentifiers. */
export const thresholdsKey = (level: ThresholdLevel, id: string | null): string =>
  level === "fleet" ? FLEET_KEY : `${FLEET_KEY}.${level}.${id!.toLowerCase()}`;

/** A stored or requested set of thresholds, checked whole: null when any part is missing or out of range, or major is not inside warn. */
export function checkThresholds(v: unknown): DiskThresholds | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const whole = (x: unknown, min: number, max: number) => typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
  if (Object.keys(o).length !== 4 || !whole(o.warnPercent, 1, 50) || !whole(o.majorPercent, 0, 50) || !whole(o.warnFreeGb, 1, 1024) || !whole(o.majorFreeGb, 0, 1024)) return null;
  const t = { warnPercent: o.warnPercent as number, warnFreeGb: o.warnFreeGb as number, majorPercent: o.majorPercent as number, majorFreeGb: o.majorFreeGb as number };
  return t.majorPercent <= t.warnPercent && t.majorFreeGb <= t.warnFreeGb ? t : null;
}

export type DiskLevel = "major" | "minor" | null;

/** How low one drive is: major below either major threshold, a warning (minor) below both warning thresholds, else fine. */
export function driveLevel(t: DiskThresholds, sizeBytes: number, freeBytes: number): DiskLevel {
  if (!(sizeBytes > 0) || !(freeBytes >= 0)) return null;
  const percent = (Math.min(freeBytes, sizeBytes) / sizeBytes) * 100;
  if (percent < t.majorPercent || freeBytes < t.majorFreeGb * GIB) return "major";
  if (percent < t.warnPercent && freeBytes < t.warnFreeGb * GIB) return "minor";
  return null;
}

/** The system drive judged by its free percent alone, for an agent that does not send sizes: the percent halves of the same thresholds. */
export function percentLevel(t: DiskThresholds, freePercent: number): DiskLevel {
  if (!Number.isFinite(freePercent)) return null;
  return freePercent < t.majorPercent ? "major" : freePercent < t.warnPercent ? "minor" : null;
}

/** Stores a cabinet's drives as the agent sent them (the heartbeat contract has checked them), replacing its previous reading whole. */
export async function recordVolumes(db: Queryable, cabinetId: string, volumes: readonly { drive: string; sizeBytes: number; freeBytes: number }[]): Promise<void> {
  const rows = volumes.map(v => ({ drive: v.drive, size: v.sizeBytes, free: Math.min(v.freeBytes, v.sizeBytes) }));
  await db.query(
    `BEGIN TRY
       BEGIN TRANSACTION;
       DELETE FROM cabinet_volumes WHERE cabinet_id = $1;
       INSERT INTO cabinet_volumes (cabinet_id, drive, size_bytes, free_bytes)
         SELECT $1, j.drive, j.size, j.free FROM OPENJSON($2) WITH (drive nchar(2) '$.drive', size bigint '$.size', free bigint '$.free') j;
       COMMIT TRANSACTION;
     END TRY
     BEGIN CATCH
       IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
       THROW;
     END CATCH;`, [cabinetId, JSON.stringify(rows)]);
}

/** Every stored thresholds setting, by key; a stored value that fails the check is left out, so the level above applies. */
async function storedThresholds(db: Queryable): Promise<Map<string, DiskThresholds>> {
  const rows = (await db.query<{ key: string; value: unknown }>(
    `SELECT [key], [value] FROM settings WHERE [key] = $1 OR [key] LIKE $2`, [FLEET_KEY, `${FLEET_KEY}.%`])).rows;
  const out = new Map<string, DiskThresholds>();
  for (const r of rows) { const t = checkThresholds(r.value); if (t) out.set(r.key.toLowerCase(), t); }
  return out;
}

/** The thresholds that apply to one cabinet, from the most specific level that sets them. */
function resolve(stored: Map<string, DiskThresholds>, k: { id: string; siteId: string; clientId: string }): { thresholds: DiskThresholds; source: ThresholdLevel | "default" } {
  const levels: [ThresholdLevel, string | null][] = [["cabinet", k.id], ["site", k.siteId], ["client", k.clientId], ["fleet", null]];
  for (const [level, id] of levels) {
    const t = stored.get(thresholdsKey(level, id));
    if (t) return { thresholds: t, source: level };
  }
  return { thresholds: DEFAULT_DISK_THRESHOLDS, source: "default" };
}

/** One cabinet's thresholds and where they come from, for the console. Not found if the cabinet is removed. */
export async function cabinetDiskThresholds(db: Queryable, cabinetId: string): Promise<{ thresholds: DiskThresholds; source: ThresholdLevel | "default" }> {
  const k = (await db.query<{ site_id: string; client_id: string }>(
    "SELECT k.site_id, s.client_id FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.id = $1 AND k.status <> 'removed'", [cabinetId])).rows[0];
  if (!k) throw new Refused("not_found", 404, "no such cabinet");
  return resolve(await storedThresholds(db), { id: cabinetId, siteId: k.site_id, clientId: k.client_id });
}

/** Sets one level's thresholds (null removes them, so the level above applies again). Admin only (the route checks the role). Audited. */
export async function setDiskThresholds(pool: Pool, userId: string, level: ThresholdLevel, id: string | null, value: unknown): Promise<void> {
  const thresholds = value === null ? null : checkThresholds(value);
  if (value !== null && thresholds === null)
    throw new Refused("invalid_request", 400, "thresholds need whole numbers, and the major percent and size must not be above the warning ones");
  if (level !== "fleet" && (typeof id !== "string" || !LEVEL_ID.test(id))) throw new Refused("invalid_request", 400, `the ${level} must be a uuid`);
  await transaction(pool, async c => {
    if (level !== "fleet") {
      const found = level === "client" ? await c.query("SELECT 1 AS x FROM clients WHERE id = $1 AND removed_at IS NULL", [id])
        : level === "site" ? await c.query("SELECT 1 AS x FROM sites WHERE id = $1 AND removed_at IS NULL", [id])
        : await c.query("SELECT 1 AS x FROM cabinets WHERE id = $1 AND status <> 'removed'", [id]);
      if (found.rows.length !== 1) throw new Refused("not_found", 404, `no such ${level}`);
    }
    const key = thresholdsKey(level, id);
    if (thresholds === null) await removeSetting(c, key);
    else await upsertSetting(c, key, thresholds, userId);
    await audit(c, { actorKind: "user", actorId: userId, action: "disk.thresholds.set", ...(level === "fleet" ? {} : { targetKind: level, targetId: id! }),
      outcome: "succeeded", details: { level, thresholds } });
  });
}

/** The signature of the retired free-space forecast's alert. */
const RETIRED_FORECAST = "disk-forecast";
const signatureFor = (cabinetId: string, drive: string) => `disk_low|${cabinetId.toLowerCase()}|${drive}`;
/** The drive an older agent's percent-only alert stands for. */
const SYSTEM = "system";
const gb = (bytes: number) => `${(bytes / GIB).toFixed(bytes < 10 * GIB ? 1 : 0)} GB`;
const pct = (free: number, size: number) => { const p = (free / size) * 100; return `${p < 10 ? p.toFixed(1) : Math.floor(p)}%`; };

export interface DiskCheck { checked: number; raised: number; closed: number }

/**
 * The hourly check: every cabinet with a fresh reading is judged, a low drive raises (or escalates to major) its alert, and a drive no
 * longer low has its alert closed. An open warning that turns major is raised again as major; a major that eases stays open until the
 * drive is clear. Cabinets without a fresh reading are left as they are. Set-based reads, then one write per alert that changes.
 */
export async function checkDiskSpace(pool: Pool): Promise<DiskCheck> {
  // Simulated cabinets are left out, as the offline check leaves them out: the demo fleet sets its own conditions.
  const stored = await storedThresholds(pool);
  const drives = (await pool.query<{ id: string; site_id: string; client_id: string; drive: string; size_bytes: string | number; free_bytes: string | number }>(
    `SELECT k.id, k.site_id, s.client_id, v.drive, v.size_bytes, v.free_bytes
       FROM cabinet_volumes v JOIN cabinets k ON k.id = v.cabinet_id JOIN sites s ON s.id = k.site_id
      WHERE k.status <> 'removed' AND k.demo_scenario IS NULL AND v.read_at > DATEADD(hour, -$1, SYSUTCDATETIME())`, [FRESH_HOURS])).rows;
  // An agent before the per-drive reading: its latest load sample's free percent on the system drive.
  const percents = (await pool.query<{ id: string; site_id: string; client_id: string; free: number }>(
    `SELECT k.id, k.site_id, s.client_id, h.disk_free_percent AS free
       FROM cabinets k JOIN sites s ON s.id = k.site_id
       CROSS APPLY (SELECT TOP (1) x.disk_free_percent FROM health_samples x
                     WHERE x.cabinet_id = k.id AND x.[at] > DATEADD(hour, -$1, SYSUTCDATETIME()) ORDER BY x.[at] DESC) h
      WHERE k.status <> 'removed' AND k.demo_scenario IS NULL AND h.disk_free_percent IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM cabinet_volumes v WHERE v.cabinet_id = k.id)`, [FRESH_HOURS])).rows;
  const openRows = (await pool.query<{ cabinet_id: string; signature: string; severity: string }>(
    `SELECT cabinet_id, signature, severity FROM alerts
      WHERE issue_type_id = $1 AND state <> 'resolved' AND (signature LIKE 'disk[_]low|%' OR signature = $2)`,
    [ISSUE.diskSpace, RETIRED_FORECAST])).rows;
  const open = new Map(openRows.filter(r => r.signature !== RETIRED_FORECAST).map(r => [r.signature, r]));

  const judged = new Set<string>(), low = new Map<string, { cabinetId: string; level: "major" | "minor"; title: string }>();
  for (const d of drives) {
    const size = Number(d.size_bytes), free = Number(d.free_bytes);
    const { thresholds } = resolve(stored, { id: d.id, siteId: d.site_id, clientId: d.client_id });
    judged.add(d.id.toLowerCase());
    const level = driveLevel(thresholds, size, free);
    if (level) low.set(signatureFor(d.id, d.drive), { cabinetId: d.id, level, title: `${d.drive} has ${gb(free)} free (${pct(free, size)})` });
  }
  for (const p of percents) {
    const { thresholds } = resolve(stored, { id: p.id, siteId: p.site_id, clientId: p.client_id });
    judged.add(p.id.toLowerCase());
    const level = percentLevel(thresholds, Number(p.free));
    if (level) low.set(signatureFor(p.id, SYSTEM), { cabinetId: p.id, level, title: `The system drive has ${p.free}% free` });
  }

  let raised = 0, closed = 0;
  for (const [signature, w] of low) {
    const was = open.get(signature);
    if (was && (was.severity === "major" || w.level === "minor")) continue; // already open at this level or above
    await upsertAlert(pool, { cabinetId: w.cabinetId, issueTypeId: ISSUE.diskSpace, severity: w.level, signature, title: w.title,
      seenAt: new Date(), ruleId: null, eventId: null });
    raised++;
  }
  for (const [signature, a] of open) {
    if (low.has(signature) || !judged.has(a.cabinet_id.toLowerCase())) continue;
    closed += (await closeSignatureAlert(pool, "disk-space", a.cabinet_id, a.signature, "The drive has enough free space again.")).length;
  }
  // An alert the free-space forecast raised before it was retired is closed, audited like any automatic close, once.
  for (const a of openRows.filter(r => r.signature === RETIRED_FORECAST))
    closed += (await closeSignatureAlert(pool, "disk-space", a.cabinet_id, RETIRED_FORECAST, "Free space is now checked against thresholds on every drive.")).length;
  return { checked: judged.size, raised, closed };
}

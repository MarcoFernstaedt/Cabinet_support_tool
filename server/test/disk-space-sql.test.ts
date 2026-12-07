// Low disk space on every drive, on a real SQL Server (plan-to-completion PR 1). The thresholds alone are tested without a database at
// the end of this file.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { recordHeartbeat } from "../src/services/cabinets.js";
import { cabinetDiskThresholds, checkDiskSpace, checkThresholds, DEFAULT_DISK_THRESHOLDS, driveLevel, percentLevel,
  setDiskThresholds } from "../src/services/disk-space.js";
import { ISSUE } from "../src/services/rules.js";
import { Refused } from "../src/services/errors.js";

const GIB = 1024 ** 3;
const admin = randomUUID();
const client = randomUUID(), site = randomUUID();
const cab = { a: randomUUID(), b: randomUUID(), old: randomUUID(), stale: randomUUID(), demo: randomUUID(), quiet: randomUUID() };

let db: TestDatabase;
const rows = async <T>(sql: string, p: unknown[] = []) => (await db.app.query<T>(sql, p)).rows;
const openAlerts = (cabinetId: string) => rows<{ signature: string; severity: string; title: string }>(
  "SELECT signature, severity, title FROM alerts WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved' ORDER BY signature",
  [cabinetId, ISSUE.diskSpace]);
type Volume = { drive: string; sizeBytes: number; freeBytes: number };
const drive = (letter: string, sizeGb: number, freeGb: number): Volume => ({ drive: `${letter}:`, sizeBytes: sizeGb * GIB, freeBytes: freeGb * GIB });
/** Places a reading straight in the table, aged by the given hours. */
const placeReading = async (cabinetId: string, v: Volume, hoursAgo = 0) => db.app.query(
  "INSERT INTO cabinet_volumes (cabinet_id, drive, size_bytes, free_bytes, read_at) VALUES ($1, $2, $3, $4, DATEADD(minute, -$5, SYSUTCDATETIME()))",
  [cabinetId, v.drive, v.sizeBytes, v.freeBytes, hoursAgo * 60]);

test.before(async () => { db = await createTestDatabase(); });
test.after(async () => { await db?.drop(); });

test("each low drive raises its own alert, escalates, and closes when clear", async () => {
  await db.app.query(`INSERT INTO users ([id],[username],[name],[role]) VALUES ($1,'disk.admin','Disk Admin','admin')`, [admin]);
  await db.app.query(`INSERT INTO clients ([id],[name]) VALUES ($1,$2)`, [client, "Disk client"]);
  await db.app.query(`INSERT INTO sites ([id],[client_id],[name]) VALUES ($1,$2,$3)`, [site, client, "Disk site"]);
  for (const [name, k] of Object.entries(cab))
    await db.app.query(`INSERT INTO cabinets ([id],[site_id],[name],[role],[status],[demo_scenario]) VALUES ($1,$2,$3,'satellite','active',$4)`,
      [k, site, `Disk ${name}`, name === "demo" ? "low_disk" : null]);

  // An alert left open by the retired free-space forecast is closed by the first check, and audited.
  await db.app.query(`INSERT INTO alerts (cabinet_id, issue_type_id, severity, signature, title, first_seen, last_seen)
    VALUES ($1, $2, 'minor', 'disk-forecast', 'Disk filling', SYSUTCDATETIME(), SYSUTCDATETIME())`, [cab.b, ISSUE.diskSpace]);
  assert.equal((await openAlerts(cab.b)).length, 1);
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.b), []);
  assert.equal(Number((await rows<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'alert.resolve' AND actor_id = 'disk-space'"))[0]!.n), 1);

  // A heartbeat with drives stores them; the next one replaces the set whole, so a drive no longer reported is gone.
  const beat = (k: string, volumes: [Volume, ...Volume[]]) => recordHeartbeat(db.app, k,
    { agentVersion: "0.5.0", uptimeSeconds: 100, readOnlyMode: false, health: { cpuPercent: 5, memoryUsedPercent: 40, diskFreePercent: 50, volumes } });
  await beat(cab.a, [drive("C", 100, 50), drive("D", 500, 400), drive("E", 64, 60)]);
  await beat(cab.a, [drive("C", 100, 50), drive("D", 500, 4)]);
  assert.deepEqual((await rows<{ drive: string }>("SELECT drive FROM cabinet_volumes WHERE cabinet_id = $1 ORDER BY drive", [cab.a])).map(r => r.drive), ["C:", "D:"]);

  // D: at 4 of 500 GB is below 5% and so major on its own; C: at 50% is fine.
  let r = await checkDiskSpace(db.app);
  assert.equal(r.raised, 1);
  assert.deepEqual((await openAlerts(cab.a)).map(a => [a.signature, a.severity]), [[`disk_low|${cab.a}|D:`, "major"]]);
  assert.match((await openAlerts(cab.a))[0]!.title, /^D: has 4\.0 GB free \(0\.8%\)$/);

  // Unchanged, the next hour writes nothing; a second drive going low is its own alert.
  assert.equal((await checkDiskSpace(db.app)).raised, 0);
  await beat(cab.a, [drive("C", 100, 8), drive("D", 500, 4)]);
  await checkDiskSpace(db.app);
  assert.deepEqual((await openAlerts(cab.a)).map(a => [a.signature, a.severity]),
    [[`disk_low|${cab.a}|C:`, "minor"], [`disk_low|${cab.a}|D:`, "major"]]);

  // C: falls to 1 GB: the same alert turns major. Then D: recovers and its alert closes, C:'s stays.
  await beat(cab.a, [drive("C", 100, 1), drive("D", 500, 4)]);
  await checkDiskSpace(db.app);
  assert.equal((await openAlerts(cab.a)).find(a => a.signature.endsWith("C:"))?.severity, "major");
  await beat(cab.a, [drive("C", 100, 1), drive("D", 500, 300)]);
  r = await checkDiskSpace(db.app);
  assert.equal(r.closed, 1);
  assert.deepEqual((await openAlerts(cab.a)).map(a => a.signature), [`disk_low|${cab.a}|C:`]);

  // A warning needs both the percent and the size: 9 GB free of 80 GB is under 10 GB but not under 10%, so nothing.
  await beat(cab.b, [drive("C", 100, 50), drive("D", 80, 9)]);
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.b), []);

  // An agent from before the per-drive reading is judged by its latest load sample's system drive percent.
  await db.app.query("INSERT INTO health_samples (cabinet_id, [at], cpu_percent, memory_used_percent, disk_free_percent) VALUES ($1, DATEADD(minute, -90, SYSUTCDATETIME()), 5, 40, 50), ($1, DATEADD(minute, -5, SYSUTCDATETIME()), 5, 40, 7)", [cab.old]);
  await checkDiskSpace(db.app);
  assert.deepEqual((await openAlerts(cab.old)).map(a => [a.signature, a.severity, a.title]), [[`disk_low|${cab.old}|system`, "minor", "The system drive has 7% free"]]);
  // Once it updates and sends drives, the percent alert closes and its drives are judged instead.
  await beat(cab.old, [drive("C", 100, 60)]);
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.old), []);

  // A drive the agent stops reporting keeps its alert open: only a fresh reading showing it clear closes it.
  await beat(cab.a, [drive("D", 500, 300)]);
  r = await checkDiskSpace(db.app);
  assert.equal(r.closed, 0);
  assert.deepEqual((await openAlerts(cab.a)).map(a => a.signature), [`disk_low|${cab.a}|C:`]);
  await beat(cab.a, [drive("C", 100, 50), drive("D", 500, 300)]);
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.a), []);

  // A reading older than three hours is not judged, and an open alert on it is left alone: the offline alert covers a silent cabinet.
  await placeReading(cab.stale, drive("C", 100, 1));
  await checkDiskSpace(db.app);
  assert.equal((await openAlerts(cab.stale)).length, 1);
  await db.app.query("DELETE FROM cabinet_volumes WHERE cabinet_id = $1", [cab.stale]);
  await placeReading(cab.stale, drive("C", 100, 100), 4);
  await checkDiskSpace(db.app);
  assert.equal((await openAlerts(cab.stale)).length, 1);

  // An online cabinet whose drive reading went stale is judged by its load samples' system drive percent, and its drive's alert stays
  // open since no fresh reading shows the drive clear.
  await db.app.query("INSERT INTO health_samples (cabinet_id, [at], cpu_percent, memory_used_percent, disk_free_percent) VALUES ($1, DATEADD(minute, -5, SYSUTCDATETIME()), 5, 40, 3)", [cab.stale]);
  await checkDiskSpace(db.app);
  assert.deepEqual((await openAlerts(cab.stale)).map(a => [a.signature, a.severity]),
    [[`disk_low|${cab.stale}|C:`, "major"], [`disk_low|${cab.stale}|system`, "major"]]);

  // A demo cabinet is never judged.
  await placeReading(cab.demo, drive("C", 100, 1));
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.demo), []);
});

test("a heartbeat naming one drive twice is refused whole, before anything is written", async () => {
  const before = (await rows<{ uptime: number | null; seen: Date | null }>(
    "SELECT uptime_seconds AS uptime, last_heartbeat_at AS seen FROM cabinets WHERE id = $1", [cab.quiet]))[0]!;
  await assert.rejects(recordHeartbeat(db.app, cab.quiet, { agentVersion: "0.5.0", uptimeSeconds: 999, readOnlyMode: false,
    health: { cpuPercent: 5, memoryUsedPercent: 40, diskFreePercent: 50, volumes: [drive("C", 100, 50), drive("C", 100, 1)] } }),
    (e: unknown) => e instanceof Refused && e.code === "invalid_request");
  assert.deepEqual((await rows("SELECT uptime_seconds AS uptime, last_heartbeat_at AS seen FROM cabinets WHERE id = $1", [cab.quiet]))[0], before);
  assert.deepEqual(await rows("SELECT drive FROM cabinet_volumes WHERE cabinet_id = $1", [cab.quiet]), []);
  assert.deepEqual(await rows("SELECT 1 AS x FROM health_samples WHERE cabinet_id = $1", [cab.quiet]), []);

  // Heartbeats racing each other each replace the reading whole: the table ends with one complete set, never a mix or a key clash.
  const sets: Volume[][] = [[drive("C", 100, 50), drive("D", 200, 100)], [drive("C", 100, 40)], [drive("E", 64, 32), drive("F", 64, 16), drive("C", 100, 30)]];
  await Promise.all(Array.from({ length: 12 }, (_, i) => recordHeartbeat(db.app, cab.quiet,
    { agentVersion: "0.5.0", uptimeSeconds: 100 + i, readOnlyMode: false, health: { cpuPercent: 5, memoryUsedPercent: 40, diskFreePercent: 50, volumes: sets[i % 3] as [Volume, ...Volume[]] } })));
  const stored = (await rows<{ drive: string }>("SELECT drive FROM cabinet_volumes WHERE cabinet_id = $1 ORDER BY drive", [cab.quiet])).map(r => r.drive);
  assert.ok(sets.some(s => JSON.stringify(s.map(v => v.drive).sort()) === JSON.stringify(stored)), `a mixed set was stored: ${stored.join(",")}`);
});

test("thresholds resolve from the cabinet up to the fleet, and only whole, ordered values are stored", async () => {
  assert.deepEqual(await cabinetDiskThresholds(db.app, cab.b), { thresholds: DEFAULT_DISK_THRESHOLDS, source: "default" });

  const fleet = { warnPercent: 15, warnFreeGb: 20, majorPercent: 5, majorFreeGb: 5 };
  const atSite = { warnPercent: 20, warnFreeGb: 50, majorPercent: 10, majorFreeGb: 5 };
  await setDiskThresholds(db.app, admin, "fleet", null, fleet);
  await setDiskThresholds(db.app, admin, "site", site.toUpperCase(), atSite);
  assert.deepEqual(await cabinetDiskThresholds(db.app, cab.b), { thresholds: atSite, source: "site" });
  assert.deepEqual(await cabinetDiskThresholds(db.app, cab.a), { thresholds: atSite, source: "site" });

  // Under the site's thresholds cabinet b's 9 GB of 80 GB (under 20% and under 50 GB) is a warning; a cabinet exception clears it.
  await checkDiskSpace(db.app);
  assert.deepEqual((await openAlerts(cab.b)).map(a => [a.signature, a.severity]), [[`disk_low|${cab.b}|D:`, "minor"]]);
  const loose = { warnPercent: 5, warnFreeGb: 5, majorPercent: 0, majorFreeGb: 0 };
  await setDiskThresholds(db.app, admin, "cabinet", cab.b, loose);
  assert.equal((await cabinetDiskThresholds(db.app, cab.b)).source, "cabinet");
  await checkDiskSpace(db.app);
  assert.deepEqual(await openAlerts(cab.b), []);

  // Removing the exception puts the site's back; the change is audited each time.
  await setDiskThresholds(db.app, admin, "cabinet", cab.b, null);
  assert.equal((await cabinetDiskThresholds(db.app, cab.b)).source, "site");
  assert.equal(Number((await rows<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'disk.thresholds.set' AND actor_id = $1", [admin]))[0]!.n), 4);

  const refused = async (p: Promise<unknown>, code: string) => assert.rejects(p, (e: unknown) => e instanceof Refused && e.code === code);
  for (const bad of [
    { ...fleet, majorPercent: 16 },               // major above warn
    { ...fleet, majorFreeGb: 21 },                // major size above warn size
    { ...fleet, warnPercent: 10.5 },              // not whole
    { ...fleet, warnPercent: 0 },                 // a warning that can never fire
    { ...fleet, warnFreeGb: 1e9 },
    { ...fleet, warnPercent: "10" },
    { ...fleet, extra: 1 },
    { warnPercent: 10 },
    [], "10", 10, true,
  ]) await refused(setDiskThresholds(db.app, admin, "fleet", null, bad), "invalid_request");
  await refused(setDiskThresholds(db.app, admin, "site", "not-a-uuid", fleet), "invalid_request");
  await refused(setDiskThresholds(db.app, admin, "site", "'; DROP TABLE settings; --", fleet), "invalid_request");
  await refused(setDiskThresholds(db.app, admin, "client", randomUUID(), fleet), "not_found");
  await refused(cabinetDiskThresholds(db.app, randomUUID()), "not_found");

  // A stored value that went bad (written by hand) is skipped, and the level above applies.
  await db.app.query("UPDATE settings SET [value] = $1 WHERE [key] = $2", [JSON.stringify({ warnPercent: -1 }), `disk.thresholds.site.${site}`]);
  assert.deepEqual(await cabinetDiskThresholds(db.app, cab.b), { thresholds: fleet, source: "fleet" });
});

test("how low a drive is, at the edges", () => {
  const t = DEFAULT_DISK_THRESHOLDS;
  assert.equal(driveLevel(t, 100 * GIB, 50 * GIB), null);
  assert.equal(driveLevel(t, 100 * GIB, Math.floor(9.9 * GIB)), "minor"); // under 10% and under 10 GB
  assert.equal(driveLevel(t, 100 * GIB, 10 * GIB), null);              // exactly 10% is not below it
  assert.equal(driveLevel(t, 100 * GIB, Math.floor(4.9 * GIB)), "major"); // under 5%
  assert.equal(driveLevel(t, 20 * GIB, Math.floor(1.9 * GIB)), "major");  // under 2 GB, even at 9.5%
  assert.equal(driveLevel(t, 1024 * GIB, 30 * GIB), "major");          // under 5% of a large drive
  assert.equal(driveLevel(t, 0, 0), null);
  assert.equal(driveLevel(t, 100 * GIB, -1), null);
  assert.equal(driveLevel(t, Number.NaN, 0), null);
  assert.equal(driveLevel(t, 100 * GIB, 200 * GIB), null);             // more free than size reads as full free
  // Exactly at a percent threshold is not below it, where floating point would read 29 of 100 as 28.999...%.
  const at29 = { warnPercent: 30, warnFreeGb: 1024, majorPercent: 29, majorFreeGb: 0 };
  assert.equal(driveLevel(at29, 100 * GIB, 29 * GIB), "minor");
  assert.equal(driveLevel(at29, 100 * GIB, 29 * GIB - 1), "major");
  assert.equal(driveLevel(t, String(2n ** 62n), String(2n ** 62n / 100n * 4n)), "major");  // bigint byte counts as SQL Server returns them
  assert.equal(driveLevel(t, 100 * GIB, 1.5), null);                  // not a whole byte count
  assert.equal(driveLevel(t, "100", "-1"), null);
  assert.equal(driveLevel(t, "1e12", "0"), null);
  assert.equal(percentLevel(t, 9), "minor");
  assert.equal(percentLevel(t, 4), "major");
  assert.equal(percentLevel(t, 10), null);
  assert.equal(percentLevel(t, Number.NaN), null);
  assert.equal(checkThresholds(null), null);
  assert.deepEqual(checkThresholds({ warnPercent: 10, warnFreeGb: 10, majorPercent: 0, majorFreeGb: 0 }), { warnPercent: 10, warnFreeGb: 10, majorPercent: 0, majorFreeGb: 0 });
});

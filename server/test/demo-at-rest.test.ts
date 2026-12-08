import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { disableDemo, enableDemo } from "../src/demo/demo.js";
import { DEMO_AGENT_VERSION, DEMO_AGENT_VERSION_BEHIND } from "../src/demo/fleet.js";
import { CRASH } from "./demo-conditions.js";
import { onDemoClock, updateMonth } from "../src/demo/outputs.js";
import { walkthroughStops } from "../src/demo/walkthrough.js";
import { sweepFleetPatterns } from "../src/services/fleet-patterns.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

const root = join(import.meta.dirname, "..", "..", "..");
let db: TestDatabase;
let admin: string;

test.before(async () => {
  db = await createTestDatabase();
  admin = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role, password_hash) VALUES ($1, 'rest.admin', 'Rest Admin', 'admin', 'x')", [admin]);
});
test.after(async () => { await db?.drop(); });

const rows = async <T>(sql: string, p: unknown[] = []) => (await db.app.query<T>(sql, p)).rows;
const OPEN = "a.state <> 'resolved'";

test("at rest the demo fleet is an ordinary day: at most 15% of cabinets with an open alert, at most 5% major, nothing fleet-wide", async t => {
  await enableDemo(db.app, admin);
  const [n] = await rows<{ cabinets: number; alerting: number; major: number }>(
    `SELECT count(*) AS cabinets, sum(CASE WHEN o.n > 0 THEN 1 ELSE 0 END) AS alerting, sum(CASE WHEN o.major > 0 THEN 1 ELSE 0 END) AS major
       FROM cabinets k OUTER APPLY (SELECT count(*) AS n, sum(CASE WHEN a.severity = 'major' THEN 1 ELSE 0 END) AS major FROM alerts a WHERE a.cabinet_id = k.id AND ${OPEN}) o
      WHERE k.demo_scenario IS NOT NULL`);
  assert.equal(Number(n!.cabinets), 121);
  t.diagnostic(`${n!.alerting} of 121 cabinets with an open alert, ${n!.major} with a major one`);
  assert.ok(Number(n!.alerting) <= Math.floor(121 * 0.15), `${n!.alerting} cabinets alerting`);
  assert.ok(Number(n!.major) <= Math.floor(121 * 0.05), `${n!.major} cabinets with a major alert`);
  assert.equal((await sweepFleetPatterns(db.app)).opened, 0);
  assert.equal((await rows("SELECT id FROM fleet_patterns WHERE resolved_at IS NULL")).length, 0);
});

test("each condition of an ordinary day is there, on the cabinets the fleet names", async () => {
  const open = await rows<{ name: string; scenario: string; severity: string; title: string }>(
    `SELECT k.name, k.demo_scenario AS scenario, a.severity, a.title FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id WHERE ${OPEN} AND k.demo_scenario IS NOT NULL`);
  const has = (scenario: string, severity: string, text: string) =>
    assert.ok(open.some(a => a.scenario === scenario && a.severity === severity && a.title.includes(text)), `${scenario}: ${severity} "${text}" in ${JSON.stringify(open.filter(a => a.scenario === scenario))}`);
  has("drawer_lost", "major", "Drawer link lost: Ethernet 2 no longer holds 172.23.0.1");
  has("service_failing", "major", "BioScanSvc");
  has("enforcement_failed", "major", "could not be held");
  has("disk_space_low", "minor", "C: has 7.4 GB free");
  has("disk_space_low", "major", "C: has 1.6 GB free");
  assert.equal(open.filter(a => a.scenario === "offline").length, 1);
  const heard = await rows<{ hours: number }>("SELECT DATEDIFF(hour, last_heartbeat_at, SYSUTCDATETIME()) AS hours FROM cabinets WHERE demo_scenario = 'offline' ORDER BY hours");
  assert.deepEqual(heard.map(h => Number(h.hours)), [14, 144]);
  const alerting = new Set(open.map(a => a.scenario));
  for (const s of ["bsod", "scanner_flapping", "update_failure", "time_zone_wrong", "clock_drift", "net_dns_wrong", "unknown_errors"]) assert.ok(alerting.has(s), s);
  assert.ok(!open.some(a => a.scenario.startsWith("incident_")), "the crash incident is a story, not the resting state");
});

test("every simulated cabinet reports the agent version built here, except three a rollout has not reached", async () => {
  const project = readFileSync(join(root, "agent", "src", "Cabinet.Agent.Network", "Cabinet.Agent.Network.csproj"), "utf8");
  assert.equal(DEMO_AGENT_VERSION, /<Version>([^<]+)<\/Version>/.exec(project)?.[1]);
  const versions = await rows<{ v: string; n: number }>("SELECT agent_version AS v, count(*) AS n FROM cabinets WHERE demo_scenario IS NOT NULL GROUP BY agent_version");
  assert.deepEqual(Object.fromEntries(versions.map(r => [r.v, Number(r.n)])), { [DEMO_AGENT_VERSION]: 118, [DEMO_AGENT_VERSION_BEHIND]: 3 });
});

test("no date in the demo is fixed in the past: this month's update, and events within the last few days", async () => {
  const messages = await rows<{ m: string }>("SELECT JSON_VALUE(e.detail, '$.message') AS m FROM events e JOIN cabinets k ON k.id = e.cabinet_id WHERE k.demo_scenario IS NOT NULL");
  const updates = messages.map(r => r.m ?? "").filter(m => m.includes("Cumulative Update"));
  assert.ok(updates.length > 0);
  for (const m of updates) assert.ok(m.includes(`${updateMonth(Date.now())} Cumulative Update`), m);
  const [range] = await rows<{ oldest: Date }>("SELECT MIN(e.occurred_at) AS oldest FROM events e JOIN cabinets k ON k.id = e.cabinet_id WHERE k.demo_scenario IS NOT NULL");
  assert.ok(Date.now() - range!.oldest.getTime() < 8 * 86_400_000);
});

test("the output examples are moved to the demo's clock: timestamps, install dates and update months", () => {
  const now = Date.UTC(2027, 2, 15, 9, 30);
  const moved = onDemoClock({ at: "2026-11-03T12:00:00Z", on: "20261101", title: "2026-09 Cumulative Update for Windows 10", other: "2026-11 is not a date", n: 3 }, now);
  assert.deepEqual(moved, { at: "2027-03-15T12:00:00Z", on: "20270313", title: "2027-01 Cumulative Update for Windows 10", other: "2026-11 is not a date", n: 3 });
  // Hostile shapes are left as they are rather than turned into dates.
  assert.deepEqual(onDemoClock(["2026-13-45T99:00:00Z", "20261399", "2026-11-03", "x2026-11-03T12:00:00Z"], now).slice(2), ["2026-11-03", "x2026-11-03T12:00:00Z"]);
  for (const dir of readdirSync(join(root, "contracts", "examples", "operations")))
    for (const f of readdirSync(join(root, "contracts", "examples", "operations", dir, "output", "valid")))
      assert.doesNotThrow(() => onDemoClock(JSON.parse(readFileSync(join(root, "contracts", "examples", "operations", dir, "output", "valid", f), "utf8")), now), `${dir}/${f}`);
});

test("the walkthrough stops at the ordinary-day cabinet that shows each part of the console, and at none while the demo is off", async () => {
  await disableDemo(db.app, admin);
  assert.deepEqual(await walkthroughStops(db.app), []);
  await enableDemo(db.app, admin);
  const stops = await walkthroughStops(db.app);
  assert.deepEqual(stops.map(x => x.id), ["dns-site", "dns-cabinet", "drawer", "scanner", "service", "enforcement", "time", "disk", "errors"]);
  const at = async (id: string) => {
    const m = /^\/cabinets\/([0-9a-f-]{36})\/(.+)$/i.exec(stops.find(x => x.id === id)!.path)!;
    const [k] = await rows<{ name: string; scenario: string }>("SELECT name, demo_scenario AS scenario FROM cabinets WHERE id = $1", [m[1]]);
    return [k!.name, k!.scenario, m[2]];
  };
  assert.deepEqual(await at("drawer"), ["Cabinet 08", "drawer_lost", "network"]);
  assert.deepEqual(await at("scanner"), ["Procedure Room", "scanner_flapping", "scanner"]);
  assert.deepEqual(await at("disk"), ["Charting", "disk_space_low", "alerts"]);
  assert.deepEqual(await at("errors"), ["ICU Sync", "unknown_errors", "events?log=Application"]);
  const [site] = await rows<{ name: string }>("SELECT name FROM sites WHERE id = $1", [stops[0]!.path.split("/")[2]]);
  assert.equal(site!.name, "Dallas Uptown");
});

test("a test's conditions go onto the cabinets it names, and turning the demo off leaves no per-cabinet setting behind", async () => {
  await disableDemo(db.app, admin);
  await enableDemo(db.app, admin, CRASH);
  const [crash] = await rows<{ n: number }>("SELECT count(*) AS n FROM cabinets WHERE demo_scenario IN ('incident_crash', 'incident_loop', 'incident_ok')");
  assert.equal(Number(crash!.n), CRASH.size);
  assert.equal(CRASH.size, 80);
  await disableDemo(db.app, admin);
  assert.equal((await rows("SELECT [key] FROM settings WHERE [key] LIKE 'demo.%' AND [key] <> 'demo.enabled'")).length, 0);
});

test("turning the demo off removes what the demo made and keeps real cabinets' checks and rules made before it", async () => {
  await disableDemo(db.app, admin);
  const [client, site, real] = [randomUUID(), randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Real Clinic')", [client]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Real Site')", [site, client]);
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, 'Real Cabinet', 'standalone', 'active')", [real, site]);
  const rule = (state: string, createdAt: string) => db.app.query<{ id: string }>(
    "INSERT INTO symptom_rules (kind, state, [match], created_at) OUTPUT inserted.id VALUES ('suppress', $1, $2, $3)",
    [state, JSON.stringify({ source: "WUDFHost" }), new Date(createdAt)]).then(r => r.rows[0]!.id);
  const before = await rule("live", "2020-01-01T00:00:00Z");
  await enableDemo(db.app, admin);
  const during = await rule("live", new Date().toISOString());
  const simulated = (await rows<{ id: string }>("SELECT TOP (2) id FROM cabinets WHERE demo_scenario IS NOT NULL ORDER BY name")).map(r => r.id);
  const [mixed, demoOnly] = [randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO diagnosis_batches (id, created_by, label, total, cabinet_ids) VALUES ($1, $2, 'mixed', 3, $3), ($4, $2, 'demo', 2, $5)",
    [mixed, admin, [simulated[0], real, simulated[1]], demoOnly, simulated]);
  for (const k of [real, ...simulated])
    await db.app.query("INSERT INTO diagnoses (id, cabinet_id, kind, run_by, state, batch_id) VALUES ($1, $2, 'network', $3, 'done', $4)", [randomUUID(), k, admin, mixed]);
  await db.app.query("INSERT INTO diagnoses (id, cabinet_id, kind, run_by, state, batch_id) VALUES ($1, $2, 'network', $3, 'done', $4)", [randomUUID(), simulated[0], admin, demoOnly]);

  await disableDemo(db.app, admin);
  const batches = await rows<{ id: string; total: number; cabinet_ids: string[] }>("SELECT id, total, cabinet_ids FROM diagnosis_batches WHERE id IN ($1, $2)", [mixed, demoOnly]);
  assert.deepEqual(batches.map(b => [b.id, b.total, b.cabinet_ids]), [[mixed, 1, [real]]]);
  assert.deepEqual((await rows<{ cabinet_id: string }>("SELECT cabinet_id FROM diagnoses WHERE batch_id = $1", [mixed])).map(d => d.cabinet_id), [real]);
  const states = await rows<{ id: string; state: string }>("SELECT id, state FROM symptom_rules WHERE id IN ($1, $2)", [before, during]);
  assert.deepEqual(Object.fromEntries(states.map(r => [r.id, r.state])), { [before]: "live", [during]: "disabled" });
  await db.app.query("DELETE FROM diagnoses WHERE cabinet_id = $1; DELETE FROM diagnosis_batches WHERE id = $2; DELETE FROM cabinets WHERE id = $1; DELETE FROM sites WHERE id = $3; DELETE FROM clients WHERE id = $4",
    [real, mixed, site, client]);
});

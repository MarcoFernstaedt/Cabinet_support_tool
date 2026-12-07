// The enforcement engine's desired-state resolver and mode surface (fleet-management plan, PR 4; server/src/services/enforcement.ts).
// DB-backed: it resolves the modes from the settings table, composes the policy from the existing standards resolvers, and writes a
// mode override at a level with an audit row. These need SQL Server, so they run in CI, not in the build container.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { enforcementModes, enforcementPolicy, setEnforcementMode, DEFAULT_MODE } from "../src/services/enforcement.js";
import { setDisabled } from "../src/services/disabled-services.js";
import { Refused } from "../src/services/errors.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string;
test.before(async () => {
  db = await createTestDatabase();
  admin = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'enf.admin', 'Enf Admin', 'admin')", [admin]);
});
test.after(async () => { await db?.drop(); });
// The fleet-level mode keys are global, shared by every test here; scoped keys use unique ids but cost nothing to clear too. Reset them
// before each test so a test can never inherit a fleet mode a previous one set (which would make it pass alone but fail as the file runs).
test.beforeEach(async () => { await db.app.query("DELETE FROM settings WHERE [key] LIKE 'enforcement.mode.%'"); });

async function place(role = "standalone"): Promise<{ client: string; site: string; cabinet: string }> {
  const client = randomUUID(), site = randomUUID(), cabinet = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [client, `C ${client.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'S')", [site, client]);
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, 'K', $3, 'active')", [cabinet, site, role]);
  return { client, site, cabinet };
}

test("with nothing set, every enforceable category is on the built-in hold, source 'default'", async () => {
  const p = await place();
  const modes = await enforcementModes(db.app, p.cabinet);
  for (const cat of ["services.watched", "services.disabled", "firewall.policy", "usb.suspendOff"] as const)
    assert.deepEqual(modes[cat], { mode: DEFAULT_MODE, source: "default" }, cat);
  assert.equal(DEFAULT_MODE, "hold");
});

test("a mode set higher applies, and a more specific level wins over it, per category", async () => {
  const p = await place();
  await setEnforcementMode(db.app, admin, "firewall.policy", "observe", "fleet", null);
  await setEnforcementMode(db.app, admin, "firewall.policy", "hold", "client", p.client);
  await setEnforcementMode(db.app, admin, "services.disabled", "observe", "site", p.site);
  await setEnforcementMode(db.app, admin, "usb.suspendOff", "observe", "cabinet", p.cabinet);
  const modes = await enforcementModes(db.app, p.cabinet);
  assert.deepEqual(modes["firewall.policy"], { mode: "hold", source: "client" }, "the client's hold wins over the fleet observe");
  assert.deepEqual(modes["services.disabled"], { mode: "observe", source: "site" });
  assert.deepEqual(modes["usb.suspendOff"], { mode: "observe", source: "cabinet" });
  assert.deepEqual(modes["services.watched"], { mode: "hold", source: "default" }, "untouched category stays on the default");
  // A different cabinet of the same client sees the fleet observe, not this cabinet's or site's override.
  const other = randomUUID();
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, 'K2', 'standalone', 'active')", [other, p.site]);
  assert.deepEqual((await enforcementModes(db.app, other))["firewall.policy"], { mode: "hold", source: "client" });
});

test("null removes a level's override so the level above applies again", async () => {
  const p = await place();
  await setEnforcementMode(db.app, admin, "firewall.policy", "observe", "cabinet", p.cabinet);
  assert.equal((await enforcementModes(db.app, p.cabinet))["firewall.policy"].mode, "observe");
  await setEnforcementMode(db.app, admin, "firewall.policy", null, "cabinet", p.cabinet);
  assert.deepEqual((await enforcementModes(db.app, p.cabinet))["firewall.policy"], { mode: DEFAULT_MODE, source: "default" });
});

test("kept-running services have no settable mode: setting one is refused at every level and the category stays on the default", async () => {
  const p = await place();
  for (const [level, id] of [["fleet", null], ["client", p.client], ["site", p.site], ["cabinet", p.cabinet]] as const)
    await assert.rejects(() => setEnforcementMode(db.app, admin, "services.watched", "observe", level, id), (e: unknown) =>
      e instanceof Refused && e.status === 400, `${level} should refuse a services.watched mode`);
  // Even a mode row inserted straight into settings is ignored: the category is never resolved from an override.
  await db.app.query("INSERT INTO settings ([key], [value], changed_by) VALUES ('enforcement.mode.services.watched', '\"observe\"', $1)", [admin]);
  assert.deepEqual((await enforcementModes(db.app, p.cabinet))["services.watched"], { mode: DEFAULT_MODE, source: "default" });
});

test("the resolved policy carries every enforceable standard with its desired value and mode, network observe-only, and a stable revision", async () => {
  const p = await place();
  await setDisabled(db.app, admin, "cabinet", p.cabinet, ["Fax", "RemoteRegistry"]);
  await setEnforcementMode(db.app, admin, "services.disabled", "observe", "cabinet", p.cabinet);
  const policy = await enforcementPolicy(db.app, p.cabinet);
  assert.equal(policy.network, "observe-only");
  assert.equal(policy.cabinet.id, p.cabinet);
  assert.deepEqual(policy.items.map(i => i.category), ["services.watched", "services.disabled", "firewall.policy", "usb.suspendOff"]);
  const disabled = policy.items.find(i => i.category === "services.disabled")!;
  assert.deepEqual(disabled.desired, ["Fax", "RemoteRegistry"]);
  assert.equal(disabled.mode, "observe");
  assert.equal(disabled.modeSource, "cabinet");
  assert.equal(disabled.source, "cabinet");
  assert.match(policy.revision, /^[0-9a-f]{64}$/);
  assert.equal(policy.syncCabinet, false);
  assert.deepEqual(policy.conflicts, []);
  // Reading it again gives the same revision (the resolution is stable).
  assert.equal((await enforcementPolicy(db.app, p.cabinet)).revision, policy.revision);
});

test("a sync cabinet is flagged so the broker never applies a kept-disabled list there, and the flag is in the revision", async () => {
  const p = await place("standalone");
  await setDisabled(db.app, admin, "cabinet", p.cabinet, ["Fax"]);
  const before = await enforcementPolicy(db.app, p.cabinet);
  assert.equal(before.syncCabinet, false);
  // Changing only the role to sync flips syncCabinet; the revision must change too, or the agent could acknowledge the old document
  // while a materially different policy (kept-disabled no longer applied) is in force.
  await db.app.query("UPDATE cabinets SET role = 'sync' WHERE id = $1", [p.cabinet]);
  const after = await enforcementPolicy(db.app, p.cabinet);
  assert.equal(after.syncCabinet, true);
  assert.notEqual(after.revision, before.revision, "the revision covers the sync-cabinet flag");
});

test("a service both kept running and kept disabled is reported as a conflict, enforced neither way", async () => {
  const p = await place();
  await db.app.query("UPDATE cabinets SET watched_services = $2 WHERE id = $1", [p.cabinet, JSON.stringify(["BioScanSvc", "Spooler"])]);
  await setDisabled(db.app, admin, "cabinet", p.cabinet, ["spooler"]);
  const policy = await enforcementPolicy(db.app, p.cabinet);
  assert.deepEqual(policy.conflicts, ["spooler"], "the contradiction is surfaced, matched case-insensitively");
});

test("an override is audited with who, the category, the mode and the level", async () => {
  const p = await place();
  await setEnforcementMode(db.app, admin, "firewall.policy", "observe", "cabinet", p.cabinet);
  const rows = (await db.app.query<{ details: unknown; actor_id: string; target_kind: string | null; target_id: string | null }>(
    "SELECT details, actor_id, target_kind, target_id FROM audit_log WHERE action = 'enforcement.mode.set' AND target_id = $1", [p.cabinet])).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.actor_id, admin);
  assert.equal(rows[0]!.target_kind, "cabinet");
  const details = typeof rows[0]!.details === "string" ? JSON.parse(rows[0]!.details as string) : rows[0]!.details;
  assert.deepEqual(details, { category: "firewall.policy", mode: "observe", level: "cabinet" });
});

test("setEnforcementMode refuses a bad category, a bad mode, a non-uuid scope, and a scope that does not exist", async () => {
  const p = await place();
  await assert.rejects(setEnforcementMode(db.app, admin, "network.baseline" as never, "hold", "cabinet", p.cabinet), /not an enforceable category/);
  await assert.rejects(setEnforcementMode(db.app, admin, "firewall.policy", "enforce" as never, "cabinet", p.cabinet), /a mode is hold or observe/);
  await assert.rejects(setEnforcementMode(db.app, admin, "firewall.policy", "hold", "cabinet", "not-a-uuid"), /the cabinet must be a uuid/);
  await assert.rejects(setEnforcementMode(db.app, admin, "firewall.policy", "hold", "cabinet", randomUUID()), /no such cabinet/);
  await assert.rejects(setEnforcementMode(db.app, admin, "firewall.policy", "hold", "client", randomUUID()), /no such client/);
});

test("a removed cabinet is not found by the resolver", async () => {
  const p = await place();
  await db.app.query("UPDATE cabinets SET status = 'removed' WHERE id = $1", [p.cabinet]);
  await assert.rejects(enforcementPolicy(db.app, p.cabinet), (e: unknown) => e instanceof Refused && e.status === 404);
});

// The storage-health read path is retired (decision-log D152, D193): an agent before D152 still sends its drives' SMART report on a
// heartbeat and a smart_warning event, both accepted and neither kept nor alerted on; the two SMART reads are in no catalog, though an
// agent before D193 still lists them in its capability report; migration 0040 dropped the drive history.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { catalog, envelopes, isOperationName } from "../src/contracts.js";
import { capabilitiesOf, capabilityDigest, noteCapabilities } from "../src/services/capabilities.js";
import { recordHeartbeat } from "../src/services/cabinets.js";
import { storeEvents } from "../src/services/events.js";
import { issueCommand } from "../src/services/commands.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

const RETIRED = ["disk.smart", "storage.health"];

let db: TestDatabase;
let user: string;
test.before(async () => {
  db = await createTestDatabase();
  user = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role, password_hash) VALUES ($1, $2, 'Tester', 'tier1', 'x')", [user, `t.${user.slice(0, 8)}`]);
});
test.after(async () => { await db?.drop(); });

async function cabinet(): Promise<string> {
  const client = randomUUID(), site = randomUUID(), k = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [client, `C ${client.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'S')", [site, client]);
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, 'K', 'standalone', 'active')", [k, site]);
  return k;
}

test("an agent before D152: its heartbeat's SMART report and its smart_warning event are accepted, and nothing is kept or alerted on", async () => {
  const k = await cabinet();
  const drive = { model: "WD Blue 1TB", serialNumber: "WD-1", health: "failing", predictFailure: true, temperatureCelsius: 36, powerOnHours: 12000,
    reallocatedSectors: 40, pendingSectors: 3, uncorrectableErrors: 1, wearPercent: null };
  const hb = envelopes.heartbeat.parse({ agentVersion: "0.3.1", uptimeSeconds: 100, readOnlyMode: false, health: { cpuPercent: 10, memoryUsedPercent: 40, diskFreePercent: 50, drives: [drive] } });
  await recordHeartbeat(db.app, k, hb);
  const batch = envelopes.eventBatch.parse({ events: [{ eventId: randomUUID(), kind: "smart_warning", occurredAt: new Date().toISOString(), severityHint: "major",
    detail: { message: "Drive predicts failure.", fields: { model: "WD Blue 1TB" } } }] });
  const r = await storeEvents(db.app, k, batch);
  assert.equal(r.stored, 0);
  assert.equal((await db.app.query("SELECT 1 FROM events WHERE cabinet_id = $1 AND kind = 'smart_warning'", [k])).rowCount, 0);
  assert.equal((await db.app.query("SELECT 1 FROM alerts WHERE cabinet_id = $1", [k])).rowCount, 0, "no drive alert and no unrecognized one");
});

test("the SMART reads are in no catalog and nothing issues them, and migration 0040 dropped the drive history and disabled the SMART rule", async () => {
  const k = await cabinet();
  for (const op of RETIRED) {
    assert.equal(isOperationName(op), false, op);
    assert.equal(catalog.has(op as never), false, op);
    await assert.rejects(issueCommand(db.app, user, k, op, {}), (e: { code?: string }) => e.code === "unknown_operation", op);
  }
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE cabinet_id = $1", [k])).rowCount, 0);
  assert.equal((await db.app.query("SELECT OBJECT_ID('drive_samples') AS a, OBJECT_ID('drive_status') AS b")).rows[0].a, null);
  assert.equal((await db.app.query("SELECT OBJECT_ID('drive_status') AS b")).rows[0].b, null);
  assert.equal((await db.app.query("SELECT state FROM symptom_rules WHERE id = '00000000-0000-4000-8000-000000000202'")).rows[0].state, "disabled");
  assert.equal((await db.app.query("SELECT COUNT(*) AS n FROM settings WHERE [key] LIKE 'drives.%'")).rows[0].n, 0);
});

test("no CI workflow issues a retired read: the server would refuse it and the Windows run would fail", () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", ".github", "workflows");
  const files = readdirSync(dir).filter(f => f.endsWith(".yml"));
  assert.ok(files.length > 0, "the workflows were read");
  for (const f of files) for (const op of RETIRED)
    assert.equal(readFileSync(join(dir, f), "utf8").includes(`'${op}'`), false, `${f} issues ${op}`);
});

test("an agent before D193 that lists the SMART reads in its capability report is accepted, and its report is kept", async () => {
  const k = await cabinet();
  const capabilities = { operations: ["system.info", ...RETIRED, "package.install"], packageTypes: ["msi"],
    os: { product: "windows11", build: 22631, revision: 4460 }, architecture: "windows-x64" } as never;
  const hb = envelopes.heartbeat.parse({ agentVersion: "0.4.2", uptimeSeconds: 100, readOnlyMode: false, capabilityDigest: capabilityDigest(capabilities), capabilities });
  await recordHeartbeat(db.app, k, hb);
  assert.equal(await noteCapabilities(db.app, k, hb.agentVersion, hb.capabilityDigest, hb.capabilities), false);
  assert.deepEqual((await capabilitiesOf(db.app, [k])).get(k)?.operations, ["system.info", ...RETIRED, "package.install"]);
  assert.throws(() => envelopes.heartbeat.parse({ ...hb, capabilities: { ...hb.capabilities!, operations: ["system.info", "shell.run"] } }));
});

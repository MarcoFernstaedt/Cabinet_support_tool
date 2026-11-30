import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { insertCabinet } from "../src/services/cabinets.js";
import { issueCommand, takeLeasedCommands } from "../src/services/commands.js";
import { upsertSetting } from "../src/services/settings.js";
import { checkWriteAllowed } from "../src/services/writes.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
const userId = randomUUID();

test.before(async () => {
  db = await createTestDatabase();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'write.safety', 'Write Safety', 'tier2')", [userId]);
});
test.after(async () => { await db?.drop(); });

async function cabinet(clientName: string, demoScenario: string | null = null) {
  const clientId = randomUUID(), siteId = randomUUID(), cabinetId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [clientId, clientName]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Site')", [siteId, clientId]);
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status, read_only, demo_scenario) VALUES ($1, $2, 'Cabinet', 'standalone', 'active', 0, $3)",
    [cabinetId, siteId, demoScenario]);
  return { clientId, cabinetId };
}

const install = (cabinetId: string) => issueCommand(db.app, userId, cabinetId, "package.install",
  { packageId: randomUUID(), packageType: "msi", sha256: "a".repeat(64) }, "command.issue", { viaCli: true });
const fleetPause = (paused: boolean) => db.app.transaction(tx => upsertSetting(tx, "writes.paused", { paused }, null));

test("the fleet pause leases a read and holds an install until the first poll after resume", async () => {
  const { cabinetId } = await cabinet("Fleet pause");
  const write = await install(cabinetId);
  const read = await issueCommand(db.app, userId, cabinetId, "system.info", {});
  await fleetPause(true);
  try {
    assert.deepEqual((await takeLeasedCommands(db.app, cabinetId)).commands, [read]);
    const queued = (await db.app.query<{ status: string; delivered_at: Date | null; expires_at: Date }>(
      "SELECT status, delivered_at, expires_at FROM commands WHERE id = $1", [write.commandId])).rows[0]!;
    assert.equal(queued.status, "queued");
    assert.equal(queued.delivered_at, null);
    assert.equal(queued.expires_at.toISOString(), write.expiresAt);
  } finally {
    await fleetPause(false);
  }
  assert.deepEqual((await takeLeasedCommands(db.app, cabinetId, [read.commandId])).commands, [write]);
});

test("a client pause holds its install and lets another client's install through", async () => {
  const paused = await cabinet("Paused client");
  const other = await cabinet("Unpaused client");
  const held = await install(paused.cabinetId);
  const delivered = await install(other.cabinetId);
  await db.app.query("UPDATE clients SET write_paused = 1 WHERE id = $1", [paused.clientId]);
  assert.deepEqual((await takeLeasedCommands(db.app, other.cabinetId)).commands, [delivered]);
  assert.deepEqual((await takeLeasedCommands(db.app, paused.cabinetId)).commands, []);
  await db.app.query("UPDATE clients SET write_paused = 0 WHERE id = $1", [paused.clientId]);
  assert.deepEqual((await takeLeasedCommands(db.app, paused.cabinetId)).commands, [held]);
});

test("the fleet pause lets a simulated cabinet lease an install and holds a real cabinet's install", async () => {
  const demo = await cabinet("Simulated client", "healthy");
  const real = await cabinet("Real client");
  await install(real.cabinetId);
  await fleetPause(true);
  try {
    const write = await install(demo.cabinetId);
    assert.deepEqual((await takeLeasedCommands(db.app, demo.cabinetId)).commands, [write]);
    assert.deepEqual((await takeLeasedCommands(db.app, real.cabinetId)).commands, []);
  } finally {
    await fleetPause(false);
  }
});

test("a cabinet registered through the service is writable", async () => {
  const clientId = randomUUID(), siteId = randomUUID(), cabinetId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Registration client')", [clientId]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Site')", [siteId, clientId]);
  await db.app.transaction(async tx => {
    assert.equal(await insertCabinet(tx, {
      id: cabinetId, siteId, name: "Registered cabinet", role: "standalone",
      hostname: "CAB-REG", serialNumber: null, agentVersion: "1.0.0", architecture: null,
      syncCabinetId: null, replacesCabinetId: null, scannerHardwareIds: null, watchedServices: null,
      inOffice: false, syncAddress: null, syncAddressSource: null,
    }), true);
  });
  await assert.doesNotReject(() => db.app.transaction(tx => checkWriteAllowed(tx, userId, cabinetId)));
});

test("checkWriteAllowed refuses a read-only cabinet", async () => {
  const { cabinetId } = await cabinet("Read-only client");
  await db.app.query("UPDATE cabinets SET read_only = 1 WHERE id = $1", [cabinetId]);
  await assert.rejects(() => db.app.transaction(tx => checkWriteAllowed(tx, userId, cabinetId)),
    { code: "read_only_cabinet", status: 409 });
});

test("cabinets.read_only is NOT NULL and carries a default", async () => {
  const { rows } = await db.app.query<{ is_nullable: boolean }>(
    `SELECT c.is_nullable FROM sys.columns c
      WHERE c.object_id = OBJECT_ID(N'dbo.cabinets') AND c.name = N'read_only'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.is_nullable, false);
  const { rows: defaults } = await db.app.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM sys.default_constraints d
      JOIN sys.columns c ON c.object_id = d.parent_object_id AND c.column_id = d.parent_column_id
      WHERE d.parent_object_id = OBJECT_ID(N'dbo.cabinets') AND c.name = N'read_only'`);
  assert.equal(Number(defaults[0]!.n), 1);
});

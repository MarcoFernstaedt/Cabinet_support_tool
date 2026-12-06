// The enforcement engine's console routes (fleet-management plan, PR 4; server/src/console-api/enforcement-routes.ts). Over HTTP, through
// the real console API: who may read the resolved policy (Tier 1 and up) and who may change a mode (Admin only, not Tier 2), that the
// network category is refused at the contract, and that a scope that does not exist is not found. DB-backed, so it runs in CI.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { ConsoleHarness } from "./console-harness.js";
import { createTestDatabase, type TestDatabase, startFeed } from "./database.js";
import { tempDir } from "./helpers.js";

let db: TestDatabase;
let app: FastifyInstance;
let stream: ResultStream;
const secrets = new SecretBox(randomBytes(32).toString("base64"));
const h = new ConsoleHarness(secrets);

test.before(async () => {
  db = await createTestDatabase();
  stream = new ResultStream(await startFeed(db), db.app);
  await stream.start();
  app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: await developmentIssuingKey(tempDir()), origin: "https://console.test", stream, logger: false, now: () => h.clock });
  h.db = db; h.app = app;
});
test.after(async () => { await app.close(); await stream.stop(); await db.drop(); });

async function cabinet(): Promise<{ client: string; site: string; id: string }> {
  const [client, site, id] = [randomUUID(), randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [client, `Client ${randomBytes(3).toString("hex")}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [site, client]);
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, 'EXAM 1', 'standalone', 'active')", [id, site]);
  return { client, site, id };
}

test("Tier 1 reads a cabinet's resolved policy: every enforceable category, default hold, no network category", async () => {
  const me = await h.account("tier1");
  const c = await cabinet();
  const r = await h.call("GET", `/api/cabinets/${c.id}/enforcement`, undefined, me);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.network, "observe-only");
  assert.deepEqual(r.body.items.map((i: { category: string }) => i.category), ["services.watched", "services.disabled", "firewall.policy", "usb.suspendOff"]);
  assert.ok(r.body.items.every((i: { mode: string }) => i.mode === "hold"));
  assert.match(r.body.revision, /^[0-9a-f]{64}$/);
  // No key names a network category anywhere in the answer.
  assert.ok(!JSON.stringify(r.body).includes("network."), "no network standard is ever in the policy");
});

test("an unauthenticated read is refused", async () => {
  const c = await cabinet();
  assert.equal((await h.call("GET", `/api/cabinets/${c.id}/enforcement`, undefined)).status, 401);
});

test("an Admin sets a cabinet's mode and the read reflects it; Tier 2 and Tier 1 are refused", async () => {
  const admin = await h.account("admin"), tier2 = await h.account("tier2"), tier1 = await h.account("tier1");
  const c = await cabinet();
  const set = await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "firewall.policy", mode: "observe" }, admin);
  assert.equal(set.status, 200, JSON.stringify(set.body));
  assert.equal(set.body.items.find((i: { category: string }) => i.category === "firewall.policy").mode, "observe", "the PUT answers with the fresh policy");
  const read = await h.call("GET", `/api/cabinets/${c.id}/enforcement`, undefined, tier1);
  assert.equal(read.body.items.find((i: { category: string }) => i.category === "firewall.policy").mode, "observe");
  assert.equal((await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "firewall.policy", mode: "hold" }, tier2)).status, 403, "Tier 2 may not change a mode");
  assert.equal((await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "firewall.policy", mode: "hold" }, tier1)).status, 403, "Tier 1 may not change a mode");
  // The fleet default is Admin only too.
  assert.equal((await h.call("PUT", "/api/admin/enforcement/mode", { category: "firewall.policy", mode: "observe" }, tier2)).status, 403);
  assert.equal((await h.call("PUT", "/api/admin/enforcement/mode", { category: "firewall.policy", mode: "observe" }, admin)).status, 200);
});

test("a network category and a bad mode are refused by the contract; a scope that does not exist is not found", async () => {
  const admin = await h.account("admin");
  const c = await cabinet();
  assert.equal((await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "network.baseline", mode: "hold" }, admin)).status, 400, "no network category");
  assert.equal((await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "firewall.policy", mode: "enforce" }, admin)).status, 400, "a mode is hold, observe or null");
  assert.equal((await h.call("PUT", `/api/cabinets/${randomUUID()}/enforcement/mode`, { category: "firewall.policy", mode: "hold" }, admin)).status, 404, "no such cabinet");
  assert.equal((await h.call("PUT", `/api/clients/${randomUUID()}/enforcement/mode`, { category: "firewall.policy", mode: "hold" }, admin)).status, 404, "no such client");
  assert.equal((await h.call("GET", `/api/cabinets/${randomUUID()}/enforcement`, undefined, admin)).status, 404);
});

test("null clears a mode override so the level above applies again, over HTTP", async () => {
  const admin = await h.account("admin");
  const c = await cabinet();
  await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "usb.suspendOff", mode: "observe" }, admin);
  assert.equal((await h.call("GET", `/api/cabinets/${c.id}/enforcement`, undefined, admin)).body.items.find((i: { category: string }) => i.category === "usb.suspendOff").mode, "observe");
  const cleared = await h.call("PUT", `/api/cabinets/${c.id}/enforcement/mode`, { category: "usb.suspendOff", mode: null }, admin);
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.items.find((i: { category: string }) => i.category === "usb.suspendOff").mode, "hold", "back to the built-in hold");
});

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { Readable } from "node:stream";
import { addRelease, receiveReleasePackage, ReleaseKeys } from "../src/services/releases.js";
import { lock, transaction } from "../src/db/db.js";
import { SecretBox } from "../src/auth/secrets.js";
import * as totp from "../src/auth/totp.js";
import { changeRollout, checkRollouts, listRollouts, offerFor, rolloutTargets, startPackageRollout, startRollout, type PackageRolloutRequest } from "../src/services/rollouts.js";
import { Refused } from "../src/services/errors.js";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { tempDir } from "./helpers.js";
import { keysFolder, makeRelease, releaseKey } from "./release-kit.js";

let db: TestDatabase;
let admin: string;
const VERSION = "1.0.0";
const OLD = "0.3.1";

test.before(async () => {
  db = await createTestDatabase();
  admin = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'be.admin', 'Batch Admin', 'admin'), ($2, 'be.uploader', 'Uploader', 'admin')", [admin, randomUUID()]);
  const key = releaseKey(), store = { dir: tempDir(), maxBytes: 1024 * 1024, keys: ReleaseKeys.fromFolder(keysFolder([key])) };
  const r = makeRelease(key, VERSION);
  await addRelease(db.app, store.keys, admin, r.manifest, r.signature, r.architecture, null);
  await receiveReleasePackage(db.app, store, admin, r.version, r.architecture, Readable.from([r.zip]));
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => {
  for (const r of await listRollouts(db.app)) if (r.state === "running" || r.state === "paused") await changeRollout(db.app, admin, r.id, "stop", null);
});

const refusedWith = (code: string, text?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof Refused, String(e));
  assert.equal(e.code, code, e.message);
  if (text) assert.match(e.message, text);
  return true;
};

type Layout = Record<string, "standalone" | "sync" | `satellite:${string}`>;

async function site(layout: Layout, opts: { offline?: string[]; inOffice?: string[]; fresh?: boolean } = {}) {
  if (opts.fresh !== false) await db.app.query("UPDATE cabinets SET status = 'removed'");
  const clientId = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [clientId, `C ${clientId.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Main')", [siteId, clientId]);
  const ids: Record<string, string> = {};
  for (const name of Object.keys(layout)) ids[name] = randomUUID();
  for (const [name, kind] of Object.entries(layout)) {
    const role = kind.startsWith("satellite") ? "satellite" : kind;
    await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, in_office, last_heartbeat_at)
                        VALUES ($1, $2, $3, $4, 'active', $5, 0, $6, CASE WHEN $7 = 1 THEN DATEADD(hour, -3, SYSUTCDATETIME()) ELSE SYSUTCDATETIME() END)`,
      [ids[name], siteId, name, role, OLD, opts.inOffice?.includes(name) ? 1 : 0, opts.offline?.includes(name) ? 1 : 0]);
  }
  for (const [name, kind] of Object.entries(layout))
    if (kind.startsWith("satellite:")) await db.app.query("UPDATE cabinets SET sync_cabinet_id = $2 WHERE id = $1", [ids[name], ids[kind.slice("satellite:".length)]]);
  return { clientId, siteId, ids };
}

async function pkg(): Promise<string> {
  const id = randomUUID();
  const [uploader] = (await db.app.query<{ id: string }>("SELECT id FROM users WHERE username = 'be.uploader'")).rows;
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, $2, '1.0.0', 'Vendor', 'driver', 'approved', $3, 1000, 'CN=Vendor', $4, $5, SYSUTCDATETIME())`,
    [id, `Driver ${id.slice(0, 8)}`, "ab".repeat(32), uploader!.id, admin]);
  return id;
}

const packageRollout = async (canaries: string[], over: Partial<PackageRolloutRequest> = {}) =>
  startPackageRollout(db.app, admin, { packageId: await pkg(), pilotCabinetIds: canaries, successRatePercent: 100, failureLimitPercent: 0, ...over }, null);
const agentRollout = (canaries: string[], over: Record<string, unknown> = {}) =>
  startRollout(db.app, admin, { version: VERSION, architecture: "windows-x64", pilotCabinetIds: canaries, successRatePercent: 100, failureLimitPercent: 0, ...over }, null);

const installs = async (rolloutId: string) => (await db.app.query<{ id: string; cabinet_id: string }>(
  "SELECT id, LOWER(CONVERT(nvarchar(36), cabinet_id)) AS cabinet_id FROM commands WHERE operation = 'package.install' AND bulk_id = $1", [rolloutId])).rows;
const sentTo = async (rolloutId: string) => (await installs(rolloutId)).map(c => c.cabinet_id).sort();
const ids = (...list: string[]) => list.map(x => x.toLowerCase()).sort();
async function answer(rolloutId: string, cabinetId: string, status: "succeeded" | "failed") {
  const command = (await installs(rolloutId)).find(c => c.cabinet_id === cabinetId.toLowerCase());
  assert.ok(command, `no install was sent to ${cabinetId}`);
  await db.app.query("UPDATE commands SET status = $2, result = $3, result_at = SYSUTCDATETIME() WHERE id = $1",
    [command.id, status, JSON.stringify({ commandId: command.id, status, ...(status === "failed" ? { error: { code: "install_failed", message: "The installer failed." } } : {}) })]);
}
const rollout = async (id: string) => (await listRollouts(db.app, "all", id))[0]!;
const batchOf = async (rolloutId: string) => new Map((await rolloutTargets(db.app, rolloutId)).map(t => [t.cabinet, t.batch]));

test("several canaries: the next batch waits for every one, a failed canary pauses the rollout by name, and a resume accepts it", async () => {
  const s = await site({ A: "standalone", B: "standalone", C: "standalone", D: "standalone" });
  const id = await packageRollout([s.ids.A!, s.ids.B!], { target: { kind: "site", id: s.siteId }, batches: [{ cabinets: 2 }] });
  assert.deepEqual(await sentTo(id), ids(s.ids.A!, s.ids.B!));
  assert.equal((await rollout(id)).batches[0]!.label, "2 canaries");
  await answer(id, s.ids.A!, "succeeded");
  await checkRollouts(db.app);
  assert.deepEqual([(await rollout(id)).currentBatch, (await installs(id)).length], [1, 2], "one canary of two is not enough");
  await answer(id, s.ids.B!, "failed");
  await checkRollouts(db.app);
  const paused = await rollout(id);
  assert.equal(paused.state, "paused");
  assert.match(paused.pausedReason ?? "", /^Paused automatically: canary B failed: The installer failed\./);
  assert.equal((await installs(id)).length, 2, "nothing reaches batch 2");
  await changeRollout(db.app, admin, id, "resume", null);
  assert.deepEqual(await sentTo(id), ids(s.ids.A!, s.ids.B!, s.ids.C!, s.ids.D!), "the resume accepted the failure and released batch 2");
});

test("the canaries are checked as one list: a repeat in another case, too many, one outside the target and one that cannot take it are refused by name", async () => {
  const s = await site({ A: "standalone", B: "standalone" });
  const other = await site({ Far: "standalone" }, { fresh: false });
  const target = { kind: "site" as const, id: s.siteId };
  await assert.rejects(packageRollout([s.ids.A!, s.ids.A!.toUpperCase()], { target }), refusedWith("duplicate_row"));
  await assert.rejects(packageRollout([], { target }), refusedWith("invalid_request"));
  await assert.rejects(packageRollout(Array.from({ length: 21 }, () => randomUUID()), { target }), refusedWith("invalid_request"));
  await assert.rejects(packageRollout([s.ids.A!, other.ids.Far!], { target }), refusedWith("pilot_outside_target", /Far is not/));
  await db.app.query("UPDATE cabinets SET agent_version = $2 WHERE id = $1", [s.ids.B, VERSION]);
  await assert.rejects(agentRollout([s.ids.A!, s.ids.B!], { target }), refusedWith("pilot_not_eligible", /canary B /));
  await assert.rejects(agentRollout([s.ids.A!, randomUUID()], { target }), refusedWith("pilot_not_eligible", /^every canary/));
  assert.equal((await listRollouts(db.app)).filter(r => r.state === "running").length, 0);
});

test("an offline agent canary is never skipped: past the offline day the next batch is still not offered, and it is once the canary is back and upgraded", async () => {
  const s = await site({ A: "standalone", B: "standalone" }, { offline: ["A"] });
  const id = await agentRollout([s.ids.A!], { target: { kind: "site", id: s.siteId } });
  await db.app.query("UPDATE rollouts SET batch_started_at = DATEADD(hour, -25, SYSUTCDATETIME()) WHERE id = $1", [id]);
  await checkRollouts(db.app);
  const [canary] = (await rolloutTargets(db.app, id)).filter(t => t.batch === 1);
  assert.deepEqual([canary!.state, canary!.outcome], ["pending", null]);
  assert.equal(await offerFor(db.app, s.ids.B!, OLD), null, "batch 2 is not offered while the canary is away");
  assert.equal(await offerFor(db.app, s.ids.A!, OLD), VERSION);
  assert.equal(await offerFor(db.app, s.ids.A!, VERSION), null);
  assert.equal(await offerFor(db.app, s.ids.B!, OLD), VERSION);
});

test("a sync cabinet is never planned after its satellites, whatever the batch sizes or the in-office cabinets", async () => {
  for (let i = 0; i < 4; i++) {
    const s = await site({ X: "standalone", S: "sync", T1: "satellite:S", T2: "satellite:S", U: "standalone" }, { inOffice: ["T1"] });
    for (const batches of [undefined, [{ cabinets: 1 }, { cabinets: 1 }, { cabinets: 1 }]]) {
      const id = await packageRollout([s.ids.X!], { target: { kind: "site", id: s.siteId }, ...(batches ? { batches } : {}) });
      const at = await batchOf(id);
      assert.ok(at.get("S")! <= at.get("T1")! && at.get("S")! <= at.get("T2")!, JSON.stringify([...at]));
      await changeRollout(db.app, admin, id, "stop", null);
    }
  }
});

test("satellites are sent nothing until their sync cabinet has succeeded and is back in contact", async () => {
  const s = await site({ X: "standalone", S: "sync", T1: "satellite:S", T2: "satellite:S" });
  const id = await packageRollout([s.ids.X!], { target: { kind: "site", id: s.siteId }, batches: [{ cabinets: 3 }] });
  await answer(id, s.ids.X!, "succeeded");
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(id), ids(s.ids.X!, s.ids.S!), "batch 2 starts with its sync cabinet alone");
  await answer(id, s.ids.S!, "succeeded");
  await db.app.query("UPDATE cabinets SET last_heartbeat_at = DATEADD(hour, -1, SYSUTCDATETIME()) WHERE id = $1", [s.ids.S]);
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(id), ids(s.ids.X!, s.ids.S!), "not while the sync cabinet is still restarting");
  await db.app.query("UPDATE cabinets SET last_heartbeat_at = SYSUTCDATETIME() WHERE id = $1", [s.ids.S]);
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(id), ids(s.ids.X!, s.ids.S!, s.ids.T1!, s.ids.T2!));
});

test("a satellite canary needs its sync cabinet among the canaries when that cabinet is in the rollout; on its own it is a one-cabinet job", async () => {
  const s = await site({ S: "sync", T1: "satellite:S", T2: "satellite:S" });
  const target = { kind: "site" as const, id: s.siteId };
  await assert.rejects(packageRollout([s.ids.T1!], { target }), refusedWith("canary_behind_sync", /canary T1 .* sync cabinet S /));
  const both = await packageRollout([s.ids.S!, s.ids.T1!], { target });
  assert.deepEqual(await sentTo(both), ids(s.ids.S!), "the satellite canary waits for the sync canary");
  await answer(both, s.ids.S!, "succeeded");
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(both), ids(s.ids.S!, s.ids.T1!));
  await answer(both, s.ids.T1!, "succeeded");
  await changeRollout(db.app, admin, both, "stop", null);

  const alone = await packageRollout([s.ids.T2!], { target: { kind: "cabinets", cabinetIds: [s.ids.T2!] } });
  assert.deepEqual(await sentTo(alone), ids(s.ids.T2!), "a sync cabinet outside the rollout holds nothing");
  await answer(alone, s.ids.T2!, "succeeded");
  await checkRollouts(db.app);
  assert.equal((await rollout(alone)).state, "completed");
});

test("satellites whose sync cabinet failed are skipped saying why, and the batch pauses below its rate instead of waiting for good", async () => {
  const s = await site({ X: "standalone", S: "sync", T1: "satellite:S", T2: "satellite:S" });
  const id = await packageRollout([s.ids.X!], { target: { kind: "site", id: s.siteId }, batches: [{ cabinets: 3 }], successRatePercent: 50, failureLimitPercent: 50 });
  await answer(id, s.ids.X!, "succeeded");
  await checkRollouts(db.app);
  await answer(id, s.ids.S!, "failed");
  await checkRollouts(db.app);
  const held = (await rolloutTargets(db.app, id)).filter(t => t.cabinet.startsWith("T"));
  assert.ok(held.every(t => t.state === "skipped" && /sync cabinet did not take/.test(t.message ?? "")), JSON.stringify(held));
  const r = await rollout(id);
  assert.equal(r.state, "paused");
  assert.match(r.pausedReason ?? "", /ended with 0 of 1 cabinet succeeded, below the 50% rate/);
  assert.deepEqual(await sentTo(id), ids(s.ids.X!, s.ids.S!));
});

test("two rollouts of different kinds never change one sync group at once, in either order", async () => {
  const s = await site({ S: "sync", T1: "satellite:S", Z: "standalone" });
  const agent = await agentRollout([s.ids.S!], { target: { kind: "cabinets", cabinetIds: [s.ids.S!] } });
  assert.equal(await offerFor(db.app, s.ids.S!, OLD), VERSION);
  const pack = await packageRollout([s.ids.T1!], { target: { kind: "cabinets", cabinetIds: [s.ids.T1!, s.ids.Z!] }, batches: [{ cabinets: 1 }] });
  assert.deepEqual(await sentTo(pack), [], "the satellite waits while its sync cabinet takes the agent");
  assert.equal(await offerFor(db.app, s.ids.S!, VERSION), null);
  assert.equal((await rollout(agent)).state, "completed");
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(pack), ids(s.ids.T1!));
  await answer(pack, s.ids.T1!, "succeeded");
  await changeRollout(db.app, admin, pack, "stop", null);

  await db.app.query("UPDATE cabinets SET agent_version = $1", [OLD]);
  const pack2 = await packageRollout([s.ids.T1!], { target: { kind: "cabinets", cabinetIds: [s.ids.T1!] } });
  assert.deepEqual(await sentTo(pack2), ids(s.ids.T1!));
  await agentRollout([s.ids.S!], { target: { kind: "cabinets", cabinetIds: [s.ids.S!] } });
  assert.equal(await offerFor(db.app, s.ids.S!, OLD), null, "the sync cabinet waits while its satellite installs the package");
  await answer(pack2, s.ids.T1!, "succeeded");
  await checkRollouts(db.app);
  assert.equal(await offerFor(db.app, s.ids.S!, OLD), VERSION);
});

test("a paused rollout sends nothing, and a resume carries on", async () => {
  const s = await site({ A: "standalone", B: "standalone" });
  const id = await packageRollout([s.ids.A!], { target: { kind: "site", id: s.siteId } });
  await answer(id, s.ids.A!, "succeeded");
  await changeRollout(db.app, admin, id, "pause", null);
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(id), ids(s.ids.A!));
  await changeRollout(db.app, admin, id, "resume", null);
  assert.deepEqual(await sentTo(id), ids(s.ids.A!, s.ids.B!));
});

test("the thresholds: a batch exactly at its rate and its limit moves on, one failure more pauses it, and no later batch is sent after the pause", async () => {
  const layout: Layout = { X: "standalone", B1: "standalone", B2: "standalone", B3: "standalone", B4: "standalone", L1: "standalone", L2: "standalone" };
  const run = async (failures: number) => {
    const s = await site(layout);
    const id = await packageRollout([s.ids.X!], { target: { kind: "site", id: s.siteId }, batches: [{ cabinets: 4 }], successRatePercent: 75, failureLimitPercent: 25 });
    await answer(id, s.ids.X!, "succeeded");
    await checkRollouts(db.app);
    const second = (await rolloutTargets(db.app, id)).filter(t => t.batch === 2).map(t => s.ids[t.cabinet]!);
    for (const [i, cabinet] of second.entries()) await answer(id, cabinet, i < failures ? "failed" : "succeeded");
    await checkRollouts(db.app);
    await checkRollouts(db.app);
    const out = { r: await rollout(id), third: (await rolloutTargets(db.app, id)).filter(t => t.batch === 3 && t.state !== "pending").length };
    await changeRollout(db.app, admin, id, "stop", null);
    return out;
  };
  const at = await run(1);
  assert.deepEqual([at.r.state, at.r.currentBatch, at.third], ["running", 3, 2], "3 of 4 is exactly 75%, and 1 of 4 exactly the 25% limit");
  const over = await run(2);
  assert.deepEqual([over.r.state, over.r.currentBatch, over.third], ["paused", 2, 0]);
  assert.match(over.r.pausedReason ?? "", /2 of 4 cabinets in batch 2 .* failed, above the 25% limit/);
});

test("a person scoped to one client sees that client's rollouts however many newer rollouts there are, and never the fleet's", async () => {
  const s = await site({ A: "standalone" });
  const mine = randomUUID();
  await db.app.query(`INSERT INTO rollouts (id, kind, version, architecture, state, current_batch, success_rate_percent, failure_limit_percent, started_by, [plan], started_at)
                      VALUES ($1, 'agent', $2, 'windows-x64', 'completed', 1, 95, 5, $3, $4, DATEADD(day, -3, SYSUTCDATETIME()))`,
    [mine, VERSION, admin, JSON.stringify({ target: { kind: "client", id: s.clientId }, batches: [] })]);
  await db.app.query(`INSERT INTO rollouts (id, kind, version, architecture, state, current_batch, success_rate_percent, failure_limit_percent, started_by, [plan], started_at)
                      SELECT NEWID(), 'agent', $1, 'windows-x64', 'completed', 1, 95, 5, $2, '{"target":{"kind":"fleet"},"batches":[]}', DATEADD(second, -n, DATEADD(day, -2, SYSUTCDATETIME()))
                        FROM (SELECT TOP (120) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects) x`, [VERSION, admin]);
  const all = await listRollouts(db.app);
  assert.equal(all.length, 100);
  assert.ok(!all.some(r => r.id.toLowerCase() === mine));
  const scoped = await listRollouts(db.app, [s.clientId.toUpperCase()]);
  assert.deepEqual(scoped.map(r => r.id.toLowerCase()), [mine]);
  assert.deepEqual(await listRollouts(db.app, [randomUUID()], mine), []);
  assert.deepEqual(await listRollouts(db.app, []), []);
});

test("a heartbeat never waits on a sync group another check holds: it is offered nothing this time, and next time it is", async () => {
  const s = await site({ S: "sync", T1: "satellite:S" });
  await agentRollout([s.ids.T1!], { target: { kind: "cabinets", cabinetIds: [s.ids.T1!] } });
  const started = Date.now();
  await transaction(db.app, async c => {
    await lock(c, `rollout-group:${s.ids.S!.toLowerCase()}`);
    assert.equal(await offerFor(db.app, s.ids.T1!, OLD), null);
  });
  assert.ok(Date.now() - started < 3_000, "the heartbeat did not wait for the lock");
  assert.equal(await offerFor(db.app, s.ids.T1!, OLD), VERSION);
});

test("a stopped rollout's change still in flight keeps its sync group busy until it is answered or expires", async () => {
  const s = await site({ S: "sync", T1: "satellite:S" });
  const pack = await packageRollout([s.ids.T1!], { target: { kind: "cabinets", cabinetIds: [s.ids.T1!] } });
  assert.deepEqual(await sentTo(pack), ids(s.ids.T1!));
  await changeRollout(db.app, admin, pack, "stop", null);
  await agentRollout([s.ids.S!], { target: { kind: "cabinets", cabinetIds: [s.ids.S!] } });
  assert.equal(await offerFor(db.app, s.ids.S!, OLD), null, "the queued install can still run");
  await db.app.query("UPDATE commands SET issued_at = DATEADD(minute, -5, SYSUTCDATETIME()), expires_at = DATEADD(second, -1, SYSUTCDATETIME()) WHERE bulk_id = $1", [pack]);
  assert.equal(await offerFor(db.app, s.ids.S!, OLD), VERSION, "once it can no longer start, the group is free");
  const agent = (await listRollouts(db.app)).find(r => r.state === "running" && r.kind === "agent")!;
  await changeRollout(db.app, admin, agent.id, "stop", null);

  const pack2 = await packageRollout([s.ids.T1!], { target: { kind: "cabinets", cabinetIds: [s.ids.T1!] } });
  assert.deepEqual(await sentTo(pack2), [], "the stopped agent rollout's offer may still be installing");
  await db.app.query("UPDATE rollout_targets SET offered_at = DATEADD(minute, -31, SYSUTCDATETIME()) WHERE rollout_id = $1", [agent.id]);
  await checkRollouts(db.app);
  assert.deepEqual(await sentTo(pack2), ids(s.ids.T1!));
});

test("the command line names several canaries with a repeated --pilot", async () => {
  const s = await site({ A: "standalone", B: "standalone", C: "standalone" });
  const key = randomBytes(32).toString("base64"), secret = totp.newSecret(), cliAdmin = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role, totp_enabled, totp_secret_enc) VALUES ($1, 'be.cli', 'CLI Admin', 'admin', 1, $2)",
    [cliAdmin, new SecretBox(key).seal(secret)]);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../src/cli.js", import.meta.url)), "rollout", "start", VERSION, "--architecture", "windows-x64",
    "--pilot", s.ids.A!, "--pilot", s.ids.B!.toUpperCase(), "--as", "be.cli", "--code", totp.code(secret, totp.stepAt(Date.now()))],
    { encoding: "utf8", env: { PATH: process.env.PATH, DATABASE_URL: db.appUrl, CONSOLE_SECRET_KEY: key, CABINET_CLI_SESSION_FILE: join(tempDir(), "none") } });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  const canaries = (await rolloutTargets(db.app, r.stdout.trim())).filter(t => t.batch === 1).map(t => t.cabinet).sort();
  assert.deepEqual(canaries, ["A", "B"]);
});

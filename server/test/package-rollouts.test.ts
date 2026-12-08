// Package rollouts (plan item 2.12, decision-log D164): an approved software-library package goes to a target in batches on the rollout
// engine. Batch 1 is the canary; each cabinet of a batch reached, and in contact, is sent package.install with the package's type and
// hash from the library; the next batch waits for the success rate; a refusal by the cabinet's own checks pauses it. A package rollout
// runs beside an agent rollout, never offers an agent version, and stops sending once the package is retired or writes are paused.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { consoleBodies } from "../src/contracts.js";
import { changeRollout, checkRollouts, listRollouts, offerFor, recordDownloadWait, rolloutTargets, startPackageRollout, type PackageRolloutRequest } from "../src/services/rollouts.js";
import { Refused } from "../src/services/errors.js";
import { Tx } from "../src/db/db.js";
import { addRelease, receiveReleasePackage, ReleaseKeys } from "../src/services/releases.js";
import { startRollout } from "../src/services/rollouts.js";
import { Readable } from "node:stream";
import { tempDir } from "./helpers.js";
import { keysFolder, makeRelease, releaseKey } from "./release-kit.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string, uploader: string;
const refusedWith = (code: string) => (e: unknown) => { assert.ok(e instanceof Refused, String(e)); assert.equal(e.code, code, e.message); return true; };
const SHA = "ab".repeat(32);

test.before(async () => {
  db = await createTestDatabase();
  [admin, uploader] = [randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'pr.admin', 'Package Admin', 'admin'), ($2, 'pr.uploader', 'Uploader', 'admin')", [admin, uploader]);
  // An agent release, for the agent rollout a package rollout runs beside.
  const key = releaseKey(), store = { dir: tempDir(), maxBytes: 1024 * 1024, keys: ReleaseKeys.fromFolder(keysFolder([key])) };
  const r = makeRelease(key, "0.4.0");
  await addRelease(db.app, store.keys, admin, r.manifest, r.signature, r.architecture, null);
  await receiveReleasePackage(db.app, store, admin, r.version, r.architecture, Readable.from([r.zip]));
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => {
  for (const r of await listRollouts(db.app)) if (r.state === "running" || r.state === "paused") await changeRollout(db.app, admin, r.id, "stop", null);
  await db.app.query("DELETE FROM settings WHERE [key] = 'writes.paused'");
});

async function pkg(state = "approved", type = "driver"): Promise<string> {
  const id = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, $2, '1.0.0', 'Vendor', $3, $4, $5, 1000, 'CN=Vendor', $6, $7, SYSUTCDATETIME())`,
    [id, `Scanner driver ${id.slice(0, 6)}`, type, state, SHA, uploader, admin]);
  return id;
}
/** Two sites of one client, each cabinet online unless named offline; earlier tests' cabinets are removed. */
async function fleet(siteA: number, siteB: number, offline: number[] = []) {
  await db.app.query("UPDATE cabinets SET status = 'removed'");
  const client = randomUUID(), a = randomUUID(), b = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [client, `C ${client.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $3, 'A'), ($2, $3, 'B')", [a, b, client]);
  const make = async (site: string, n: number, tag: string) => {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const id = randomUUID(); ids.push(id);
      await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                          VALUES ($1, $2, $3, 'standalone', 'active', '0.3.1', 0, CASE WHEN $4 = 1 THEN DATEADD(hour, -3, SYSUTCDATETIME()) ELSE SYSUTCDATETIME() END)`,
        [id, site, `${tag}${i}`, tag === "A" && offline.includes(i) ? 1 : 0]);
    }
    return ids;
  };
  return { client, siteA: a, siteB: b, a: await make(a, siteA, "A"), b: await make(b, siteB, "B") };
}
const start = (packageId: string, pilot: string, over: Partial<PackageRolloutRequest> = {}) =>
  startPackageRollout(db.app, admin, { packageId, pilotCabinetIds: [pilot], successRatePercent: 100, failureLimitPercent: 0, ...over }, null);
const installs = async (rolloutId: string) => (await db.app.query<{ id: string; cabinet_id: string; params: Record<string, unknown>; issued_by: string }>(
  "SELECT id, cabinet_id, params, issued_by FROM commands WHERE operation = 'package.install' AND bulk_id = $1", [rolloutId])).rows;
/** What the cabinet's answer does to its command (storeResult's part, which this test does not need the agent for). */
const answer = (commandId: string, status: "succeeded" | "failed" | "rejected", code?: string) => db.app.query(
  "UPDATE commands SET status = $2, result = $3, result_at = SYSUTCDATETIME() WHERE id = $1",
  [commandId, status, JSON.stringify({ commandId, status, ...(code ? { error: { code, message: `refused: ${code}` } } : {}) })]);
const rollout = async (id: string) => (await listRollouts(db.app)).find(r => r.id === id)!;

test("a site's package rollout sends the canary its install from the library, then the rest of the site once it succeeds, and nothing outside it", async () => {
  const f = await fleet(4, 2, [3]);
  const p = await pkg();
  const id = await start(p, f.a[0]!, { target: { kind: "site", id: f.siteA }, batches: [{ cabinets: 3 }] });
  const first = await installs(id);
  assert.deepEqual(first.map(c => c.cabinet_id.toLowerCase()), [f.a[0]!.toLowerCase()], "only the canary, before anything else");
  assert.deepEqual(first[0]!.params, { packageId: p, packageType: "driver", sha256: SHA }, "the type and hash come from the library");
  assert.equal(first[0]!.issued_by.toLowerCase(), admin, "issued in the starter's name");
  assert.deepEqual((await rollout(id)).package, { id: p, name: `Scanner driver ${p.slice(0, 6)}`, version: "1.0.0" });
  assert.equal((await rollout(id)).kind, "package");

  await answer(first[0]!.id, "succeeded");
  await checkRollouts(db.app);
  assert.equal((await rollout(id)).currentBatch, 2);
  const second = (await installs(id)).map(c => c.cabinet_id.toLowerCase()).sort();
  assert.deepEqual(second, [f.a[0]!, f.a[1]!, f.a[2]!].map(x => x.toLowerCase()).sort(), "batch 2's cabinets in contact; the offline one waits");
  assert.ok((await installs(id)).every(c => !f.b.map(x => x.toLowerCase()).includes(c.cabinet_id.toLowerCase())), "site B is sent nothing");
  for (const b of f.b) assert.equal(await offerFor(db.app, b, "0.3.1"), null, "a package rollout never offers an agent version");
});

test("a refusal by the cabinet's own checks pauses the rollout, recorded as refused with its check", async () => {
  const f = await fleet(3, 0);
  const id = await start(await pkg(), f.a[0]!, { target: { kind: "site", id: f.siteA } });
  const [canary] = await installs(id);
  await answer(canary!.id, "rejected", "signature_invalid");
  await checkRollouts(db.app);
  const r = await rollout(id);
  assert.equal(r.state, "paused");
  assert.match(r.pausedReason!, /canary A0 failed: refused: signature_invalid/);
  const t = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === f.a[0]!.toLowerCase())!;
  assert.deepEqual([t.state, t.outcome], ["failed", "refused"]);
  assert.equal((await installs(id)).length, 1, "nothing more was sent");
});

test("one package rollout at a time, beside an agent rollout; only an approved package; the canary inside the target; and not while writes are paused", async () => {
  const f = await fleet(2, 1);
  const p = await pkg();
  const agent = await startRollout(db.app, admin, { version: "0.4.0", architecture: "windows-x64", pilotCabinetIds: [f.b[0]!], successRatePercent: 100, failureLimitPercent: 0 }, null);
  const first = await start(p, f.a[0]!, { target: { kind: "site", id: f.siteA } });
  assert.deepEqual([(await rollout(agent)).state, (await rollout(first)).state], ["running", "running"], "a package rollout beside an agent rollout");
  await assert.rejects(start(await pkg(), f.b[0]!), refusedWith("rollout_active"));
  await changeRollout(db.app, admin, first, "stop", null);
  await changeRollout(db.app, admin, agent, "stop", null);
  await assert.rejects(start(await pkg("retired"), f.a[0]!), refusedWith("package_not_approved"));
  await assert.rejects(start(await pkg("uploaded"), f.a[0]!), refusedWith("package_not_approved"));
  await assert.rejects(start(randomUUID(), f.a[0]!), refusedWith("package_not_approved"));
  await assert.rejects(start(p, f.b[0]!, { target: { kind: "site", id: f.siteA } }), refusedWith("pilot_outside_target"));
  await db.app.query("INSERT INTO settings ([key], [value], changed_by) VALUES ('writes.paused', '{\"paused\":true,\"reason\":\"test\",\"by\":null,\"at\":null}', $1)", [admin]);
  await assert.rejects(start(p, f.a[0]!), refusedWith("writes_paused"));
  assert.equal((await db.app.query("SELECT 1 FROM rollouts WHERE kind = 'package' AND state IN ('running', 'paused')")).rowCount, 0);
});

test("a package retired during its rollout is sent no further, and the cabinets still waiting are closed with the reason", async () => {
  const f = await fleet(3, 0);
  const p = await pkg();
  const id = await start(p, f.a[0]!, { target: { kind: "site", id: f.siteA } });
  await db.app.query("UPDATE packages SET state = 'retired', retired_by = $2, retired_at = SYSUTCDATETIME() WHERE id = $1", [p, admin]);
  await answer((await installs(id))[0]!.id, "succeeded");
  await checkRollouts(db.app);
  assert.equal((await installs(id)).length, 1, "only the canary's install was ever sent");
  const waiting = (await rolloutTargets(db.app, id)).filter(t => t.cabinetId.toLowerCase() !== f.a[0]!.toLowerCase());
  assert.ok(waiting.length > 0 && waiting.every(t => t.state === "skipped" && /retired/.test(t.message ?? "")), JSON.stringify(waiting));
});

test("the contract takes a package and the rollout's target and batches, and refuses a release, a raw file or a path in their place", () => {
  const body = { packageId: randomUUID(), pilotCabinetIds: [randomUUID()], successRatePercent: 95, failureLimitPercent: 5, stepUpToken: "A".repeat(43) };
  assert.equal(consoleBodies.packageRolloutStart.is({ ...body, target: { kind: "client", id: randomUUID() }, batches: [{ percent: 10 }] }), true);
  for (const bad of [{ version: "0.4.0" }, { file: "TVqQAAMAAAAE" }, { packageId: "..\\..\\evil.sys" }, { packageId: "'; DROP TABLE packages; --" },
    { target: { kind: "site" } }, { batches: [{ cabinets: 0 }] }, { stepUpToken: undefined }])
    assert.equal(consoleBodies.packageRolloutStart.is({ ...body, ...bad }), false, JSON.stringify(bad));
});

test("no install reaches a later batch when the only canary is skipped by policy", async () => {
  const f = await fleet(2, 0, [0]);
  const id = await start(await pkg(), f.a[0]!, { batches: [{ cabinets: 1 }] });
  await db.app.query("UPDATE cabinets SET read_only = 1, last_heartbeat_at = SYSUTCDATETIME() WHERE id = $1", [f.a[0]]);
  await checkRollouts(db.app);
  await checkRollouts(db.app);
  assert.deepEqual(await installs(id), []);
  const [canary] = await rolloutTargets(db.app, id);
  assert.deepEqual([canary!.state, canary!.message], ["skipped", "The cabinet was installed read-only."]);
  const r = await rollout(id);
  assert.equal(r.currentBatch, 1);
  assert.equal(r.state, "paused");
  assert.match(r.pausedReason!, /read-only/);

  await db.app.query("UPDATE cabinets SET read_only = 0 WHERE id = $1", [f.a[0]]);
  await changeRollout(db.app, admin, id, "resume", null);
  await checkRollouts(db.app);
  assert.deepEqual((await installs(id)).map(c => c.cabinet_id.toLowerCase()), [f.a[0]]);
});

test("an out-of-contact canary is waited for past the offline day, and the next batch goes only once it is back and has succeeded", async () => {
  const f = await fleet(2, 0, [0]);
  const id = await start(await pkg(), f.a[0]!, { batches: [{ cabinets: 1 }] });
  await db.app.query("UPDATE rollouts SET batch_started_at = DATEADD(hour, -25, SYSUTCDATETIME()) WHERE id = $1", [id]);
  await checkRollouts(db.app);
  const [canary] = await rolloutTargets(db.app, id);
  assert.deepEqual([canary!.state, canary!.outcome], ["pending", null], "a canary is never skipped offline");
  assert.deepEqual([(await rollout(id)).currentBatch, (await installs(id)).length], [1, 0], "and nothing reaches batch 2");
  await db.app.query("UPDATE cabinets SET last_heartbeat_at = SYSUTCDATETIME() WHERE id = $1", [f.a[0]]);
  await checkRollouts(db.app);
  await answer((await installs(id))[0]!.id, "succeeded");
  await checkRollouts(db.app);
  assert.deepEqual((await installs(id)).map(c => c.cabinet_id.toLowerCase()).sort(), [f.a[0]!, f.a[1]!].map(x => x.toLowerCase()).sort());
});

test("package rollout start refuses a paused client, read-only cabinet, or inactive canary", async () => {
  const f = await fleet(2, 0);
  const p = await pkg();
  const cases = [
    ["UPDATE clients SET write_paused = 1 WHERE id = $1", f.client, "writes_paused", "writes are paused for the client of canary A0"],
    ["UPDATE cabinets SET read_only = 1 WHERE id = $1", f.a[0]!, "read_only_cabinet", "canary A0 was installed read-only"],
    ["UPDATE cabinets SET status = 'removed' WHERE id = $1", f.a[0]!, "pilot_not_eligible", "every canary must be an active cabinet"],
  ] as const;
  for (const [sql, id, code, message] of cases) {
    await db.app.query(sql, [id]);
    await assert.rejects(start(p, f.a[0]!), { code, status: 409, message });
    await db.app.query("UPDATE clients SET write_paused = 0 WHERE id = $1", [f.client]);
  }
});

test("policy skips record each cabinet's actual reason", async () => {
  const f = await fleet(2, 2);
  const id = await start(await pkg(), f.a[0]!, { batches: [{ cabinets: 3 }] });
  await answer((await installs(id))[0]!.id, "succeeded");
  await db.app.query("UPDATE clients SET write_paused = 1 WHERE id = $1", [f.client]);
  await db.app.query("UPDATE cabinets SET read_only = 1 WHERE id = $1", [f.b[0]]);
  await db.app.query("UPDATE cabinets SET status = 'removed' WHERE id = $1", [f.b[1]]);
  const otherClient = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [otherClient, otherClient]);
  await db.app.query("UPDATE sites SET client_id = $2 WHERE id = $1", [f.siteB, otherClient]);

  await checkRollouts(db.app);
  const targets = new Map((await rolloutTargets(db.app, id)).map(t => [t.cabinetId.toLowerCase(), t]));
  for (const [cabinet, message] of [[f.a[1]!, "Writes are paused for this client."],
    [f.b[0]!, "The cabinet was installed read-only."], [f.b[1]!, "The cabinet was removed."]]) {
    const target = targets.get(cabinet!)!;
    assert.deepEqual([target.state, target.message], ["skipped", message]);
  }
});

test("cabinet policy is checked again after the fleet pause check and before queueing", async t => {
  const f = await fleet(2, 0);
  const id = await start(await pkg(), f.a[0]!, { batches: [{ cabinets: 1 }] });
  await answer((await installs(id))[0]!.id, "succeeded");

  const query = Tx.prototype.query;
  t.mock.method(Tx.prototype, "query", async function (this: Tx, ...args: Parameters<typeof query>) {
    const result = await query.apply(this, args);
    if (args[0].includes("FROM settings WHERE [key] = 'writes.paused'"))
      await query.call(this, "UPDATE cabinets SET read_only = 1 WHERE id = $1", [f.a[1]]);
    return result;
  });

  await checkRollouts(db.app);
  assert.deepEqual((await installs(id)).map(c => c.cabinet_id.toLowerCase()), [f.a[0]]);
  const target = (await rolloutTargets(db.app, id)).find(t => t.batch === 2)!;
  assert.deepEqual([target.state, target.message], ["skipped", "The cabinet was installed read-only."]);
});

test("a start that races past the active package pre-check gets the usual 409 refusal, not a raw error", async t => {
  const f = await fleet(1, 0);
  const packageId = await pkg();
  const req: PackageRolloutRequest = { packageId, pilotCabinetIds: [f.a[0]!], successRatePercent: 100, failureLimitPercent: 0 };
  const query = Tx.prototype.query;
  t.mock.method(Tx.prototype, "query", async function (this: Tx, ...args: Parameters<typeof query>) {
    if (args[0].includes("FROM rollouts WHERE kind = 'package'")) return { rows: [], rowCount: 0 } as never;
    return query.apply(this, args);
  });
  const expected = { code: "rollout_active", status: 409, message: "another package rollout is running or paused; finish or stop it first" };

  await startPackageRollout(db.app, admin, req, null);

  await assert.rejects(startPackageRollout(db.app, uploader, req, null), (e: unknown) => {
    assert.ok(e instanceof Refused, `the race escaped as ${String(e)}`);
    assert.deepEqual({ code: e.code, status: e.status, message: e.message }, expected);
    return true;
  });
  const running = (await listRollouts(db.app)).filter(r => r.kind === "package" && (r.state === "running" || r.state === "paused"));
  assert.equal(running.length, 1);
});

test("a cabinet refused a download slot waits, shown as waiting, and is sent the install again once its wait is over", async () => {
  const f = await fleet(2, 0);
  const id = await start(await pkg(), f.a[0]!, { target: { kind: "site", id: f.siteA } });
  const [first] = await installs(id);
  await recordDownloadWait(db.app, f.a[0]!, "package", new Date(Date.now() + 120_000));
  await recordDownloadWait(db.app, f.a[0]!, "agent", new Date(Date.now() + 999_000));
  let canary = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === f.a[0]!.toLowerCase())!;
  assert.equal(canary.state, "offered");
  assert.ok(canary.downloadWaitUntil && Math.abs(Date.parse(canary.downloadWaitUntil) - Date.now() - 120_000) < 5_000, "the package wait, not the agent one");

  await answer(first!.id, "failed", "busy");
  await checkRollouts(db.app);
  canary = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === f.a[0]!.toLowerCase())!;
  assert.deepEqual([canary.state, canary.outcome, canary.message], ["pending", null, "Waiting for a download slot."], "waiting, not failed");
  assert.equal((await rollout(id)).state, "running", "a busy canary does not pause the rollout");
  assert.equal((await installs(id)).length, 1, "nothing is sent again during the wait");

  await db.app.query("UPDATE rollout_targets SET download_wait_until = DATEADD(second, -1, SYSUTCDATETIME()) WHERE rollout_id = $1", [id]);
  await checkRollouts(db.app);
  const again = await installs(id);
  assert.equal(again.length, 2, "a new install once the wait is over");
  assert.ok(again.some(c => c.id !== first!.id), "a new command, not the old one again");
  canary = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === f.a[0]!.toLowerCase())!;
  assert.deepEqual([canary.state, canary.downloadWaitUntil], ["offered", null]);
});

test("an agent upgrade's outcome timeout counts from the last wait for a download slot, not from the offer", async () => {
  const f = await fleet(1, 0);
  const id = await startRollout(db.app, admin, { version: "0.4.0", architecture: "windows-x64", pilotCabinetIds: [f.a[0]!], successRatePercent: 100, failureLimitPercent: 0 }, null);
  assert.equal(await offerFor(db.app, f.a[0]!, "0.3.1"), "0.4.0");
  await db.app.query("UPDATE rollout_targets SET offered_at = DATEADD(minute, -45, SYSUTCDATETIME()) WHERE rollout_id = $1", [id]);
  await recordDownloadWait(db.app, f.a[0]!, "agent", new Date(Date.now() - 20 * 60_000));
  await checkRollouts(db.app);
  const target = () => rolloutTargets(db.app, id).then(t => t[0]!);
  assert.equal((await target()).state, "offered", "waited 20 minutes ago: still within its 30");
  await recordDownloadWait(db.app, f.a[0]!, "agent", new Date(Date.now() - 31 * 60_000));
  await checkRollouts(db.app);
  assert.deepEqual([(await target()).state, (await target()).outcome], ["failed", "timed_out"]);
});

test("a rollout whose rate is met does not complete while a cabinet waits for a download slot: that cabinet gets its second try", async () => {
  const f = await fleet(3, 0);
  const id = await start(await pkg(), f.a[0]!, { target: { kind: "site", id: f.siteA }, batches: [{ cabinets: 2 }], successRatePercent: 50 });
  await answer((await installs(id))[0]!.id, "succeeded");
  await checkRollouts(db.app);
  const second = (await installs(id)).filter(c => c.cabinet_id.toLowerCase() !== f.a[0]!.toLowerCase());
  assert.equal(second.length, 2);
  const [done, busy] = second as [typeof second[0], typeof second[0]];
  await answer(done.id, "succeeded");
  await answer(busy.id, "failed", "busy");
  await checkRollouts(db.app);
  const waiting = () => rolloutTargets(db.app, id).then(t => t.find(x => x.cabinetId.toLowerCase() === busy.cabinet_id.toLowerCase())!);
  assert.equal((await rollout(id)).state, "running", "half the batch succeeded, but one cabinet is still waiting");
  assert.deepEqual([(await waiting()).state, (await waiting()).message], ["pending", "Waiting for a download slot."]);

  await db.app.query("UPDATE rollout_targets SET download_wait_until = DATEADD(second, -1, SYSUTCDATETIME()) WHERE rollout_id = $1 AND cabinet_id = $2", [id, busy.cabinet_id]);
  await checkRollouts(db.app);
  const retry = (await installs(id)).find(c => c.cabinet_id.toLowerCase() === busy.cabinet_id.toLowerCase() && c.id !== busy.id);
  assert.ok(retry, "its second try");
  await answer(retry!.id, "succeeded");
  await checkRollouts(db.app);
  assert.equal((await rollout(id)).state, "completed");
  assert.equal((await waiting()).state, "succeeded");
});

test("a cabinet that went offline while it waited for a download slot does not hold the rollout open once its wait is over", async () => {
  const f = await fleet(3, 0);
  const id = await start(await pkg(), f.a[0]!, { target: { kind: "site", id: f.siteA }, batches: [{ cabinets: 2 }], successRatePercent: 50 });
  await answer((await installs(id))[0]!.id, "succeeded");
  await checkRollouts(db.app);
  const [done, busy] = (await installs(id)).filter(c => c.cabinet_id.toLowerCase() !== f.a[0]!.toLowerCase());
  assert.ok(done && busy);
  await answer(done.id, "succeeded");
  await answer(busy.id, "failed", "busy");
  await checkRollouts(db.app);
  assert.equal((await rollout(id)).state, "running");
  await db.app.query("UPDATE cabinets SET last_heartbeat_at = DATEADD(hour, -2, SYSUTCDATETIME()) WHERE id = $1", [busy.cabinet_id]);
  await db.app.query("UPDATE rollout_targets SET download_wait_until = DATEADD(second, -1, SYSUTCDATETIME()) WHERE rollout_id = $1 AND cabinet_id = $2", [id, busy.cabinet_id]);
  await checkRollouts(db.app);
  assert.equal((await rollout(id)).state, "completed");
  const t = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === busy.cabinet_id.toLowerCase())!;
  assert.deepEqual([t.state, t.outcome], ["skipped", "offline"]);
});

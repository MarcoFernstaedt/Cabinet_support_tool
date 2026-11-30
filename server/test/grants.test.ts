import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { issueStepUpToken } from "../src/auth/stepup.js";
import { paramsHash } from "../src/auth/canonical.js";
import { consoleBodies } from "../src/contracts.js";
import { ABILITIES, abilitiesOf, grantedClients, holds, setGrants, type Grant } from "../src/services/grants.js";
import { changeRollout, checkRollouts, listRollouts, rolloutsInScope, startPackageRollout, upgradeCandidates } from "../src/services/rollouts.js";
import { Refused } from "../src/services/errors.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string, uploader: string, tech: string;
const refusedWith = (code: string) => (e: unknown) => { assert.ok(e instanceof Refused, String(e)); assert.equal(e.code, code, e.message); return true; };
const grant = async (userId: string, grants: Grant[]) =>
  setGrants(db.app, admin, userId, grants, await issueStepUpToken(db.app, admin, "user.grants", userId, paramsHash({ grants })));
const techHolder = () => ({ userId: tech, role: "tier1" as const });

test.before(async () => {
  db = await createTestDatabase();
  [admin, uploader, tech] = [randomUUID(), randomUUID(), randomUUID()];
  await db.app.query(`INSERT INTO users (id, username, name, role) VALUES ($1, 'g.admin', 'Grant Admin', 'admin'), ($2, 'g.uploader', 'Uploader', 'admin'),
                      ($3, 'g.tech', 'Tess Tech', 'tier1')`, [admin, uploader, tech]);
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => {
  for (const r of await listRollouts(db.app)) if (r.state === "running" || r.state === "paused") await changeRollout(db.app, admin, r.id, "stop", null);
  await db.app.query("DELETE FROM user_grants");
});

async function client(cabinets = 2): Promise<{ clientId: string; siteId: string; ids: string[] }> {
  const clientId = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [clientId, `C ${clientId.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Main')", [siteId, clientId]);
  const ids: string[] = [];
  for (let i = 0; i < cabinets; i++) {
    const id = randomUUID(); ids.push(id);
    await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                        VALUES ($1, $2, $3, 'standalone', 'active', '0.5.0', 0, SYSUTCDATETIME())`, [id, siteId, `K${i}`]);
  }
  return { clientId, siteId, ids };
}
async function pkg(): Promise<string> {
  const id = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, $5, '1.0.0', 'Vendor', 'driver', 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [id, "ab".repeat(32), uploader, admin, `Scanner driver ${id.slice(0, 8)}`]);
  return id;
}

test("a grant covers its client, a grant for every client covers all of them, and nothing else is held", async () => {
  const a = await client(0), b = await client(0);
  assert.deepEqual(await abilitiesOf(db.app, techHolder()), []);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", [a.clientId]), false);
  await grant(tech, [{ ability: "runRollouts", clientId: a.clientId }]);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", [a.clientId]), true);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", [a.clientId.toUpperCase()]), true, "an id in upper case is the same client");
  assert.equal(await holds(db.app, techHolder(), "runRollouts", [a.clientId, b.clientId]), false, "every client the work reaches must be covered");
  assert.equal(await holds(db.app, techHolder(), "runRollouts", "all"), false);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", []), false, "an empty scope is not a scope");
  assert.equal(await holds(db.app, techHolder(), "configureCabinets", [a.clientId]), false);
  await grant(tech, [{ ability: "runRollouts", clientId: null }]);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", "all"), true);
  assert.deepEqual(await abilitiesOf(db.app, { userId: admin, role: "admin" }), [...ABILITIES], "an Admin holds every ability");
  await db.app.query("UPDATE users SET status = 'disabled' WHERE id = $1", [tech]);
  assert.equal(await holds(db.app, techHolder(), "runRollouts", "all"), false, "a disabled account holds nothing");
  await db.app.query("UPDATE users SET status = 'active' WHERE id = $1", [tech]);
});

test("setting grants needs a code for that exact list, a real client and a real account, and replaces what was there", async () => {
  const a = await client(0);
  const list: Grant[] = [{ ability: "runRollouts", clientId: a.clientId }];
  await assert.rejects(setGrants(db.app, admin, tech, list, "A".repeat(43)), refusedWith("step_up_required"));
  await assert.rejects(grant(tech, [{ ability: "runRollouts", clientId: randomUUID() }]), refusedWith("not_found"));
  await assert.rejects(grant(randomUUID(), list), refusedWith("not_found"));
  await assert.rejects(setGrants(db.app, admin, tech, list, await issueStepUpToken(db.app, admin, "user.grants", tech, paramsHash({ grants: [] }))), refusedWith("step_up_required"), "a code for another list");
  await assert.rejects(grant(tech, [{ ability: "runRollouts", clientId: a.clientId.toLowerCase() }, { ability: "runRollouts", clientId: a.clientId.toUpperCase() }]),
    refusedWith("grant_listed_twice"), "the same client in two letter cases is one grant named twice");
  await grant(tech, list);
  await grant(tech, [{ ability: "sendPackages", clientId: null }]);
  assert.deepEqual(await abilitiesOf(db.app, techHolder()), ["sendPackages"], "the new list replaces the old one");
  for (const bad of [{ grants: [{ ability: "admin", clientId: null }] }, { grants: [{ ability: "runRollouts", clientId: "../../etc" }] }, { grants: [] }])
    assert.equal(consoleBodies.userGrantsSet.is(bad), false, JSON.stringify(bad));
});

test("a Tier 1 granted Run rollouts for a client starts and pauses a rollout there, and nowhere else", async () => {
  const mine = await client(2), other = await client(1);
  const p = await pkg();
  const start = (target: { kind: "site"; id: string } | { kind: "fleet" }, pilot: string) =>
    startPackageRollout(db.app, tech, { packageId: p, pilotCabinetId: pilot, successRatePercent: 100, failureLimitPercent: 0, target }, null);
  await assert.rejects(start({ kind: "site", id: mine.siteId }, mine.ids[0]!), refusedWith("ability_required"), "nothing is held yet");
  await grant(tech, [{ ability: "runRollouts", clientId: mine.clientId }]);
  await assert.rejects(start({ kind: "site", id: other.siteId }, other.ids[0]!), refusedWith("ability_required"), "another client's site is refused");
  await assert.rejects(start({ kind: "fleet" }, mine.ids[0]!), refusedWith("ability_required"), "the fleet needs a grant for every client");
  const id = await start({ kind: "site", id: mine.siteId }, mine.ids[0]!);
  await changeRollout(db.app, tech, id, "pause", null);
  assert.equal((await listRollouts(db.app)).find(r => r.id === id)!.state, "paused");
  await grant(tech, []);
  await assert.rejects(changeRollout(db.app, tech, id, "resume", null), refusedWith("ability_required"));
});

test("a rollout whose starter loses the grant pauses at the next check, saying why, and sends nothing more", async () => {
  const mine = await client(3);
  await grant(tech, [{ ability: "runRollouts", clientId: mine.clientId }]);
  const id = await startPackageRollout(db.app, tech, { packageId: await pkg(), pilotCabinetId: mine.ids[0]!, successRatePercent: 100, failureLimitPercent: 0,
    target: { kind: "site", id: mine.siteId } }, null);
  const [canary] = (await db.app.query<{ id: string }>("SELECT id FROM commands WHERE bulk_id = $1", [id])).rows;
  await db.app.query("UPDATE commands SET status = 'succeeded', result = $2, result_at = SYSUTCDATETIME() WHERE id = $1",
    [canary!.id, JSON.stringify({ commandId: canary!.id, status: "succeeded" })]);
  await grant(tech, []);
  await checkRollouts(db.app);
  const r = (await listRollouts(db.app)).find(x => x.id === id)!;
  assert.equal(r.state, "paused");
  assert.match(r.pausedReason ?? "", /can no longer run rollouts/);
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE bulk_id = $1", [id])).rowCount, 1, "only the canary's install was ever sent");
});

test("someone granted Run rollouts for one client sees only that client's rollouts and cabinets, never another's or the fleet's", async () => {
  const mine = await client(1), theirs = await client(1);
  const start = (c: typeof mine, target: { kind: "site"; id: string } | { kind: "fleet" }) =>
    pkg().then(p => startPackageRollout(db.app, admin, { packageId: p, pilotCabinetId: c.ids[0]!, successRatePercent: 100, failureLimitPercent: 0, target }, null));
  const own = await start(mine, { kind: "site", id: mine.siteId });
  await changeRollout(db.app, admin, own, "stop", null);
  const other = await start(theirs, { kind: "site", id: theirs.siteId });
  await changeRollout(db.app, admin, other, "stop", null);
  const fleet = await start(mine, { kind: "fleet" });
  await changeRollout(db.app, admin, fleet, "stop", null);
  await grant(tech, [{ ability: "runRollouts", clientId: mine.clientId }]);
  const scope = await grantedClients(db.app, techHolder(), "runRollouts");
  assert.deepEqual(scope, [mine.clientId.toLowerCase()]);
  const seen = (await rolloutsInScope(db.app, scope)).map(r => r.id);
  assert.ok(seen.includes(own), "its own client's rollout");
  assert.ok(!seen.includes(other) && !seen.includes(fleet), "not another client's, not the fleet's");
  const candidates = (await upgradeCandidates(db.app, scope)).map(k => k.id.toLowerCase());
  assert.deepEqual(candidates, [mine.ids[0]!.toLowerCase()]);
  assert.deepEqual(await upgradeCandidates(db.app, []), [], "no grant, no cabinets");
  assert.equal(await grantedClients(db.app, { userId: admin, role: "admin" }, "runRollouts"), "all");
});

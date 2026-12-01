import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { paramsHash } from "../src/auth/canonical.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import { approvalById, approvalRequired, decideApproval, listApprovals, needsApproval, requestApproval, sweepApprovals, type Person } from "../src/services/approvals.js";
import { setGrants, type Grant } from "../src/services/grants.js";
import { changeRollout, listRollouts, type PackageRolloutRequest } from "../src/services/rollouts.js";
import { Refused } from "../src/services/errors.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string, uploader: string;
let tech: Person, lead: Person, lead2: Person, boss: Person;
const refusedWith = (code: string) => (e: unknown) => { assert.ok(e instanceof Refused, String(e)); assert.equal(e.code, code, e.message); return true; };

test.before(async () => {
  db = await createTestDatabase();
  [admin, uploader] = [randomUUID(), randomUUID()];
  tech = { userId: randomUUID(), role: "tier1" };
  lead = { userId: randomUUID(), role: "tier2" };
  lead2 = { userId: randomUUID(), role: "tier2" };
  boss = { userId: admin, role: "admin" };
  await db.app.query(`INSERT INTO users (id, username, name, role) VALUES ($1, 'a.admin', 'Ada Admin', 'admin'), ($2, 'a.uploader', 'Uploader', 'admin'),
                      ($3, 'a.tech', 'Tess Tech', 'tier1'), ($4, 'a.lead', 'Lee Lead', 'tier2'), ($5, 'a.lead2', 'Lou Lead', 'tier2')`,
    [admin, uploader, tech.userId, lead.userId, lead2.userId]);
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => {
  for (const r of await listRollouts(db.app)) if (r.state === "running" || r.state === "paused") await changeRollout(db.app, admin, r.id, "stop", null);
  await db.app.query("DELETE FROM user_grants");
});

const grant = async (userId: string, grants: Grant[]) =>
  setGrants(db.app, admin, userId, grants, await issueStepUpToken(db.app, admin, "user.grants", userId, paramsHash({ grants })));

async function site(cabinets = 2) {
  const clientId = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [clientId, `C ${clientId.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [siteId, clientId]);
  const ids: string[] = [];
  for (let i = 0; i < cabinets; i++) ids.push(await cabinet(siteId, `K${i}`));
  const pkg = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, $2, '2.1.0', 'Vendor', 'driver', 'approved', $3, 1000, 'CN=Vendor', $4, $5, SYSUTCDATETIME())`,
    [pkg, `Scanner driver ${pkg.slice(0, 6)}`, "ab".repeat(32), uploader, admin]);
  const req: PackageRolloutRequest = { packageId: pkg, pilotCabinetIds: [ids[0]!], successRatePercent: 100, failureLimitPercent: 0, target: { kind: "site", id: siteId } };
  return { clientId, siteId, ids, pkg, req };
}
async function cabinet(siteId: string, name: string): Promise<string> {
  const id = randomUUID();
  await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                      VALUES ($1, $2, $3, 'standalone', 'active', '0.5.0', 0, SYSUTCDATETIME())`, [id, siteId, name]);
  return id;
}
const ask = async (who: Person, req: PackageRolloutRequest, reason = "Scanner drops at North") =>
  requestApproval(db.app, who, "packageRollout", req, "change", reason, { token: await issueStepUpToken(db.app, who.userId, "rollout.start", "fleet"), params: undefined });
const decide = async (who: Person, id: string, decision: "approve" | "deny", reason = "Checked with the client") =>
  decideApproval(db.app, who, id, decision, reason, await issueStepUpToken(db.app, who.userId, "approval.decide", id, paramsHash({ decision, reason })));
const rolloutsOf = async (pkg: string) => (await listRollouts(db.app)).filter(r => r.package?.id === pkg.toLowerCase());

test("the decision table: Tier 1 asks, Tier 2 asks only for a client or the fleet, an Admin never, and a skip ability lifts it below a client", () => {
  assert.equal(approvalRequired("tier1", false, false), true);
  assert.equal(approvalRequired("tier1", true, false), false);
  assert.equal(approvalRequired("tier1", true, true), true, "a client or the fleet always asks");
  assert.equal(approvalRequired("tier2", false, false), false);
  assert.equal(approvalRequired("tier2", false, true), true);
  assert.equal(approvalRequired("admin", false, true), false);
});

test("a skip ability lifts the approval only for the clients it was granted for, and only for its own risk level", async () => {
  const alpha = await site(1), bravo = await site(1);
  await grant(tech.userId, [{ ability: "runRollouts", clientId: null }, { ability: "skipApprovalChange", clientId: alpha.clientId }]);
  assert.equal(await needsApproval(db.app, tech, "change", alpha.req.target), false);
  assert.equal(await needsApproval(db.app, tech, "change", bravo.req.target), true, "a skip for one client does not reach another");
  assert.equal(await needsApproval(db.app, tech, "high", alpha.req.target), true, "skipping changes does not skip high-risk work");
  assert.equal(await needsApproval(db.app, tech, "change", { kind: "cabinets", cabinetIds: [alpha.ids[0]!, bravo.ids[0]!] }), true, "every client the work reaches must be covered");
});

test("a Tier 1 request waits for a Tier 2, who approves with a reason and a code; the rollout then starts in the requester's name", async () => {
  const s = await site();
  await grant(tech.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  assert.equal(await needsApproval(db.app, tech, "change", s.req.target), true);
  const id = await ask(tech, s.req);
  assert.equal((await rolloutsOf(s.pkg)).length, 0, "nothing starts on asking");
  const pending = await approvalById(db.app, lead, id);
  assert.deepEqual([pending.state, pending.cabinets, pending.reason], ["pending", 2, "Scanner drops at North"]);
  assert.ok((await listApprovals(db.app, tech)).some(a => a.id === id), "the requester sees their own request");
  assert.ok(!(await listApprovals(db.app, { userId: randomUUID(), role: "tier1" })).some(a => a.id === id), "another Tier 1 does not");
  await assert.rejects(approvalById(db.app, { userId: randomUUID(), role: "tier1" }, id), refusedWith("not_found"));
  const done = await decide(lead, id, "approve");
  assert.equal(done.state, "executed");
  const [rollout] = await rolloutsOf(s.pkg);
  assert.ok(rollout && done.resultId === rollout.id.toLowerCase(), "the rollout is linked to the request");
  assert.equal(rollout.startedBy.id.toLowerCase(), tech.userId.toLowerCase(), "and started in the requester's name");
  await assert.rejects(decide(lead2, id, "approve"), refusedWith("approval_closed"), "an approval runs once");
});

test("a denial carries its reason to the requester, and nobody decides their own request", async () => {
  const s = await site();
  await grant(lead.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  const id = await ask(lead, { ...s.req, target: { kind: "client", id: s.clientId } });
  await assert.rejects(decide(lead, id, "approve"), refusedWith("not_yourself"));
  const denied = await decide(lead2, id, "deny", "Wait for the Friday window");
  assert.deepEqual([denied.state, denied.decisionReason, denied.decidedBy?.name], ["denied", "Wait for the Friday window", "Lou Lead"]);
  assert.equal((await rolloutsOf(s.pkg)).length, 0);
});

test("an Admin decides only once the request has gone to Admins, and a code for another decision is refused", async () => {
  const s = await site();
  await grant(tech.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  const id = await ask(tech, s.req);
  await assert.rejects(decide(boss, id, "approve"), refusedWith("approval_not_yet"));
  await assert.rejects(decideApproval(db.app, lead, id, "approve", "ok", await issueStepUpToken(db.app, lead.userId, "approval.decide", id, paramsHash({ decision: "deny", reason: "ok" }))),
    refusedWith("step_up_required"));
  await db.app.query("UPDATE approval_requests SET escalate_at = DATEADD(second, -1, SYSUTCDATETIME()) WHERE id = $1", [id]);
  assert.equal((await sweepApprovals(db.app)).escalated, 1);
  assert.equal((await approvalById(db.app, boss, id)).escalated, true);
  assert.equal((await decide(boss, id, "approve")).state, "executed");
});

test("a request whose site gained a cabinet is out of date and starts nothing; a lapsed one cannot be decided", async () => {
  const s = await site();
  await grant(tech.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  const stale = await ask(tech, s.req);
  await cabinet(s.siteId, "Added later");
  const out = await decide(lead, stale, "approve");
  assert.equal(out.state, "stale");
  assert.equal((await rolloutsOf(s.pkg)).length, 0);

  const lapsed = await ask(tech, s.req);
  await db.app.query("UPDATE approval_requests SET expires_at = DATEADD(second, -1, SYSUTCDATETIME()) WHERE id = $1", [lapsed]);
  assert.equal((await sweepApprovals(db.app)).expired, 1);
  await assert.rejects(decide(lead, lapsed, "approve"), refusedWith("approval_closed"));
});

test("two approvals at the same moment start one rollout", async () => {
  const s = await site();
  await grant(tech.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  const id = await ask(tech, s.req);
  const results = await Promise.allSettled([decide(lead, id, "approve"), decide(lead2, id, "approve")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal((await rolloutsOf(s.pkg)).length, 1);
});

test("an approval for someone whose grant was withdrawn meanwhile fails without starting anything", async () => {
  const s = await site();
  await grant(tech.userId, [{ ability: "runRollouts", clientId: s.clientId }]);
  const id = await ask(tech, s.req);
  await grant(tech.userId, []);
  const out = await decide(lead, id, "approve");
  assert.equal(out.state, "failed");
  assert.match(out.outcome ?? "", /Run rollouts/);
  assert.equal((await rolloutsOf(s.pkg)).length, 0);
});

test("a request for a client the requester cannot run rollouts at is refused when asked, and nothing is queued", async () => {
  const alpha = await site(1), bravo = await site(1);
  await grant(tech.userId, [{ ability: "runRollouts", clientId: alpha.clientId }]);
  await assert.rejects(ask(tech, bravo.req), refusedWith("ability_required"));
  assert.equal((await db.app.query("SELECT 1 FROM approval_requests WHERE requested_by = $1 AND request_body LIKE $2", [tech.userId, `%${bravo.pkg}%`])).rowCount, 0);
  assert.equal((await approvalById(db.app, lead, await ask(tech, alpha.req))).state, "pending", "its own client is still asked for");
});

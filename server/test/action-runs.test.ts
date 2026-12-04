import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { paramsHash } from "../src/auth/canonical.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import type { ActionPropose } from "@mashura/cabinet-contracts/types";
import { capabilityDigest, noteCapabilities } from "../src/services/capabilities.js";
import { setGrants, type Grant } from "../src/services/grants.js";
import { decideAction, proposeAction } from "../src/services/actions.js";
import { decideApproval, needsApproval, requestApproval, type Person } from "../src/services/approvals.js";
import { actionRunById, advanceActionRun, runAction, type RunActionRequest } from "../src/services/action-runs.js";
import { Refused } from "../src/services/errors.js";
import { storeResult } from "../src/services/commands.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string, author: string, clientId: string, siteId: string, cabinetId: string;
const AGENT = "0.5.0";
const refusedWith = (code: string, text?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof Refused, String(e)); assert.equal(e.code, code, e.message); if (text) assert.match(e.message, text); return true;
};

test.before(async () => {
  db = await createTestDatabase();
  [admin, author] = [randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'ar.admin', 'Ada Admin', 'admin'), ($2, 'ar.author', 'Al Author', 'admin')", [admin, author]);
  clientId = randomUUID(); siteId = randomUUID(); cabinetId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Acme')", [clientId]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [siteId, clientId]);
  await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                      VALUES ($1, $2, 'ICU 1', 'standalone', 'active', $3, 0, SYSUTCDATETIME())`, [cabinetId, siteId, AGENT]);
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => { await db.app.query("DELETE FROM user_grants"); });

const sign = async (b: ActionPropose): Promise<string> => {
  const id = await proposeAction(db.app, author, { ...b, name: `${b.name} ${randomBytes(3).toString("hex")}` });
  await decideAction(db.app, admin, id, "sign", "ok", await issueStepUpToken(db.app, admin, "action.decide", id, paramsHash({ decision: "sign", reason: "ok" })));
  return id;
};
const runWith = async (userId: string, req: RunActionRequest) =>
  runAction(db.app, userId, req, await issueStepUpToken(db.app, userId, "action.run", req.cabinetId));
const grant = async (userId: string, grants: Grant[]) =>
  setGrants(db.app, admin, userId, grants, await issueStepUpToken(db.app, admin, "user.grants", userId, paramsHash({ grants })));
const stepCommand = async (runId: string) => (await db.app.query<{ id: string; operation: string }>(
  "SELECT TOP (1) LOWER(CONVERT(nvarchar(36), id)) AS id, operation FROM commands WHERE bulk_id = $1 AND status IN ('queued', 'delivered') ORDER BY issued_at DESC", [runId])).rows[0];
async function answer(runId: string, status: "succeeded" | "failed", code?: string) {
  const c = await stepCommand(runId);
  assert.ok(c, "a step command should be waiting");
  await db.app.query("UPDATE commands SET status = $2, result = $3, result_at = SYSUTCDATETIME() WHERE id = $1",
    [c.id, status, JSON.stringify({ commandId: c.id, status, ...(code ? { error: { code, message: `the step ${code}` } } : {}) })]);
  await advanceActionRun(db.app, runId);
  return c.operation;
}

const twoStep: ActionPropose = { name: "Steady the clock",
  parameters: [{ name: "which", label: "USB setting", kind: "choice", choices: [{ value: "usb_selective_suspend", label: "USB suspend" }, { value: "fast_startup", label: "Fast startup" }] }],
  steps: [{ operation: "services.list", params: {} }, { operation: "power.set", params: { setting: { fromParameter: "which" }, enabled: false } }] };

test("an Admin runs a signed action: the steps go in order, each after the last answered, and the run shows them", async () => {
  const id = await sign(twoStep);
  const runId = await runWith(admin, { actionId: id, cabinetId, values: { which: "usb_selective_suspend" } });
  let v = await actionRunById(db.app, runId);
  assert.deepEqual([v!.state, v!.steps.map(s => s.state)], ["running", ["offered", "pending"]], "only the first step is sent");
  assert.equal(v!.action, (await db.app.query<{ name: string }>("SELECT name FROM actions WHERE id = $1", [id])).rows[0]!.name, "the run view carries the action name");
  assert.equal(await answer(runId, "succeeded"), "services.list");
  v = await actionRunById(db.app, runId);
  assert.deepEqual([v!.state, v!.steps.map(s => s.state)], ["running", ["succeeded", "offered"]], "the second step follows the first");
  const sent = (await db.app.query<{ params: { setting: string; enabled: boolean } }>("SELECT params FROM commands WHERE bulk_id = $1 AND operation = 'power.set'", [runId])).rows[0]!;
  assert.deepEqual(sent.params, { setting: "usb_selective_suspend", enabled: false }, "the parameter was filled from the value");
  assert.equal(await answer(runId, "succeeded"), "power.set");
  v = await actionRunById(db.app, runId);
  assert.deepEqual([v!.state, v!.steps.map(s => s.state)], ["succeeded", ["succeeded", "succeeded"]]);
});

test("a step that the cabinet refuses fails the run there, naming the step, and nothing more is sent", async () => {
  const id = await sign(twoStep);
  const runId = await runWith(admin, { actionId: id, cabinetId, values: { which: "fast_startup" } });
  await answer(runId, "succeeded");
  await answer(runId, "failed", "unsupported");
  const v = await actionRunById(db.app, runId);
  assert.equal(v!.state, "failed");
  assert.match(v!.message ?? "", /Step 2 \(power.set\) failed/);
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE bulk_id = $1", [runId])).rowCount, 2, "no third command");
});

test("values are checked against the action's parameters before anything is sent", async () => {
  const id = await sign(twoStep);
  await assert.rejects(runWith(admin, { actionId: id, cabinetId, values: { which: "off" } }), refusedWith("invalid_values", /USB setting/));
  await assert.rejects(runWith(admin, { actionId: id, cabinetId, values: {} }), refusedWith("invalid_values", /needs a value/));
  assert.equal((await db.app.query("SELECT 1 FROM action_runs WHERE action_id = $1", [id])).rowCount, 0, "no run was created");
});

test("a retired or unsigned action cannot run, and a step the cabinet's report does not cover is refused before the first command", async () => {
  const proposed = await proposeAction(db.app, author, { ...twoStep, name: `Pending ${randomBytes(3).toString("hex")}` });
  await assert.rejects(runWith(admin, { actionId: proposed, cabinetId, values: { which: "fast_startup" } }), refusedWith("not_signed"));

  const restricted = randomUUID();
  await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                      VALUES ($1, $2, 'Old agent', 'standalone', 'active', $3, 0, SYSUTCDATETIME())`, [restricted, siteId, AGENT]);
  const restart = await sign({ name: "Reboot", steps: [{ operation: "system.restart", params: { mode: "restart" } }] });
  const report = { operations: ["system.info", "services.list"], packageTypes: ["driver", "msi"], os: { product: "windows11", build: 22631, revision: 4460 }, architecture: "windows-x64" };
  await noteCapabilities(db.app, restricted, AGENT, capabilityDigest(report as never), report as never);
  await assert.rejects(runWith(admin, { actionId: restart, cabinetId: restricted, values: {} }), refusedWith("operation_unsupported", /step 1 \(system.restart\)/));
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE cabinet_id = $1", [restricted])).rowCount, 0, "nothing was sent");
});

test("running needs the ability for the action's risk, scoped to the cabinet's client", async () => {
  const tech = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'ar.tech', 'Tess Tech', 'tier1')", [tech]);
  const id = await sign(twoStep);
  await assert.rejects(runWith(tech, { actionId: id, cabinetId, values: { which: "fast_startup" } }), refusedWith("ability_required"));
  await grant(tech, [{ ability: "runChangeActions", clientId }, { ability: "skipApprovalChange", clientId }]);
  const runId = await runWith(tech, { actionId: id, cabinetId, values: { which: "fast_startup" } });
  assert.equal((await actionRunById(db.app, runId))!.startedBy.id, tech.toLowerCase());
});

test("a Tier 1 without the skip ability waits for approval; a Tier 2's approval runs it in the Tier 1's name", async () => {
  const tech = randomUUID(), lead = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'ar.t1', 'Tess', 'tier1'), ($2, 'ar.t2', 'Lee', 'tier2')", [tech, lead]);
  await grant(tech, [{ ability: "runChangeActions", clientId }]);
  const person: Person = { userId: tech, role: "tier1" };
  const id = await sign(twoStep);
  const target = { kind: "cabinets" as const, cabinetIds: [cabinetId] };
  assert.equal(await needsApproval(db.app, person, "change", target), true);
  const approvalId = await requestApproval(db.app, person, "actionRun", { actionId: id.toLowerCase(), cabinetId, values: { which: "fast_startup" }, target },
    "change", "USB drops on this cabinet", { token: await issueStepUpToken(db.app, tech, "action.run", cabinetId), params: undefined });
  assert.equal((await db.app.query("SELECT 1 FROM action_runs WHERE action_id = $1", [id])).rowCount, 0, "nothing runs on asking");
  const done = await decideApproval(db.app, { userId: lead, role: "tier2" }, approvalId, "approve", "checked",
    await issueStepUpToken(db.app, lead, "approval.decide", approvalId, paramsHash({ decision: "approve", reason: "checked" })));
  assert.equal(done.state, "executed");
  const runId = done.resultId!;
  const v = await actionRunById(db.app, runId);
  assert.equal(v!.startedBy.id, tech.toLowerCase(), "the run is in the Tier 1's name");
  assert.equal(v!.state, "running");
});

test("a step that starts or stops a service reaches only the cabinet's approved programs", async () => {
  const id = await sign({ name: "Restart a service",
    parameters: [{ name: "svc", label: "Service", kind: "service" }],
    steps: [{ operation: "service.control", params: { name: { fromParameter: "svc" }, action: "restart" } }] });
  await assert.rejects(runWith(admin, { actionId: id, cabinetId, values: { svc: "Spooler" } }),
    (e) => { assert.ok(e instanceof Refused); assert.match(e.message, /approved/); return true; }, "no approved list, so nothing is sent");
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE operation = 'service.control'")).rowCount, 0);
});

test("a read-only action runs even while writes are paused fleet-wide", async () => {
  const id = await sign({ name: "Look", steps: [{ operation: "services.list", params: {} }, { operation: "system.info", params: {} }] });
  await db.app.query("INSERT INTO settings ([key], [value], changed_by) VALUES ('writes.paused', '{\"paused\":true,\"reason\":\"t\",\"by\":null,\"at\":null}', $1)", [admin]);
  try {
    const runId = await runWith(admin, { actionId: id, cabinetId, values: {} });
    assert.equal((await actionRunById(db.app, runId))!.state, "running", "a run of reads is not blocked by the write pause");
  } finally { await db.app.query("DELETE FROM settings WHERE [key] = 'writes.paused'"); }
});

test("only an Admin can run an action that shuts a cabinet down", async () => {
  const tech = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'ar.shut', 'Sam', 'tier2')", [tech]);
  await grant(tech, [{ ability: "runHighActions", clientId }, { ability: "skipApprovalHigh", clientId }]);
  const id = await sign({ name: "Shut down", steps: [{ operation: "system.restart", params: { mode: "shutdown" } }] });
  const restartsBefore = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM commands WHERE operation = 'system.restart'")).rows[0]!.n);
  await assert.rejects(runWith(tech, { actionId: id, cabinetId, values: {} }), refusedWith("forbidden", /shut a cabinet down/));
  assert.equal(Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM commands WHERE operation = 'system.restart'")).rows[0]!.n), restartsBefore, "nothing was sent");
  const runId = await runWith(admin, { actionId: id, cabinetId, values: {} });
  assert.equal((await actionRunById(db.app, runId))!.state, "running", "an Admin may");
});

test("every step's parameters are checked against the operation before the first is sent", async () => {
  const id = await sign({ name: "Adapter",
    parameters: [{ name: "nic", label: "Adapter", kind: "adapter" }],
    steps: [{ operation: "system.info", params: {} }, { operation: "network.renewLease", params: { interfaceIndex: { fromParameter: "nic" } } }] });
  const infoBefore = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM commands WHERE operation = 'system.info'")).rows[0]!.n);
  await assert.rejects(runWith(admin, { actionId: id, cabinetId, values: { nic: 2147483648 } }), refusedWith("invalid_values", /step 2 \(network.renewLease\)/));
  assert.equal(Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM commands WHERE operation = 'system.info'")).rows[0]!.n), infoBefore, "not even the first step was sent");
});

test("a step whose result has follow-up work runs it and still advances the run", async () => {
  const id = await sign({ name: "List", steps: [{ operation: "processes.list", params: {} }, { operation: "system.info", params: {} }] });
  const transitionsBefore = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM health_transitions WHERE cabinet_id = $1", [cabinetId])).rows[0]!.n);
  const runId = await runWith(admin, { actionId: id, cabinetId, values: {} });
  const c = (await db.app.query<{ id: string }>("SELECT TOP (1) LOWER(CONVERT(nvarchar(36), id)) AS id FROM commands WHERE bulk_id = $1 AND operation = 'processes.list'", [runId])).rows[0]!;
  await db.app.query("UPDATE commands SET status = 'delivered', delivered_at = SYSUTCDATETIME() WHERE id = $1", [c.id]);
  await storeResult(db.app, cabinetId, { commandId: c.id, status: "succeeded", output: { processes: [], sampleMilliseconds: 10, truncated: false }, finishedAt: new Date().toISOString() } as never);
  const v = await actionRunById(db.app, runId);
  assert.deepEqual([v!.steps[0]!.state, v!.steps[1]!.state], ["succeeded", "offered"], "the run advanced after processes.list, whose follow-up also runs");
  const transitionsAfter = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM health_transitions WHERE cabinet_id = $1", [cabinetId])).rows[0]!.n);
  assert.equal(transitionsAfter, transitionsBefore + 1, "the processes.list follow-up judged the cabinet before the run advanced");
});

test("a step the server fills takes its scanner IDs from the settings, not the action", async () => {
  const report = { operations: ["peripheral.status"], packageTypes: ["driver", "msi"], os: { product: "windows11", build: 22631, revision: 4460 }, architecture: "windows-x64" };
  await noteCapabilities(db.app, cabinetId, AGENT, capabilityDigest(report as never), report as never);
  await db.app.query("UPDATE cabinets SET scanner_hardware_ids = N'[\"SCANNER-1\"]' WHERE id = $1", [cabinetId]);
  const id = await sign({ name: "Fingerprint", steps: [{ operation: "peripheral.status", params: {} }] });
  const runId = await runWith(admin, { actionId: id, cabinetId, values: {} });
  const sent = (await db.app.query<{ params: { hardwareIds?: string[] } }>("SELECT params FROM commands WHERE bulk_id = $1 AND operation = 'peripheral.status'", [runId])).rows[0]!;
  assert.deepEqual(sent.params.hardwareIds, ["SCANNER-1"], "the run fills the scanner IDs the console settings name");
});

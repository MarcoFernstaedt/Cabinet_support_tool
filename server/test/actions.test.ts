import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ActionPropose } from "@mashura/cabinet-contracts/types";
import { paramsHash } from "../src/auth/canonical.js";
import { hashPassword } from "../src/auth/passwords.js";
import { SecretBox } from "../src/auth/secrets.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import * as totp from "../src/auth/totp.js";
import { consoleBodies } from "../src/contracts.js";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { ACTION_CATALOG, actionById, checkAction, decideAction, proposeAction, retireAction } from "../src/services/actions.js";
import { Refused } from "../src/services/errors.js";
import { NULL_BINARY } from "../src/db/db.js";
import { createTestDatabase, startFeed, type TestDatabase } from "./database.js";
import { firstCookie, tempDir } from "./helpers.js";

const ORIGIN = "https://console.test";
const secrets = new SecretBox(randomBytes(32).toString("base64"));
let db: TestDatabase;
let app: FastifyInstance;
let stream: ResultStream;
let author: string, signer: string;

const refusedWith = (code: string, text?: RegExp) => (e: unknown) => {
  assert.ok(e instanceof Refused, String(e));
  assert.equal(e.code, code, e.message);
  if (text) assert.match(e.message, text);
  return true;
};

async function person(role: "tier1" | "tier2" | "admin") {
  const id = randomUUID(), username = `${role}.${randomBytes(3).toString("hex")}`, password = "correct horse battery staple", secret = totp.newSecret();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                      VALUES ($1, $2, $3, $4, $5, 0, 1, $6, 1)`, [id, username, `Test ${username}`, role, await hashPassword(password), secrets.seal(secret) ?? NULL_BINARY]);
  return { id, username, password, secret };
}

test.before(async () => {
  db = await createTestDatabase();
  stream = new ResultStream(await startFeed(db), db.app);
  await stream.start();
  app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: await developmentIssuingKey(tempDir()), origin: ORIGIN, stream, logger: false });
  author = (await person("admin")).id;
  signer = (await person("admin")).id;
});
test.after(async () => { await app.close(); await stream.stop(); await db.drop(); });

const restartService: ActionPropose = {
  name: "Restart a service", description: "Restarts the service the person picks.",
  parameters: [{ name: "service", label: "Service", kind: "service" }, { name: "how", label: "How", kind: "choice", choices: [{ value: "restart", label: "Restart" }, { value: "start", label: "Start" }] }],
  steps: [{ operation: "services.list", params: {} }, { operation: "service.control", params: { name: { fromParameter: "service" }, action: { fromParameter: "how" } } }],
};
const named = (b: ActionPropose, name = `${b.name} ${randomBytes(3).toString("hex")}`): ActionPropose => ({ ...b, name });
const decide = async (who: string, id: string, decision: "sign" | "reject", reason = "Checked every step") =>
  decideAction(db.app, who, id, decision, reason, await issueStepUpToken(db.app, who, "action.decide", id, paramsHash({ decision, reason })));
const retire = async (who: string, id: string) => retireAction(db.app, who, id, await issueStepUpToken(db.app, who, "action.retire", id));

test("an action is signed only by a second Admin, with a code for that exact decision, and its risk is the server's", async () => {
  const id = await proposeAction(db.app, author, named(restartService));
  const proposed = await actionById(db.app, id);
  assert.deepEqual([proposed.state, proposed.risk, proposed.fleetAllowed, proposed.version], ["proposed", "high", false, 1]);
  await assert.rejects(decide(author, id, "sign"), refusedWith("not_yourself"));
  await assert.rejects(decideAction(db.app, signer, id, "sign", "ok", await issueStepUpToken(db.app, signer, "action.decide", id, paramsHash({ decision: "reject", reason: "ok" }))),
    refusedWith("step_up_required"), "a code for another decision");
  const signed = await decide(signer, id, "sign");
  assert.deepEqual([signed.state, signed.decidedBy?.id, signed.decisionReason], ["signed", signer.toLowerCase(), "Checked every step"]);
  await assert.rejects(decide(signer, id, "reject"), refusedWith("not_pending"));
});

test("the risk is the highest step's: reads alone may go fleet-wide, a click-confirmed change is a change, and a declared risk is refused", async () => {
  const reads = await proposeAction(db.app, author, named({ name: "Look around", steps: [{ operation: "system.info", params: {} }, { operation: "services.list", params: {} }] }));
  assert.deepEqual([(await actionById(db.app, reads)).risk, (await actionById(db.app, reads)).fleetAllowed], ["read", true]);
  assert.equal(checkAction({ name: "x", steps: [{ operation: "system.info", params: {} }, { operation: "time.sync", params: {} }] }), "change");
  assert.equal(checkAction({ name: "x", steps: [{ operation: "time.sync", params: {} }, { operation: "system.restart", params: { mode: "restart" } }] }), "high");
  assert.equal(consoleBodies.actionPropose.is({ ...restartService, risk: "read" }), false, "an author cannot label an action");
  assert.equal(consoleBodies.actionPropose.is({ name: "x", steps: [{ operation: "shell.run", params: { command: "whoami" } }] }), false);
});

test("every step is checked against its operation with each possible value of its parameters, and each refusal names the step", async () => {
  const one = (steps: ActionPropose["steps"], parameters: ActionPropose["parameters"] = []) => () => checkAction({ name: "x", parameters, steps });
  const how = (a: string, b: string, name = "how") => [{ name, label: "How", kind: "choice" as const, choices: [{ value: a, label: a }, { value: b, label: b }] as [{ value: string; label: string }, { value: string; label: string }] }];
  const cases: [() => unknown, RegExp][] = [
    [one([{ operation: "network.setIp", params: { interfaceIndex: 1, mode: "dhcp" } }]), /step 1: network.setIp cannot be used in an action/],
    [one([{ operation: "process.end", params: { processId: 4, name: "x" } }]), /cannot be used in an action/],
    [one([{ operation: "service.control", params: { name: "Spooler", action: { fromParameter: "missing" } } }]), /not a parameter of this action/],
    [one([{ operation: "time.sync", params: {} }], how("a", "b")), /"How" is not used by any step/],
    [one([{ operation: "service.control", params: { name: "Spooler", action: { fromParameter: "how" } } }], how("restart", "reboot")), /with "How" set to "reboot": the parameters do not fit service.control/],
    [one([{ operation: "service.control", params: { name: { fromParameter: "how" }, action: "restart" } }], how("restart", "start")), /needs a service picked when it runs/],
    [one([{ operation: "service.control", params: { name: "Spooler", action: { fromParameter: "svc" } } }], [{ name: "svc", label: "Svc", kind: "service" }]), /needs a fixed value, a choice or a number/],
    [one([{ operation: "network.renewLease", params: { interfaceIndex: 3 } }]), /picked when the action runs/],
    [one([{ operation: "system.restart", params: { mode: "restart", delaySeconds: { fromParameter: "wait" } } }], [{ name: "wait", label: "Wait", kind: "number", minimum: 0, maximum: 9999 }]),
      /with "Wait" set to 9999: the parameters do not fit system.restart/],
    [one([{ operation: "system.restart", params: { mode: "restart", delaySeconds: { fromParameter: "wait" } } }], [{ name: "wait", label: "Wait", kind: "number", minimum: 60, maximum: 0 }]), /minimum above its maximum/],
    [one([{ operation: "time.sync", params: {} }], [...how("a", "b"), ...how("c", "d")]), /declared twice/],
    [one([{ operation: "firewall.applyPolicy", params: { profile: "public" } }]), /has no parameter "profile"/],
    [one([{ operation: "time.setZone", params: { timeZoneId: "Mars Standard Time" } }]), /step 1: the parameters do not fit time.setZone/],
    [one([{ operation: "time.sync", params: {} }, { operation: "service.control", params: { name: "Spooler", action: "restart", force: true } }]), /step 2: service.control has no parameter "force"/],
  ];
  for (const [run, text] of cases) assert.throws(run, refusedWith("invalid_action", text), String(text));
  await assert.rejects(proposeAction(db.app, author, named({ name: "Install", steps: [{ operation: "package.install", params: { packageId: randomUUID() } }] })), refusedWith("package_not_approved"));
});

test("a new version takes over only once it is signed; names are unique among signed actions; a retired action can be replaced", async () => {
  const v1 = await proposeAction(db.app, author, named({ name: "Flush DNS", steps: [{ operation: "network.flushDns", params: {} }] }, "Flush DNS"));
  await decide(signer, v1, "sign");
  await assert.rejects(proposeAction(db.app, author, { name: "flush dns", steps: [{ operation: "time.sync", params: {} }] }), refusedWith("name_taken"), "case does not make a new name");
  const v2 = await proposeAction(db.app, author, { name: "Flush DNS", replaces: v1, steps: [{ operation: "network.flushDns", params: {} }, { operation: "dns.cache", params: {} }] });
  assert.deepEqual([(await actionById(db.app, v1)).state, (await actionById(db.app, v2)).version], ["signed", 2], "the old version stays in force while the new one waits");
  await decide(signer, v2, "sign");
  assert.equal((await actionById(db.app, v1)).state, "superseded");
  await assert.rejects(proposeAction(db.app, author, { name: "Flush DNS", replaces: v1, steps: [{ operation: "time.sync", params: {} }] }), refusedWith("not_signed"));
  await retire(author, v2);
  assert.equal((await actionById(db.app, v2)).state, "retired");
  await assert.rejects(retire(author, v2), refusedWith("not_signed"));
  const other = await proposeAction(db.app, author, { name: "Flush DNS", steps: [{ operation: "network.flushDns", params: {} }] });
  assert.equal((await decide(signer, other, "sign")).state, "signed", "the name is free again once the signed one is retired");
});

test("the Actions routes are for Admins only, check every body against its contract, and offer only the operations an action may use", async () => {
  const call = async (method: "GET" | "POST", url: string, body?: unknown, cookie?: string) => {
    const r = await app.inject({ method, url, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      ...(body !== undefined ? { payload: JSON.stringify(body) } : {}), remoteAddress: "10.9.8.7" });
    return { status: r.statusCode, body: JSON.parse(r.body || "null"), cookie: firstCookie(r.headers["set-cookie"]) };
  };
  const signIn = async (p: Awaited<ReturnType<typeof person>>) => {
    const r = await call("POST", "/api/auth/login", { username: p.username, password: p.password });
    await call("POST", "/api/auth/totp", { code: totp.code(p.secret, totp.stepAt(Date.now())) }, r.cookie!);
    return r.cookie!;
  };
  const u = randomUUID();
  const routes: ["GET" | "POST", string, unknown?][] = [["GET", "/api/admin/actions"], ["GET", "/api/admin/actions/catalog"], ["GET", `/api/admin/actions/${u}`],
    ["POST", "/api/admin/actions", restartService], ["POST", `/api/admin/actions/${u}/decide`, {}], ["POST", `/api/admin/actions/${u}/retire`, {}]];
  const lead = await signIn(await person("tier2"));
  for (const [method, url, body] of routes) {
    assert.equal((await call(method, url, body, lead)).status, 403, `tier2 ${method} ${url}`);
    assert.equal((await call(method, url, body)).status, 401, `signed out ${method} ${url}`);
  }
  const boss = await signIn(await person("admin"));
  assert.equal((await call("POST", "/api/admin/actions", { ...restartService, risk: "read" }, boss)).status, 400);
  assert.equal((await call("POST", "/api/admin/actions", { ...restartService, steps: [{ operation: "service.control", params: { name: { fromParameter: "service", or: "x" } } }] }, boss)).status, 400);
  const created = await call("POST", "/api/admin/actions", named(restartService), boss);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal((await call("GET", `/api/admin/actions/${created.body.id}`, undefined, boss)).body.risk, "high");
  const offered = (await call("GET", "/api/admin/actions/catalog", undefined, boss)).body as typeof ACTION_CATALOG;
  assert.ok(!offered.some(o => o.operation === "network.setIp" || o.operation === "process.end" || o.operation === "firewall.setRule"));
  assert.deepEqual(offered.find(o => o.operation === "service.control")?.fields.map(f => [f.name, f.type]), [["name", "service"], ["action", "choice"]]);
});

test("the newest signed version wins: an older waiting version cannot be signed once a newer one is, and a retired action can be versioned again", async () => {
  const v1 = await proposeAction(db.app, author, named({ name: "Sync time", steps: [{ operation: "time.sync", params: {} }] }, `Sync time ${randomBytes(3).toString("hex")}`));
  const name = (await actionById(db.app, v1)).name;
  await decide(signer, v1, "sign");
  const v2 = await proposeAction(db.app, author, { name, replaces: v1, steps: [{ operation: "time.sync", params: {} }, { operation: "time.status", params: {} }] });
  const v3 = await proposeAction(db.app, author, { name, replaces: v1, steps: [{ operation: "time.sync", params: {} }, { operation: "dns.cache", params: {} }] });
  await decide(signer, v3, "sign");
  await assert.rejects(decide(signer, v2, "sign"), refusedWith("not_newest"), "an older waiting version cannot displace a newer signed one");
  assert.deepEqual([(await actionById(db.app, v3)).state, (await actionById(db.app, v1)).state], ["signed", "superseded"]);
  await retire(author, v3);
  const v4 = await proposeAction(db.app, author, { name, replaces: v3, steps: [{ operation: "time.sync", params: {} }] });
  assert.equal((await actionById(db.app, v4)).version, 4, "a retired action takes a new version in the same series");
  assert.equal((await decide(signer, v4, "sign")).state, "signed");
});

test("two Admins signing two waiting versions at the same moment leave the newest signed, never an older one", async () => {
  const v1 = await proposeAction(db.app, author, named({ name: "Cache", steps: [{ operation: "dns.cache", params: {} }] }, `Cache ${randomBytes(3).toString("hex")}`));
  const name = (await actionById(db.app, v1)).name;
  await decide(signer, v1, "sign");
  const v2 = await proposeAction(db.app, author, { name, replaces: v1, steps: [{ operation: "dns.cache", params: {} }, { operation: "time.status", params: {} }] });
  const v3 = await proposeAction(db.app, author, { name, replaces: v1, steps: [{ operation: "dns.cache", params: {} }, { operation: "system.info", params: {} }] });
  const results = await Promise.allSettled([decide(signer, v3, "sign"), decide(signer, v2, "sign")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length >= 1, true);
  const states = await Promise.all([v1, v2, v3].map(id => actionById(db.app, id).then(a => a.state)));
  assert.equal(states[2], "signed", `the newest version is the signed one (${results.map(r => r.status === "rejected" ? String(r.reason) : "signed").join("; ")})`);
  assert.ok(states[1] !== "signed", "the older waiting version is never left signed");
  assert.equal((await db.app.query("SELECT COUNT(*) AS n FROM actions WHERE name = $1 AND state = 'signed'", [name])).rows[0].n, 1, "exactly one signed version");
});

test("an invalid step's reason reaches the client, naming the step", async () => {
  await assert.rejects(
    proposeAction(db.app, author, named({ name: "Bad", steps: [{ operation: "time.setZone", params: { timeZoneId: "Mars Standard Time" } }] })),
    (e) => { assert.ok(e instanceof Refused); assert.equal(e.code, "invalid_action"); assert.match(String((e.extra ?? {}).reason), /step 1: the parameters do not fit time.setZone/); return true; });
});

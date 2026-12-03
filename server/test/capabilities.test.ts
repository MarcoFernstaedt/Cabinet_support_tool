import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SCHEMA_DIR } from "@mashura/cabinet-contracts/load";
import { catalog } from "../src/contracts.js";
import { capabilitiesOf, capabilityDigest, noteCapabilities, shortfall, UNREPORTED_OPERATIONS, type AgentCapabilities } from "../src/services/capabilities.js";
import { issueCommand, queueBulkCommand } from "../src/services/commands.js";
import { bulkApply, bulkTargets, setFleetPolicy } from "../src/services/firewall-policy.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import { paramsHash } from "../src/auth/canonical.js";
import { plan } from "../src/services/fleet-jobs.js";
import { changeRollout, checkRollouts, listRollouts, rolloutTargets, startPackageRollout } from "../src/services/rollouts.js";
import { cabinet as cabinetDetail } from "../src/services/fleet.js";
import { Refused } from "../src/services/errors.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let admin: string, uploader: string;
const refusedWith = (code: string) => (e: unknown) => { assert.ok(e instanceof Refused, String(e)); assert.equal(e.code, code, e.message); return true; };
const vectors = (JSON.parse(readFileSync(join(dirname(SCHEMA_DIR), "vectors", "capability-digest-vectors.json"), "utf8")) as
  { vectors: { name: string; capabilities: AgentCapabilities; digest: string }[] }).vectors;
const report = (over: Partial<AgentCapabilities> = {}): AgentCapabilities => ({
  operations: [...UNREPORTED_OPERATIONS] as AgentCapabilities["operations"], packageTypes: ["driver", "msi"],
  os: { product: "windows11", build: 22631, revision: 4460 }, architecture: "windows-x64", ...over,
});

test.before(async () => {
  db = await createTestDatabase();
  [admin, uploader] = [randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'cap.admin', 'Capability Admin', 'admin'), ($2, 'cap.uploader', 'Uploader', 'admin')", [admin, uploader]);
});
test.after(async () => { await db.drop(); });
test.afterEach(async () => {
  for (const r of await listRollouts(db.app)) if (r.state === "running" || r.state === "paused") await changeRollout(db.app, admin, r.id, "stop", null);
});

async function site(count: number): Promise<{ siteId: string; ids: string[] }> {
  const client = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [client, `C ${client.slice(0, 6)}`]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Main')", [siteId, client]);
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = randomUUID(); ids.push(id);
    await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                        VALUES ($1, $2, $3, 'standalone', 'active', '0.5.0', 0, SYSUTCDATETIME())`, [id, siteId, `K${i}`]);
  }
  return { siteId, ids };
}
const reportFor = async (cabinetId: string, r: AgentCapabilities, agentVersion = "0.5.0") =>
  assert.equal(await noteCapabilities(db.app, cabinetId, agentVersion, capabilityDigest(r), r), false);

test("the digest is the one the agent computes, for every shared vector, and ignores order", () => {
  for (const v of vectors) assert.equal(capabilityDigest(v.capabilities), v.digest, v.name);
  const r = report();
  assert.equal(capabilityDigest({ ...r, operations: [...r.operations].reverse(), packageTypes: [...r.packageTypes].reverse() }), capabilityDigest(r));
  assert.notEqual(capabilityDigest({ ...r, os: { ...r.os, revision: 4461 } }), capabilityDigest(r), "a Windows update changes the report");
});

test("a cabinet without a report is held to what agents had before reporting, and one with a report to that report", () => {
  for (const op of UNREPORTED_OPERATIONS) assert.ok(catalog.has(op as never), `${op} is a catalog operation`);
  assert.equal(shortfall(null, { operation: "system.info" }), null);
  assert.equal(shortfall(null, { operation: "package.install", packageType: "msi" }), null);
  assert.match(shortfall(null, { operation: "actions.run" })!, /has not reported support for actions\.run/);
  assert.match(shortfall(report({ operations: ["system.info"] }), { operation: "services.list" })!, /does not support services\.list/);
  assert.match(shortfall(report({ packageTypes: ["driver"] }), { operation: "package.install", packageType: "msi" })!, /does not support msi packages/);
  assert.equal(shortfall(report(), { operation: "package.install", packageType: "driver" }), null);
});

test("a package's supported Windows versions leave out a reporting cabinet whose Windows is not one of them, never one that has not reported", () => {
  const win11 = report({ os: { product: "windows11", build: 22631, revision: 4460 } });
  const win10 = report({ os: { product: "windows10", build: 19045, revision: 5131 } });
  const server = report({ os: { product: "windowsServer", build: 20348, revision: 1 } });
  assert.equal(shortfall(win11, { operation: "package.install", packageType: "driver", supportedProducts: ["windows11"] }), null);
  assert.equal(shortfall(win10, { operation: "package.install", packageType: "driver", supportedProducts: ["windows10", "windows11"] }), null);
  assert.match(shortfall(win11, { operation: "package.install", packageType: "driver", supportedProducts: ["windows10"] })!, /its Windows \(windows11\) is not one this package supports \(windows10\)/);
  // The check only tells Windows 10 and 11 apart. A cabinet on Windows Server, or one that has not reported its Windows, has
  // no client version to rule it out, so it is still offered the package - never stranded.
  assert.equal(shortfall(server, { operation: "package.install", packageType: "driver", supportedProducts: ["windows10"] }), null);
  assert.equal(shortfall(null, { operation: "package.install", packageType: "driver", supportedProducts: ["windows10"] }), null);
  // The agent's own capability shortfall still comes first: a driver on an agent that installs only MSIs fails on the package type, not the Windows version.
  assert.match(shortfall(report({ packageTypes: ["msi"] }), { operation: "package.install", packageType: "driver", supportedProducts: ["windows11"] })!, /does not support driver packages/);
});

test("a command the cabinet's report does not cover is refused before it is queued; a stale report from another agent version is not used", async () => {
  const { ids: [k] } = await site(1);
  await reportFor(k!, report({ operations: ["system.info"] }));
  await assert.rejects(issueCommand(db.app, admin, k!, "services.list", {}), refusedWith("operation_unsupported"));
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE cabinet_id = $1", [k])).rowCount, 0, "nothing was queued");
  const ok = await issueCommand(db.app, admin, k!, "system.info", {});
  assert.equal(ok.operation, "system.info");
  await db.app.query("UPDATE cabinets SET agent_version = '0.6.0' WHERE id = $1", [k]);
  const afterUpgrade = await issueCommand(db.app, admin, k!, "services.list", {});
  assert.equal(afterUpgrade.operation, "services.list", "a report from the agent before an upgrade does not hold back the new one");
});

test("the cabinet's details carry its report, and none for an agent that has not sent one", async () => {
  const { ids: [a, b] } = await site(2);
  const r = report({ os: { product: "windows10", build: 19045, revision: 5131 }, architecture: "windows-x86" });
  await reportFor(a!, r);
  assert.deepEqual((await cabinetDetail(db.app, a!))?.capabilities, r);
  assert.equal((await cabinetDetail(db.app, b!))?.capabilities, null);
});

test("a package rollout leaves out the cabinets that cannot install its type, counts them, and refuses a first cabinet that cannot", async () => {
  const { siteId, ids: [pilot, other, noMsi] } = await site(3);
  await reportFor(noMsi!, report({ packageTypes: ["driver"] }));
  const pkg = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Reader MSI', '2.0.0', 'Vendor', 'msi', 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [pkg, "cd".repeat(32), uploader, admin]);
  const start = (first: string) => startPackageRollout(db.app, admin, { packageId: pkg, pilotCabinetIds: [first], successRatePercent: 100, failureLimitPercent: 0,
    target: { kind: "site", id: siteId } }, null);
  await assert.rejects(start(noMsi!), refusedWith("operation_unsupported"));
  const id = await start(pilot!);
  const targets = (await rolloutTargets(db.app, id)).map(t => t.cabinetId.toLowerCase()).sort();
  assert.deepEqual(targets, [pilot!, other!].map(x => x.toLowerCase()).sort(), "the cabinet without msi support is not a target");
  assert.equal((await listRollouts(db.app)).find(r => r.id === id)!.notApplicable, 1);
});

test("a package for Windows 10 only leaves out a Windows 11 cabinet as not applicable, keeps a cabinet that has not reported, and refuses a Windows 11 canary", async () => {
  const { siteId, ids: [win10, win11, unreported] } = await site(3);
  await reportFor(win10!, report({ os: { product: "windows10", build: 19045, revision: 5131 } }));
  await reportFor(win11!, report({ os: { product: "windows11", build: 22631, revision: 4460 } }));
  // unreported: no capability report, so its Windows is unknown and it is still offered the package.
  const pkg = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, supports_windows10, supports_windows11, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Win10 driver', '1.0.0', 'Vendor', 'driver', 1, 0, 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [pkg, "ab".repeat(32), uploader, admin]);
  const start = (first: string) => startPackageRollout(db.app, admin, { packageId: pkg, pilotCabinetIds: [first], successRatePercent: 100, failureLimitPercent: 0,
    target: { kind: "site", id: siteId } }, null);
  await assert.rejects(start(win11!), refusedWith("operation_unsupported"));
  const id = await start(win10!);
  const targets = (await rolloutTargets(db.app, id)).map(t => t.cabinetId.toLowerCase()).sort();
  assert.deepEqual(targets, [win10!, unreported!].map(x => x.toLowerCase()).sort(), "the Windows 11 cabinet is left out; the unreported one is kept");
  assert.equal((await listRollouts(db.app)).find(r => r.id === id)!.notApplicable, 1);
});

test("a direct package.install command is refused for a cabinet whose reported Windows the package does not support", async () => {
  const { ids: [k] } = await site(1);
  await reportFor(k!, report({ os: { product: "windows11", build: 22631, revision: 4460 } }));
  const pkg = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, supports_windows10, supports_windows11, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Win10 only', '1.0', 'Vendor', 'driver', 1, 0, 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [pkg, "1a".repeat(32), uploader, admin]);
  await assert.rejects(issueCommand(db.app, admin, k!, "package.install", { packageId: pkg, packageType: "driver", sha256: "1a".repeat(32) }, "command.issue", { viaCli: true }),
    refusedWith("operation_unsupported"));
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE cabinet_id = $1", [k])).rowCount, 0, "nothing was queued");
});

test("the store refuses a package that supports neither Windows version", async () => {
  await assert.rejects(db.app.query(
    `INSERT INTO packages (id, name, version, vendor, type, supports_windows10, supports_windows11, state, uploaded_by) VALUES ($1, 'Neither', '1.0', 'V', 'driver', 0, 0, 'uploading', $2)`,
    [randomUUID(), uploader]), /packages_supported_products_check/);
});

test("a cabinet whose new report drops the package type during a rollout is skipped as not applicable, and the rollout goes on", async () => {
  const { siteId, ids: [pilot, later] } = await site(2);
  const pkg = randomUUID();
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Scanner driver', '3.0.0', 'Vendor', 'driver', 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [pkg, "ef".repeat(32), uploader, admin]);
  const id = await startPackageRollout(db.app, admin, { packageId: pkg, pilotCabinetIds: [pilot!], successRatePercent: 100, failureLimitPercent: 0,
    target: { kind: "site", id: siteId } }, null);
  await reportFor(later!, report({ packageTypes: ["msi"] }));
  const [canary] = (await db.app.query<{ id: string }>("SELECT id FROM commands WHERE bulk_id = $1", [id])).rows;
  await db.app.query("UPDATE commands SET status = 'succeeded', result = $2, result_at = SYSUTCDATETIME() WHERE id = $1",
    [canary!.id, JSON.stringify({ commandId: canary!.id, status: "succeeded" })]);
  await checkRollouts(db.app);
  const t = (await rolloutTargets(db.app, id)).find(x => x.cabinetId.toLowerCase() === later!.toLowerCase())!;
  assert.equal(t.state, "skipped");
  assert.match(t.message ?? "", /^Not applicable: its agent does not support driver packages\.$/);
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE bulk_id = $1 AND cabinet_id = $2", [id, later])).rowCount, 0, "nothing was sent to it");
});

test("a fleet operation skips a cabinet whose report does not cover it, saying why", async () => {
  const { ids: [a, b] } = await site(2);
  await reportFor(b!, report({ operations: ["system.info"] }));
  const out = await plan(db.app, "time.sync", [a!, b!]);
  assert.equal(out.find(p => p.cabinetId === a)!.skip, null);
  assert.match(out.find(p => p.cabinetId === b)!.skip!, /^Not applicable: its agent does not support time\.sync\.$/);
});

test("a report is used only while the latest heartbeat still announces it, for exactly that agent version", async () => {
  const { ids: [k] } = await site(1);
  await reportFor(k!, report({ operations: ["system.info"] }));
  await assert.rejects(issueCommand(db.app, admin, k!, "services.list", {}), refusedWith("operation_unsupported"));
  const next = report({ operations: ["system.info", "services.list"] });
  assert.equal(await noteCapabilities(db.app, k!, "0.5.0", capabilityDigest(next), undefined), true, "a new digest asks for its report");
  assert.equal((await capabilitiesOf(db.app, [k!])).get(k!.toLowerCase()), null, "the replaced report is not served while the new one is awaited");
  assert.equal((await issueCommand(db.app, admin, k!, "services.list", {})).operation, "services.list");
  await reportFor(k!, next);
  assert.deepEqual((await capabilitiesOf(db.app, [k!])).get(k!.toLowerCase()), next);

  await db.app.query("UPDATE cabinets SET agent_version = '0.5.0-rc' WHERE id = $1", [k]);
  await reportFor(k!, next, "0.5.0-RC");
  assert.equal((await capabilitiesOf(db.app, [k!])).get(k!.toLowerCase()), null, "an agent version that differs only in case is another version");
});

test("a bulk command for a cabinet that cannot run it is not queued, and says why instead of throwing", async () => {
  const { ids: [k] } = await site(1);
  await reportFor(k!, report({ operations: ["system.info"] }));
  const commandId = randomUUID(), issuedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  const why = await queueBulkCommand(db.app, { commandId, cabinetId: k!, operation: "time.sync", params: {}, issuedBy: admin, issuedAt,
    expiresAt: new Date(issuedAt.getTime() + 60_000), bulkId: randomUUID() });
  assert.match(why ?? "", /does not support time\.sync/);
  assert.equal((await db.app.query("SELECT 1 FROM commands WHERE id = $1", [commandId])).rowCount, 0);
});

test("the firewall bulk preview and apply leave out a cabinet that cannot run it, and both count it the same way", async () => {
  const { siteId, ids } = await site(3);
  await db.app.query("UPDATE cabinets SET firewall_profiles = $2 WHERE id IN (SELECT CAST(value AS uniqueidentifier) FROM OPENJSON($1))",
    [ids, JSON.stringify({ domain: true, private: true, public: true })]);
  await setFleetPolicy(db.app, admin, { domain: "off", private: "off", public: "off" }, await issueStepUpToken(db.app, admin, "fleet.firewall_policy", "fleet"));
  try {
    await reportFor(ids[2]!, report({ operations: ["system.info"] }));
    const preview = await bulkTargets(db.app, "site", siteId);
    assert.deepEqual([preview.cabinets.map(c => c.id.toLowerCase()).sort(), preview.notApplicable], [[ids[0]!, ids[1]!].map(x => x.toLowerCase()).sort(), 1]);
    const applied = await bulkApply(db.app, admin, "site", siteId,
      await issueStepUpToken(db.app, admin, "bulk.firewall_policy", siteId, paramsHash({ scope: "site", id: siteId })));
    assert.deepEqual([applied.commands.length, applied.notApplicable], [2, 1]);
  } finally {
    await setFleetPolicy(db.app, admin, null, await issueStepUpToken(db.app, admin, "fleet.firewall_policy", "fleet"));
  }
});

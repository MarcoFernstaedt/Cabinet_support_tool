// Replacing a cabinet from the command line (plan-to-completion PR 3, issue #289): `approve --replaces` carries the cabinet a reinstalled
// machine replaces, exactly as the console's approval does, so a re-enrollment from the command line no longer leaves a duplicate.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/auth/passwords.js";
import { SecretBox } from "../src/auth/secrets.js";
import * as totp from "../src/auth/totp.js";
import { readLevelState, storedApprovedApps } from "../src/services/approved-apps.js";
import { createBootstrapToken, submitEnrollment } from "../src/services/enrollment.js";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { csrFor, ecKey } from "./helpers.js";

const CLI = fileURLToPath(new URL("../src/cli.js", import.meta.url));
const KEY = randomBytes(32).toString("base64");
const PKI = mkdtempSync(join(tmpdir(), "cabinet-cli-pki-"));
const SESSION = join(mkdtempSync(join(tmpdir(), "cabinet-cli-sessions-")), "admin");

let db: TestDatabase;
let adminId: string;
const client = randomUUID(), site = randomUUID(), otherSite = randomUUID();

const run = (env: Record<string, string>, ...args: string[]) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8",
    env: { PATH: process.env.PATH, DATABASE_URL: db.appUrl, CONSOLE_SECRET_KEY: KEY, DEV_PKI_DIR: PKI, CABINET_CLI_SESSION_FILE: SESSION, ...env } });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
};
const cli = (...args: string[]) => run({}, ...args);
const approveWith = (env: Record<string, string>, requestId: string, ...extra: string[]) =>
  run(env, "approve", requestId, "--as", "cli.replacer", "--client", "Lakeside", "--site", "East", "--role", "standalone", "--baseline", "capture", ...extra);
const approve = (requestId: string, ...extra: string[]) => approveWith({}, requestId, ...extra);

async function pending(hostname: string): Promise<string> {
  const { token } = await createBootstrapToken(db.app, adminId);
  return submitEnrollment(db.app, { csr: csrFor(ecKey()), bootstrapToken: token, fingerprints: { hostname, serialNumber: null, macAddresses: [],
    provisionedClient: null, provisionedSite: null, onlineSince: "2026-12-07T08:00:00Z", osVersion: "Windows 11", agentVersion: "0.5.0" } }, "127.0.0.1");
}
async function cabinet(name: string, at = site): Promise<string> {
  const id = randomUUID();
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status, last_heartbeat_at) VALUES ($1, $2, $3, 'standalone', 'active', DATEADD(day, -3, SYSUTCDATETIME()))", [id, at, name]);
  return id;
}
const row = async (id: string) => (await db.app.query<{ name: string; status: string; replaces: string | null }>(
  "SELECT name, status, replaces_cabinet_id AS replaces FROM cabinets WHERE id = $1", [id])).rows[0];
const requestStatus = async (id: string) => (await db.app.query<{ status: string; cabinet_id: string | null }>(
  "SELECT status, cabinet_id FROM enrollment_requests WHERE id = $1", [id])).rows[0]!;

test.before(async () => {
  db = await createTestDatabase();
  const secret = totp.newSecret();
  adminId = randomUUID();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, totp_enabled, totp_secret_enc, must_change_password)
    VALUES ($1, 'cli.replacer', 'Replacer', 'admin', $2, 1, $3, 0)`, [adminId, await hashPassword("replace-me-not"), new SecretBox(KEY).seal(secret)]);
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Lakeside')", [client]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'East'), ($3, $2, 'West')", [site, client, otherSite]);
  const signedIn = cli("sign-in", "--as", "cli.replacer", "--password", "replace-me-not", "--code", totp.code(secret, totp.stepAt(Date.now())));
  assert.equal(signedIn.status, 0, signedIn.out);
});
test.after(async () => { await db.drop(); });

test("--replaces takes the old cabinet's name and place, and retires it with its history", async () => {
  const old = await cabinet("Ward 3");
  const request = await pending("WARD3-NEWDRIVE");
  const r = approve(request, "--replaces", old.toUpperCase());
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^Approved Ward 3\. /m);
  const fresh = (await requestStatus(request)).cabinet_id!;
  const now = (await row(fresh))!;
  assert.deepEqual([now.name, now.status, now.replaces?.toLowerCase()], ["Ward 3", "active", old]);
  const was = (await row(old))!;
  assert.equal(was.status, "removed");
  assert.match(was.name, /^Ward 3 \(replaced \d{4}-\d{2}-\d{2}\)$/);
  const audited = (await db.app.query<{ action: string }>("SELECT action FROM audit_log WHERE target_id IN ($1, $2) AND action IN ('enrollment.approve','cabinet.replace','cabinet.revoke') ORDER BY seq",
    [fresh, old])).rows.map(a => a.action);
  assert.deepEqual([...new Set(audited)].sort(), ["cabinet.replace", "cabinet.revoke", "enrollment.approve"]);
});

test("--cabinet gives the replacement any other name, and the old cabinet keeps its own", async () => {
  const old = await cabinet("Ward 4");
  const request = await pending("WARD4-NEWDRIVE");
  const r = approve(request, "--replaces", old, "--cabinet", "WARD4-NEWDRIVE");
  assert.equal(r.status, 0, r.out);
  const fresh = (await requestStatus(request)).cabinet_id!;
  assert.equal((await row(fresh))!.name, "WARD4-NEWDRIVE");
  assert.deepEqual({ ...(await row(old)) }, { name: "Ward 4", status: "removed", replaces: null });
});

test("a replacement the command line cannot make is refused, and the request stays pending with nothing written", async () => {
  const elsewhere = await cabinet("West 1", otherSite);
  const request = await pending("STRAY-PC");
  const cabinets = async () => Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM cabinets")).rows[0]!.n);
  const before = await cabinets();
  for (const [args, says] of [
    [["--replaces", randomUUID()], /no cabinet has the --replaces ID/],
    [["--replaces", randomUUID(), "--cabinet", "Stray"], /only an active cabinet can be replaced/],
    [["--replaces", elsewhere], /a replacement goes to the replaced cabinet's site/],
    [["--replaces", "x'; DROP TABLE cabinets; --", "--cabinet", "Stray"], /--replaces is the ID of the cabinet being replaced/],
    [["--replaces", "x'; DROP TABLE cabinets; --"], /--replaces is the ID of the cabinet being replaced/],
    [["--replaces", "", "--cabinet", "Stray"], /--replaces is the ID of the cabinet being replaced/],
    [["--replaces", ""], /--replaces is the ID of the cabinet being replaced/],
    [[], /--replaces <cabinetId>/],
  ] as [string[], RegExp][]) {
    const r = approve(request, ...args);
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, says);
  }
  assert.equal(await cabinets(), before);
  assert.equal((await requestStatus(request)).status, "pending");
  assert.equal((await row(elsewhere))!.status, "active");
});

test("a cabinet stored with a trailing space is replaced under its own name", async () => {
  const old = await cabinet("Ward 5 ");
  const request = await pending("WARD5-NEWDRIVE");
  const r = approve(request, "--replaces", old);
  assert.equal(r.status, 0, r.out);
  const fresh = (await requestStatus(request)).cabinet_id!;
  assert.equal((await row(fresh))!.name.trimEnd(), "Ward 5");
  const was = (await row(old))!;
  assert.equal(was.status, "removed");
  assert.match(was.name, /^Ward 5 +\(replaced \d{4}-\d{2}-\d{2}\)$/);
});

test("with list signing on, the old cabinet's approved programs are copied to wait for a signature", async () => {
  const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  const folder = mkdtempSync(join(tmpdir(), "cabinet-cli-list-trust-"));
  writeFileSync(join(folder, "approved-list-keys.json"), JSON.stringify({ version: 1,
    keys: [{ keyId: createHash("sha256").update(der).digest("hex"), name: "Test", publicKey: der.toString("base64") }] }));
  const old = await cabinet("Ward 6");
  await db.app.query("UPDATE cabinets SET approved_apps = $2 WHERE id = $1",
    [old, storedApprovedApps([{ key: "app:Kiosk", kind: "application", name: "Kiosk", path: "C:\\Program Files\\Vendor\\Kiosk\\kiosk.exe" }], adminId)]);
  assert.deepEqual((await readLevelState(db.app, "cabinet", old)).list?.entries.map(e => e.key), ["app:Kiosk"]);
  const request = await pending("WARD6-NEWDRIVE");
  const r = approveWith({ APPROVED_LIST_KEYS_DIR: folder }, request, "--replaces", old);
  assert.equal(r.status, 0, r.out);
  const state = await readLevelState(db.app, "cabinet", (await requestStatus(request)).cabinet_id!);
  assert.equal(state.list, null);
  assert.deepEqual(state.pending?.entries.map(e => e.key), ["app:Kiosk"]);
});

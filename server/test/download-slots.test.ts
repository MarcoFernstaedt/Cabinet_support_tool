// Download slots and resumable downloads on the agent API (plan-to-completion PR 16, decision-log D204).
import test from "node:test";
import assert from "node:assert/strict";
import { request as httpsRequest } from "node:https";
import type { IncomingMessage } from "node:http";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { CommandNotifier } from "../src/agent-api/notifier.js";
import { buildAgentApi, resumeFrom } from "../src/agent-api/server.js";
import { NotificationFeed } from "../src/db/notifications.js";
import { developmentIssuingKey, developmentServerCertificate } from "../src/pki/issuing.js";
import type { IssuingKey } from "../src/pki/x509.js";
import { approveEnrollment, createBootstrapToken } from "../src/services/enrollment.js";
import type { PackageStore } from "../src/services/packages.js";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { csrFor, ecKey, tempDir, type TestKey } from "./helpers.js";

let db: TestDatabase, key: IssuingKey, api: FastifyInstance, notifier: CommandNotifier, feed: NotificationFeed, port: number, admin: string;
interface Identity { key: TestKey; certPem: string; cabinetId: string }
const FILE = randomBytes(48 * 1024 * 1024);
const SHA = createHash("sha256").update(FILE).digest("hex");
let packageId: string;
let a: Identity, b: Identity;

/** Opens a request and hands back the response unread, so a test decides how much of the body to take. */
function open(path: string, who: Identity | null, headers: Record<string, string> = {}): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = httpsRequest({ host: "127.0.0.1", port, path, method: "GET", servername: "localhost", ca: key.certificatePem, agent: false, headers,
      ...(who ? { key: who.key.keyPem, cert: who.certPem } : {}) }, resolve);
    req.on("error", reject);
    req.end();
  });
}
const body = (res: IncomingMessage) => new Promise<Buffer>((resolve, reject) => {
  const parts: Buffer[] = [];
  res.on("data", d => parts.push(d)); res.on("end", () => resolve(Buffer.concat(parts))); res.on("error", reject);
});
const settle = () => new Promise(r => setTimeout(r, 100));

async function enrolled(name: string): Promise<Identity> {
  const agentKey = ecKey();
  const { token } = await createBootstrapToken(db.app, admin);
  const post = await new Promise<{ status: number; body: any }>((resolve, reject) => {
    const data = JSON.stringify({ csr: csrFor(agentKey), bootstrapToken: token, fingerprints: { hostname: name, serialNumber: "5CG1234XYZ", macAddresses: [], provisionedClient: null,
      provisionedSite: null, onlineSince: "2026-10-06T08:00:00Z", osVersion: "Windows 10 IoT Enterprise LTSC 21H2", agentVersion: "0.4.0" } });
    const req = httpsRequest({ host: "127.0.0.1", port, path: "/agent/v1/enroll", method: "POST", servername: "localhost", ca: key.certificatePem,
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(data) } }, res => body(res).then(b => resolve({ status: res.statusCode!, body: JSON.parse(b.toString()) })));
    req.on("error", reject); req.end(data);
  });
  const { cabinetId } = await approveEnrollment(db.app, key, post.body.requestId, { clientName: "Slots", siteName: "Main", cabinetName: name, role: "standalone" }, admin);
  const status = JSON.parse((await body(await open(`/agent/v1/enroll/${post.body.requestId}`, null))).toString());
  await db.app.query(`INSERT INTO commands (id, cabinet_id, operation, params, issued_by, issued_at, expires_at, status, delivered_at)
                      VALUES (NEWID(), $1, 'package.install', $2, $3, SYSUTCDATETIME(), DATEADD(minute, 2, SYSUTCDATETIME()), 'delivered', SYSUTCDATETIME())`,
    [cabinetId, JSON.stringify({ packageId, packageType: "driver", sha256: SHA }), admin]);
  // An agent that knows the refusal (0.5.0 on); setOld makes one an older agent.
  await db.app.query("UPDATE cabinets SET agent_version = '0.5.0' WHERE id = $1", [cabinetId]);
  return { key: agentKey, certPem: status.certificate, cabinetId };
}
const setVersion = (who: Identity, v: string) => db.app.query("UPDATE cabinets SET agent_version = $2 WHERE id = $1", [who.cabinetId, v]);

test.before(async () => {
  db = await createTestDatabase();
  const dir = tempDir(), store = tempDir();
  writeFileSync(join(store, `${SHA}.pkg`), FILE);
  key = await developmentIssuingKey(dir);
  feed = new NotificationFeed(db.app, 50); await feed.start();
  notifier = new CommandNotifier(feed); await notifier.start();
  api = await buildAgentApi({ pool: db.app, issuingKey: key, notifier, packages: { dir: store } as PackageStore, tls: await developmentServerCertificate(key, dir, ["localhost"]),
    longPollMs: 1500, enrollPerHour: 1000, admission: { downloadSlots: 1 }, logger: false });
  await api.listen({ host: "127.0.0.1", port: 0 });
  port = (api.server.address() as { port: number }).port;
  admin = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'slots.admin', 'Slots Admin', 'admin'), ($2, 'slots.up', 'Up', 'admin')", [admin, randomUUID()]);
  packageId = randomUUID();
  const uploader = (await db.app.query<{ id: string }>("SELECT id FROM users WHERE username = 'slots.up'")).rows[0]!.id;
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Scanner driver', '1.0.0', 'Vendor', 'driver', 'approved', $2, $3, 'CN=Vendor', $4, $5, SYSUTCDATETIME())`, [packageId, SHA, FILE.length, uploader, admin]);
  [a, b] = [await enrolled("SLOT-A"), await enrolled("SLOT-B")];
});
test.after(async () => { await api.close(); await notifier.stop(); feed.stop(); await db.drop(); });

test("where a resumed download starts: only bytes=N- with the file's own tag, anything else is the whole file", () => {
  const file = { size: 1000, tag: "abc" };
  assert.equal(resumeFrom("bytes=400-", '"abc"', file), 400);
  assert.equal(resumeFrom("bytes=999-", '"abc"', file), 999);
  assert.equal(resumeFrom("bytes=1000-", '"abc"', file), "unsatisfiable");
  assert.equal(resumeFrom("bytes=99999999999999-", '"abc"', file), "unsatisfiable");
  for (const [range, ifRange] of [
    ["bytes=400-", undefined], ["bytes=400-", '"other"'], ["bytes=400-", "abc"], ["bytes=400-", 'W/"abc"'],
    ["bytes=0-99", '"abc"'], ["bytes=-500", '"abc"'], ["bytes=5-,10-", '"abc"'], ["bytes=abc-", '"abc"'], ["items=400-", '"abc"'],
    ["bytes=9999999999999999-", '"abc"'], [" bytes=400-", '"abc"'], ["bytes=400-\r\nX: 1", '"abc"'], [undefined, '"abc"'], ["", ""],
  ] as const) assert.equal(resumeFrom(range, ifRange, file), 0, `${range} / ${ifRange}`);
});

test("one slot: a second cabinet is told when to come back; the slot is free again once the first download ends or is cut off", async () => {
  const path = `/agent/v1/packages/${packageId}`;
  const first = await open(path, a);
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers["etag"], `"${SHA}"`);
  assert.equal(first.headers["accept-ranges"], "bytes");
  first.pause();

  const refused = await open(path, b);
  assert.equal(refused.statusCode, 503);
  const wait = Number(refused.headers["retry-after"]);
  assert.ok(wait >= 60 && wait <= 180, `Retry-After ${wait}`);
  assert.deepEqual(JSON.parse((await body(refused)).toString()), { error: "download_busy" });

  first.destroy();
  await settle();
  const whole = await open(path, b);
  assert.equal(whole.statusCode, 200, "a cut-off download gives its slot back");
  assert.ok((await body(whole)).equals(FILE));
  await settle();
  const again = await open(path, a);
  assert.equal(again.statusCode, 200, "and so does a finished one");
  await body(again);
});

test("a resumed download is the rest of the same file, audited with where it started; a stale tag or a start past the end gets the whole file or 416", async () => {
  await settle();
  const path = `/agent/v1/packages/${packageId}`;
  const rest = await open(path, b, { range: "bytes=1000000-", "if-range": `"${SHA}"` });
  assert.equal(rest.statusCode, 206);
  assert.equal(rest.headers["content-range"], `bytes 1000000-${FILE.length - 1}/${FILE.length}`);
  assert.ok((await body(rest)).equals(FILE.subarray(1000000)));
  const audit = (await db.app.query<{ details: { from?: number; size: number } }>(
    "SELECT TOP (1) details FROM audit_log WHERE action = 'package.download' AND target_id = $1 ORDER BY seq DESC", [b.cabinetId])).rows[0]!;
  assert.deepEqual([audit.details.from, audit.details.size], [1000000, FILE.length]);

  await settle();
  const stale = await open(path, b, { range: "bytes=1000000-", "if-range": '"0000"' });
  assert.equal(stale.statusCode, 200);
  assert.ok((await body(stale)).equals(FILE));

  await settle();
  const past = await open(path, b, { range: `bytes=${FILE.length}-`, "if-range": `"${SHA}"` });
  assert.equal(past.statusCode, 416);
  assert.equal(past.headers["content-range"], `bytes */${FILE.length}`);
  await body(past);
  await settle();
  const next = await open(path, a);
  assert.equal(next.statusCode, 200, "a refused range gives the slot back");
  await body(next);
});

test("a cabinet with no open install for the package is answered not found, and gives the slot back", async () => {
  await settle();
  const other = `/agent/v1/packages/${randomUUID()}`;
  for (let i = 0; i < 3; i++) { const r = await open(other, a); assert.equal(r.statusCode, 404); await body(r); }
  const r = await open(`/agent/v1/packages/${packageId}`, b);
  assert.equal(r.statusCode, 200);
  await body(r);
});

test("an agent from before the slots is never refused: it is served past them, as it was before, because it would count the refusal as a failed download", async () => {
  await settle();
  const path = `/agent/v1/packages/${packageId}`;
  const first = await open(path, a);
  assert.equal(first.statusCode, 200);
  first.pause();
  for (const old of ["0.4.0", "0.4.9", "0.4.99-rc.1", "garbage"]) {
    await setVersion(b, old);
    const served = await open(path, b);
    assert.equal(served.statusCode, 200, old);
    served.destroy();
  }
  await setVersion(b, "0.5.0");
  const refused = await open(path, b);
  assert.equal(refused.statusCode, 503, "the same cabinet on 0.5.0 is refused");
  await body(refused);
  first.destroy();
  await settle();
  const after = await open(path, b);
  assert.equal(after.statusCode, 200, "the downloads served past the slots gave theirs back too");
  await body(after);
});

test("a cabinet that goes away before its answer, at any point, gives the slot back", async () => {
  await settle();
  const path = `/agent/v1/packages/${packageId}`;
  for (let i = 0; i < 25; i++) {
    await new Promise<void>(resolve => {
      const req = httpsRequest({ host: "127.0.0.1", port, path, method: "GET", servername: "localhost", ca: key.certificatePem, agent: false, key: a.key.keyPem, cert: a.certPem });
      req.on("error", () => resolve()); req.on("close", () => resolve());
      req.on("response", res => res.destroy());
      req.end();
      // Cut off after a different moment each time: before, during and after the server's lookup and audit write.
      setTimeout(() => req.destroy(), i * 2);
    });
  }
  await settle(); await settle();
  const r = await open(path, b);
  assert.equal(r.statusCode, 200);
  await body(r);
});

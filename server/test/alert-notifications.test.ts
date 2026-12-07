import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { paramsHash } from "../src/auth/canonical.js";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { hashPassword } from "../src/auth/passwords.js";
import * as totp from "../src/auth/totp.js";
import { NULL_BINARY, transaction, verifyAuditChain } from "../src/db/db.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { raiseSecurityAlert } from "../src/services/security.js";
import { FAILING_AFTER, MAX_ATTEMPTS, SCAN_LAG_MS, checkWebhookUrl, deliverDue, forbiddenAddress, pruneDeliveries, render, scanAlerts,
  type Message, type Resolve, type Send } from "../src/services/notify.js";
import { createTestDatabase, startFeed, type TestDatabase } from "./database.js";
import { firstCookie, tempDir } from "./helpers.js";

const ORIGIN = "https://console.test";
const PUBLIC: Resolve = async () => ["203.0.113.10"];
let resolveHost: Resolve = PUBLIC;
let db: TestDatabase;
let app: FastifyInstance;
let stream: ResultStream;
let clock = Date.now();
const secrets = new SecretBox(randomBytes(32).toString("base64"));
interface Account { id: string; username: string; password: string; secret?: Buffer }
let boss: Account, bossCookie: string;

async function account(role: "tier2" | "admin"): Promise<Account> {
  const a: Account = { id: randomUUID(), username: `${role}.${randomBytes(3).toString("hex")}`, password: "correct horse battery staple" };
  const secret = totp.newSecret();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                      VALUES ($1, $2, $3, $4, $5, 0, 1, $6, 1)`, [a.id, a.username, "Test " + a.username, role, await hashPassword(a.password), secrets.seal(secret) ?? NULL_BINARY]);
  a.secret = secret;
  return a;
}
const nextCode = (a: Account): string => { clock += 30_000; return totp.code(a.secret!, totp.stepAt(clock)); };
async function call(method: "GET" | "POST", url: string, body?: unknown, cookie?: string): Promise<{ status: number; body: any; headers: Record<string, unknown> }> {
  const headers: Record<string, string> = { origin: ORIGIN };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const r = await app.inject({ method, url, headers, ...(body !== undefined ? { payload: JSON.stringify(body) } : {}), remoteAddress: "10.9.8.7" });
  let parsed: unknown = r.body; try { parsed = JSON.parse(r.body); } catch { /* not JSON */ }
  return { status: r.statusCode, body: parsed, headers: r.headers };
}
async function signIn(a: Account): Promise<string> {
  const r = await app.inject({ method: "POST", url: "/api/auth/login", headers: { origin: ORIGIN, "content-type": "application/json" }, payload: JSON.stringify({ username: a.username, password: a.password }), remoteAddress: "10.9.8.7" });
  const cookie = firstCookie(r.headers["set-cookie"])!;
  assert.equal((await call("POST", "/api/auth/totp", { code: nextCode(a) }, cookie)).body.stage, "complete");
  return cookie;
}
async function stepUp(a: Account, cookie: string, action: string, target: string, params?: unknown): Promise<string> {
  const r = await call("POST", "/api/auth/step-up", { code: nextCode(a), action, target, ...(params !== undefined ? { paramsHash: paramsHash(params) } : {}) }, cookie);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
}
const HOOK = "https://hooks.example.com/services/T0/B0/secret-token-123";
const route = (over: Record<string, unknown> = {}) => ({ name: `Route ${randomBytes(3).toString("hex")}`, kind: "generic", url: HOOK, clientId: null,
  cabinetAlerts: true, digest: false, systemHealth: false, ...over });
async function addRoute(over: Record<string, unknown> = {}): Promise<{ id: string; signingKey: string; name: string }> {
  const body = route(over);
  const r = await call("POST", "/api/admin/notification-routes", { ...body, stepUpToken: await stepUp(boss, bossCookie, "notify.route_create", "fleet", body) }, bossCookie);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { ...r.body, name: body.name };
}
const removeAll = async () => {
  for (const r of (await call("GET", "/api/admin/notification-routes", undefined, bossCookie)).body as { id: string }[])
    assert.equal((await call("POST", `/api/admin/notification-routes/${r.id}/remove`, { stepUpToken: await stepUp(boss, bossCookie, "notify.route_remove", r.id) }, bossCookie)).status, 200);
};

// Two clients, three sites, one demo cabinet.
const fleet: Record<string, { clientId: string; siteId: string; cabinetId: string }> = {};
async function cabinet(key: string, client: string, site: string, cabinetName: string, demo: string | null = null) {
  let clientId = Object.values(fleet).find(f => (f as any).client === client)?.clientId;
  if (!clientId) { clientId = randomUUID(); await db.app.query("INSERT INTO clients (id, name) VALUES ($1, $2)", [clientId, client]); }
  let siteId = Object.values(fleet).find(f => (f as any).site === `${client}/${site}`)?.siteId;
  if (!siteId) { siteId = randomUUID(); await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, $3)", [siteId, clientId, site]); }
  const cabinetId = randomUUID();
  await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status, read_only, demo_scenario) VALUES ($1, $2, $3, 'standalone', 'active', 0, $4)", [cabinetId, siteId, cabinetName, demo]);
  fleet[key] = Object.assign({ clientId, siteId, cabinetId }, { client, site: `${client}/${site}` });
}
async function alert(key: string, severity: "major" | "minor", title: string, at: number, resolvedAt: number | null = null): Promise<void> {
  await db.app.query(`INSERT INTO alerts (cabinet_id, severity, signature, title, state, first_seen, last_seen, created_at, resolved_at)
                      VALUES ($1, $2, $3, $4, $5, $6, $6, $6, $7)`,
    [fleet[key]!.cabinetId, severity, `test:${randomUUID()}`, title, resolvedAt ? "resolved" : "open", new Date(at), resolvedAt ? new Date(resolvedAt) : null]);
}
const readFrom = (at: number) => db.app.query("UPDATE notification_state SET read_through = $1, digest_day = $2 WHERE id = 1", [new Date(at), new Date(Date.UTC(2000, 0, 1))]);
const queued = async () => (await db.app.query<{ route_id: string; kind: string; content: Message }>(
  "SELECT route_id, kind, content FROM notification_deliveries WHERE sent_at IS NULL AND given_up_at IS NULL ORDER BY id")).rows
  .map(r => ({ route: r.route_id.toLowerCase(), kind: r.kind, message: r.content }));
const clearQueue = () => db.app.query("UPDATE notification_deliveries SET given_up_at = SYSUTCDATETIME() WHERE sent_at IS NULL AND given_up_at IS NULL");

test.before(async () => {
  db = await createTestDatabase();
  stream = new ResultStream(await startFeed(db), db.app);
  await stream.start();
  app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: await developmentIssuingKey(tempDir()), origin: ORIGIN, stream, logger: false, now: () => clock,
    resolveWebhookHost: host => resolveHost(host) });
  boss = await account("admin");
  bossCookie = await signIn(boss);
  await cabinet("north1", "Harbour Health", "North", "ICU 1");
  await cabinet("north2", "Harbour Health", "North", "ICU 2");
  await cabinet("south1", "Harbour Health", "South", "Ward 4");
  await cabinet("acme1", "Acme Care", "Main", "Pharmacy");
  await cabinet("demo1", "Harbour Health", "North", "Demo cabinet", "normal");
});
test.after(async () => { await app.close(); await stream.stop(); await db.drop(); });

test("a webhook address must be https, a public host name, with no user or password; private and metadata addresses are refused", () => {
  assert.equal(checkWebhookUrl("https://prod-12.westus.logic.azure.com:443/workflows/x").hostname, "prod-12.westus.logic.azure.com");
  for (const bad of ["http://hooks.example.com/x", "https://user:pw@hooks.example.com/x", "https://10.0.0.5/x", "https://[::1]/x", "https://169.254.169.254/latest",
    "https://localhost/x", "https://printer.local/x", "https://metadata.google.internal/x", "ftp://hooks.example.com", "not a url", "javascript:alert(1)"])
    assert.throws(() => checkWebhookUrl(bad), /bad_url|webhook address/, bad);
  for (const ip of ["127.0.0.1", "0.0.0.0", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "224.0.0.1",
    "::1", "::", "fc00::1", "fd12::1", "fe80::1", "fe80::1%eth0", "ff02::1", "::ffff:10.0.0.1", "::ffff:127.0.0.1", "::ffff:7f00:1",
    "::ffff:0a00:1", "0:0:0:0:0:0:0:1", "::7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::1", "2001:0:1234:5678:9abc:def0:1234:5678", "nonsense"])
    assert.equal(forbiddenAddress(ip), true, ip);
  for (const ip of ["203.0.113.10", "8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "::ffff:8.8.8.8", "::ffff:0808:0808"]) assert.equal(forbiddenAddress(ip), false, ip);
});

test("an Admin adds a route with a step-up code; the address is sealed, shown only as its host, and never audited", async () => {
  const added = await addRoute({ kind: "slack" });
  assert.match(added.signingKey, /^[A-Za-z0-9_-]{43}$/);
  const list = (await call("GET", "/api/admin/notification-routes", undefined, bossCookie)).body as any[];
  const mine = list.find(r => r.id === added.id);
  assert.equal(mine.host, "hooks.example.com");
  assert.ok(!JSON.stringify(list).includes("secret-token-123") && !JSON.stringify(list).includes(added.signingKey));
  const stored = (await db.app.query<{ url_sealed: Buffer; signing_key_sealed: Buffer }>("SELECT url_sealed, signing_key_sealed FROM notification_routes WHERE id = $1", [added.id])).rows[0]!;
  assert.ok(!stored.url_sealed.toString("latin1").includes("secret-token"));
  assert.equal(secrets.open(stored.url_sealed).toString("utf8"), HOOK);
  const audits = JSON.stringify((await db.app.query("SELECT details FROM audit_log WHERE action LIKE 'notify.%'")).rows);
  assert.ok(audits.includes("hooks.example.com") && !audits.includes("secret-token-123") && !audits.includes(added.signingKey));

  const body = route();
  const wrongBody = { ...body, url: "https://other.example.com/hook" };
  assert.equal((await call("POST", "/api/admin/notification-routes", { ...wrongBody, stepUpToken: await stepUp(boss, bossCookie, "notify.route_create", "fleet", body) }, bossCookie)).status, 403,
    "the code confirms this exact address");
  assert.equal((await call("POST", "/api/admin/notification-routes", { ...body, url: "http://hooks.example.com/x", stepUpToken: "A".repeat(43) }, bossCookie)).status, 400);
  const tier2 = await account("tier2");
  assert.equal((await call("GET", "/api/admin/notification-routes", undefined, await signIn(tier2))).status, 403);
  await assert.rejects(addRoute({ name: added.name }), /409|name_taken/);
});

test("a route is refused when its address or trimmed name cannot be stored", async () => {
  const longUrl = "https://example.com/" + "é".repeat(1980);
  const host = [63, 63, 63, 61].map(n => "a".repeat(n)).join(".");
  assert.equal(longUrl.length, 2000);
  assert.equal(host.length, 253);
  for (const [over, error] of [[{ url: longUrl }, "bad_url"], [{ url: `https://${host}./` }, "bad_url"],
    [{ name: "😀".repeat(80) }, "bad_name"], [{ name: "   " }, "bad_name"]] as const) {
    const body = route(over);
    const r = await call("POST", "/api/admin/notification-routes", { ...body, stepUpToken: await stepUp(boss, bossCookie, "notify.route_create", "fleet", body) }, bossCookie);
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.deepEqual(r.body, { error });
  }
});

test("a route is refused when its host resolves to a private address, when it receives nothing, or when a client route asks for System health", async () => {
  const post = async (over: Record<string, unknown>) => {
    const body = route(over);
    return call("POST", "/api/admin/notification-routes", { ...body, stepUpToken: await stepUp(boss, bossCookie, "notify.route_create", "fleet", body) }, bossCookie);
  };
  resolveHost = async () => ["203.0.113.10", "10.0.0.7"];
  try { assert.equal((await post({})).status, 400); } finally { resolveHost = PUBLIC; }
  resolveHost = async () => { throw new Error("NXDOMAIN"); };
  try { assert.equal((await post({})).status, 400); } finally { resolveHost = PUBLIC; }
  assert.equal((await post({ cabinetAlerts: false, digest: false, systemHealth: false })).status, 400);
  assert.equal((await post({ clientId: fleet.north1!.clientId, systemHealth: true })).status, 400);
  assert.equal((await post({ clientId: randomUUID() })).status, 404);
});

test("new and closed major alerts are grouped by site for each route, filtered by client; minor and demo alerts are not sent at once", async () => {
  await removeAll(); await clearQueue();
  const everyone = await addRoute();
  const harbour = await addRoute({ clientId: fleet.north1!.clientId });
  const ops = await addRoute({ cabinetAlerts: false, systemHealth: true });
  const t0 = Date.now() - 10 * 60_000;
  await readFrom(t0);
  await alert("north1", "major", "Fingerprint scanner problem", t0 + 1_000);
  await alert("north2", "major", "Fingerprint scanner problem", t0 + 2_000);
  await alert("south1", "major", "Drawer link lost", t0 + 3_000);
  await alert("acme1", "major", "Offline", t0 + 4_000);
  await alert("north1", "minor", "Low disk space on D:", t0 + 5_000);
  await alert("demo1", "major", "Demo trouble", t0 + 6_000);
  await alert("south1", "major", "Offline", t0 - 60_000, t0 + 7_000);
  await transaction(db.app, c => raiseSecurityAlert(c, { kind: "ops_backup_copy", signature: "ops_backup_copy", title: "Backups never leave this server", detail: {} }));

  assert.equal(await scanAlerts(db.app, { now: t0 + 60_000 }), 7);
  const q = await queued();
  const titles = (id: string) => q.filter(d => d.route === id).map(d => d.message.title).sort();
  assert.deepEqual(titles(everyone.id), ["2 new major alerts at North (Harbour Health)", "Major alert closed at South (Harbour Health)", "New major alert at Main (Acme Care)",
    "New major alert at South (Harbour Health)"]);
  assert.deepEqual(titles(harbour.id), ["2 new major alerts at North (Harbour Health)", "Major alert closed at South (Harbour Health)", "New major alert at South (Harbour Health)"]);
  assert.deepEqual(titles(ops.id), [], "the System health alert was raised now, after the scan's window");
  const north = q.find(d => d.route === everyone.id && d.message.title.startsWith("2 new"))!;
  assert.deepEqual(north.message.lines, ["ICU 1: Fingerprint scanner problem", "ICU 2: Fingerprint scanner problem"]);
  assert.deepEqual(north.message.alerts!.map(a => [a.cabinet, a.site, a.client, a.severity]), [["ICU 1", "North", "Harbour Health", "major"], ["ICU 2", "North", "Harbour Health", "major"]]);
  assert.equal(north.message.link, "/alerts");

  assert.equal(await scanAlerts(db.app, { now: t0 + 61_000 }), 0, "nothing is read twice");
  assert.equal(await scanAlerts(db.app, { now: Date.now() + SCAN_LAG_MS + 1_000 }), 1);
  const sys = (await queued()).filter(d => d.route === ops.id);
  assert.deepEqual(sys.map(d => [d.kind, d.message.title, d.message.lines, d.message.link]), [["opened", "System health: new alert", ["Backups never leave this server"], "/admin/health"]]);
});

test("an alert younger than the scan's lag waits for the next scan, so a transaction still open is not missed", async () => {
  await removeAll(); await clearQueue();
  await addRoute();
  const now = Date.now();
  await readFrom(now - 5 * 60_000);
  await alert("acme1", "major", "Late writer", now - 10_000);
  assert.equal(await scanAlerts(db.app, { now }), 0);
  assert.equal(await scanAlerts(db.app, { now: now + SCAN_LAG_MS }), 1);
});

test("a site with 2000 cabinets going dark queues one bounded message and advances the scan", async () => {
  await removeAll(); await clearQueue();
  const { clientId } = fleet.acme1!;
  const { id } = await addRoute({ clientId });
  const siteId = randomUUID();
  const t0 = Date.now() - 5 * 60_000;
  const now = t0 + 60_000;
  await readFrom(t0);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Dark')", [siteId, clientId]);
  await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status)
                      SELECT NEWID(), $1, value, 'standalone', 'active' FROM OPENJSON($2)`,
    [siteId, JSON.stringify(Array.from({ length: 2000 }, (_, i) => `Cabinet ${i}`))]);
  await db.app.query(`INSERT INTO alerts (cabinet_id, severity, signature, title, state, first_seen, last_seen, created_at)
                      SELECT id, 'major', 'test:offline', $2, 'open', $3, $3, $3 FROM cabinets WHERE site_id = $1`,
    [siteId, "Offline: " + "x".repeat(64), new Date(t0 + 1_000)]);
  assert.equal(await scanAlerts(db.app, { now }), 1);
  const [m] = await queued();
  assert.equal(m!.route, id);
  assert.equal(m!.message.title, "2000 new major alerts at Dark (Acme Care)");
  assert.equal(m!.message.lines.length, 21);
  assert.equal(m!.message.lines.at(-1), "and 1980 more");
  assert.equal(m!.message.alerts!.length, 20);
  assert.equal(m!.message.omitted, 1980);
  const state = (await db.app.query<{ read_through: Date }>("SELECT read_through FROM notification_state WHERE id = 1")).rows[0]!;
  assert.equal(state.read_through.getTime(), now - SCAN_LAG_MS);
});

test("once a day after 07:00 UTC each digest route gets the last 24 hours of minor alerts, counted by title, for its client", async () => {
  await removeAll(); await clearQueue();
  const all = await addRoute({ cabinetAlerts: false, digest: true });
  const acme = await addRoute({ cabinetAlerts: false, digest: true, clientId: fleet.acme1!.clientId });
  const day = Date.UTC(2031, 4, 6);
  await readFrom(day);
  await alert("north1", "minor", "Low disk space on D:", day + 3 * 3_600_000);
  await alert("north2", "minor", "Low disk space on D:", day + 3 * 3_600_000);
  await alert("south1", "minor", "Low disk space on D:", day + 4 * 3_600_000);
  await alert("acme1", "minor", "Printer offline", day + 5 * 3_600_000);
  await alert("acme1", "minor", "Printer offline", day - 20 * 3_600_000);
  await alert("demo1", "minor", "Demo noise", day + 5 * 3_600_000);
  assert.equal(await scanAlerts(db.app, { now: day + 6 * 3_600_000 + 59 * 60_000 }), 0, "before 07:00");
  assert.equal(await scanAlerts(db.app, { now: day + 7 * 3_600_000 }), 2);
  const q = await queued();
  assert.deepEqual(q.find(d => d.route === all.id)!.message.lines, ["3 x Low disk space on D: (3 cabinets)", "1 x Printer offline (1 cabinet)"]);
  assert.deepEqual(q.find(d => d.route === acme.id)!.message.counts, [{ title: "Printer offline", alerts: 1, cabinets: 1 }]);
  assert.equal(await scanAlerts(db.app, { now: day + 9 * 3_600_000 }), 0, "once a day");
  await alert("acme1", "minor", "Printer offline", day + 28 * 3_600_000);
  assert.equal(await scanAlerts(db.app, { now: day + 31 * 3_600_000 }), 2, "the next day, only that day's alerts");
  assert.equal(await scanAlerts(db.app, { now: day + 55 * 3_600_000 }), 0, "a day with no minor alerts sends no digest");
});

// ---- Delivery --------------------------------------------------------------------------------------------------------------------

interface Sent { url: string; headers: Record<string, string>; body: string }
function receiver(statuses: (number | Error)[]): { send: Send; sent: Sent[] } {
  const sent: Sent[] = [];
  return { sent, send: async (url, init) => {
    sent.push({ url, headers: init.headers, body: init.body });
    const next = statuses.length > 1 ? statuses.shift()! : statuses[0]!;
    if (next instanceof Error) throw next;
    return { status: next };
  } };
}
const deliveries = async () => (await db.app.query<{ attempts: number; sent_at: Date | null; given_up_at: Date | null; last_error: string | null; next_attempt_at: Date }>(
  "SELECT attempts, sent_at, given_up_at, last_error, next_attempt_at FROM notification_deliveries ORDER BY id DESC")).rows;
const openAlert = async (routeId: string) => (await db.app.query<{ title: string; detail: unknown }>(
  "SELECT title, detail FROM security_alerts WHERE signature = $1 AND state = 'open'", [`ops_notify:${routeId}`])).rows;

test("a delivery is signed with the route's key over the timestamp and body, and each kind gets its own body", async () => {
  await removeAll(); await clearQueue();
  const hostile = "<!channel> *Ward* [click](https://evil.example) & \u0007bell";
  const msg: Message = { event: "opened", title: "New major alert at North (Harbour Health)", lines: [`ICU 1: ${hostile}`], link: "/alerts" };
  for (const kind of ["generic", "slack", "teams"] as const) {
    const r = await addRoute({ kind });
    await db.app.query("INSERT INTO notification_deliveries (route_id, kind, content) VALUES ($1, 'opened', $2)", [r.id, JSON.stringify(msg)]);
    const { send, sent } = receiver([200]);
    assert.equal(await deliverDue(db.app, secrets, { send, resolve: PUBLIC, origin: ORIGIN }), 1);
    const [s] = sent;
    assert.equal(s!.url, HOOK);
    const ts = s!.headers["X-Mashura-Timestamp"]!;
    assert.ok(Math.abs(Number(ts) - Date.now() / 1000) < 60);
    assert.equal(s!.headers["X-Mashura-Signature"], `v1=${createHmac("sha256", Buffer.from(r.signingKey, "base64url")).update(`${ts}.${s!.body}`).digest("hex")}`);
    const body = JSON.parse(s!.body);
    if (kind === "generic") {
      assert.equal(body.version, 1);
      assert.equal(body.link, "https://console.test/alerts");
      assert.deepEqual(body.lines, msg.lines);
    } else if (kind === "slack") {
      assert.ok(!body.text.includes("<!channel>") && body.text.includes("&lt;!channel&gt;") && body.text.includes("&amp;"));
      assert.ok(body.text.endsWith("<https://console.test/alerts|Open in the console>"));
    } else {
      const card = body.attachments[0].content;
      assert.equal(card.type, "AdaptiveCard");
      assert.deepEqual(card.body.map((b: any) => [b.type, b.inlines[0].type]), [["RichTextBlock", "TextRun"], ["RichTextBlock", "TextRun"]]);
      assert.equal(card.body[1].inlines[0].text, `ICU 1: ${hostile}`, "plain text runs: never read as markdown");
      assert.deepEqual(card.actions, [{ type: "Action.OpenUrl", title: "Open in the console", url: "https://console.test/alerts" }]);
    }
  }
  assert.equal(render("generic", msg, null, new Date()).includes('"link":null'), true, "no console origin, no link");
});

test("failures are retried with backoff; three in a row raise one System health alert without the address; a success closes it", async () => {
  await removeAll(); await clearQueue();
  const r = await addRoute();
  await db.app.query("INSERT INTO notification_deliveries (route_id, kind, content) VALUES ($1, 'test', $2)",
    [r.id, JSON.stringify({ event: "test", title: "Test", lines: [], link: "/admin/settings" } satisfies Message)]);
  let now = Date.now();
  const { send, sent } = receiver([500, 302, Object.assign(new Error("slow"), { name: "TimeoutError" }), new Error("ECONNRESET"), 204]);
  const errors: (string | null)[] = [];
  for (let i = 0; i < 5; i++) {
    assert.equal(await deliverDue(db.app, secrets, { send, resolve: PUBLIC, now }), i === 4 ? 1 : 0);
    const [d] = await deliveries();
    errors.push(d!.last_error);
    if (i < 4) {
      assert.equal(Math.round((d!.next_attempt_at.getTime() - now) / 60_000), 2 ** i, "1, 2, 4, 8 minutes");
      assert.equal(await deliverDue(db.app, secrets, { send, resolve: PUBLIC, now: now + 1_000 }), 0, "not before its time");
      if (i + 1 >= FAILING_AFTER) {
        const [a] = await openAlert(r.id);
        assert.ok(a && a.title.startsWith(`Notifications to ${r.name} (hooks.example.com) are failing:`));
        assert.ok(!a.title.includes("secret-token") && !JSON.stringify(a.detail).includes("secret-token"));
      } else assert.deepEqual(await openAlert(r.id), []);
    }
    now = d!.next_attempt_at.getTime();
  }
  assert.deepEqual(errors, ["http_500", "redirect", "timeout", "network", null]);
  assert.equal(sent.length, 5);
  assert.deepEqual(await openAlert(r.id), [], "the success closed it");
  const route = (await call("GET", "/api/admin/notification-routes", undefined, bossCookie)).body.find((x: any) => x.id === r.id);
  assert.equal(route.failures, 0);
  assert.ok(route.lastOkAt && route.lastErrorAt);
  assert.equal(route.lastError, "network");
  assert.equal((await verifyAuditChain(db.app)).ok, true);
});

test("a delivery is given up after its last attempt, and one whose host now resolves privately is never sent", async () => {
  await removeAll(); await clearQueue();
  const r = await addRoute();
  await db.app.query("INSERT INTO notification_deliveries (route_id, kind, content, attempts) VALUES ($1, 'test', $2, $3)",
    [r.id, JSON.stringify({ event: "test", title: "Test", lines: [], link: "/" } satisfies Message), MAX_ATTEMPTS - 1]);
  const { send, sent } = receiver([200]);
  await deliverDue(db.app, secrets, { send, resolve: async () => ["127.0.0.1"] });
  assert.equal(sent.length, 0);
  const [d] = await deliveries();
  assert.equal(d!.last_error, "refused_address");
  assert.ok(d!.given_up_at);
  assert.match((await openAlert(r.id))[0]!.title, /refused_address; a message was given up$/);
  assert.equal(await deliverDue(db.app, secrets, { send, resolve: PUBLIC, now: Date.now() + 86_400_000 }), 0, "a given-up delivery is not tried again");
});

test("removing a route gives up what it had waiting and closes its failing alert; a test message is queued for an Admin only", async () => {
  await removeAll(); await clearQueue();
  const r = await addRoute();
  assert.equal((await call("POST", `/api/admin/notification-routes/${r.id}/test`, {}, bossCookie)).status, 200);
  assert.deepEqual((await queued()).map(d => [d.kind, d.message.title]), [["test", `Test message for the route ${r.name}`]]);
  await transaction(db.app, c => raiseSecurityAlert(c, { kind: "ops_notify", signature: `ops_notify:${r.id}`, title: "failing", detail: {} }));
  const token = await stepUp(boss, bossCookie, "notify.route_remove", r.id);
  assert.equal((await call("POST", `/api/admin/notification-routes/${randomUUID()}/remove`, { stepUpToken: token }, bossCookie)).status, 403, "the code is for that route");
  assert.equal((await call("POST", `/api/admin/notification-routes/${r.id}/remove`, { stepUpToken: await stepUp(boss, bossCookie, "notify.route_remove", r.id) }, bossCookie)).status, 200);
  assert.deepEqual(await queued(), []);
  assert.equal((await deliveries())[0]!.last_error, "route_removed");
  assert.deepEqual(await openAlert(r.id), []);
  assert.equal((await call("POST", `/api/admin/notification-routes/${r.id}/test`, {}, bossCookie)).status, 404);
  await addRoute({ name: r.name });
});

test("deliveries sent or given up more than 30 days ago are pruned; waiting ones are kept", async () => {
  await removeAll();
  const r = await addRoute();
  const old = new Date(Date.now() - 31 * 86_400_000);
  for (const [sent, given] of [[old, null], [null, old], [null, null]])
    await db.app.query("INSERT INTO notification_deliveries (route_id, kind, content, created_at, sent_at, given_up_at) VALUES ($1, 'test', N'{}', $2, $3, $4)", [r.id, old, sent, given]);
  const before = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM notification_deliveries")).rows[0]!.n);
  assert.ok(await pruneDeliveries(db.app) >= 2);
  const after = Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM notification_deliveries")).rows[0]!.n);
  assert.ok(after < before);
  assert.equal(Number((await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM notification_deliveries WHERE created_at < DATEADD(day, -30, SYSUTCDATETIME()) AND sent_at IS NULL AND given_up_at IS NULL")).rows[0]!.n), 1);
});

// Alert notifications (plan-to-completion PR 7, decision-log D195). Routes are webhooks an Admin adds: Microsoft Teams (a Workflows
// webhook), Slack, or any endpoint. Every 30 seconds the notify job reads the alerts opened and closed since it last looked, groups them
// by site, and queues one message per group for each route that wants it; System health alerts go to the routes marked for them, and once
// a day the minor alerts of the last 24 hours go out as a digest. Deliveries are signed (HMAC-SHA256 over the timestamp and body, with the
// route's own key), retried with backoff, and a route that keeps failing raises its own System health alert (ops_notify).
//
// Messages carry cabinet, site, client and alert facts only. A webhook address carries its own access token, so it is stored sealed,
// shown only as its host, and never written to a log or the audit log; errors are kept as short codes, never as text from the receiver.
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { SecretBox } from "../auth/secrets.js";
import { consumeStepUpToken } from "../auth/stepup.js";
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { OPS_ALERT_KINDS } from "./ops-health.js";
import { autoResolveSecurityAlert, raiseSecurityAlert } from "./security.js";

export type RouteKind = "teams" | "slack" | "generic";
export interface RouteInput { name: string; kind: RouteKind; url: string; clientId: string | null; cabinetAlerts: boolean; digest: boolean; systemHealth: boolean }

/** How long a new or closed alert waits before it is read, so a transaction that started before the scan has committed. */
export const SCAN_LAG_MS = 30_000;
/** The most alerts listed in one message; the rest are counted. */
export const MESSAGE_LINES = 20;
export const MAX_ATTEMPTS = 8;
/** A route is reported failing after this many failed deliveries in a row. */
export const FAILING_AFTER = 3;
const SEND_TIMEOUT_MS = 10_000;
const KEPT_DAYS = 30;

// ---- The webhook address ---------------------------------------------------------------------------------------------------------

/** Resolves a host name to its addresses (tests pass their own). */
export type Resolve = (host: string) => Promise<string[]>;
const resolveDns: Resolve = async host => (await lookup(host, { all: true, verbatim: true })).map(a => a.address);

function v4(ip: string): number[] | null {
  const parts = ip.split(".");
  return parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255) ? parts.map(Number) : null;
}

/**
 * Addresses a webhook may not reach: loopback, unspecified, private (RFC 1918, unique local), carrier-grade NAT, link-local (which holds
 * the cloud metadata address) and multicast. The server must not become a way to reach its own network (09-open-decisions, D195).
 */
export function forbiddenAddress(ip: string): boolean {
  if (ip.includes("%")) return true;
  const family = isIP(ip);
  if (family === 0) return true;
  const address = family === 6 ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip;
  let a = v4(address);
  if (address.startsWith("::ffff:")) {
    // The URL parser can serialize the embedded IPv4 address as two hexadecimal groups.
    const mapped = address.slice(7);
    const [hi, lo] = mapped.split(":").map(part => parseInt(part, 16));
    a = v4(mapped) ?? [hi! >> 8, hi! & 255, lo! >> 8, lo! & 255];
  }
  if (a) {
    const [x, y] = [a[0]!, a[1]!];
    return x === 0 || x === 10 || x === 127 || x >= 224 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254)
      || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168);
  }
  // Refuse IPv4-compatible addresses and the NAT64, 6to4 and Teredo ranges.
  return /^::(?:[\da-f]+(?::[\da-f]+)?)?$/.test(address) || /^f[cd]/.test(address) || /^fe[89ab]/.test(address) || address.startsWith("ff")
    || address.startsWith("64:ff9b::") || address.startsWith("2002:") || /^2001:(?:0:|:)/.test(address);
}

/** Checks a webhook address as typed: https, a host name (not an address), no user or password. Returns the parsed address. */
export function checkWebhookUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Refused("bad_url", 400, "the webhook address is not a valid address"); }
  if (url.protocol !== "https:") throw new Refused("bad_url", 400, "the webhook address must start with https://");
  if (url.username || url.password) throw new Refused("bad_url", 400, "the webhook address may not carry a user name or password");
  const host = url.hostname.toLowerCase();
  if (!host || isIP(host.replace(/^\[|\]$/g, "")) !== 0) throw new Refused("bad_url", 400, "the webhook address must use a host name, not an IP address");
  if (!host.includes(".") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    throw new Refused("bad_url", 400, "the webhook address must be a public host name");
  if (host.length > 253 || Buffer.byteLength(url.href, "utf8") + 29 > 2200)
    throw new Refused("bad_url", 400, "the webhook address is too long");
  return url;
}

/** Every address the host resolves to must be one a webhook may reach. */
async function checkHost(host: string, resolve: Resolve): Promise<boolean> {
  const addresses = await resolve(host).catch(() => [] as string[]);
  return addresses.length > 0 && addresses.every(a => !forbiddenAddress(a));
}

// ---- Routes ------------------------------------------------------------------------------------------------------------------------

export interface RouteRow {
  id: string; name: string; kind: RouteKind; host: string; clientId: string | null; clientName: string | null;
  cabinetAlerts: boolean; digest: boolean; systemHealth: boolean; createdAt: string;
  lastOkAt: string | null; lastErrorAt: string | null; lastError: string | null; failures: number; waiting: number;
}

export async function listRoutes(db: Queryable): Promise<RouteRow[]> {
  const rows = (await db.query<{ id: string; name: string; kind: RouteKind; url_host: string; client_id: string | null; client_name: string | null; cabinet_alerts: boolean;
    digest: boolean; system_health: boolean; created_at: Date; last_ok_at: Date | null; last_error_at: Date | null; last_error: string | null; failures: number; waiting: number }>(
    `SELECT r.id, r.name, r.kind, r.url_host, r.client_id, c.name AS client_name, r.cabinet_alerts, r.digest, r.system_health, r.created_at,
            r.last_ok_at, r.last_error_at, r.last_error, r.failures,
            (SELECT COUNT(*) FROM notification_deliveries d WHERE d.route_id = r.id AND d.sent_at IS NULL AND d.given_up_at IS NULL) AS waiting
       FROM notification_routes r LEFT JOIN clients c ON c.id = r.client_id
      WHERE r.removed_at IS NULL ORDER BY r.name`)).rows;
  return rows.map(r => ({ id: r.id.toLowerCase(), name: r.name, kind: r.kind, host: r.url_host, clientId: r.client_id?.toLowerCase() ?? null, clientName: r.client_name,
    cabinetAlerts: !!r.cabinet_alerts, digest: !!r.digest, systemHealth: !!r.system_health, createdAt: r.created_at.toISOString(),
    lastOkAt: r.last_ok_at?.toISOString() ?? null, lastErrorAt: r.last_error_at?.toISOString() ?? null, lastError: r.last_error, failures: r.failures, waiting: Number(r.waiting) }));
}

/**
 * Adds a route. The step-up token is bound to the whole request, address included. Returns the route's signing key once, for the
 * receiver to check signatures with; the server keeps it sealed and never shows it again.
 */
export async function createRoute(pool: Pool, secrets: SecretBox, adminId: string, input: RouteInput, stepUpToken: string, resolve: Resolve = resolveDns): Promise<{ id: string; signingKey: string }> {
  const url = checkWebhookUrl(input.url);
  const name = input.name.trim();
  if (!name) throw new Refused("bad_name", 400, "the route name is required");
  if (name.length > 80) throw new Refused("bad_name", 400, "the route name is too long");
  if (!input.cabinetAlerts && !input.digest && !input.systemHealth) throw new Refused("nothing_to_send", 400, "choose at least one kind of message for the route");
  if (input.clientId && input.systemHealth) throw new Refused("system_health_fleet_only", 400, "System health alerts go to a route for every client");
  if (!(await checkHost(url.hostname, resolve))) throw new Refused("bad_url", 400, "the webhook host does not resolve to a public address");
  const id = randomUUID();
  const key = randomBytes(32);
  await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, adminId, "notify.route_create", "fleet");
    if (input.clientId && (await c.query("SELECT 1 FROM clients WHERE id = $1 AND removed_at IS NULL", [input.clientId])).rows.length === 0)
      throw new Refused("not_found", 404, "no such client");
    await c.query(
      `INSERT INTO notification_routes (id, name, kind, url_sealed, url_host, signing_key_sealed, client_id, cabinet_alerts, digest, system_health, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [id, name, input.kind, secrets.seal(Buffer.from(url.href, "utf8")), url.hostname, secrets.seal(key), input.clientId, input.cabinetAlerts, input.digest, input.systemHealth, adminId])
      .catch(e => { throw /notification_routes_name|duplicate key/i.test(String((e as Error).message)) ? new Refused("name_taken", 409, "a route with that name exists") : e; });
    await audit(c, { actorKind: "user", actorId: adminId, action: "notify.route_create", targetKind: "notification_route", targetId: id, outcome: "succeeded",
      details: { name, kind: input.kind, host: url.hostname, clientId: input.clientId, cabinetAlerts: input.cabinetAlerts, digest: input.digest, systemHealth: input.systemHealth } });
  });
  return { id, signingKey: key.toString("base64url") };
}

/** Removes a route; what it had waiting is given up, and its failing alert, if any, closes. */
export async function removeRoute(pool: Pool, adminId: string, routeId: string, stepUpToken: string): Promise<void> {
  await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, adminId, "notify.route_remove", routeId);
    const r = await c.query<{ name: string }>("UPDATE notification_routes SET removed_at = SYSUTCDATETIME() OUTPUT inserted.name WHERE id = $1 AND removed_at IS NULL", [routeId]);
    if (r.rows.length === 0) throw new Refused("not_found", 404, "no such route");
    await c.query("UPDATE notification_deliveries SET given_up_at = SYSUTCDATETIME(), last_error = 'route_removed' WHERE route_id = $1 AND sent_at IS NULL AND given_up_at IS NULL", [routeId]);
    await autoResolveSecurityAlert(c, `ops_notify:${routeId}`, { actorId: "notify", details: { routeId, removed: true } });
    await audit(c, { actorKind: "user", actorId: adminId, action: "notify.route_remove", targetKind: "notification_route", targetId: routeId, outcome: "succeeded", details: { name: r.rows[0]!.name } });
  });
}

/** Queues a test message on a route. */
export async function queueTest(pool: Pool, adminId: string, routeId: string): Promise<void> {
  await transaction(pool, async c => {
    const r = await c.query<{ name: string }>("SELECT name FROM notification_routes WHERE id = $1 AND removed_at IS NULL", [routeId]);
    if (r.rows.length === 0) throw new Refused("not_found", 404, "no such route");
    const message: Message = { event: "test", title: `Test message for the route ${r.rows[0]!.name}`, lines: ["If you can read this, alerts will reach this channel."], link: "/admin/settings" };
    await c.query("INSERT INTO notification_deliveries (route_id, kind, content) VALUES ($1, 'test', $2)", [routeId, JSON.stringify(message)]);
    await audit(c, { actorKind: "user", actorId: adminId, action: "notify.route_test", targetKind: "notification_route", targetId: routeId, outcome: "succeeded", details: {} });
  });
}

// ---- Messages ----------------------------------------------------------------------------------------------------------------------

export interface MessageAlert { cabinet?: string; site?: string; client?: string; title: string; severity?: string; kind?: string; at: string }
export interface Message {
  event: "opened" | "closed" | "digest" | "test";
  title: string;
  lines: string[];
  /** A console path; the sender puts the console's origin in front. */
  link: string;
  alerts?: MessageAlert[];
  omitted?: number;
  counts?: { title: string; alerts: number; cabinets: number }[];
}

/** Text from alerts, which can carry words from cabinet event logs: no control characters, at most 300 characters. */
const plain = (s: string): string => s.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 300);

function listed<T>(items: T[], line: (t: T) => string): string[] {
  const lines = items.slice(0, MESSAGE_LINES).map(line);
  if (items.length > MESSAGE_LINES) lines.push(`and ${items.length - MESSAGE_LINES} more`);
  return lines;
}

interface CabinetAlertRow { id: string; title: string; severity: string; at: Date; cabinet: string; site_id: string; site: string; client_id: string; client: string }
interface SystemAlertRow { id: string; kind: string; title: string; at: Date }

function siteMessages(event: "opened" | "closed", rows: CabinetAlertRow[]): Message[] {
  const bySite = new Map<string, CabinetAlertRow[]>();
  for (const r of rows) bySite.set(r.site_id, [...(bySite.get(r.site_id) ?? []), r]);
  return [...bySite.values()].map(group => {
    const { site, client } = group[0]!;
    const n = group.length;
    const what = event === "opened" ? (n === 1 ? "New major alert" : `${n} new major alerts`) : (n === 1 ? "Major alert closed" : `${n} major alerts closed`);
    return { event, title: plain(`${what} at ${site} (${client})`), lines: listed(group, r => plain(`${r.cabinet}: ${r.title}`)), link: "/alerts",
      alerts: group.slice(0, MESSAGE_LINES).map(r => ({ cabinet: plain(r.cabinet), site: plain(r.site), client: plain(r.client), title: plain(r.title), severity: r.severity, at: r.at.toISOString() })),
      omitted: Math.max(0, n - MESSAGE_LINES) };
  });
}

function systemMessage(event: "opened" | "closed", rows: SystemAlertRow[]): Message[] {
  if (rows.length === 0) return [];
  return [{ event, title: event === "opened" ? "System health: new alert" + (rows.length > 1 ? "s" : "") : "System health: alert" + (rows.length > 1 ? "s" : "") + " closed",
    lines: listed(rows, r => plain(r.title)), link: "/admin/health",
    alerts: rows.slice(0, MESSAGE_LINES).map(r => ({ kind: r.kind, title: plain(r.title), at: r.at.toISOString() })), omitted: Math.max(0, rows.length - MESSAGE_LINES) }];
}

// ---- The scan ----------------------------------------------------------------------------------------------------------------------

interface Route { id: string; client_id: string | null; cabinet_alerts: boolean; digest: boolean; system_health: boolean }

export interface ScanOptions { now?: number; digestAt?: { hour: number; minute: number } }

/**
 * Reads the alerts opened and closed since the last scan (up to SCAN_LAG_MS ago) and queues the messages for each route. Major cabinet
 * alerts go to routes with cabinet alerts, for their client or every client, one message per site; System health alerts go to routes
 * marked for them. Once a day, after digestAt (UTC), each digest route gets the minor alerts opened in the last 24 hours, counted.
 * Returns the number of deliveries queued. Demo cabinets are never sent.
 */
export async function scanAlerts(pool: Pool, o: ScanOptions = {}): Promise<number> {
  const now = new Date(o.now ?? Date.now());
  return transaction(pool, async c => {
    const state = (await c.query<{ read_through: Date; digest_day: Date | null }>("SELECT read_through, digest_day FROM notification_state WITH (UPDLOCK) WHERE id = 1")).rows[0]!;
    const from = state.read_through, to = new Date(now.getTime() - SCAN_LAG_MS);
    const routes = (await c.query<Route>("SELECT id, client_id, cabinet_alerts, digest, system_health FROM notification_routes WHERE removed_at IS NULL")).rows;
    const queue: { route: string; kind: Message["event"]; message: Message }[] = [];
    if (to > from) {
      const cabinetAlerts = (column: "created_at" | "resolved_at") => c.query<CabinetAlertRow>(
        `SELECT a.id, a.title, a.severity, a.${column} AS at, k.name AS cabinet, s.id AS site_id, s.name AS site, cl.id AS client_id, cl.name AS client
           FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id JOIN sites s ON s.id = k.site_id JOIN clients cl ON cl.id = s.client_id
          WHERE a.${column} > $1 AND a.${column} <= $2 AND a.severity = 'major' AND k.demo_scenario IS NULL
          ORDER BY s.name, k.name, a.${column}`, [from, to]).then(r => r.rows);
      const systemAlerts = (column: "first_seen" | "resolved_at") => c.query<SystemAlertRow>(
        `SELECT id, kind, title, ${column} AS at FROM security_alerts
          WHERE ${column} > $1 AND ${column} <= $2 AND kind IN (SELECT value FROM OPENJSON($3)) ORDER BY ${column}`,
        [from, to, JSON.stringify(OPS_ALERT_KINDS)]).then(r => r.rows);
      const [opened, closed, sysOpened, sysClosed] = [await cabinetAlerts("created_at"), await cabinetAlerts("resolved_at"), await systemAlerts("first_seen"), await systemAlerts("resolved_at")];
      for (const r of routes) {
        const mine = (rows: CabinetAlertRow[]) => r.client_id ? rows.filter(a => a.client_id.toLowerCase() === r.client_id!.toLowerCase()) : rows;
        if (r.cabinet_alerts)
          for (const m of [...siteMessages("opened", mine(opened)), ...siteMessages("closed", mine(closed))]) queue.push({ route: r.id, kind: m.event, message: m });
        if (r.system_health)
          for (const m of [...systemMessage("opened", sysOpened), ...systemMessage("closed", sysClosed)]) queue.push({ route: r.id, kind: m.event, message: m });
      }
    }
    const at = o.digestAt ?? { hour: 7, minute: 0 };
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const due = now.getTime() >= today.getTime() + (at.hour * 60 + at.minute) * 60_000 && (!state.digest_day || state.digest_day.getTime() < today.getTime());
    if (due) {
      for (const r of routes.filter(x => x.digest)) {
        const counts = (await c.query<{ title: string; alerts: number; cabinets: number }>(
          `SELECT TOP (${MESSAGE_LINES}) a.title, COUNT(*) AS alerts, COUNT(DISTINCT a.cabinet_id) AS cabinets
             FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id JOIN sites s ON s.id = k.site_id
            WHERE a.created_at > DATEADD(hour, -24, $1) AND a.created_at <= $1 AND a.severity = 'minor' AND k.demo_scenario IS NULL
              AND ($2 IS NULL OR s.client_id = $2)
            GROUP BY a.title ORDER BY COUNT(*) DESC, a.title`, [now, r.client_id])).rows.map(x => ({ title: plain(x.title), alerts: Number(x.alerts), cabinets: Number(x.cabinets) }));
        if (counts.length === 0) continue;
        queue.push({ route: r.id, kind: "digest", message: { event: "digest", title: `Daily digest: minor alerts in the last 24 hours`,
          lines: counts.map(x => `${x.alerts} x ${x.title} (${x.cabinets} cabinet${x.cabinets === 1 ? "" : "s"})`), link: "/alerts", counts } });
      }
      await c.query("UPDATE notification_state SET digest_day = $1 WHERE id = 1", [today]);
    }
    for (const q of queue)
      await c.query("INSERT INTO notification_deliveries (route_id, kind, content) VALUES ($1, $2, $3)", [q.route, q.kind, JSON.stringify(q.message)]);
    if (to > from) await c.query("UPDATE notification_state SET read_through = $1 WHERE id = 1", [to]);
    return queue.length;
  });
}

// ---- Rendering and signing -------------------------------------------------------------------------------------------------------

const slackText = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The body for a route's kind. Teams gets an Adaptive Card built of plain text runs, which Teams never reads as markdown. */
export function render(kind: RouteKind, m: Message, origin: string | null, sentAt: Date): string {
  const link = origin ? new URL(m.link, origin).href : null;
  if (kind === "slack")
    return JSON.stringify({ text: [`*${slackText(m.title)}*`, ...m.lines.map(slackText), ...(link ? [`<${link}|Open in the console>`] : [])].join("\n"), mrkdwn: true, unfurl_links: false });
  if (kind === "teams") {
    const run = (text: string, bold = false) => ({ type: "RichTextBlock", inlines: [{ type: "TextRun", text, ...(bold ? { weight: "Bolder" } : {}) }] });
    return JSON.stringify({ type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null, content: {
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4",
      body: [run(m.title, true), ...m.lines.map(l => run(l))],
      ...(link ? { actions: [{ type: "Action.OpenUrl", title: "Open in the console", url: link }] } : {}) } }] });
  }
  return JSON.stringify({ version: 1, sentAt: sentAt.toISOString(), ...m, link });
}

/** The signature headers: v1 is HMAC-SHA256 over "<timestamp>.<body>" with the route's key, so a receiver can check origin and freshness. */
export function sign(key: Buffer, body: string, sentAt: Date): Record<string, string> {
  const ts = String(Math.floor(sentAt.getTime() / 1000));
  return { "X-Mashura-Timestamp": ts, "X-Mashura-Signature": `v1=${createHmac("sha256", key).update(`${ts}.${body}`).digest("hex")}` };
}

// ---- Delivery ----------------------------------------------------------------------------------------------------------------------

export type Send = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string; redirect: "manual"; signal: AbortSignal }) => Promise<{ status: number }>;
export interface DeliverOptions { send?: Send; resolve?: Resolve; origin?: string | null; now?: number; batch?: number }

const backoffMinutes = (attempts: number): number => Math.min(60, 2 ** Math.max(0, attempts - 1));

async function attempt(url: string, headers: Record<string, string>, body: string, send: Send, resolve: Resolve): Promise<string | null> {
  const host = new URL(url).hostname;
  if (!(await checkHost(host, resolve))) return "refused_address";
  try {
    const r = await send(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body, redirect: "manual", signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    if (r.status >= 200 && r.status < 300) return null;
    return r.status >= 300 && r.status < 400 ? "redirect" : `http_${r.status}`;
  } catch (e) {
    return (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError" ? "timeout" : "network";
  }
}

/**
 * Sends the deliveries that are due, oldest first. A failure is retried after 1, 2, 4 ... minutes (at most an hour apart) up to
 * MAX_ATTEMPTS, then given up. FAILING_AFTER failures in a row, or a delivery given up, raise one System health alert for the route;
 * the next success closes it. Returns how many were sent.
 */
export async function deliverDue(pool: Pool, secrets: SecretBox, o: DeliverOptions = {}): Promise<number> {
  const send: Send = o.send ?? ((url, init) => fetch(url, init));
  const resolve = o.resolve ?? resolveDns;
  const due = (await pool.query<{ id: string; route_id: string; kind: string; content: Message; attempts: number; name: string; route_kind: RouteKind; url_sealed: Buffer; url_host: string; signing_key_sealed: Buffer }>(
    `SELECT TOP (${o.batch ?? 20}) d.id, d.route_id, d.kind, d.content, d.attempts, r.name, r.kind AS route_kind, r.url_sealed, r.url_host, r.signing_key_sealed
       FROM notification_deliveries d JOIN notification_routes r ON r.id = d.route_id
      WHERE d.sent_at IS NULL AND d.given_up_at IS NULL AND d.next_attempt_at <= $1 AND r.removed_at IS NULL
      ORDER BY d.next_attempt_at, d.id`, [new Date(o.now ?? Date.now())])).rows;
  let sent = 0;
  for (const d of due) {
    const sentAt = new Date(o.now ?? Date.now());
    let error: string | null;
    try {
      const url = secrets.open(d.url_sealed).toString("utf8");
      const body = render(d.route_kind, d.content, o.origin ?? null, sentAt);
      error = await attempt(url, sign(secrets.open(d.signing_key_sealed), body, sentAt), body, send, resolve);
    } catch { error = "unreadable"; }
    const attempts = d.attempts + 1;
    const giveUp = error !== null && attempts >= MAX_ATTEMPTS;
    await transaction(pool, async c => {
      if (error === null) {
        sent++;
        await c.query("UPDATE notification_deliveries SET attempts = $2, sent_at = $3, last_error = NULL WHERE id = $1", [d.id, attempts, sentAt]);
        await c.query("UPDATE notification_routes SET last_ok_at = $2, failures = 0 WHERE id = $1", [d.route_id, sentAt]);
        await autoResolveSecurityAlert(c, `ops_notify:${d.route_id.toLowerCase()}`, { actorId: "notify", details: { routeId: d.route_id.toLowerCase() } });
        return;
      }
      await c.query(
        `UPDATE notification_deliveries SET attempts = $2, last_error = $3, next_attempt_at = DATEADD(minute, $4, $5), given_up_at = CASE WHEN $6 = 1 THEN $5 END WHERE id = $1`,
        [d.id, attempts, error, backoffMinutes(attempts), sentAt, giveUp ? 1 : 0]);
      const failures = (await c.query<{ failures: number }>(
        "UPDATE notification_routes SET last_error_at = $2, last_error = $3, failures = failures + 1 OUTPUT inserted.failures WHERE id = $1", [d.route_id, sentAt, error])).rows[0]!.failures;
      if (failures >= FAILING_AFTER || giveUp)
        await raiseSecurityAlert(c, { kind: "ops_notify", signature: `ops_notify:${d.route_id.toLowerCase()}`,
          title: `Notifications to ${d.name} (${d.url_host}) are failing: ${error}${giveUp ? "; a message was given up" : ""}`,
          detail: { routeId: d.route_id.toLowerCase(), failures, error, givenUp: giveUp } });
    });
  }
  return sent;
}

/** Deletes deliveries that were sent or given up more than 30 days ago, a batch at a time. */
export async function pruneDeliveries(db: Queryable, now: number = Date.now()): Promise<number> {
  return (await db.query(`DELETE TOP (1000) FROM notification_deliveries WHERE created_at < DATEADD(day, -${KEPT_DAYS}, $1) AND (sent_at IS NOT NULL OR given_up_at IS NOT NULL)`,
    [new Date(now)])).rowCount ?? 0;
}

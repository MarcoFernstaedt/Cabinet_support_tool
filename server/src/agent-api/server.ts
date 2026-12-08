// The agent API (docs/spec/03-protocol.md): its own listener, mutual TLS
// terminated by Node itself so the client certificate is checked directly.
// Every body is validated against its contract before anything reads it.
//
// Protocol 1.1 ("Protocol 1.1" in 03-protocol.md): HTTP/2 (and HTTP/1.1 keep-alive) on one long-lived connection per agent, TCP
// keepalives, TLS session tickets, leased command delivery, presence from the long poll, server-directed pacing, admission control
// and load shedding with a randomised Retry-After, and gzip-compressed event batches.
import type { Socket } from "node:net";
import type { TLSSocket, Server as TlsServer } from "node:tls";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { randomBytes, randomInt } from "node:crypto";
import { Transform, pipeline, type Readable, type TransformCallback } from "node:stream";
import { createGunzip } from "node:zlib";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import { ContractError, envelopes } from "../contracts.js";
import { audit, errorInfo, isBusy, transaction, type Pool } from "../db/db.js";
import { CsrError, type IssuingKey } from "../pki/x509.js";
import { authenticate, CERTIFICATE_SERIAL, recordHeartbeat, renewCertificate, type AuthenticatedCabinet } from "../services/cabinets.js";
import { storeResult, takeLeasedCommands, LEASE_SECONDS, MAX_COMMANDS_PER_POLL } from "../services/commands.js";
import { enrollmentStatus, submitEnrollment } from "../services/enrollment.js";
import { Refused } from "../services/errors.js";
import { storeEvents } from "../services/events.js";
import { ingestAndEvaluate } from "../services/config-service.js";
import { resolveOfflineFor } from "../services/alerts.js";
import { evaluateTime } from "../services/time.js";
import { evaluateDrift } from "../services/firewall-policy.js";
import type { CommandNotifier } from "./notifier.js";
import { createReadStream } from "node:fs";
import { downloadablePath, type Download, type PackageStore } from "../services/packages.js";
import { raiseSecurityAlert } from "../services/security.js";
import { noteError, noteResponse, opsMeter, routeOf } from "../services/ops-meter.js";
import { releaseForAgent, releasePackageForAgent, type ReleaseStore } from "../services/releases.js";
import { knowsSignedList } from "../services/approved-list-signing.js";
import { knowsEnforcement } from "../services/enforcement-document.js";
import { knowsScannerWatch } from "../services/client-scanner.js";
import { anyRolloutRunning, DOWNLOAD_RETRY_SECONDS, knowsDownloadSlots, offerFor, recordDownloadWait, recordUpgradeStatus } from "../services/rollouts.js";
import { PacingCache } from "../services/settings.js";
import { Presence } from "./presence.js";
import { revocationEpoch } from "./revocations.js";
import { noteCapabilities } from "../services/capabilities.js";

/** Admission control and load shedding (all per server process). */
export interface Admission {
  /** New connections (TLS handshakes) admitted per second, and the burst above that rate. */
  newConnectionsPerSecond: number; newConnectionsBurst: number;
  /** Agent requests admitted per second, and the burst. */
  requestsPerSecond: number; requestsBurst: number;
  /** Shed load when more requests than this wait for a database connection... */
  maxPendingAcquires: number;
  /** Requests waiting longer than this for a database connection mean the database is behind. */
  maxAcquireWaitMs: number;
  /** ...or the event loop lags by more than this. */
  maxEventLoopLagMs: number;
  /** Retry-After range for shed requests, in seconds. */
  retryAfterSeconds: [number, number];
  /** Retry-After range for a refusal given only because of the new-connection rate (cheap to give, no database load): much shorter, so a fleet returning after a restart is let in quickly. */
  connectionRetryAfterSeconds: [number, number];
  /** Tests force the overloaded state. */
  overloaded?: () => boolean;
  /**
   * Traffic without a client certificate that chains to the platform's CA (enrollment, enrollment status, health, and anything else
   * sent without one) never draws on the two shared buckets above: it has its own small buckets, per source (an IPv4 address or an
   * IPv6 /64) and in total, so a flood of it cannot shed an enrolled cabinet.
   */
  unauthenticatedPerSecond: number; unauthenticatedBurst: number;
  unauthenticatedTotalPerSecond: number; unauthenticatedTotalBurst: number;
  /** Enrollment status polls per source per minute (an agent waiting for approval polls once a minute). */
  enrollStatusPerMinute: number;
  /** The most sources the per-source limits remember; past it new sources share one overflow bucket until the map is pruned. */
  maxSources: number;
  /** Certificate-less requests that reach the database (enrollment and its status), per second in total: kept well below what the fleet uses. */
  unauthenticatedDatabasePerSecond: number; unauthenticatedDatabaseBurst: number;
  /** Open connections per source (IPv4 address or IPv6 /64) and in total; past either a new connection is closed before TLS. */
  maxConnectionsPerSource: number; maxConnections: number;
  /**
   * Package and release downloads streamed at once. A cabinet asking past it is told when to come back (503 with Retry-After), so a
   * fleet rollout never takes the bandwidth and file handles the heartbeats need.
   */
  downloadSlots: number;
}

/** The routes a caller reaches without a client certificate. Every other route requires one (requireCabinet). */
const OPEN_ROUTES = new Set(["/health", "/agent/v1/enroll", "/agent/v1/enroll/:requestId"]);

export const DEFAULT_ADMISSION: Admission = {
  newConnectionsPerSecond: 300, newConnectionsBurst: 900, requestsPerSecond: 2_000, requestsBurst: 4_000,
  maxPendingAcquires: 20, maxAcquireWaitMs: 1_000, maxEventLoopLagMs: 250, retryAfterSeconds: [30, 90], connectionRetryAfterSeconds: [3, 15],
  unauthenticatedPerSecond: 5, unauthenticatedBurst: 50, unauthenticatedTotalPerSecond: 200, unauthenticatedTotalBurst: 1_000,
  enrollStatusPerMinute: 60, maxSources: 20_000, unauthenticatedDatabasePerSecond: 10, unauthenticatedDatabaseBurst: 50,
  maxConnectionsPerSource: 256, maxConnections: 30_000, downloadSlots: 16,
};

export interface AgentApiOptions {
  pool: Pool;
  issuingKey: IssuingKey;
  notifier: CommandNotifier;
  tls: { certPem: string; keyPem: string };
  /** How long a poll is held. Fixed in tests; otherwise the platform's pacing setting (default 25 s). */
  longPollMs?: number;
  /** The software library's store, for package downloads; omitted where no packages exist (some tests). */
  packages?: PackageStore;
  /** The update store for signed agent releases; omitted where no releases exist (some tests). */
  releases?: ReleaseStore;
  /** Enrollment submissions allowed per source address per hour. */
  enrollPerHour?: number;
  /** How many events one cabinet may send in an hour before it is asked to slow down (its own queue holds the rest). */
  eventsPerHour?: number;
  /** How many configuration snapshots one cabinet may send in an hour (default 240; a healthy cabinet sends almost none). */
  configPerHour?: number;
  /** Where contact from polls is kept until the minute's batched write; made (and flushed every minute) here when not given. */
  presence?: Presence;
  /** How long a delivered command stays leased to a poll (shorter in tests). */
  leaseSeconds?: number;
  /** HTTP/2 with HTTP/1.1 fallback on the same port (default true). */
  http2?: boolean;
  admission?: Partial<Admission>;
  /** How long an accepted certificate is remembered for its connection before it is checked again. */
  authCacheMs?: number;
  /** The TLS session-ticket key for a UTC day (48 bytes). Given when several processes serve the agent port, so a session resumes in
   *  any of them; otherwise each process uses its own random key, changed daily. */
  ticketKey?: (day: number) => Buffer;
  logger?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a resumed download starts. Only `bytes=N-` is honoured, and only with an If-Range naming the file's current tag, so the rest
 * can never be spliced onto part of an older file. Anything else (no range, several, a suffix, an end, junk, a stale tag) is the whole
 * file; a start at or past the end is unsatisfiable.
 */
export function resumeFrom(range: string | undefined, ifRange: string | undefined, file: { size: number; tag: string }): number | "unsatisfiable" {
  const m = /^bytes=(\d{1,15})-$/.exec(range ?? "");
  if (!m || ifRange !== `"${file.tag}"`) return 0;
  const from = Number(m[1]);
  return from >= file.size ? "unsatisfiable" : from;
}
const serverTime = (): string => new Date().toISOString();
/** Request bodies are capped at 1 MB (docs/spec/03-protocol.md), after decompression for gzip event batches. */
export const BODY_LIMIT = 1024 * 1024;

declare module "fastify" {
  interface FastifyRequest { cabinet?: AuthenticatedCabinet }
}

/** A token bucket: rate tokens a second, up to burst. */
export class TokenBucket {
  private tokens: number;
  private last = Date.now();
  constructor(private readonly rate: number, private readonly burst: number) { this.tokens = burst; }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/**
 * The source a per-source limit counts against: an IPv4 address (an IPv4-mapped IPv6 address counts as its IPv4 address), or the /64
 * of an IPv6 address, since one subscriber is normally given a whole /64 and could otherwise rotate through it. Anything that does not
 * parse is its own key, lower-cased.
 */
export function sourceKey(ip: string): string {
  const text = ip.trim().toLowerCase();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (mapped) return mapped[1]!;
  if (!text.includes(":")) return text;
  const bare = text.split("%")[0]!;
  const [head, tail] = bare.includes("::") ? bare.split("::", 2) as [string, string] : [bare, null];
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === null ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  if (groups.length < 4 || groups.slice(0, 4).some(g => !/^[0-9a-f]{1,4}$/.test(g))) return text;
  return `${groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * One token bucket per source, kept bounded: at most maxSources keys. Past that, sources share one overflow bucket until prune() drops
 * the buckets that have refilled (an idle source has a full bucket and nothing to remember), which a timer does every minute.
 */
export class SourceBuckets {
  private readonly buckets = new Map<string, { tokens: number; last: number }>();
  static readonly OVERFLOW = "overflow";
  static readonly OVERFLOW_FACTOR = 50;
  constructor(private readonly rate: number, private readonly burst: number, private readonly maxSources: number) {}
  take(key: string, now = Date.now()): boolean {
    let b = this.buckets.get(key);
    let rate = this.rate, burst = this.burst;
    if (!b) {
      // Full: new sources share one overflow bucket, OVERFLOW_FACTOR times the size of one source's, until the timer prunes. Never a
      // prune here: a flood of new sources must not buy a scan of the whole map per request.
      if (this.buckets.size >= this.maxSources) { key = SourceBuckets.OVERFLOW; }
      b = this.buckets.get(key);
      if (!b) { b = { tokens: key === SourceBuckets.OVERFLOW ? this.burst * SourceBuckets.OVERFLOW_FACTOR : this.burst, last: now }; this.buckets.set(key, b); }
    }
    if (key === SourceBuckets.OVERFLOW) { rate *= SourceBuckets.OVERFLOW_FACTOR; burst *= SourceBuckets.OVERFLOW_FACTOR; }
    b.tokens = Math.min(burst, b.tokens + ((now - b.last) / 1000) * rate);
    b.last = now;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }
  /** Drops every bucket that has refilled: those sources have been quiet long enough that forgetting them changes nothing. */
  prune(now = Date.now()): void {
    for (const [key, b] of this.buckets) if (key !== SourceBuckets.OVERFLOW && b.tokens + ((now - b.last) / 1000) * this.rate >= this.burst) this.buckets.delete(key);
  }
  get size(): number { return this.buckets.size; }
}

/** The acknowledgement list of a poll: ?ack=<id>,<id> with at most MAX_COMMANDS_PER_POLL command IDs; anything else is refused. */
export function parseAcks(query: unknown): string[] {
  const q = (query ?? {}) as Record<string, unknown>;
  const keys = Object.keys(q);
  if (keys.some(k => k !== "ack")) throw new Refused("invalid_request", 400, "unknown query parameter");
  if (q.ack === undefined) return [];
  if (typeof q.ack !== "string" || q.ack.length === 0 || q.ack.length > MAX_COMMANDS_PER_POLL * 37) throw new Refused("invalid_request", 400, "ack must be a list of command IDs");
  const ids = q.ack.split(",");
  if (ids.length > MAX_COMMANDS_PER_POLL || !ids.every(id => UUID.test(id))) throw new Refused("invalid_request", 400, "ack must be a list of command IDs");
  return [...new Set(ids.map(id => id.toLowerCase()))];
}

/** Caps a decompressed body: past max bytes the stream fails with 413 and decompression stops. */
class Capped extends Transform {
  private received = 0;
  /** The bytes that arrived on the wire, which Fastify compares with Content-Length. */
  receivedEncodedLength = 0;
  constructor(private readonly max: number) { super(); }
  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.received += chunk.length;
    if (this.received > this.max) done(Object.assign(new Error("the decompressed body is larger than allowed"), { statusCode: 413, code: "FST_ERR_CTP_BODY_TOO_LARGE" }));
    else done(null, chunk);
  }
}

/** The HTTP/2 session or the HTTP/1.1 socket a request came on: what an accepted certificate is remembered for. */
function connectionOf(request: FastifyRequest): object {
  return (request.raw as unknown as { stream?: { session?: object } }).stream?.session ?? request.raw.socket;
}
/** The TLS socket under a request, for HTTP/2 streams (through their session) as for HTTP/1.1. */
function tlsSocketOf(request: FastifyRequest): TLSSocket {
  return ((request.raw as unknown as { stream?: { session?: { socket?: TLSSocket } } }).stream?.session?.socket ?? request.raw.socket) as TLSSocket;
}
const isHttp2 = (request: FastifyRequest): boolean => request.raw.httpVersionMajor === 2;

export async function buildAgentApi(o: AgentApiOptions): Promise<FastifyInstance> {
  const http2 = o.http2 ?? true;
  const tlsOptions = {
    key: o.tls.keyPem, cert: o.tls.certPem, ca: o.issuingKey.certificatePem, requestCert: true, rejectUnauthorized: false, minVersion: "TLSv1.2" as const,
    // TLS session tickets: a reconnecting agent resumes its session (the certificate it proved stays bound to it) instead of a full
    // handshake. The ticket keys are this process's own and are replaced daily.
    sessionTimeout: 24 * 3600,
    // A handshake that has not finished in 10 s is dropped: a client that opens connections and never completes them holds nothing.
    handshakeTimeout: 10_000,
    ...(http2 ? { allowHTTP1: true } : {}),
  };
  const app = Fastify({
    ...(http2 ? { http2: true as const, http2SessionTimeout: 130_000 } : {}),
    https: tlsOptions,
    bodyLimit: BODY_LIMIT,
    // An agent keeps its connection between polls; idle longer than the longest poll (110 s) plus a margin, it is closed.
    keepAliveTimeout: 130_000,
    logger: o.logger === false ? false : { level: "info", redact: ["req.headers.authorization", "req.headers.cookie"] },
    // 10,000 cabinets make hundreds of requests a second; each request is not logged (refusals and errors are, and
    // everything that matters is in the audit log).
    disableRequestLogging: true,
    // Requests during shutdown are answered by the admission hook below, with a spread-out Retry-After.
    return503OnClosing: false,
    forceCloseConnections: false,
  } as Parameters<typeof Fastify>[0]) as unknown as FastifyInstance;
  // Per source: a site's cabinets often share one public address, and a refused attempt keeps its token and retries, so this is generous.
  const enrollPerHour = o.enrollPerHour ?? 60;
  // The ingest quota (docs/platform/data-classification.md): per cabinet, per clock hour, kept in memory. Over it, a batch
  // is refused with 429 and the agent keeps the events in its own bounded queue and sends them later.
  const eventsPerHour = o.eventsPerHour ?? 3000;
  const eventCounts = new Map<string, { hour: number; n: number }>();
  const configPerHour = o.configPerHour ?? 240;
  const configCounts = new Map<string, { hour: number; n: number }>();
  const refusedLogged = new Map<string, number>();
  const admission: Admission = { ...DEFAULT_ADMISSION, ...o.admission };
  const leaseSeconds = o.leaseSeconds ?? LEASE_SECONDS;
  const authCacheMs = o.authCacheMs ?? 60_000;
  const pacing = new PacingCache(o.pool);
  const ownPresence = !o.presence;
  const presence = o.presence ?? new Presence(o.pool, message => app.log.error(message));
  if (ownPresence) presence.start();

  // ---- Connections -----------------------------------------------------------------------------------------------------
  const server = app.server as unknown as TlsServer;
  const http1Sockets = new Set<TLSSocket>();
  const openPerSource = new Map<string, number>();
  let openTotal = 0;
  // TCP keepalives every 20 s keep NAT entries alive and find dead peers; a TLS 1.2 renegotiation could swap the certificate on a
  // connection whose acceptance is remembered, so it is refused.
  server.on("connection", (socket: Socket) => {
    // Open connections per source (an IPv4 address or an IPv6 /64) are capped before TLS starts, so one source cannot hold the server's
    // sockets open. A whole site of cabinets behind one address stays far below the cap: each cabinet keeps one connection.
    const source = sourceKey(socket.remoteAddress ?? "");
    const open = openPerSource.get(source) ?? 0;
    if (open >= admission.maxConnectionsPerSource || openTotal >= admission.maxConnections) { socket.destroy(); opsMeter.count("shed", "connection_limit"); return; }
    openPerSource.set(source, open + 1);
    openTotal++;
    socket.once("close", () => {
      openTotal--;
      const left = (openPerSource.get(source) ?? 1) - 1;
      if (left <= 0) openPerSource.delete(source); else openPerSource.set(source, left);
    });
    socket.setKeepAlive(true, 20_000);
  });
  server.on("secureConnection", (socket: TLSSocket) => {
    socket.disableRenegotiation();
    if (socket.alpnProtocol !== "h2") { http1Sockets.add(socket); socket.once("close", () => http1Sockets.delete(socket)); }
  });
  const http2Sessions = new Set<{ close(): void; once(event: "close", f: () => void): void }>();
  server.on("session", (session: { close(): void; once(event: "close", f: () => void): void }) => {
    http2Sessions.add(session);
    session.once("close", () => http2Sessions.delete(session));
  });
  const today = (): number => Math.floor(Date.now() / 86_400_000);
  let ticketDay = today();
  if (o.ticketKey) server.setTicketKeys(o.ticketKey(ticketDay));
  const ticketTimer = o.ticketKey
    ? setInterval(() => { if (today() !== ticketDay) { ticketDay = today(); server.setTicketKeys(o.ticketKey!(ticketDay)); } }, 60_000)
    : setInterval(() => server.setTicketKeys(randomBytes(48)), 24 * 3600_000);
  ticketTimer.unref();

  // ---- Load: the database pool's queue and the event loop's lag ------------------------------------------------------------
  const lag = monitorEventLoopDelay({ resolution: 20 });
  lag.enable();
  // Lag counts only when it lasts: three seconds in a row over the limit. One garbage-collection pause must not turn away a minute of
  // agents (a shed agent stays away 30 to 90 s), while a server that is really behind still sheds within seconds.
  let lagSeconds = 0;
  const lagTimer = setInterval(() => { lagSeconds = lag.percentile(99) / 1e6 > admission.maxEventLoopLagMs ? lagSeconds + 1 : 0; lag.reset(); }, 1_000);
  lagTimer.unref();
  // The database is behind when requests wait more than maxAcquireWaitMs for a connection (not when many wait: a queue of 1 ms
  // statements clears at once), or when the queue is five times maxPendingAcquires (a burst no wait can absorb).
  const overloaded = (): boolean => admission.overloaded?.() ?? (o.pool.waitMs > admission.maxAcquireWaitMs
    || o.pool.pending > admission.maxPendingAcquires * 5 || lagSeconds >= 3);
  // Under plain overload (a backlog draining) the cheap, time-critical calls still go through: a command poll is one seek and a result
  // is one small write, and turning them away let queued commands expire (regional-outage at 10,000). Event uploads, heartbeats and
  // downloads are what the shed is for. When the database is far behind (five times the wait) everything is turned away again.
  const severelyOverloaded = (): boolean => admission.overloaded?.() ?? (o.pool.waitMs > admission.maxAcquireWaitMs * 5
    || o.pool.pending > admission.maxPendingAcquires * 10 || lagSeconds >= 6);
  const connectionTokens = new TokenBucket(admission.newConnectionsPerSecond, admission.newConnectionsBurst);
  const requestTokens = new TokenBucket(admission.requestsPerSecond, admission.requestsBurst);
  // Traffic without a verified client certificate: its own buckets, per source and in total, never the shared ones above.
  const unauthenticatedTotal = new TokenBucket(admission.unauthenticatedTotalPerSecond, admission.unauthenticatedTotalBurst);
  const unauthenticatedDatabase = new TokenBucket(admission.unauthenticatedDatabasePerSecond, admission.unauthenticatedDatabaseBurst);
  const unauthenticatedSources = new SourceBuckets(admission.unauthenticatedPerSecond, admission.unauthenticatedBurst, admission.maxSources);
  const enrollStatusSources = new SourceBuckets(admission.enrollStatusPerMinute / 60, admission.enrollStatusPerMinute, admission.maxSources);
  const enrollSources = new SourceBuckets(enrollPerHour / 3600, enrollPerHour, admission.maxSources);
  const sourcesTimer = setInterval(() => { const now = Date.now(); unauthenticatedSources.prune(now); enrollStatusSources.prune(now); enrollSources.prune(now); }, 60_000);
  sourcesTimer.unref();
  /** Connections whose certificate chains to our CA but was refused (revoked, removed, unknown): treated as unauthenticated from then on. */
  const refusedConnections = new WeakSet<object>();
  /**
   * Certificates that chain to our CA but were refused, by serial, for ten minutes: a revoked certificate still passes the handshake,
   * so without this a holder could open a new connection for every request and charge each one to the fleet's shared buckets. Bounded:
   * past REFUSED_SERIALS_MAX the oldest entries are dropped first (a Map keeps insertion order).
   */
  const refusedSerials = new Map<string, number>();
  const REFUSED_SERIALS_MAX = 10_000;
  const refusedSerial = (serial: string, now = Date.now()): boolean => {
    const until = refusedSerials.get(serial);
    if (until === undefined) return false;
    if (until > now) return true;
    refusedSerials.delete(serial);
    return false;
  };
  const peerSerial = (socket: TLSSocket): string => {
    const serial = socket.getPeerCertificate()?.serialNumber ?? "";
    return CERTIFICATE_SERIAL.test(serial.toUpperCase()) ? serial.toUpperCase() : "";
  };
  const admitted = new WeakSet<object>();
  const connectionRetryAfter = (): number => randomInt(admission.connectionRetryAfterSeconds[0], admission.connectionRetryAfterSeconds[1] + 1);
  const retryAfter = (): number => randomInt(admission.retryAfterSeconds[0], admission.retryAfterSeconds[1] + 1);

  // ---- Shutdown: every held poll is ended with a spread-out reconnectAfterMs -----------------------------------------------------
  let shuttingDown = false;
  const held = new Set<{ abort: AbortController; done: Promise<void> }>();
  let inFlight = 0;
  const reconnectSpread = (): number => randomInt(0, 60_001);

  // Only JSON request bodies exist on this API.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    try { done(null, JSON.parse(body as string)); }
    catch { done(new Refused("invalid_json", 400, "body is not JSON"), undefined); }
  });

  /**
   * Ends the connection once this answer is out: a Connection: close header on HTTP/1.1; on HTTP/2, which has no such header, the session
   * is closed (GOAWAY). The session is taken now: by the time the answer has finished, the stream no longer refers to it.
   */
  const closeAfter = (request: FastifyRequest, reply: FastifyReply): void => {
    if (!isHttp2(request)) { reply.header("connection", "close"); return; }
    const session = (request.raw as unknown as { stream?: { session?: { close(): void } } }).stream?.session;
    if (session) reply.raw.once("finish", () => session.close());
  };

  /** A refusal for load: 503 with a randomised Retry-After; a long poll instead gets an empty answer telling it when to come back. */
  const shed = (request: FastifyRequest, reply: FastifyReply, opts: { seconds: number; closeConnection?: boolean; pollAnswer?: boolean; pollMs?: number }): FastifyReply => {
    if (opts.closeConnection) {
      closeAfter(request, reply);
    }
    const isPoll = request.method === "GET" && request.url.split("?")[0] === "/agent/v1/commands";
    if (isPoll && opts.pollAnswer !== false)
      return reply.code(200).send({ serverTime: serverTime(), commands: [], reconnectAfterMs: opts.pollMs ?? opts.seconds * 1000 });
    return reply.code(503).header("retry-after", String(opts.seconds)).send({ error: "busy" });
  };

  // Requests in progress, so shutdown can let them finish before it closes idle connections.
  app.addHook("onRequest", async (_request, reply) => {
    inFlight++;
    reply.raw.once("close", () => { inFlight--; });
  });
  // Admission, before anything touches the database: shutdown, new-connection and request rates, and load.
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0] ?? "";
    // A request is charged to the shared buckets only when its connection carries a client certificate the TLS handshake verified
    // against the platform's CA (and that was not refused since). Anything else - enrollment, its status, health, or a request to a
    // cabinet route without a certificate - is counted per source and in total in buckets of its own, so it can never use up what
    // the enrolled fleet needs. Whether the certificate is still accepted is checked by requireCabinet below.
    // Only the cabinet routes (the ones requireCabinet guards) ever use the shared buckets: health, enrollment and anything that matches
    // no route are certificate-less traffic whatever the caller presents, so not even a revoked certificate can spend them there.
    const route = request.routeOptions?.url;
    const cabinetRoute = route !== undefined && !OPEN_ROUTES.has(route);
    const tls = tlsSocketOf(request);
    const certified = cabinetRoute && tls.authorized === true && !refusedConnections.has(connectionOf(request)) && !refusedSerial(peerSerial(tls));
    if (!certified) {
      const source = sourceKey(request.ip);
      const database = route === "/agent/v1/enroll" || route === "/agent/v1/enroll/:requestId";
      const limited = !unauthenticatedSources.take(source) || !unauthenticatedTotal.take()
        || (route === "/agent/v1/enroll/:requestId" && !enrollStatusSources.take(source))
        || (database && !unauthenticatedDatabase.take());
      if (limited) {
        // HTTP/2 has no Connection header: the session is closed once the answer is out instead.
        closeAfter(request, reply);
        return reply.code(429).header("retry-after", String(connectionRetryAfter())).send({ error: "rate_limited" });
      }
      if (route === "/health" || !database) return;
      if (shuttingDown) return shed(request, reply, { seconds: Math.ceil(reconnectSpread() / 1000), closeConnection: true });
      // Enrollment reads and writes the database; it waits while the database is behind, like everything else.
      if (overloaded()) return shed(request, reply, { seconds: retryAfter() });
      return;
    }
    if (shuttingDown) {
      const ms = reconnectSpread();
      return shed(request, reply, { seconds: Math.ceil(ms / 1000), closeConnection: true });
    }
    const connection = connectionOf(request);
    if (!admitted.has(connection)) {
      if (!connectionTokens.take()) return shed(request, reply, { seconds: connectionRetryAfter(), closeConnection: true, pollAnswer: false });
      admitted.add(connection);
    }
    if (!requestTokens.take()) return shed(request, reply, { seconds: retryAfter(), pollAnswer: false });
    // A long poll turned away for load comes back in 10 to 30 s: it costs the database almost nothing (one seek when nothing waits),
    // and sending it away for a minute would leave its cabinet unable to receive a command for that long; sooner adds load (2-10 s did, at 10,000).
    const essential = (request.method === "GET" && path === "/agent/v1/commands") || (request.method === "POST" && path === "/agent/v1/results");
    if (essential ? severelyOverloaded() : overloaded()) return shed(request, reply, { seconds: retryAfter(), pollMs: randomInt(10_000, 30_001) });
  });

  // Operations counters (counts only, see docs/platform/operations.md): every answered request, sheds and server errors by route pattern.
  app.addHook("onResponse", async (request, reply) => {
    if (request.url !== "/health") noteResponse("agent", routeOf(request), reply.statusCode);
  });

  app.addHook("preClose", async () => {
    shuttingDown = true;
    for (const h of held) h.abort.abort();
    // The held polls write their answers (with reconnectAfterMs), other requests finish, then idle HTTP/1.1 connections are closed;
    // HTTP/2 sessions are told to go away (GOAWAY: no new streams, the open ones finish).
    await Promise.race([Promise.all([...held].map(h => h.done)), new Promise(r => setTimeout(r, 2_000))]);
    const until = Date.now() + 5_000;
    while (inFlight > 0 && Date.now() < until) await new Promise(r => setTimeout(r, 25));
    for (const s of http1Sockets) s.destroy();
    for (const s of http2Sessions) s.close();
  });
  app.addHook("onClose", async () => {
    clearInterval(ticketTimer);
    clearInterval(lagTimer);
    clearInterval(sourcesTimer);
    lag.disable();
    if (ownPresence) await presence.stop();
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof Refused) return reply.code(error.status).send({ error: error.code });
    if (error instanceof ContractError) return reply.code(400).send({ error: "invalid_request", issues: error.issues });
    if (error instanceof CsrError) return reply.code(400).send({ error: "invalid_request" });
    // The database could not answer in time: the agent comes back later, at a random moment.
    if (isBusy(error)) { noteError("agent", error); return reply.code(503).header("retry-after", String(retryAfter())).send({ error: "busy" }); }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 413) return reply.code(413).send({ error: "too_large" });
    if (status && status >= 400 && status < 500) return reply.code(status).send({ error: "invalid_request" });
    request.log.error({ err: errorInfo(error) }, "request failed");
    noteError("agent", error);
    return reply.code(500).send({ error: "server_error" });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found" }));

  /**
   * Every route except enrollment and health needs a certificate this server issued to an active cabinet. An accepted certificate is
   * remembered for its connection (an HTTP/2 session or an HTTP/1.1 socket) and checked against the database again after authCacheMs,
   * at once after any revocation (revocations.ts), and never past the certificate's own expiry.
   */
  const accepted = new WeakMap<object, { cabinet: AuthenticatedCabinet; subject: string; notAfter: number; checkedAt: number; epoch: number }>();
  const requireCabinet = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const socket = tlsSocketOf(request);
    // The certificate the caller presented, whether or not it chains to our CA (empty when none was presented).
    const peer = socket.getPeerCertificate();
    const serial = CERTIFICATE_SERIAL.test((peer?.serialNumber ?? "").toUpperCase()) ? peer.serialNumber.toUpperCase() : "";
    const subject = typeof peer?.subject?.CN === "string" ? peer.subject.CN : "";
    const connection = connectionOf(request);
    const now = Date.now();
    const known = accepted.get(connection);
    if (known && socket.authorized && serial && known.cabinet.serial === serial && known.subject === subject && known.epoch === revocationEpoch()
      && now - known.checkedAt < authCacheMs && now < known.notAfter) {
      request.cabinet = known.cabinet;
      return;
    }
    const epoch = revocationEpoch();
    // A certificate refused in the last ten minutes is refused again without asking the database.
    const found = socket.authorized && serial && !refusedSerial(serial) ? await authenticate(o.pool, serial, subject) : null;
    if (!found) {
      accepted.delete(connection);
      // A certificate that chains to our CA but is not accepted (revoked, expired, removed cabinet): the rest of this connection's
      // requests are counted as unauthenticated traffic, not against the fleet's shared buckets.
      if (socket.authorized) {
        refusedConnections.add(connection);
        if (serial) {
          refusedSerials.delete(serial);
          refusedSerials.set(serial, now + 10 * 60_000);
          while (refusedSerials.size > REFUSED_SERIALS_MAX) refusedSerials.delete(refusedSerials.keys().next().value!);
        }
      }
      opsMeter.count("agent_auth_fail", !serial ? "no_certificate" : socket.authorized ? "certificate_refused" : "untrusted");
      await noteRefusal(request, socket.authorized, serial, subject);
      return reply.code(401).send({ error: "certificate_refused" });
    }
    const cabinet = { id: found.id, serial: found.serial };
    accepted.set(connection, { cabinet, subject, notAfter: found.notAfter.getTime(), checkedAt: now, epoch });
    request.cabinet = cabinet;
  };

  /** Why a presented certificate was not accepted: not ours, revoked, expired, for a removed cabinet, naming another cabinet, or not on record. */
  const refusalReason = async (authorized: boolean, serial: string, subject: string): Promise<{ reason: string; cabinetId: string | null }> => {
    if (!authorized) return { reason: "unknown", cabinetId: null };
    const row = (await o.pool.query<{ cabinet_id: string; revoked: number; expired: number; active: number }>(
      `SELECT c.cabinet_id, CASE WHEN c.revoked_at IS NOT NULL THEN 1 ELSE 0 END AS revoked, CASE WHEN c.not_after <= SYSUTCDATETIME() THEN 1 ELSE 0 END AS expired,
              CASE WHEN k.status = 'active' THEN 1 ELSE 0 END AS active
         FROM cabinet_certificates c JOIN cabinets k ON k.id = c.cabinet_id WHERE c.serial = $1`, [serial])).rows[0];
    if (!row) return { reason: "unknown", cabinetId: null };
    const reason = row.revoked === 1 ? "revoked" : row.expired === 1 ? "expired" : row.active !== 1 ? "removed" : row.cabinet_id !== subject ? "mismatched" : "unknown";
    return { reason, cabinetId: row.cabinet_id };
  };

  /**
   * Logs a refused connection. A presented certificate that is not accepted (revoked, or unknown to this platform) is
   * also audited and raises a security alert, at most hourly per serial and every 10 s per reason, so someone trying
   * certificates from the internet cannot flood the database. A caller with no certificate at all is only logged.
   */
  const noteRefusal = async (request: FastifyRequest, authorized: boolean, serial: string, subject: string): Promise<void> => {
    request.log.warn({ authorized, serial, remote: request.ip }, "agent connection refused");
    if (!serial) return;
    const now = Date.now();
    if (now - (refusedLogged.get(serial) ?? 0) < 3_600_000) return;
    if (refusedLogged.size > 10_000) refusedLogged.clear();
    refusedLogged.set(serial, now);
    try {
      const { reason, cabinetId } = await refusalReason(authorized, serial, subject);
      if (now - (refusedLogged.get(`reason|${reason}`) ?? 0) < 10_000) return;
      refusedLogged.set(`reason|${reason}`, now);
      await transaction(o.pool, async c => {
        await audit(c, { actorKind: "agent", actorId: serial, action: "agent.connection_refused", outcome: "refused",
          details: { certificateSerial: serial, reason, source: request.ip } });
        await raiseSecurityAlert(c, { kind: "certificate", signature: `certificate|${reason}`, cabinetId: reason === "unknown" ? null : cabinetId,
          title: reason === "revoked" ? "A cabinet connected with a revoked certificate"
            : reason === "unknown" ? "A connection presented a certificate this platform did not issue or has no record of"
            : `A cabinet connected with a certificate that is not accepted (${reason})`,
          detail: { certificateSerial: serial, reason, source: request.ip, cabinetId } });
      });
    } catch { /* a refused connection must never fail the refusal */ }
  };

  /** How long a poll is held now, and what the answers tell the agent about it (the contract allows 15 to 110 s). */
  const holdMs = async (): Promise<number> => o.longPollMs ?? (await pacing.get()).pollSeconds * 1000;
  const reportedPollSeconds = (ms: number): number => Math.min(110, Math.max(15, Math.round(ms / 1000)));

  app.get("/health", async () => ({ status: "ok" }));

  let refusedWindow = 0, refusedCount = 0;
  const refusedAuditSlot = (): boolean => {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== refusedWindow) { refusedWindow = minute; refusedCount = 0; }
    return ++refusedCount <= 30;
  };
  app.post("/agent/v1/enroll", async (request, reply) => {
    // enrollPerHour submissions per source (an IPv4 address or an IPv6 /64) per hour, as a bucket that refills over the hour; the map is
    // bounded and pruned every minute (SourceBuckets).
    if (!enrollSources.take(sourceKey(request.ip))) return reply.code(429).header("retry-after", "60").send({ error: "rate_limited" });
    const body = envelopes.enrollRequest.parse(request.body);
    try {
      const requestId = await submitEnrollment(o.pool, body, request.ip);
      return reply.code(202).send(envelopes.enrollResponse.parse({ requestId, status: "pending", serverTime: serverTime() }));
    } catch (e) {
      // The audit log is kept forever, so refused enrollments are written at most 30 a minute for the whole server.
      if (e instanceof Refused && e.code === "enrollment_refused" && refusedAuditSlot())
        await transaction(o.pool, c => audit(c, { actorKind: "agent", actorId: body.fingerprints.hostname, action: "enrollment.submit", outcome: "refused",
          details: { hostname: body.fingerprints.hostname, source: request.ip, reason: "bootstrap token not accepted" } })).catch(() => undefined);
      throw e;
    }
  });

  app.get<{ Params: { requestId: string } }>("/agent/v1/enroll/:requestId", async (request, reply) => {
    if (!UUID.test(request.params.requestId)) return reply.code(404).send({ error: "not_found" });
    const status = await enrollmentStatus(o.pool, request.params.requestId.toLowerCase());
    if (!status) return reply.code(404).send({ error: "not_found" });
    return envelopes.enrollStatus.parse({ ...status, ...(status.status === "issued" ? { caChain: o.issuingKey.certificatePem } : {}), serverTime: serverTime() });
  });

  app.register(async scoped => {
    // The certificate is checked before the body is even read, so an unknown caller cannot make the server parse or decompress it.
    scoped.addHook("onRequest", requireCabinet);
    // Only event batches may be compressed (gzip); any other encoding is refused rather than parsed as JSON.
    scoped.addHook("onRequest", async (request, reply) => {
      const encoding = String(request.headers["content-encoding"] ?? "identity").trim().toLowerCase();
      if (encoding === "identity") return;
      if (encoding === "gzip" && request.method === "POST" && request.url.split("?")[0] === "/agent/v1/events") return;
      return reply.code(415).send({ error: "unsupported_encoding" });
    });

    scoped.get("/agent/v1/commands", async (request, reply) => {
      const acks = parseAcks(request.query);
      const cabinetId = request.cabinet!.id;
      presence.touch(cabinetId);
      const abort = new AbortController();
      let finished!: () => void;
      const entry = { abort, done: new Promise<void>(r => { finished = r; }) };
      // The response closing before it was written means the agent went away: the wait ends (a command handed to it stays leased).
      reply.raw.once("close", () => { if (!reply.raw.writableFinished) abort.abort(); finished(); });
      reply.raw.once("finish", () => finished());
      held.add(entry);
      try {
        const hold = await holdMs();
        const deadline = Date.now() + hold;
        // The database is checked when the poll arrives, again when a command for this cabinet is announced (or every 5 s while
        // the announcement listener is reconnecting), and when a lease on one of its commands ends (a command handed to a poll
        // whose answer may have been lost is offered again). The wake counter is read before the check, so a command queued in
        // between still ends the wait at once.
        let mark = o.notifier.mark(cabinetId);
        let taken = await takeLeasedCommands(o.pool, cabinetId, acks, leaseSeconds);
        while (taken.commands.length === 0 && Date.now() < deadline && !abort.signal.aborted && !shuttingDown) {
          const before = mark;
          // A lease end is checked a little after it, and never sooner than 250 ms from now (the two clocks may differ slightly).
          const leaseCheck = taken.nextLeaseEnd ? Math.max(taken.nextLeaseEnd.getTime() + 250, Date.now() + 250) : Infinity;
          const until = Math.min(deadline, leaseCheck);
          await o.notifier.wait(cabinetId, o.notifier.listening ? until - Date.now() : Math.min(until - Date.now(), 5_000), abort.signal, before);
          if (abort.signal.aborted || shuttingDown) break;
          mark = o.notifier.mark(cabinetId);
          const leaseDue = Date.now() >= leaseCheck;
          if (mark === before && o.notifier.listening && !leaseDue && Date.now() >= deadline - 5) break; // the poll simply ran out
          taken = await takeLeasedCommands(o.pool, cabinetId, [], leaseSeconds);
        }
        presence.touch(cabinetId);
        return envelopes.commandsResponse.parse({ serverTime: serverTime(), commands: taken.commands, pollSeconds: reportedPollSeconds(hold),
          ...(shuttingDown ? { reconnectAfterMs: reconnectSpread() } : {}) });
      } finally {
        held.delete(entry);
      }
    });

    scoped.post("/agent/v1/results", async request => {
      await storeResult(o.pool, request.cabinet!.id, envelopes.result.parse(request.body));
      return { serverTime: serverTime() };
    });

    scoped.post("/agent/v1/heartbeat", async request => {
      const cabinetId = request.cabinet!.id;
      const heartbeat = envelopes.heartbeat.parse(request.body);
      // One round trip records it (and its load sample) and reads the scanner, watched-services and approved-applications settings the answer carries.
      const { wasOffline, firewallChanged, timeCheck, scannerIds, scannerUsed, watched, approved, approvedSigned, enforcementSigned } = await recordHeartbeat(o.pool, cabinetId, heartbeat);
      if (wasOffline) await resolveOfflineFor(o.pool, cabinetId);
      const capabilitiesWanted = await noteCapabilities(o.pool, cabinetId, heartbeat.agentVersion, heartbeat.capabilityDigest, heartbeat.capabilities);
      // Compared with its firewall policy only when the profiles changed (or were first reported).
      if (firewallChanged) await evaluateDrift(o.pool, { cabinetId });
      // Compared with the site's time zone and the server's clock only when the zone changed or the clock is, or was, off.
      if (timeCheck) await evaluateTime(o.pool, { cabinetId });
      // A running rollout that has reached this cabinet's batch offers it the release (or notes that it already runs it).
      const upgrade = (await anyRolloutRunning(o.pool)) ? await offerFor(o.pool, cabinetId, heartbeat.agentVersion) : null;
      // Server-directed pacing: under load a backlog of events is drained more slowly.
      const p = await pacing.get();
      const eventsPaceMs = overloaded() || o.pool.pending > 0 ? Math.min(60_000, Math.max(p.eventsPaceMs * 4, 10_000)) : p.eventsPaceMs;
      // The answer carries the settings the agent's monitors use and any offered version: data only, never a command.
      // A client without a scanner: an agent that knows the setting stops looking; an older one keeps looking, and its scanner events
      // open no alert (alerts.ts).
      return envelopes.heartbeatResponse.parse({ serverTime: serverTime(),
        scanner: { hardwareIds: scannerIds, ...(!scannerUsed && knowsScannerWatch(heartbeat.agentVersion) ? { watch: false } : {}) }, watchedServices: { names: watched },
        // The signed list goes only to an agent that knows the field: the answer's contract is closed, so an older agent would refuse
        // the whole answer, and with it every setting and upgrade offer it carries.
        approvedApps: { entries: approved, ...(approvedSigned && knowsSignedList(heartbeat.agentVersion) ? { signed: approvedSigned } : {}) },
        // The signed enforcement policy goes only to an agent from 0.4.0 on, for the same closed-contract reason as the signed list.
        ...(enforcementSigned && knowsEnforcement(heartbeat.agentVersion) ? { enforcement: enforcementSigned } : {}),
        intervals: { heartbeatSeconds: p.heartbeatSeconds, pollSeconds: reportedPollSeconds(await holdMs()), eventsPaceMs },
        ...(upgrade ? { upgrade: { version: upgrade } } : {}), ...(capabilitiesWanted ? { capabilitiesWanted: true } : {}) });
    });

    scoped.post("/agent/v1/events", {
      // A gzip batch is decompressed as it streams in, and stops with 413 past 1 MB of JSON (a small bomb cannot expand without limit).
      preParsing: async (request, _reply, payload) => {
        if (String(request.headers["content-encoding"] ?? "").trim().toLowerCase() !== "gzip") return payload;
        const capped = new Capped(BODY_LIMIT);
        (payload as Readable).on("data", (chunk: Buffer) => { capped.receivedEncodedLength += chunk.length; });
        pipeline(payload as Readable, createGunzip(), capped, () => undefined);
        return capped;
      },
    }, async (request, reply) => {
      const batch = envelopes.eventBatch.parse(request.body);
      const hour = Math.floor(Date.now() / 3_600_000);
      const count = eventCounts.get(request.cabinet!.id);
      const used = count && count.hour === hour ? count.n : 0;
      if (used + batch.events.length > eventsPerHour) return reply.code(429).header("retry-after", String(retryAfter())).send({ error: "rate_limited" });
      eventCounts.set(request.cabinet!.id, { hour, n: used + batch.events.length });
      if (eventCounts.size > 50_000) for (const [k, v] of eventCounts) if (v.hour !== hour) eventCounts.delete(k);
      await storeEvents(o.pool, request.cabinet!.id, batch);
      return { serverTime: serverTime() };
    });

    // Configuration snapshots, change-only: each category's hash is recomputed from its items and a snapshot that does not match is refused.
    // A cabinet may send this many in an hour (a healthy one sends almost none); past it the agent keeps them in its own bounded queue.
    scoped.post("/agent/v1/config", async (request, reply) => {
      const upload = envelopes.configUpload.parse(request.body);
      const hour = Math.floor(Date.now() / 3_600_000);
      const count = configCounts.get(request.cabinet!.id);
      const used = count && count.hour === hour ? count.n : 0;
      if (used + upload.snapshots.length > configPerHour) return reply.code(429).header("retry-after", String(retryAfter())).send({ error: "rate_limited" });
      configCounts.set(request.cabinet!.id, { hour, n: used + upload.snapshots.length });
      if (configCounts.size > 50_000) for (const [k, v] of configCounts) if (v.hour !== hour) configCounts.delete(k);
      await ingestAndEvaluate(o.pool, request.cabinet!.id, upload.snapshots, "agent");
      return { serverTime: serverTime() };
    });

    // ---- Downloads: at most admission.downloadSlots stream at once from this process ---------------------------------------------
    let downloading = 0;
    // `over` takes one even when none is free: an agent that does not know the refusal is served as before the slots (D204).
    const takeSlot = (over = false): (() => void) | null => {
      if (downloading >= admission.downloadSlots && !over) return null;
      downloading++;
      let held = true;
      return () => { if (held) { held = false; downloading--; } };
    };
    const mayRefuse = async (cabinetId: string) =>
      knowsDownloadSlots((await o.pool.query<{ v: string | null }>("SELECT agent_version AS v FROM cabinets WHERE id = $1", [cabinetId])).rows[0]?.v);
    const refuseSlot = async (request: FastifyRequest, reply: FastifyReply, kind: "agent" | "package") => {
      const seconds = randomInt(DOWNLOAD_RETRY_SECONDS[0], DOWNLOAD_RETRY_SECONDS[1] + 1);
      await recordDownloadWait(o.pool, request.cabinet!.id, kind, new Date(Date.now() + seconds * 1000));
      return reply.code(503).header("retry-after", String(seconds)).send({ error: "download_busy" });
    };
    // A resumed download sends only the rest.
    const sendDownload = async (request: FastifyRequest, reply: FastifyReply, file: Download, release: () => void,
                                action: "package.download" | "release.download", details: Record<string, unknown>) => {
      const from = resumeFrom(request.headers.range, request.headers["if-range"] as string | undefined, file);
      if (from === "unsatisfiable") { release(); return reply.code(416).header("content-range", `bytes */${file.size}`).send({ error: "range_not_satisfiable" }); }
      await transaction(o.pool, c => audit(c, { actorKind: "agent", actorId: request.cabinet!.id, action, targetKind: "cabinet", targetId: request.cabinet!.id,
        outcome: "succeeded", details: { ...details, size: file.size, ...(from > 0 ? { from } : {}) } }));
      reply.type("application/octet-stream").header("accept-ranges", "bytes").header("etag", `"${file.tag}"`).header("cache-control", "no-store")
        .header("content-length", String(file.size - from));
      if (from > 0) reply.code(206).header("content-range", `bytes ${from}-${file.size - 1}/${file.size}`);
      return reply.send(createReadStream(file.path, { start: from }));
    };
    const download = async (request: FastifyRequest, reply: FastifyReply, kind: "agent" | "package", find: () => Promise<Download | null>,
                            action: "package.download" | "release.download", details: Record<string, unknown>) => {
      const release = takeSlot() ?? (await mayRefuse(request.cabinet!.id) ? null : takeSlot(true));
      if (!release) return refuseSlot(request, reply, kind);
      // The slot is given back when the response closes, finished or cut off, and the listener is attached before anything is awaited:
      // a cabinet that goes away during the lookup or the audit write still gives it back.
      reply.raw.once("close", release);
      // Already gone (its close came before the listener): HTTP/1 says so on the response, HTTP/2 on its stream.
      if ((reply.raw as { destroyed?: boolean }).destroyed === true || (reply.raw as { stream?: { destroyed?: boolean } }).stream?.destroyed === true) release();
      try {
        const file = await find();
        if (!file) { release(); return reply.code(404).send({ error: "not_found" }); }
        return await sendDownload(request, reply, file, release, action, details);
      } catch (e) { release(); throw e; }
    };

    // The only file download on this API: an approved package, while this cabinet has an open package.install command for it.
    scoped.get<{ Params: { packageId: string } }>("/agent/v1/packages/:packageId", async (request, reply) => {
      if (!o.packages || !UUID.test(request.params.packageId)) return reply.code(404).send({ error: "not_found" });
      const packageId = request.params.packageId.toLowerCase();
      return download(request, reply, "package", () => downloadablePath(o.pool, o.packages!, request.cabinet!.id, packageId), "package.download", { packageId });
    });

    // A signed agent release, only to a cabinet a rollout has offered it to: the manifest exactly as signed and its signature...
    scoped.get<{ Params: { version: string } }>("/agent/v1/updates/:version", async (request, reply) => {
      const release = await releaseForAgent(o.pool, request.cabinet!.id, request.params.version);
      if (!release) return reply.code(404).send({ error: "not_found" });
      return envelopes.updateResponse.parse({ version: request.params.version, ...release });
    });

    // ...and its package zip. The agent's broker checks all of it against its own compiled-in key before installing anything.
    scoped.get<{ Params: { version: string } }>("/agent/v1/updates/:version/package", async (request, reply) => {
      if (!o.releases) return reply.code(404).send({ error: "not_found" });
      const version = request.params.version;
      return download(request, reply, "agent", () => releasePackageForAgent(o.pool, o.releases!, request.cabinet!.id, version), "release.download", { version });
    });

    // How an offered upgrade ended: succeeded, refused (with the exact failed check), rolled back or failed.
    scoped.post("/agent/v1/upgrade-status", async (request, reply) => {
      const recorded = await recordUpgradeStatus(o.pool, request.cabinet!.id, envelopes.upgradeStatus.parse(request.body));
      if (!recorded) return reply.code(404).send({ error: "not_found" });
      return { serverTime: serverTime() };
    });

    scoped.post("/agent/v1/renew", async request => {
      const body = envelopes.renewRequest.parse(request.body);
      const issued = await renewCertificate(o.pool, o.issuingKey, request.cabinet!, body.csr);
      return envelopes.renewResponse.parse({ certificate: issued.pem, caChain: o.issuingKey.certificatePem, serverTime: serverTime() });
    });
  });

  return app;
}

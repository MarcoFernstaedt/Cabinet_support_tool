import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { createServer, Server, Socket } from "node:net";
import { PassThrough } from "node:stream";
import { loadConfig } from "../src/config.js";
import { SshTransport } from "../src/services/ssh-transport.js";
import type { Pool, Tx } from "../src/db/db.js";

const DB = "sqlserver://cabinet_app_login:pw@mssql:1433/cabinet?trustServerCertificate=true";
const devEnv = (extra: Record<string, string> = {}) => ({
  DATABASE_URL: DB, NODE_ENV: "development", SERVER_ROLES: "agent,console", CONSOLE_ORIGIN: "https://console.test",
  CONSOLE_SECRET_KEY: "k".repeat(43), ...extra,
});

class Listener extends EventEmitter {
  listening = false;
  bind?: { host: string; port: number };
  accept?: (socket: Socket) => void;

  listen(options: { host: string; port: number }, ready: () => void) {
    this.bind = options;
    this.listening = true;
    ready();
  }

  address() { return { port: 19041 }; }
  close() { this.listening = false; }

  connect() {
    const socket = Object.assign(new PassThrough(), { setNoDelay() {} });
    this.accept!(socket as unknown as Socket);
    return socket;
  }
}

function fixture(grant = true, beforeCommit?: () => Promise<void>) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const tx = { query: async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (sql.includes("FROM user_permissions")) return { rows: grant ? [{ id: "p" }] : [], rowCount: grant ? 1 : 0 };
    if (sql.includes("FROM cabinets WHERE id")) return { rows: [{ id: params[0] }], rowCount: 1 };
    if (sql.includes("SYSUTCDATETIME() AS opened_at")) return { rows: [{ opened_at: new Date() }], rowCount: 1 };
    if (sql.includes("EXEC audit_append")) return { rows: [{ seq: "1" }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  } } as unknown as Tx;
  const pool = { query: tx.query, transaction: async (fn: (tx: Tx) => Promise<unknown>) => {
    const result = await fn(tx);
    if (calls.some(c => String(c.params).includes("ssh.transport.open"))) await beforeCommit?.();
    return result;
  } } as unknown as Pool;
  const listener = new Listener();
  const makeListener = ((options: { pauseOnConnect: boolean }, accept: (socket: Socket) => void) => {
    assert.equal(options.pauseOnConnect, true);
    listener.accept = accept;
    return listener as unknown as Server;
  }) as typeof createServer;
  return { calls, listener, transport: (bypass = true) => new SshTransport(pool, error => { throw error; }, bypass, makeListener) };
}

test("the open bypass is only configurable where the transport itself is", () => {
  assert.equal(loadConfig(devEnv()).developmentSshOpen, undefined, "off by default");
  assert.equal(loadConfig(devEnv({ DEVELOPMENT_SSH_TRANSPORT: "1", DEVELOPMENT_SSH_OPEN: "1" })).developmentSshOpen, true);
  assert.throws(() => loadConfig({ DATABASE_URL: DB, DEVELOPMENT_SSH_OPEN: "1" }), /requires DEVELOPMENT_SSH_TRANSPORT/, "never without the transport");
  assert.throws(() => loadConfig({ DATABASE_URL: DB, NODE_ENV: "production", DEVELOPMENT_SSH_TRANSPORT: "1", DEVELOPMENT_SSH_OPEN: "1" }),
    /Development SSH transport requires NODE_ENV=development/, "and so never in production");
});

test("with the bypass, a session opens with no grant and no step-up, and the audit records that it was a bypass", async () => {
  const f = fixture(false);
  const transport = f.transport();
  try {
    const { endpoint } = await transport.open("operator", "cab-1", "");
    assert.ok(endpoint.port > 0 && endpoint.host === "127.0.0.1");
    assert.ok(!f.calls.some(c => c.sql.includes("FROM user_permissions")), "no grant is checked");
    assert.ok(!f.calls.some(c => c.sql.startsWith("UPDATE step_up_tokens") || c.sql.includes("step_up_tokens")), "no step-up is consumed");
    const open = f.calls.find(c => c.sql.includes("EXEC audit_append") && String(c.params).includes("ssh.transport.open"));
    assert.match(String(open!.params), /"bypass":true/, "the open is audited as a bypass");
  } finally {
    await transport.shutdown();
  }
});

test("without the bypass, a session still needs a matching grant before anything else", async () => {
  const f = fixture(false);
  const transport = f.transport(false);
  await assert.rejects(transport.open("operator", "cab-1", "token"), /matching permission/);
  assert.ok(!f.calls.some(c => c.sql.includes("FROM cabinets WHERE id")), "it stops before opening a listener");
});

test("the claim long-polls: it releases the instant the operator's socket connects, not on a fixed poll", async () => {
  const f = fixture(true);
  const transport = f.transport();
  try {
    const { transportId } = await transport.open("operator", "cab-lp", "");
    // Nothing has connected yet, so an immediate (waitMs 0) claim finds nothing to relay.
    assert.equal(await transport.claim("cab-lp", 0), null, "no socket yet");
    // A long-poll claim is held open; connecting the operator's socket releases it at once with the transport id.
    const claimed = transport.claim("cab-lp", 10_000);
    const socket = f.listener.connect();
    assert.equal(f.listener.listening, false);
    assert.equal(f.listener.connect().destroyed, true);
    assert.equal(socket.destroyed, false);
    assert.equal(await claimed, transportId, "the held claim resolves with the id as soon as the socket connects");
    socket.destroy();
  } finally {
    await transport.shutdown();
  }
});

test("a claim with nothing waiting returns null only after its wait elapses", async () => {
  const f = fixture(true);
  const transport = f.transport();
  try {
    await transport.open("operator", "cab-empty", "");
    const started = Date.now();
    assert.equal(await transport.claim("cab-empty", 150), null, "no socket ever connects");
    assert.ok(Date.now() - started >= 140, "it held the request for roughly the requested wait");
  } finally {
    await transport.shutdown();
  }
});

test("a bound listener rejects a socket before commit and only signals the claim after publication", async () => {
  let bound!: () => void;
  let commit!: () => void;
  const pending = new Promise<void>(resolve => { bound = resolve; });
  const committed = new Promise<void>(resolve => { commit = resolve; });
  const f = fixture(true, async () => {
    bound();
    await committed;
  });
  const transport = f.transport();
  const opening = transport.open("operator", "cab-pending", "");
  try {
    await pending;
    assert.deepEqual(f.listener.bind, { host: "127.0.0.1", port: 0 });
    assert.equal(f.listener.connect().destroyed, true);
    assert.equal(await transport.claim("cab-pending"), null);
    commit();
    const { transportId } = await opening;
    assert.equal(await transport.claim("cab-pending"), null);
    f.listener.connect();
    assert.equal(await transport.claim("cab-pending"), transportId);
    assert.equal(await transport.claim("cab-pending"), null);
  } finally {
    commit();
    await opening;
    await transport.shutdown();
  }
});

test("an abandoned claim cannot steal the socket from the agent's reconnected claim", async () => {
  const f = fixture();
  const transport = f.transport();
  try {
    const { transportId } = await transport.open("operator", "cab-reconnect", "");
    const abort = new AbortController();
    const old = transport.claim("cab-reconnect", 20_000, abort.signal);
    const fresh = transport.claim("cab-reconnect", 20_000);
    abort.abort();
    f.listener.connect();
    assert.equal(await old, null);
    assert.equal(await fresh, transportId);
  } finally {
    await transport.shutdown();
  }
});

test("an operator close tears down resources, records one close and prevents another claim", async () => {
  const f = fixture();
  const transport = f.transport();
  const { transportId } = await transport.open("operator", "cab-close", "");
  const socket = f.listener.connect();
  await assert.rejects(transport.end("somebody-else", "cab-close", transportId), /no such SSH transport/);
  await transport.end("operator", "cab-close", transportId);
  assert.equal(socket.destroyed, true);
  assert.equal(await transport.claim("cab-close"), null);
  await transport.shutdown();
  const closes = f.calls.filter(c => c.sql.includes("EXEC audit_append") && String(c.params).includes("ssh.transport.close"));
  assert.equal(closes.length, 1);
  assert.match(String(closes[0]!.params), /operator_closed/);
});

test("unclaimed expiry closes the listener and shutdown wakes a held claim", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture();
  const transport = f.transport();
  await transport.open("operator", "cab-expiry", "");
  t.mock.timers.tick(60_000);
  await transport.shutdown();
  assert.equal(f.listener.listening, false);
  assert.equal(await transport.claim("cab-expiry"), null);
  assert.ok(f.calls.some(c => c.sql.includes("EXEC audit_append") && String(c.params).includes('"reason":"expired"')));
  const running = fixture().transport();
  const claiming = running.claim("cab-expiry", 20_000);
  await running.shutdown();
  assert.equal(await claiming, null);
});

test("an open that fails at commit closes the listener without publishing or recording a completed session", async () => {
  const f = fixture(true, async () => { throw new Error("commit failed"); });
  const transport = f.transport();
  await assert.rejects(transport.open("operator", "cab-rollback", ""), /commit failed/);
  assert.equal(f.listener.listening, false);
  assert.equal(await transport.claim("cab-rollback"), null);
  await transport.shutdown();
  assert.ok(!f.calls.some(c => String(c.params).includes("ssh.transport.close")));
});

test("a claimed transport that never receives a relay request closes when its agent lease expires", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = fixture();
  const transport = f.transport();
  const { transportId } = await transport.open("operator", "cab-lease", "");
  const socket = f.listener.connect();
  assert.equal(await transport.claim("another-cabinet"), null);
  assert.equal(await transport.claim("cab-lease"), transportId);
  t.mock.timers.tick(20_000);
  await transport.shutdown();
  assert.equal(socket.destroyed, true);
  await assert.rejects(transport.receive("cab-lease", transportId), /no such SSH transport/);
  assert.ok(f.calls.some(c => c.sql.includes("EXEC audit_append") && String(c.params).includes('"reason":"agent_timeout"')));
});

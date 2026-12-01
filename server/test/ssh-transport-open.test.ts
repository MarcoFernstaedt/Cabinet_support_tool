import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";
import { SshTransport } from "../src/services/ssh-transport.js";
import type { Pool, Tx } from "../src/db/db.js";

const DB = "sqlserver://cabinet_app_login:pw@mssql:1433/cabinet?trustServerCertificate=true";
const devEnv = (extra: Record<string, string> = {}) => ({
  DATABASE_URL: DB, NODE_ENV: "development", SERVER_ROLES: "agent,console", CONSOLE_ORIGIN: "https://console.test",
  CONSOLE_SECRET_KEY: "k".repeat(43), ...extra,
});

function fixture(grant = true) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const tx = { query: async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (sql.includes("FROM user_permissions")) return { rows: grant ? [{ id: "p" }] : [], rowCount: grant ? 1 : 0 };
    if (sql.includes("FROM cabinets WHERE id")) return { rows: [{ id: params[0] }], rowCount: 1 };
    if (sql.includes("SYSUTCDATETIME() AS opened_at")) return { rows: [{ opened_at: new Date() }], rowCount: 1 };
    if (sql.includes("EXEC audit_append")) return { rows: [{ seq: "1" }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  } } as unknown as Tx;
  const pool = { query: tx.query, transaction: async (fn: (tx: Tx) => Promise<unknown>) => fn(tx) } as unknown as Pool;
  return { calls, pool };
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
  const transport = new SshTransport(f.pool, () => {}, true);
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
  const transport = new SshTransport(f.pool, () => {}, false);
  await assert.rejects(transport.open("operator", "cab-1", "token"), /matching permission/);
  assert.ok(!f.calls.some(c => c.sql.includes("FROM cabinets WHERE id")), "it stops before opening a listener");
});

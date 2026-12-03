import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createTestDatabase, type TestDatabase } from "./database.js";

async function fingerprint(db: TestDatabase): Promise<{ schema: string; rows: string }> {
  const owner = db.ownerUrl;
  const { createPool } = await import("../src/db/db.js");
  const pool = await createPool(owner, 2);
  try {
    const q = async (sql: string) => (await pool.query<Record<string, unknown>>(sql)).rows;
    const columns = await q(`SELECT s.name AS s, t.name AS t, c.name AS c, c.system_type_id AS ty, c.max_length AS ml, c.precision AS pr, c.scale AS sc, c.is_nullable AS nl, c.collation_name AS co
                               FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id JOIN sys.schemas s ON s.schema_id = t.schema_id ORDER BY s.name, t.name, c.column_id`);
    const rawIndexes = await q(`SELECT t.name AS t, i.name AS i, i.is_unique AS u, i.type_desc AS ty, i.filter_definition AS fd FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id WHERE i.type > 0 ORDER BY t.name, i.name`);
    const indexes = rawIndexes.map(r => ({ ...r, i: /^(PK|UQ|DF|CK)__/.test(String(r.i)) ? `<auto:${r.ty}>` : r.i }));
    const fks = await q(`SELECT name FROM sys.foreign_keys ORDER BY name`);
    const checks = await q(`SELECT name, definition FROM sys.check_constraints ORDER BY name`);
    const objects = await q(`SELECT name, type FROM sys.objects WHERE type IN ('TR', 'P', 'FN', 'V', 'IF', 'TF') ORDER BY name, type`);
    const schema = createHash("sha256").update(JSON.stringify({ columns, indexes, fks, checks, objects })).digest("hex");
    const counts = await q(`SELECT s.name AS s, t.name AS t, SUM(p.rows) AS n FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id
                              JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1) GROUP BY s.name, t.name ORDER BY s.name, t.name`);
    const rows = createHash("sha256").update(JSON.stringify(counts)).digest("hex");
    return { schema, rows };
  } finally { await pool.end(); }
}

test("a database restored from the template is identical to one built by running every migration", async () => {
  const fresh = await createTestDatabase({ fresh: true });
  const restored = await createTestDatabase();
  try {
    const [a, b] = await Promise.all([fingerprint(fresh), fingerprint(restored)]);
    assert.equal(b.schema, a.schema, "the restored schema matches a full migration run");
    assert.equal(b.rows, a.rows, "the restored seed rows match a full migration run");
  } finally { await fresh.drop(); await restored.drop(); }
});

test("the application login can read and write its tables on a restored database", async () => {
  const db = await createTestDatabase();
  try {
    const { randomUUID } = await import("node:crypto");
    const id = randomUUID();
    await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'tmpl.user', 'Template User', 'admin')", [id]);
    assert.equal((await db.app.query("SELECT username FROM users WHERE id = $1", [id])).rows[0]!.username, "tmpl.user");
    await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Restored Co')", [randomUUID()]);
  } finally { await db.drop(); }
});

// A transaction runs one statement at a time (plan-to-completion PR 4): a second one sent while the first runs is refused at once with
// TransactionBusy, the work rolls back, and the connection goes back to the pool in working order.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { TransactionBusy, transaction } from "../src/db/db.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
test.before(async () => { db = await createTestDatabase(); });
test.after(async () => { await db.drop(); });

const stored = async (key: string) => (await db.app.query("SELECT 1 AS x FROM settings WHERE [key] = $1", [key])).rows.length === 1;
const insert = "INSERT INTO settings ([key], [value]) VALUES ($1, '1')";

test("two statements sent together on one transaction: the second is refused at once and nothing is committed", async () => {
  const key = `tx-busy:${randomUUID()}`;
  const started = Date.now();
  await assert.rejects(transaction(db.app, async tx => {
    await Promise.all([tx.query(`WAITFOR DELAY '00:00:02'; ${insert}`, [key]), tx.query("SELECT 1 AS x")]);
  }), (e: unknown) => e instanceof TransactionBusy && /a statement was sent while another statement was still running/.test(e.message));
  assert.ok(Date.now() - started < 8_000, `refused after ${Date.now() - started} ms`);
  assert.equal(await stored(key), false);
  for (let i = 0; i < 12; i++) assert.equal((await db.app.query<{ x: number }>("SELECT 1 AS x")).rows[0]!.x, 1);
  await transaction(db.app, async tx => { await tx.query(insert, [key]); });
  assert.equal(await stored(key), true);
});

test("a statement left running when the work returns is waited for, and nothing is committed", async () => {
  const key = `tx-busy:${randomUUID()}`;
  await assert.rejects(transaction(db.app, async tx => { void tx.query(`WAITFOR DELAY '00:00:01'; ${insert}`, [key]).catch(() => undefined); }),
    (e: unknown) => e instanceof TransactionBusy && /the transaction ended while another statement/.test(e.message));
  assert.equal(await stored(key), false);
});

test("statements awaited in turn run back to back, however they are chained", async () => {
  const keys = Array.from({ length: 6 }, () => `tx-busy:${randomUUID()}`);
  const n = await transaction(db.app, async tx => {
    for (const key of keys.slice(0, 3)) await tx.query(insert, [key]);
    await tx.query(insert, [keys[3]]).then(() => tx.query(insert, [keys[4]])).then(() => tx.query(insert, [keys[5]]));
    let count = 0;
    for (let i = 0; i < 50; i++) count += (await tx.query<{ x: number }>("SELECT 1 AS x")).rows[0]!.x;
    return count;
  });
  assert.equal(n, 50);
  for (const key of keys) assert.equal(await stored(key), true);
});

test("a statement that fails frees the transaction for the next one", async () => {
  const next = await transaction(db.app, async tx => {
    await assert.rejects(tx.query("SELECT CAST('x' AS int) AS x"), (e: unknown) => !(e instanceof TransactionBusy));
    return tx.query<{ x: number }>("SELECT 1 AS x").then(r => r.rows[0]!.x, (e: unknown) => e);
  }).catch((e: unknown) => e);
  assert.ok(!(next instanceof TransactionBusy), String(next));
});

// The conditions job's own rules, without a database (decision-log D206): its batch size is checked before any query, and a cabinet
// whose judgement fails is marked again and the run fails.
import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeDueConditions } from "../src/services/conditions-due.js";

const CABINET = "6f1c2a3b-4d5e-4f60-8a71-b2c3d4e5f607";

test("a batch is a whole number from 1 to 10,000, checked before the database is asked anything", async () => {
  let asked = 0;
  const pool = { query: async () => { asked++; return { rows: [], rowCount: 0 }; } } as never;
  for (const bad of [0, -1, 1.5, 10_001, Number.NaN, Infinity, "5" as unknown as number, null as unknown as number])
    await assert.rejects(judgeDueConditions(pool, bad), /1 to 10,000/, String(bad));
  assert.equal(asked, 0);
  assert.equal(await judgeDueConditions(pool, 10_000), 0, "nothing marked, nothing judged");
  assert.equal(asked, 1);
});

test("a cabinet whose judgement fails is marked again and the run fails with that error", async () => {
  const statements: { sql: string; params: unknown[] }[] = [];
  const boom = new Error("the database went away");
  const pool = { query: async (sql: string, params: unknown[] = []) => {
    statements.push({ sql, params });
    if (sql.startsWith("UPDATE TOP")) return { rows: [{ id: CABINET }], rowCount: 1 };
    if (sql.includes("SET conditions_due = 1")) return { rows: [], rowCount: 1 };
    throw boom;
  } } as never;
  await assert.rejects(judgeDueConditions(pool, 5), e => e === boom);
  const again = statements.at(-1)!;
  assert.match(again.sql, /SET conditions_due = 1/);
  assert.deepEqual(again.params, [[CABINET]]);
  assert.match(statements[0]!.sql, /UPDATE TOP \(5\)/);
});

import assert from "node:assert/strict";
import test from "node:test";
import type { Queryable, QueryResult } from "../src/db/db.js";
import { cachedPlans, ownerStatement } from "./plan-cache.js";

test("ownerStatement retries error 952 and resolves when the statement succeeds", async () => {
  const statements: string[] = [];
  const owner: Queryable = {
    async query<R>(text: string): Promise<QueryResult<R>> {
      statements.push(text);
      if (statements.length === 1) throw { number: 952 };
      return { rows: [], rowCount: 0 };
    },
  };
  await ownerStatement(owner, "clear cache");
  assert.deepEqual(statements, ["clear cache", "clear cache"]);
});

test("ownerStatement rethrows other errors without retrying", async () => {
  const error = new Error("statement failed");
  let calls = 0;
  const owner: Queryable = {
    async query<R>(): Promise<QueryResult<R>> {
      calls++;
      throw error;
    },
  };
  await assert.rejects(ownerStatement(owner, "clear cache"), caught => caught === error);
  assert.equal(calls, 1);
});

test("cachedPlans runs the statement again when the first plan read is empty", async () => {
  let reads = 0;
  let runs = 0;
  const owner: Queryable = {
    async query<R>(): Promise<QueryResult<R>> {
      const rows = ++reads === 1 ? [] : [{ p: "second plan" }] as R[];
      return { rows, rowCount: rows.length };
    },
  };
  const plans = await cachedPlans(owner, "test_db", ["SELECT"], async () => { runs++; });
  assert.deepEqual(plans, ["second plan"]);
  assert.equal(reads, 2);
  assert.equal(runs, 2);
});

test("cachedPlans returns an empty array after five attempts without plans", async () => {
  let reads = 0;
  let runs = 0;
  const owner: Queryable = {
    async query<R>(): Promise<QueryResult<R>> {
      reads++;
      return { rows: [], rowCount: 0 };
    },
  };
  const plans = await cachedPlans(owner, "test_db", ["SELECT"], async () => { runs++; });
  assert.deepEqual(plans, []);
  assert.equal(reads, 5);
  assert.equal(runs, 5);
});

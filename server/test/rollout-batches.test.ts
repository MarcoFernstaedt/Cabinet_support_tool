import test from "node:test";
import assert from "node:assert/strict";
import { plannedBatches } from "../src/services/rollouts.js";

test("custom batches label the cabinets they hold and omit empty batches", () => {
  const cabinet = { in_office: true };
  assert.deepEqual(plannedBatches([cabinet], [{ cabinets: 5 }, { percent: 50 }]), [[2, [cabinet], "1 cabinet"]]);
  assert.deepEqual(plannedBatches([], [{ cabinets: 5 }, { percent: 50 }]), []);
  assert.deepEqual(plannedBatches([cabinet, cabinet, cabinet], [{ cabinets: 2 }, { percent: 100 }]),
    [[2, [cabinet, cabinet], "2 cabinets"], [3, [cabinet], "1 cabinet"]]);
});

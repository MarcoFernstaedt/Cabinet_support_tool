import test from "node:test";
import assert from "node:assert/strict";
import { canDecide, decisionText, reachText } from "../src/lib/approvals.ts";

const asked = { state: "pending" as const, requestedBy: { id: "AAA", name: "Tess" }, escalateAt: "2026-11-30T10:05:00Z" };
const before = Date.parse("2026-11-30T10:01:00Z"), after = Date.parse("2026-11-30T10:06:00Z");

test("a Tier 2 decides at once, an Admin only once it is passed on, and nobody decides their own or a closed request", () => {
  assert.equal(canDecide(asked, { id: "bbb", role: "tier2" }, before), true);
  assert.equal(canDecide(asked, { id: "ccc", role: "admin" }, before), false);
  assert.equal(canDecide(asked, { id: "ccc", role: "admin" }, after), true);
  assert.equal(canDecide(asked, { id: "aaa", role: "tier2" }, after), false, "the requester, in any letter case");
  assert.equal(canDecide(asked, { id: "ddd", role: "tier1" }, after), false);
  assert.equal(canDecide({ ...asked, state: "denied" }, { id: "bbb", role: "tier2" }, after), false);
});

test("what a request reaches and how it ended read as plain sentences", () => {
  assert.equal(reachText({ cabinets: 1, syncCabinets: 0 }), "1 cabinet");
  assert.equal(reachText({ cabinets: 12, syncCabinets: 2 }), "12 cabinets, 2 of them sync cabinets");
  assert.equal(decisionText({ state: "denied", summary: "Scanner driver 2.1 to North", decidedBy: { id: "b", name: "Sam" }, decisionReason: "Wait for Friday", outcome: null }),
    "Scanner driver 2.1 to North: denied by Sam: Wait for Friday.");
  assert.equal(decisionText({ state: "executed", summary: "Scanner driver 2.1 to North", decidedBy: { id: "b", name: "Sam" }, decisionReason: "Go", outcome: "Started." }),
    "Scanner driver 2.1 to North: approved and started by Sam: Go. Started.");
});

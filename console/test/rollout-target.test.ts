import test from "node:test";
import assert from "node:assert/strict";
import { TARGET_FILTERS, startOutcome, targetBadge, targetNote } from "../src/lib/rollout-target.ts";

const name = (c: string) => ({ check_in: "check-in within 5 minutes" } as Record<string, string>)[c] ?? c;

test("a skipped cabinet is called offline only when it was out of contact", () => {
  assert.deepEqual(targetBadge({ state: "skipped", outcome: "offline" }), ["off", "Skipped (offline)"]);
  assert.deepEqual(targetBadge({ state: "skipped", outcome: null }), ["off", "Skipped (not reached)"]);
  for (const outcome of ["failed", "timed_out", "", "OFFLINE"]) assert.equal(targetBadge({ state: "skipped", outcome })[1], "Skipped (not reached)", outcome);
});

test("a skipped cabinet with no outcome still shows why", () => {
  const notReached = { state: "skipped", outcome: null, check: null, message: "The rollout completed before this cabinet took the version." };
  assert.equal(targetNote(notReached, name), notReached.message);
  assert.equal(targetNote({ ...notReached, message: null }, name), null);
  assert.equal(targetNote({ state: "skipped", outcome: "offline", check: null, message: "Offline when the rollout completed: not upgraded." }, name),
    "offline: Offline when the rollout completed: not upgraded.");
});

test("the other states read as before", () => {
  assert.deepEqual(targetBadge({ state: "pending", outcome: null }), ["off", "Waiting"]);
  assert.deepEqual(targetBadge({ state: "offered", outcome: null }), ["info", "Offered"]);
  assert.deepEqual(targetBadge({ state: "succeeded", outcome: "succeeded" }), ["ok", "Upgraded"]);
  assert.deepEqual(targetBadge({ state: "failed", outcome: "timed_out" }), ["crit", "Failed"]);
  assert.deepEqual(targetBadge({ state: "constructor", outcome: null }), ["off", "constructor"], "an unknown state is shown as it is");
  assert.equal(targetNote({ state: "failed", outcome: "rolled_back", check: "check_in", message: "no heartbeat" }, name), "rolled back at the check-in within 5 minutes check: no heartbeat");
  assert.equal(targetNote({ state: "succeeded", outcome: "succeeded", check: null, message: "Running 0.3.0." }, name), null);
  assert.equal(targetNote({ state: "pending", outcome: null, check: null, message: null }, name), null);
});

test("a cabinet refused a download slot reads as waiting for one, with when it asks again, never as failed", () => {
  const waiting = { state: "offered", outcome: null, check: null, message: null, downloadWaitUntil: "2026-12-08T10:02:00.000Z" };
  assert.deepEqual(targetBadge(waiting), ["info", "Waiting for a download slot"]);
  assert.deepEqual(targetBadge({ ...waiting, state: "pending", message: "Waiting for a download slot." }), ["info", "Waiting for a download slot"]);
  assert.equal(targetNote(waiting, name, iso => `at:${iso}`), "The server had no download slot free; this cabinet is tried again at at:2026-12-08T10:02:00.000Z.");
  // Once it has an outcome, the wait is history: the outcome is what shows.
  assert.deepEqual(targetBadge({ ...waiting, state: "failed", outcome: "timed_out" }), ["crit", "Failed"]);
  assert.deepEqual(targetBadge({ ...waiting, state: "succeeded", outcome: "succeeded" }), ["ok", "Upgraded"]);
  assert.deepEqual(targetBadge({ ...waiting, downloadWaitUntil: null }), ["info", "Offered"]);
});

test("the filter offers every state once, and calls the skipped ones Skipped, not offline", () => {
  assert.deepEqual(TARGET_FILTERS, [["pending", "Waiting"], ["offered", "Offered"], ["succeeded", "Upgraded"], ["failed", "Failed"], ["skipped", "Skipped"]]);
});

test("a start that was sent for approval is not reported as started", () => {
  assert.equal(startOutcome({ approvalId: "a" }, "Rollout of 1.0.0", "Pilot"), "Rollout of 1.0.0 is waiting for approval.");
  assert.equal(startOutcome({ rolloutId: "r" }, "Rollout of 1.0.0", "Pilot, Desk"), "Rollout of 1.0.0 started with Pilot, Desk.");
});

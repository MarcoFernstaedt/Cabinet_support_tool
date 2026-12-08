import test from "node:test";
import assert from "node:assert/strict";
import { assembleSavedStandards, readSignatures, saveStandard } from "../src/lib/fleet-standards.ts";

test("a standard is assembled only after the write succeeds", async () => {
  const steps: string[] = [];
  await assert.rejects(saveStandard(async () => { throw new Error("write refused"); }, async () => {
    steps.push("assemble");
  }), /write refused/);
  assert.deepEqual(steps, []);
  await saveStandard(async () => { steps.push("write"); }, async () => { steps.push("assemble"); });
  assert.deepEqual(steps, ["write", "assemble"]);
});

test("a role save assembles each cabinet across the scope pages", async () => {
  const targets: unknown[] = [];
  const result = await assembleSavedStandards({ level: "role", id: "satellite" },
    async after => after ? { cabinets: [{ id: "second" }], next: null } : { cabinets: [{ id: "first" }], next: "first" },
    async target => { targets.push(target); return { stamped: 1, current: 0, alreadyStamped: 0 }; });
  assert.deepEqual(targets, [{ level: "cabinet", id: "first" }, { level: "cabinet", id: "second" }]);
  assert.deepEqual(result, { stamped: 2, current: 0, alreadyStamped: 0 });
});

test("reads the offline signer's batch shape and refuses malformed entries", () => {
  const batch = { signatures: [{ cabinetId: "11111111-1111-4111-8111-111111111111", revision: "a".repeat(64),
    signature: { keyId: "b".repeat(64), algorithm: "ecdsa-p256-sha256", signature: "c2ln" } }] };
  assert.deepEqual(readSignatures(JSON.stringify(batch)), batch.signatures);
  assert.throws(() => readSignatures(JSON.stringify({ signatures: [null] })), /signatures file/);
});

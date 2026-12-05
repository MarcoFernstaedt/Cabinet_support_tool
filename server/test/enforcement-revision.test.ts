// The enforcement policy's revision hash (fleet-management plan, PR 4; server/src/services/enforcement.ts). Pure: no database. The
// revision is a content hash over the held standards — their category, mode and desired value — so the same policy hashes the same and
// any change to a desired value or a mode changes it. The agent will acknowledge it (PR 5), so a stable, sensitive hash matters.
import test from "node:test";
import assert from "node:assert/strict";
import { policyRevision, type EnforceItem } from "../src/services/enforcement.js";

const item = (over: Partial<EnforceItem>): EnforceItem =>
  ({ category: "firewall.policy", mode: "hold", modeSource: "default", desired: { domain: true, private: false, public: false }, source: "fleet", ...over });

const base: EnforceItem[] = [
  item({ category: "services.watched", desired: ["BioScanSvc", "Spooler"], source: "site" }),
  item({ category: "services.disabled", desired: ["Fax"], source: "fleet" }),
  item({ category: "firewall.policy", desired: { domain: true, private: false, public: false }, source: "client" }),
  item({ category: "usb.suspendOff", desired: true, source: "default" }),
];

test("the same resolved policy hashes to the same revision", () => {
  const a = policyRevision(base);
  const b = policyRevision(base.map(i => ({ ...i })));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/, "a sha-256 hex digest");
});

test("a different desired value changes the revision", () => {
  const changed = base.map(i => (i.category === "services.disabled" ? { ...i, desired: ["Fax", "RemoteRegistry"] } : i));
  assert.notEqual(policyRevision(base), policyRevision(changed));
});

test("a different mode changes the revision (hold vs observe are not the same policy)", () => {
  const observed = base.map(i => (i.category === "firewall.policy" ? { ...i, mode: "observe" as const } : i));
  assert.notEqual(policyRevision(base), policyRevision(observed));
});

test("the source and modeSource are not part of the revision: where a value comes from does not change what is enforced", () => {
  const moved = base.map(i => ({ ...i, source: "cabinet", modeSource: "cabinet" as const }));
  assert.equal(policyRevision(base), policyRevision(moved));
});

test("the item order is part of the hash input but the resolver's order is fixed, so a reordered copy is a different hash", () => {
  // enforcementPolicy always emits items in the ENFORCEABLE order; this documents that the hash is order-sensitive, which is why that
  // order is fixed rather than sorted at hash time.
  const reversed = [...base].reverse();
  assert.notEqual(policyRevision(base), policyRevision(reversed));
});

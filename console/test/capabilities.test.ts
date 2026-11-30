import test from "node:test";
import assert from "node:assert/strict";
import { capabilityLine, NOT_REPORTED, notApplicableText, windowsLine, type AgentCapabilities } from "../src/lib/capabilities.ts";

const report: AgentCapabilities = { operations: ["system.info", "package.install"], packageTypes: ["driver", "msi"],
  os: { product: "windows11", build: 22631, revision: 4460 }, architecture: "windows-x64" };

test("a reported cabinet is described by its Windows, build and architecture, and by what its agent runs", () => {
  assert.equal(windowsLine(report), "Windows 11, build 22631.4460, 64-bit");
  assert.equal(windowsLine({ ...report, os: { product: "windows10", build: 19045, revision: 5131 }, architecture: "windows-x86" }), "Windows 10, build 19045.5131, 32-bit");
  assert.equal(capabilityLine(report), "2 operations; installs driver and MSI packages");
  assert.equal(capabilityLine({ ...report, operations: ["system.info"], packageTypes: [] }), "1 operation; installs no packages");
});

test("a cabinet whose agent sent no report says so and guesses nothing", () => {
  for (const missing of [null, undefined]) {
    assert.equal(windowsLine(missing), NOT_REPORTED);
    assert.equal(capabilityLine(missing), NOT_REPORTED);
  }
});

test("the cabinets a bulk change leaves out are counted in words", () => {
  assert.equal(notApplicableText(1), "1 cabinet is left out: its agent cannot run this.");
  assert.equal(notApplicableText(3), "3 cabinets are left out: their agents cannot run this.");
});

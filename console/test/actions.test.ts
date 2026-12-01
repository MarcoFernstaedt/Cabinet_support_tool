import test from "node:test";
import assert from "node:assert/strict";
import { canDecide, compatible, draftBody, draftFrom, emptyDraft, nextParameterName, previewRisk, stepText, type Action, type ActionOperation, type Draft } from "../src/lib/actions.ts";

const catalog: ActionOperation[] = [
  { operation: "services.list", kind: "read", risk: "read", fields: [] },
  { operation: "service.control", kind: "write", risk: "high", fields: [{ name: "name", type: "service", required: true }, { name: "action", type: "choice", required: true, choices: ["start", "stop", "restart"] }] },
  { operation: "power.set", kind: "write", risk: "change", fields: [{ name: "setting", type: "choice", required: true, choices: ["usb_selective_suspend", "fast_startup"] }, { name: "enabled", type: "boolean", required: true }] },
  { operation: "system.restart", kind: "write", risk: "high", fields: [{ name: "mode", type: "choice", required: true, choices: ["restart", "shutdown", "cancel"] }, { name: "delaySeconds", type: "integer", required: false, minimum: 0, maximum: 3600 }, { name: "message", type: "text", required: false }] },
  { operation: "network.setDns", kind: "write", risk: "high", fields: [{ name: "interfaceIndex", type: "adapter", required: true }, { name: "mode", type: "choice", required: true, choices: ["automatic", "static"] }, { name: "servers", type: "textList", required: false }] },
];

const draft = (over: Partial<Draft>): Draft => ({ ...emptyDraft(), name: " Fix power ", ...over });

test("a draft becomes the body the server checks: typed fixed values, bindings, and nothing for an optional field left empty", () => {
  const body = draftBody(draft({
    parameters: [{ name: "p1", label: "On or off", kind: "choice", choices: "true, false", minimum: "", maximum: "" }, { name: "p2", label: "Adapter", kind: "adapter", choices: "", minimum: "", maximum: "" }],
    steps: [
      { operation: "power.set", values: { setting: { from: "fixed", text: "fast_startup", parameter: "" }, enabled: { from: "parameter", text: "", parameter: "p1" } } },
      { operation: "system.restart", values: { mode: { from: "fixed", text: "restart", parameter: "" }, delaySeconds: { from: "fixed", text: "60", parameter: "" }, message: { from: "fixed", text: "  ", parameter: "" } } },
      { operation: "network.setDns", values: { interfaceIndex: { from: "parameter", text: "", parameter: "p2" }, mode: { from: "fixed", text: "static", parameter: "" }, servers: { from: "fixed", text: "10.0.0.1, 10.0.0.2", parameter: "" } } },
    ],
  }), catalog);
  assert.equal(body.name, "Fix power");
  assert.deepEqual(body.parameters[0], { name: "p1", label: "On or off", kind: "choice", choices: [{ value: true, label: "true" }, { value: false, label: "false" }] }, "a choice bound to a yes/no field carries yes/no values");
  assert.deepEqual(body.steps[0]!.params, { setting: "fast_startup", enabled: { fromParameter: "p1" } });
  assert.deepEqual(body.steps[1]!.params, { mode: "restart", delaySeconds: 60 });
  assert.deepEqual(body.steps[2]!.params, { interfaceIndex: { fromParameter: "p2" }, mode: "static", servers: ["10.0.0.1", "10.0.0.2"] });
  assert.equal("replaces" in body, false);
});

test("a parameter is offered only for fields it fits: a service for a service, a choice or number for the rest", () => {
  const p = (kind: "choice" | "number" | "service" | "adapter" | "package") => ({ name: "p1", label: "x", kind, choices: "", minimum: "", maximum: "" });
  const service = catalog[1]!.fields[0]!, action = catalog[1]!.fields[1]!;
  assert.deepEqual(["choice", "number", "service", "adapter", "package"].map(k => compatible(service, p(k as "choice"))), [false, false, true, false, false]);
  assert.deepEqual(["choice", "number", "service", "adapter", "package"].map(k => compatible(action, p(k as "choice"))), [true, true, false, false, false]);
  assert.equal(nextParameterName([p("choice"), { ...p("number"), name: "p3" }]), "p2");
});

test("the preview shows the highest step's risk, and a signed action opens as a new version of itself", () => {
  assert.equal(previewRisk(emptyDraft(), catalog), null);
  assert.equal(previewRisk(draft({ steps: [{ operation: "services.list", values: {} }] }), catalog), "read");
  assert.equal(previewRisk(draft({ steps: [{ operation: "services.list", values: {} }, { operation: "power.set", values: {} }, { operation: "services.list", values: {} }] }), catalog), "change");
  const signed: Action = {
    id: "a1", seriesId: "s1", version: 2, name: "Restart a service", description: null, risk: "high", fleetAllowed: false, state: "signed",
    parameters: [{ name: "p1", label: "Service", kind: "service" }, { name: "p2", label: "Wait", kind: "number", minimum: 0, maximum: 60 }],
    steps: [{ operation: "service.control", params: { name: { fromParameter: "p1" }, action: "restart" } }, { operation: "network.setDns", params: { interfaceIndex: { fromParameter: "p1" }, mode: "static", servers: ["10.0.0.1"] } }],
    proposedBy: { id: "U1", name: "Ada" }, proposedAt: "2026-12-01T00:00:00Z", decidedBy: { id: "u2", name: "Bo" }, decidedAt: null, decisionReason: "ok",
  };
  const again = draftBody(draftFrom(signed), catalog);
  assert.deepEqual([again.replaces, again.steps, again.parameters], ["a1", signed.steps, signed.parameters], "a round trip changes nothing");
  assert.equal(stepText(signed.steps[0]!, signed.parameters), 'service.control (name from "Service"; action = restart)');
});

test("only another Admin may sign or reject, and only while it waits", () => {
  const a = { state: "proposed" as const, proposedBy: { id: "U1", name: "Ada" } };
  assert.equal(canDecide(a, { id: "u1", role: "admin" }), false, "nobody signs their own, whatever the letter case");
  assert.equal(canDecide(a, { id: "u2", role: "admin" }), true);
  assert.equal(canDecide(a, { id: "u2", role: "tier2" }), false);
  assert.equal(canDecide({ ...a, state: "signed" }, { id: "u2", role: "admin" }), false);
});

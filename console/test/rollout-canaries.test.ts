import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("confirming a rollout sends both canaries and the rollout view renders each outcome", async t => {
  const vite = await createServer({ appType: "custom", server: { middlewareMode: true, watch: null, ws: false } });
  try {
    const { confirmRolloutStart, CanaryOutcomes } = await vite.ssrLoadModule("/src/pages/admin/Upgrades.tsx") as typeof import("../src/pages/admin/Upgrades.tsx");
    const body = { version: "0.2.0", architecture: "windows-x64", pilotCabinetIds: ["alpha", "beta"], successRatePercent: 95, failureLimitPercent: 5 };
    const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ rolloutId: "rollout" }, { status: 201 }));
    let confirm: ((token: string) => Promise<void>) | undefined;
    let message: string | undefined;
    confirmRolloutStart((action, target, prompt, send, params) => {
      assert.equal(action, "rollout.start");
      assert.equal(target, "fleet");
      assert.deepEqual(params, body);
      assert.match(renderToStaticMarkup(prompt), /Front desk, Lab/);
      confirm = send;
    }, body, "0.2.0", "Front desk, Lab", result => { message = result; });
    assert.equal(fetch.mock.callCount(), 0);
    assert.ok(confirm);
    await confirm("one-time-token");
    assert.equal(fetch.mock.callCount(), 1);
    const [path, request] = fetch.mock.calls[0]!.arguments;
    assert.equal(path, "/api/admin/rollouts");
    assert.equal(request?.method, "POST");
    assert.deepEqual(JSON.parse(String(request?.body)), { ...body, stepUpToken: "one-time-token" });
    assert.match(message!, /started with Front desk, Lab/);

    const target = { site: "North", client: "Acme", batch: 1, fromVersion: "0.1.0", agentVersion: "0.1.0", offeredAt: null, finishedAt: null, inOffice: false };
    const markup = renderToStaticMarkup(createElement(CanaryOutcomes, { canaries: [
      { ...target, cabinetId: "alpha", cabinet: "Front desk", state: "succeeded", outcome: "succeeded", check: null, message: null },
      { ...target, cabinetId: "beta", cabinet: "Lab", state: "failed", outcome: "refused", check: "package_hash", message: "The package hash did not match." },
    ] }));
    assert.match(markup, /Front desk<\/a>.*?Upgraded<.*?<\/li>/);
    assert.match(markup, /Lab<\/a>.*?Refused<.*?package hash did not match\.<\/div><\/li>/);
  } finally {
    await vite.close();
  }
});

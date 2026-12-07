import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startConsole } from "./browser-console.js";
import { launchChromium } from "./browser-launch.js";

const dist = join(resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".."), "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";

test("an Admin adds, tests and removes an alert notification route in Settings", { skip, timeout: 120_000 }, async () => {
  const browser = await launchChromium();
  const c = await startConsole(dist, { resolveWebhookHost: async () => ["203.0.113.10"] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await c.signIn(page);
    await page.goto(`${c.origin}/admin/settings`);
    const section = page.getByRole("region", { name: "Alert notifications" });
    await section.getByRole("heading", { name: "Alert notifications" }).waitFor();
    const form = section.getByRole("form", { name: "Add a notification route" });
    await form.getByLabel("Name", { exact: true }).fill("Ward alerts");
    await form.getByLabel("Kind").selectOption("generic");
    await form.getByLabel("Webhook address (https)").fill("https://hooks.example.com/private-token");
    await form.getByRole("button", { name: "Add route" }).click();
    await c.confirmWithCode(page);

    const row = section.getByRole("row").filter({ hasText: "Ward alerts" });
    await row.getByText(/hooks\.example\.com/).waitFor();
    const key = section.getByRole("status").filter({ hasText: "Signing key for Ward alerts, shown this once" });
    await key.waitFor();
    assert.match(await key.locator("code").innerText(), /^[A-Za-z0-9_-]{43}$/);
    await key.getByRole("button", { name: "I have kept it" }).click();
    await key.waitFor({ state: "detached" });
    await page.reload();
    await row.waitFor();
    assert.equal(await key.count(), 0);

    await row.getByRole("button", { name: "Send a test" }).click();
    await section.getByRole("status").filter({ hasText: "A test message to Ward alerts is queued." }).waitFor();
    await row.getByRole("button", { name: "Remove route Ward alerts" }).click();
    await page.getByRole("dialog").getByText("Stop sending alerts to Ward alerts (hooks.example.com).").waitFor();
    await c.confirmWithCode(page);
    await section.getByRole("status").filter({ hasText: "Route Ward alerts removed." }).waitFor();
    await row.waitFor({ state: "detached" });
  } finally {
    await browser.close();
    await c.close();
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startConsole } from "./browser-console.js";
import { launchChromium } from "./browser-launch.js";

const dist = join(resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".."), "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";

test("a route whose code chunk fails to load recovers from the error page without a hand-typed reload", { skip, timeout: 120_000 }, async () => {
  const browser = await launchChromium();
  const c = await startConsole(dist);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await c.signIn(page);
    let fail = true;
    await page.route("**/assets/Baselines-*.js", async route => { if (fail) await route.abort(); else await route.continue(); });

    await page.goto(`${c.origin}/admin/baselines`);
    await page.getByText("This page could not be shown").waitFor();
    assert.equal(await page.getByRole("heading", { name: "Baselines", level: 1 }).count(), 0, "the page cannot render while its chunk is failing");

    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("heading", { name: "Baselines", level: 1 }).waitFor();
    assert.equal(await page.getByText("This page could not be shown").count(), 0, "the error page is gone once the chunk loads");
  } finally {
    await browser.close();
    await c.close();
  }
});

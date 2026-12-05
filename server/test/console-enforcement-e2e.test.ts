// The Enforcement panel on a cabinet's Standards tab, in a real browser (fleet-management plan, PR 4). It shows every enforceable
// standard with its mode; an Admin switches a category between hold and observe and the change sticks; a Tier 1 person sees the same
// panel but no hold/observe buttons (the gate is the server's, as on every other write surface). No network standard ever appears.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DemoSimulator } from "../src/demo/demo.js";
import { startConsole } from "./browser-console.js";
import { launchChromium } from "./browser-launch.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";

test("the Standards tab's Enforcement panel: an Admin flips a mode, a Tier 1 person sees it read-only", { skip, timeout: 300_000 }, async () => {
  const browser = await launchChromium();
  const c = await startConsole(dist);
  const simulator = new DemoSimulator(c.db.app, () => {});
  simulator.start();
  const problems: string[] = [];
  const watch = (page: Awaited<ReturnType<Awaited<ReturnType<typeof browser.newContext>>["newPage"]>>) => {
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/status of (401|403|404|409|429)/.test(m.text())) problems.push(m.text()); });
  };
  try {
    const admin = await (await browser.newContext()).newPage();
    watch(admin);
    await c.signIn(admin);
    await c.startDemo(admin);
    const cab = (await c.db.app.query<{ id: string }>(
      "SELECT TOP (1) id FROM cabinets WHERE demo_scenario IS NOT NULL AND status = 'active' ORDER BY name")).rows[0]!;

    await c.addUser("tess.tier2", "tier2");
    await c.addUser("sam.support", "tier1");
    await c.db.app.query("UPDATE users SET tour_completed = 1 WHERE username IN ('tess.tier2', 'sam.support')");

    // Admin: the panel lists every enforceable standard, all on Hold by default, with no network category.
    await admin.goto(`${c.origin}/cabinets/${cab.id}/standards`);
    const panel = admin.locator("section", { has: admin.getByRole("heading", { name: "Enforcement" }) });
    await panel.getByRole("heading", { name: "Enforcement" }).waitFor({ timeout: 60_000 });
    for (const label of ["Services kept running", "Services kept disabled", "Firewall policy", "USB selective suspend"])
      await panel.getByRole("rowheader", { name: label }).waitFor({ timeout: 30_000 });
    assert.equal(await panel.getByText(/network\./i).count(), 0, "no network standard is ever offered");

    // Flip the firewall policy to Observe; the badge follows and the change survives a reload (it was written, not just local state).
    const fwRow = panel.locator("tr", { has: admin.getByRole("rowheader", { name: "Firewall policy" }) });
    await fwRow.getByText("Hold").first().waitFor();
    await fwRow.getByRole("button", { name: "Observe" }).click();
    await fwRow.getByText("Observe").first().waitFor({ timeout: 30_000 });
    await admin.reload();
    const fwRow2 = admin.locator("section", { has: admin.getByRole("heading", { name: "Enforcement" }) })
      .locator("tr", { has: admin.getByRole("rowheader", { name: "Firewall policy" }) });
    await fwRow2.getByText("Observe").first().waitFor({ timeout: 60_000 });

    // Tier 1: the same panel, but no hold/observe buttons (the server, not a hidden button, is the gate).
    const sam = await (await browser.newContext()).newPage();
    watch(sam);
    await c.signInAs(sam, "sam.support");
    await sam.goto(`${c.origin}/cabinets/${cab.id}/standards`);
    const samPanel = sam.locator("section", { has: sam.getByRole("heading", { name: "Enforcement" }) });
    await samPanel.getByRole("rowheader", { name: "Firewall policy" }).waitFor({ timeout: 60_000 });
    assert.equal(await samPanel.getByRole("button", { name: "Observe" }).count(), 0, "Tier 1 gets no mode buttons");
    assert.equal(await samPanel.getByRole("button", { name: "Hold" }).count(), 0, "Tier 1 gets no mode buttons");

    assert.deepEqual(problems, []);
  } catch (e) {
    throw new Error(`${(e as Error).message}\nProblems: ${problems.join(" | ")}`);
  } finally {
    simulator.stop();
    await browser.close();
    await c.close();
  }
});

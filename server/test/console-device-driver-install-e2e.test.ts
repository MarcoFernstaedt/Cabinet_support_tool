// Installing a driver for a broken device from the Devices and drivers tab, in a real browser (fleet-management plan, PR 3).
// A demo cabinet reports a device Windows cannot start for want of a driver (Code 28), with its hardware IDs; an approved driver
// package in the library matches those IDs. The Devices tab offers the package beside the device, with Install for Tier 2 and no
// Install button for Tier 1 — the same gating the Software section uses (console-writes-e2e.test.ts), checked here on this panel.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DemoSimulator } from "../src/demo/demo.js";
import { startConsole } from "./browser-console.js";
import { launchChromium } from "./browser-launch.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const SHA = "cd".repeat(32);

test("the Devices and drivers tab offers a matching driver for a broken device: Tier 2 can install it, Tier 1 cannot", { skip, timeout: 300_000 }, async () => {
  const browser = await launchChromium(); // first, so a browser that will not start leaves nothing running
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

    // One healthy demo satellite becomes the cabinet with the driverless device; a matching approved driver package is added to the
    // library. The package lists the device's general hardware ID second, so a match that read only the first ID would miss it.
    const cab = (await c.db.app.query<{ id: string; name: string }>(
      "SELECT TOP (1) id, name FROM cabinets WHERE demo_scenario = 'healthy' AND role = 'satellite' ORDER BY name")).rows[0]!;
    await c.db.app.query("UPDATE cabinets SET demo_scenario = 'device_driver_missing' WHERE id = $1", [cab.id]);
    const uma = await c.addUser("uma.upload", "admin");
    await c.db.app.query(`INSERT INTO packages (id, name, version, vendor, type, supports_windows10, supports_windows11, hardware_ids, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                          VALUES ($1, 'Fingerprint reader driver', '3.2.0', 'Example Biometrics', 'driver', 1, 1, $2, 'approved', $3, 2048, 'CN=Example Biometrics', $5, $4, SYSUTCDATETIME())`,
      [randomUUID(), JSON.stringify(["USB\\VID_9999&PID_9999", "USB\\VID_1234&PID_5678"]), SHA, c.adminId, uma]);

    // A second approved driver whose hardware IDs match nothing on this device: a panel that offered every
    // approved package instead of the matches would have shown it.
    await c.db.app.query(`INSERT INTO packages (id, name, version, vendor, type, supports_windows10, supports_windows11, hardware_ids, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                          VALUES ($1, 'Unrelated driver', '9.9.9', 'Other Vendor', 'driver', 1, 1, $2, 'approved', $3, 1024, 'CN=Other Vendor', $5, $4, SYSUTCDATETIME())`,
      [randomUUID(), JSON.stringify(["USB\\VID_AAAA&PID_BBBB"]), SHA, c.adminId, uma]);

    await c.addUser("tess.tier2", "tier2");
    await c.addUser("sam.support", "tier1");
    await c.db.app.query("UPDATE users SET tour_completed = 1 WHERE username IN ('tess.tier2', 'sam.support')");

    // Tier 2 sees the broken device, the matching package beside it, and the Install button.
    const tess = await (await browser.newContext()).newPage();
    watch(tess);
    await c.signInAs(tess, "tess.tier2");
    await tess.goto(`${c.origin}/cabinets/${cab.id}/devices`);
    await tess.getByRole("rowheader", { name: /Fingerprint Reader/ }).first().waitFor({ timeout: 60_000 });
    const section = tess.locator("section", { has: tess.getByRole("heading", { name: "Install a driver for a device" }) });
    await section.getByRole("heading", { name: "Install a driver for a device" }).waitFor({ timeout: 30_000 });
    const card = section.locator(".packages > li").filter({ hasText: "Fingerprint reader driver" });
    await card.waitFor({ timeout: 30_000 });
    await section.locator(".group").first().getByText(/USB\\VID_1234&PID_5678/).waitFor();
    await section.locator(".group").first().getByText("Code 28").waitFor();
    assert.equal(await section.locator('.packages > li').count(), 1, 'only the package that matches is offered');
    assert.equal(await section.locator('.packages > li').filter({ hasText: 'Unrelated driver' }).count(), 0, 'a package with no matching hardware ID is not offered');
    assert.equal(await card.getByRole("button", { name: "Install" }).count(), 1, "Tier 2 gets the Install button");

    // Tier 1 sees the same package but no Install button (the gate is the server's, not a hidden button).
    const sam = await (await browser.newContext()).newPage();
    watch(sam);
    await c.signInAs(sam, "sam.support");
    await sam.goto(`${c.origin}/cabinets/${cab.id}/devices`);
    const samCard = sam.locator("section", { has: sam.getByRole("heading", { name: "Install a driver for a device" }) })
      .locator(".packages > li").filter({ hasText: "Fingerprint reader driver" });
    await samCard.waitFor({ timeout: 60_000 });
    assert.equal(await samCard.getByRole("button", { name: "Install" }).count(), 0, "Tier 1 gets no Install button");

    assert.deepEqual(problems, []);
  } catch (e) {
    throw new Error(`${(e as Error).message}\nProblems: ${problems.join(" | ")}`);
  } finally {
    simulator.stop();
    await browser.close();
    await c.close();
  }
});

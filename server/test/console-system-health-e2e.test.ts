import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { recordJobRun } from "../src/services/job-runs.js";
import { startConsole } from "./browser-console.js";
import { launchChromium } from "./browser-launch.js";
import { asOwner } from "./database.js";

const dist = join(resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".."), "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";

test("an Admin opens System health from Admin and sees the failed backup step and the failed job step; a Tier 1 is told it is for Admins", { skip, timeout: 120_000 }, async () => {
  const browser = await launchChromium();
  const c = await startConsole(dist);
  try {
    await asOwner(c.db, owner => owner.query(
      "INSERT INTO backup_runs (finished_at, outcome, failed_step, off_box) VALUES (DATEADD(hour, -2, SYSUTCDATETIME()), 'failed', 'copy to BACKUP_TARGET', 'not_made')"));
    await recordJobRun(c.db.app, "daily", ["audit chain check"]);

    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await c.signIn(page);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Admin" }).click();
    await page.getByRole("link", { name: /System health/ }).click();
    await page.getByRole("heading", { name: "System health", level: 1 }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/admin/health");

    await page.getByText("while copy to BACKUP_TARGET").waitFor();
    const nightly = page.getByRole("region", { name: "Scheduled jobs" }).getByRole("row").filter({ hasText: "nightly job (audit chain check, retention)" });
    await nightly.getByText(/: audit chain check$/).waitFor();
    assert.equal(await page.getByRole("region", { name: "Open operations alerts" }).count(), 1);

    await c.addUser("tina.tier1", "tier1");
    const other = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await c.signInAs(other, "tina.tier1");
    await other.goto(`${c.origin}/admin/health`);
    await other.getByRole("heading", { name: "Admin only", level: 1 }).waitFor();
    assert.equal(await other.getByText("copy to BACKUP_TARGET").count(), 0);
  } finally {
    await browser.close();
    await c.close();
  }
});

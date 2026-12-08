import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { hashPassword } from "../src/auth/passwords.js";
import * as totp from "../src/auth/totp.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { createTestDatabase, startFeed } from "./database.js";
import { tempDir } from "./helpers.js";
import { requestApproval } from "../src/services/approvals.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import { launchChromium } from "./browser-launch.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const freePort = (): Promise<number> => new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

test("a Tier 2 sees a waiting request in a pop-up that stays, opens it, and approves it with a reason and a code; the rollout starts", { skip, timeout: 240_000 }, async () => {
  const browser = await launchChromium(); // first, so a browser that will not start leaves nothing running
  const db = await createTestDatabase();
  let clock = Date.now();
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const secrets = new SecretBox(randomBytes(32).toString("base64"));
  const stream = new ResultStream(await startFeed(db), db.app);
  await stream.start();
  const app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: await developmentIssuingKey(tempDir()), origin, stream, staticDir: dist, logger: false, now: () => clock });
  await app.listen({ host: "127.0.0.1", port });

  const password = "correct horse battery staple";
  const adaSecret = totp.newSecret();
  const adaId = randomUUID();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                      VALUES ($1, 'ada.admin', 'Ada Lead', 'tier2', $2, 0, 1, $3, 1)`, [adaId, await hashPassword(password), secrets.seal(adaSecret)]);
  const clientId = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Acme Health')", [clientId]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [siteId, clientId]);
  const techId = randomUUID(), uploaderId = randomUUID(), packageId = randomUUID(), cabinetIds = [randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO users (id, username, name, role, tour_completed) VALUES ($1, 'tess.tech', 'Tess Tech', 'tier1', 1), ($2, 'una.up', 'Una Up', 'admin', 1)", [techId, uploaderId]);
  for (const [i, k] of cabinetIds.entries())
    await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                        VALUES ($1, $2, $3, 'standalone', 'active', '0.5.0', 0, SYSUTCDATETIME())`, [k, siteId, `Ward ${i}`]);
  await db.app.query(`INSERT INTO packages (id, name, version, vendor, type, state, sha256, size_bytes, signer, uploaded_by, approved_by, approved_at)
                      VALUES ($1, 'Scanner driver', '2.1.0', 'Vendor', 'driver', 'approved', $2, 1000, 'CN=Vendor', $3, $4, SYSUTCDATETIME())`, [packageId, "ab".repeat(32), uploaderId, adaId]);
  await db.app.query("INSERT INTO user_grants (user_id, ability, client_id, granted_by) VALUES ($1, 'runRollouts', $2, $3)", [techId, clientId, adaId]);
  const approvalId = await requestApproval(db.app, { userId: techId, role: "tier1" }, "packageRollout",
    { packageId, pilotCabinetIds: [cabinetIds[0]!], successRatePercent: 100, failureLimitPercent: 0, target: { kind: "site", id: siteId } }, "change", "Scanner drops on Ward 0",
    { token: await issueStepUpToken(db.app, techId, "rollout.start", "fleet"), params: undefined });
  const problems: string[] = [];
  try {
    const page = await (await browser.newContext()).newPage();
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/status of (401|403|409|429)/.test(m.text())) problems.push(m.text()); });
    await page.goto(origin);
    await page.getByLabel("Username").fill("ada.admin");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    clock += 30_000;
    await page.getByLabel(/6-digit code/).fill(totp.code(adaSecret, totp.stepAt(clock)));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("heading", { name: "Fleet", level: 1 }).waitFor();

    const popup = page.getByRole("complementary", { name: "Approval requests" });
    await popup.getByText("Scanner driver 2.1.0 to North").waitFor();
    await popup.getByText(/Tess Tech asks, for 2 cabinets/).waitFor();
    await page.getByRole("link", { name: "Issues" }).click();
    await popup.getByText("Scanner driver 2.1.0 to North").waitFor();
    await popup.getByRole("link", { name: "Review" }).click();
    await page.getByRole("heading", { name: "Scanner driver 2.1.0 to North", level: 1 }).waitFor();
    await page.getByText("Scanner drops on Ward 0", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Approve…" }).isDisabled(), true, "a reason is required first");
    await page.getByLabel(/Reason \(sent to Tess Tech\)/).fill("Checked with the ward manager");
    await page.getByRole("button", { name: "Approve…" }).click();
    const dialog = page.getByRole("dialog", { name: "Confirm with your authenticator" });
    clock += 30_000;
    await dialog.getByLabel("Authenticator code").fill(totp.code(adaSecret, totp.stepAt(clock)));
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await page.getByText("Approved and started").first().waitFor();
    const row = (await db.app.query<{ state: string; result_id: string | null }>("SELECT state, result_id FROM approval_requests WHERE id = $1", [approvalId])).rows[0]!;
    assert.equal(row.state, "executed");
    assert.equal((await db.app.query("SELECT 1 FROM rollouts WHERE id = $1 AND started_by = $2", [row.result_id, techId])).rowCount, 1);
    await page.getByRole("complementary", { name: "Approval requests" }).waitFor({ state: "detached" });
    assert.equal(await page.locator("h1").count(), 1);

    // The decided request stays in the list of requests, reached from the account page, and opens from there.
    await page.locator(".topbar .user a").click();
    await page.getByRole("link", { name: "Approval requests" }).click();
    await page.getByRole("heading", { name: "Approvals", level: 1 }).waitFor();
    const listed = page.getByRole("row").filter({ hasText: "Scanner driver 2.1.0 to North" });
    await listed.getByRole("cell", { name: "Approved and started" }).waitFor();
    await listed.getByRole("link", { name: "Scanner driver 2.1.0 to North" }).click();
    await page.getByRole("heading", { name: "Scanner driver 2.1.0 to North", level: 1 }).waitFor();
    assert.equal(new URL(page.url()).pathname, `/approvals/${approvalId}`);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await app.close();
    await stream.stop();
    await db.drop();
  }
});

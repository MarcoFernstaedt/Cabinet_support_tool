import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";
import { paramsHash } from "../src/auth/canonical.js";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { hashPassword } from "../src/auth/passwords.js";
import * as totp from "../src/auth/totp.js";
import { issueStepUpToken } from "../src/auth/stepup.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { decideAction, proposeAction } from "../src/services/actions.js";
import { advanceActionRun } from "../src/services/action-runs.js";
import { createTestDatabase, startFeed } from "./database.js";
import { tempDir } from "./helpers.js";
import { launchChromium } from "./browser-launch.js";
const SHOT = process.env.E2E_SCREENSHOTS;

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const freePort = (): Promise<number> => new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

test("an Admin runs a signed action from the cabinet view and watches its steps answer in order", { skip, timeout: 240_000 }, async () => {
  const browser: Browser = await launchChromium();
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
  const secret = totp.newSecret(), adminId = randomUUID(), authorId = randomUUID();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                      VALUES ($1, 'ada.admin', 'Ada Admin', 'admin', $2, 0, 1, $3, 1), ($4, 'al.author', 'Al Author', 'admin', $2, 0, 0, $3, 1)`,
    [adminId, await hashPassword(password), secrets.seal(secret), authorId]);
  const clientId = randomUUID(), siteId = randomUUID(), cabinetId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Acme Health')", [clientId]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [siteId, clientId]);
  await db.app.query(`INSERT INTO cabinets (id, site_id, name, role, status, agent_version, read_only, last_heartbeat_at)
                      VALUES ($1, $2, 'ICU 1', 'standalone', 'active', '0.5.0', 0, SYSUTCDATETIME())`, [cabinetId, siteId]);
  const actionId = await proposeAction(db.app, authorId, { name: "Steady the clock",
    parameters: [{ name: "which", label: "USB setting", kind: "choice", choices: [{ value: "usb_selective_suspend", label: "USB suspend" }, { value: "fast_startup", label: "Fast startup" }] }],
    steps: [{ operation: "services.list", params: {} }, { operation: "power.set", params: { setting: { fromParameter: "which" }, enabled: false } }] });
  await decideAction(db.app, adminId, actionId, "sign", "ok", await issueStepUpToken(db.app, adminId, "action.decide", actionId, paramsHash({ decision: "sign", reason: "ok" })));

  const runId = () => db.app.query<{ id: string }>("SELECT TOP (1) LOWER(CONVERT(nvarchar(36), id)) AS id FROM action_runs ORDER BY started_at DESC").then(r => r.rows[0]?.id);
  async function answerStep(run: string) {
    const c = (await db.app.query<{ id: string }>("SELECT TOP (1) LOWER(CONVERT(nvarchar(36), id)) AS id FROM commands WHERE bulk_id = $1 AND status = 'queued' ORDER BY issued_at DESC", [run])).rows[0]!;
    await db.app.query("UPDATE commands SET status = 'succeeded', result = $2, result_at = SYSUTCDATETIME() WHERE id = $1", [c.id, JSON.stringify({ commandId: c.id, status: "succeeded" })]);
    await advanceActionRun(db.app, run);
  }
  const problems: string[] = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/status of (401|403|409|429)/.test(m.text())) problems.push(m.text()); });
    await page.goto(origin);
    await page.getByLabel("Username").fill("ada.admin");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    clock += 30_000;
    await page.getByLabel(/6-digit code/).fill(totp.code(secret, totp.stepAt(clock)));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("heading", { name: "Fleet", level: 1 }).waitFor();

    await page.goto(`${origin}/cabinets/${cabinetId}/actions`);
    await page.getByRole("heading", { name: "Run an action", level: 2 }).waitFor();
    await page.getByLabel("USB setting").selectOption({ label: "USB suspend" });
    await page.getByRole("button", { name: "Run…" }).click();
    const dialog = page.getByRole("dialog", { name: "Confirm with your authenticator" });
    clock += 30_000;
    await dialog.getByLabel("Authenticator code").fill(totp.code(secret, totp.stepAt(clock)));
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await page.getByText("Steady the clock is running.").waitFor();

    const run = (await runId())!;
    assert.ok(run, "a run was created");
    await page.getByRole("heading", { name: "Recent runs", level: 2 }).waitFor();
    await answerStep(run); // services.list -> power.set
    await answerStep(run); // power.set -> done
    await page.getByText("succeeded", { exact: true }).first().waitFor({ timeout: 10_000 });
    await page.locator("section[aria-labelledby=run-history]").getByText("Steady the clock", { exact: true }).waitFor();
    if (SHOT) await page.screenshot({ path: join(SHOT, "cabinet-actions.png"), fullPage: true });
    assert.equal((await db.app.query<{ state: string }>("SELECT state FROM action_runs WHERE id = $1", [run])).rows[0]!.state, "succeeded");
    const sent = (await db.app.query<{ params: { setting: string; enabled: boolean } }>("SELECT params FROM commands WHERE bulk_id = $1 AND operation = 'power.set'", [run])).rows[0]!;
    assert.deepEqual(sent.params, { setting: "usb_selective_suspend", enabled: false });
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await app.close();
    await stream.stop();
    await db.drop();
  }
});

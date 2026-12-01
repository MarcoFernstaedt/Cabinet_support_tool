import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { hashPassword } from "../src/auth/passwords.js";
import * as totp from "../src/auth/totp.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { createTestDatabase, startFeed } from "./database.js";
import { tempDir } from "./helpers.js";
import { launchChromium } from "./browser-launch.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const freePort = (): Promise<number> => new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

test("an Admin builds an action by clicking, the server works out its risk, and a second Admin signs it with a reason and a code", { skip, timeout: 240_000 }, async () => {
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
  const admins: Record<string, Buffer> = {};
  for (const [username, name] of [["ada.admin", "Ada Admin"], ["bo.admin", "Bo Admin"]] as const) {
    admins[username] = totp.newSecret();
    await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                        VALUES ($1, $2, $3, 'admin', $4, 0, 1, $5, 1)`, [randomUUID(), username, name, await hashPassword(password), secrets.seal(admins[username]!)]);
  }
  const shot = async (p: Page, name: string) => { if (process.env.E2E_SCREENSHOTS) await p.screenshot({ path: join(process.env.E2E_SCREENSHOTS, `${name}.png`), fullPage: true }); };
  const code = (username: string) => { clock += 30_000; return totp.code(admins[username]!, totp.stepAt(clock)); };
  const problems: string[] = [];
  const signIn = async (username: string): Promise<Page> => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/status of (401|403|409|429)/.test(m.text())) problems.push(m.text()); });
    await page.goto(origin);
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel(/6-digit code/).fill(code(username));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("heading", { name: "Fleet", level: 1 }).waitFor();
    return page;
  };
  try {
    const ada = await signIn("ada.admin");
    await ada.goto(`${origin}/admin`);
    await ada.getByRole("link", { name: /Actions/ }).click();
    await ada.getByRole("heading", { name: "Actions", level: 1 }).waitFor();
    await ada.getByRole("button", { name: "Build an action" }).click();
    await ada.getByLabel("Name").fill("Restart a service");
    await ada.getByRole("button", { name: "Add a parameter" }).click();
    await ada.getByLabel("Parameter 1 label").fill("Service");
    await ada.getByLabel("Parameter 1 kind").selectOption({ label: "Service on the cabinet" });
    await ada.getByRole("button", { name: "Add a parameter" }).click();
    await ada.getByLabel("Parameter 2 label").fill("How");
    await ada.getByLabel("Parameter 2 choices").fill("restart, start");
    await ada.getByRole("button", { name: "Add a step" }).click();
    await ada.getByLabel("Step 1 operation").selectOption("services.list");
    await ada.getByRole("button", { name: "Add a step" }).click();
    await ada.getByLabel("Step 2 operation").selectOption("service.control");
    await ada.getByLabel("Step 2 name source").selectOption("parameter");
    await ada.getByLabel("Step 2 name parameter").selectOption({ label: "Service" });
    assert.deepEqual(await ada.getByLabel("Step 2 name parameter").locator("option").allInnerTexts(), ["Choose…", "Service"], "only a service parameter fits a service");
    await ada.getByLabel("Step 2 action source").selectOption("parameter");
    await ada.getByLabel("Step 2 action parameter").selectOption({ label: "How" });
    await ada.getByText("Risk, worked out from the steps: High risk").waitFor();
    await shot(ada, "actions-builder");
    await ada.getByRole("button", { name: "Move step 2 up" }).click();
    assert.equal(await ada.getByLabel("Step 1 operation").inputValue(), "service.control");
    await ada.getByRole("button", { name: "Move step 1 down" }).click();
    await ada.getByRole("button", { name: "Send for signing" }).click();
    await ada.getByRole("heading", { name: "Restart a service", level: 1 }).waitFor();
    await ada.getByText("Waiting to be signed").waitFor();
    await ada.getByText("A second Admin signs this; nobody signs their own.").waitFor();
    assert.equal(await ada.getByRole("button", { name: "Sign…" }).count(), 0);
    assert.match(await ada.getByRole("region", { name: "Steps, in order" }).innerText(), /services\.list[\s\S]*service\.control \(name from "Service"; action from "How"\)/);

    const bo = await signIn("bo.admin");
    await bo.goto(`${origin}/admin/actions`);
    await bo.getByRole("link", { name: "Restart a service" }).click();
    assert.equal(await bo.getByRole("button", { name: "Sign…" }).isDisabled(), true, "a reason is required first");
    await bo.getByLabel(/Reason/).fill("Checked both steps");
    await bo.getByRole("button", { name: "Sign…" }).click();
    const dialog = bo.getByRole("dialog", { name: "Confirm with your authenticator" });
    await dialog.getByLabel("Authenticator code").fill(code("bo.admin"));
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await bo.getByText("Bo Admin: Checked both steps").waitFor();
    await bo.getByRole("button", { name: "New version" }).waitFor();
    await shot(bo, "actions-signed");
    const row = (await db.app.query<{ state: string; risk: string }>("SELECT state, risk FROM actions WHERE name = 'Restart a service'")).rows[0]!;
    assert.deepEqual([row.state, row.risk], ["signed", "high"]);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await app.close();
    await stream.stop();
    await db.drop();
  }
});

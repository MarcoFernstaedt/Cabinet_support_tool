// The walkthrough from a fresh install, in a real browser, using only what the walkthrough itself offers: the first click turns demo mode
// on, then Next takes the person to each page of the ordinary demo day and outlines what the step is about. The test never types an
// address. Trying what a step points at never holds the walkthrough up, and starting it again later needs no reset.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { SecretBox } from "../src/auth/secrets.js";
import { hashPassword } from "../src/auth/passwords.js";
import * as totp from "../src/auth/totp.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { DemoSimulator, demoEnabled } from "../src/demo/demo.js";
import { createBootstrapToken, submitEnrollment } from "../src/services/enrollment.js";
import { createTestDatabase, startFeed } from "./database.js";
import { agentDownloads, csrFor, ecKey, tempDir } from "./helpers.js";
import { launchChromium } from "./browser-launch.js";
import { DEMO_ON_LIMIT_MS } from "./browser-console.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const freePort = (): Promise<number> => new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

test("the walkthrough from a fresh install: it turns the demo on, every step opens its page and outlines its control, and it ends on enrolling a cabinet", { skip, timeout: 400_000 }, async () => {
  const browser = await launchChromium(); // first, so a browser that will not start leaves nothing running
  const db = await createTestDatabase();
  let clock = Date.now();
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const secrets = new SecretBox(randomBytes(32).toString("base64"));
  const stream = new ResultStream(await startFeed(db), db.app);
  await stream.start();
  const app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: await developmentIssuingKey(tempDir()), origin, stream, staticDir: dist, agentSetup: agentDownloads(), ...(process.env.LOGS ? {} : { logger: false }), now: () => clock });
  await app.listen({ host: "127.0.0.1", port });
  const password = "correct horse battery staple";
  const secret = totp.newSecret();
  const adminId = randomUUID();
  // A fresh install: one Admin who has not seen the getting-started tour, no demo, nothing else.
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                      VALUES ($1, 'ada.admin', 'Ada Admin', 'admin', $2, 0, 1, $3, 0)`, [adminId, await hashPassword(password), secrets.seal(secret)]);
  assert.equal(await demoEnabled(db.app), false, "the demo is off");
  const simulatorProblems: string[] = [];
  const simulator = new DemoSimulator(db.app, m => simulatorProblems.push(m));
  simulator.start();
  const problems: string[] = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error" && !/status of (401|403|409|429)/.test(m.text())) problems.push(m.text()); });
    const code = async () => { clock += 30_000; return totp.code(secret, totp.stepAt(clock)); };
    const confirmWithCode = async () => {
      await page.getByRole("dialog").getByLabel("Authenticator code").fill(await code());
      await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
    };
    await page.goto(origin);
    await page.getByLabel("Username").fill("ada.admin");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByLabel(/6-digit code/).fill(await code());
    await page.getByRole("button", { name: "Continue" }).click();
    if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/wizard.png` }); }
    await page.getByRole("button", { name: "Skip tour" }).click();
    await page.getByRole("heading", { name: "Fleet", level: 1 }).waitFor();

    // The only navigation the test does: from the Admin page, where a new Admin looks for it, to the button that starts the walkthrough.
    await page.getByRole("link", { name: "Admin", exact: true }).click();
    await page.locator("ul.tiles").getByRole("link", { name: /Install an agent/ }).click();
    await page.getByRole("button", { name: "Start the walkthrough" }).click();
    await page.getByRole("dialog").getByText(/The walkthrough uses the simulated fleet\. This adds it/).waitFor();
    await confirmWithCode();

    // From here on the test only clicks Next, and what the walkthrough outlines.
    let shots = 0;
    const panel = page.locator("aside.demo-tour");
    const outlined = (selector: string) => page.locator(`${selector}.tour-target`).first();
    // A step's heading shows within 60 s, except the first, which waits for demo mode to turn on (DEMO_ON_LIMIT_MS, D27).
    const arrive = async (title: string, url: RegExp, selector?: string, headingMs = 60_000) => {
      await panel.getByRole("heading", { name: title }).waitFor({ timeout: headingMs });
      await page.waitForURL(url, { timeout: 60_000 });
      if (selector) await outlined(selector).waitFor({ timeout: 90_000 });
      const nextButton = panel.getByRole("button", { name: "Next" });
      if (await nextButton.count()) assert.equal(await nextButton.isDisabled(), false, `${title}: Next never waits`);
      if (process.env.SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS}/walk-${String(++shots).padStart(2, "0")}.png` }); }
    };
    const next = () => panel.getByRole("button", { name: "Next" }).click();
    const cabinet = (tab: string) => new RegExp(`/cabinets/[0-9a-f-]{36}/${tab}$`);

    await arrive("Fleet", /\/$/, undefined, DEMO_ON_LIMIT_MS);
    assert.equal(await demoEnabled(db.app), true, "starting the walkthrough turned demo mode on");
    await next(); await arrive("Alerts", /\/alerts$/);
    await next(); await arrive("A site", /\/sites\/[0-9a-f-]{36}$/);
    await page.getByRole("heading", { name: "Dallas Uptown", level: 1 }).waitFor();
    await next(); await arrive("Site-wide network diagnosis", /\/sites\//, '[data-tour="site-diagnose"]');
    // Skipping the click: the next step runs the site's diagnosis itself and outlines what it found.
    await next(); await arrive("Diagnosis results", /\/network\/diagnosis\//, '[data-tour^="group-"]');
    await page.getByText(/DNS/).first().waitFor({ timeout: 60_000 });
    await next(); await arrive("Diagnose one cabinet", cabinet("troubleshoot"), '[data-tour="diagnose-cabinet"]');
    await next(); await arrive("Drawer check", cabinet("network"), '[data-tour="drawer-check"]');
    // Trying what the step points at: the check finds the lost drawer address.
    await outlined('[data-tour="drawer-check"]').getByRole("button", { name: "Check drawer" }).click();
    await page.getByRole("row", { name: /^IPv4/ }).getByText(/is not a drawer address|Only 169\.254|No IPv4/).waitFor({ timeout: 60_000 });
    await next(); await arrive("Fingerprint scanner", cabinet("scanner"), '[data-tour="scanner-drops"]');
    await page.getByText("3 in the last 24 hours").waitFor();
    await next(); await arrive("Services", cabinet("services"));
    await next(); await arrive("Standards and enforcement", cabinet("standards"), 'section[aria-labelledby="enforcement-heading"]');
    await next(); await arrive("Time", cabinet("time"));
    await next(); await arrive("A cabinet's alerts", cabinet("alerts"));
    await page.getByText(/C: has 7\.4 GB free/).first().waitFor({ timeout: 60_000 });
    await next(); await arrive("Unrecognized errors", /\/alerts\?view=unrecognized$/);
    await next(); await arrive("Event logs", /\/cabinets\/[0-9a-f-]{36}\/events\?log=Application$/, '[data-tour="event-entry"]');
    await next(); await arrive("Known fixes", /\/fixes$/, '[data-tour="fix-approve"]');
    await next(); await arrive("Incidents", /\/incidents$/);
    await next(); await arrive("Fleet operations", /\/fleet-operations$/);

    // Onboarding is the last part: install, approve, check, read the network.
    await next(); await arrive("Install an agent", /\/admin\/setup$/, '[data-tour="create-token"]');
    await outlined('[data-tour="create-token"]').click();
    await confirmWithCode();
    await page.getByRole("link", { name: "Download Install-CabinetAgent.cmd" }).waitFor();
    const { token } = await createBootstrapToken(db.app, adminId);
    await submitEnrollment(db.app, { csr: csrFor(ecKey()), bootstrapToken: token, fingerprints: {
      hostname: "SUPPORT-LAPTOP", serialNumber: "5CG0REAL001", macAddresses: [], provisionedClient: null, provisionedSite: null, onlineSince: new Date().toISOString(),
      osVersion: "Windows 11 Pro", agentVersion: "0.2.0" } }, "127.0.0.1");
    await next(); await arrive("Enrollment: approve the cabinet", /\/admin\/pending$/, '[data-tour="approve-cabinet"]');
    await page.getByLabel("Client", { exact: true }).fill("Mashura Office");
    await page.getByLabel("Site", { exact: true }).fill("Support desk");
    // No approved baseline applies to a new client: the approval asks for the decision.
    await page.getByLabel("Capture this cabinet's configuration as the site baseline draft").check();
    await outlined('[data-tour="approve-cabinet"]').click();
    await confirmWithCode();
    await page.getByText(/Approved\. SUPPORT-LAPTOP will come online within a minute/).waitFor();
    await next(); await arrive("Live verification", /\/admin\/setup#live-check$/, '[data-tour="live-run"]');
    // Enrolled partway through, the live cabinet is the walkthrough's last stop without starting it again.
    await next(); await arrive("A live cabinet's network", cabinet("network"), '[data-tour="diagnose"]');
    assert.equal(await panel.getByRole("button", { name: "Next" }).count(), 0, "the live cabinet is the last step");
    await panel.getByRole("button", { name: "Finish" }).click();
    assert.equal(await panel.count(), 0, "the walkthrough is over");

    // Starting it again needs no reset, and ends on the live cabinet too.
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Admin", exact: true }).click();
    await page.locator("ul.tiles").getByRole("link", { name: /Install an agent/ }).click();
    await page.getByLabel("Demo mode").getByRole("button", { name: "Start the walkthrough" }).click();
    await arrive("Fleet", /\/$/);
    assert.equal(await page.getByRole("dialog").count(), 0, "no confirmation: the demo is already on");
    const steps = Number((await panel.locator("p.muted.small").first().innerText()).match(/of (\d+)/)![1]);
    for (let i = 1; i < steps; i++) await next();
    await arrive("A live cabinet's network", cabinet("network"), '[data-tour="diagnose"]');
    assert.equal(await panel.getByRole("button", { name: "Next" }).count(), 0, "the live cabinet is the last step");
    await panel.getByRole("button", { name: "Finish" }).click();
    assert.equal(await panel.count(), 0);
    assert.deepEqual(simulatorProblems, []);
    assert.deepEqual(problems, []);
  } finally {
    simulator.stop();
    await browser.close();
    await app.close();
    await stream.stop();
    await db.drop();
  }
});

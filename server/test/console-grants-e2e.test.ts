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
import { launchChromium } from "./browser-launch.js";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dist = join(repo, "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";
const freePort = (): Promise<number> => new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

test("an Admin grants a Tier 1 Run rollouts for one client on their page, confirmed with a code, and sees it saved", { skip, timeout: 240_000 }, async () => {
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
                      VALUES ($1, 'ada.admin', 'Ada Admin', 'admin', $2, 0, 1, $3, 1)`, [adaId, await hashPassword(password), secrets.seal(adaSecret)]);
  const clientId = randomUUID(), siteId = randomUUID();
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Acme Health')", [clientId]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'North')", [siteId, clientId]);
  const techId = randomUUID(), otherClient = randomUUID();
  await db.app.query("INSERT INTO users (id, username, name, role, tour_completed) VALUES ($1, 'tess.tech', 'Tess Tech', 'tier1', 1)", [techId]);
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Bayview Care')", [otherClient]);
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

    await page.goto(`${origin}/admin/users/${techId}`);
    const abilities = page.getByRole("region", { name: "Abilities" });
    await abilities.getByRole("row", { name: /Run rollouts/ }).waitFor();
    assert.equal(await abilities.getByRole("button", { name: "Save abilities" }).isDisabled(), true, "nothing to save before a change");
    await abilities.getByLabel("Run rollouts granted for").selectOption("clients");
    assert.equal(await abilities.getByRole("button", { name: "Save abilities" }).isDisabled(), true, "chosen clients with none chosen cannot be saved");
    await abilities.getByRole("row", { name: /Run rollouts/ }).getByLabel("Acme Health").check();
    await abilities.getByRole("button", { name: "Save abilities" }).click();
    const dialog = page.getByRole("dialog", { name: "Confirm with your authenticator" });
    await dialog.getByText(/Run rollouts \(Acme Health\)/).waitFor();
    clock += 30_000;
    await dialog.getByLabel("Authenticator code").fill(totp.code(adaSecret, totp.stepAt(clock)));
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await abilities.getByText("Abilities saved.").waitFor();
    const stored = (await db.app.query<{ ability: string; client_id: string }>("SELECT ability, LOWER(CONVERT(nvarchar(36), client_id)) AS client_id FROM user_grants WHERE user_id = $1", [techId])).rows;
    assert.deepEqual(stored, [{ ability: "runRollouts", client_id: clientId }]);
    await page.reload();
    await page.getByRole("region", { name: "Abilities" }).getByRole("row", { name: /Run rollouts/ }).getByLabel("Acme Health").waitFor();
    assert.equal(await page.getByRole("region", { name: "Abilities" }).getByRole("row", { name: /Run rollouts/ }).getByLabel("Acme Health").isChecked(), true);
    assert.equal(await page.getByRole("region", { name: "Abilities" }).getByRole("row", { name: /Run rollouts/ }).getByLabel("Bayview Care").isChecked(), false);
    assert.equal(await page.locator("h1").count(), 1);
    assert.deepEqual(problems, []);
  } finally {
    await browser.close();
    await app.close();
    await stream.stop();
    await db.drop();
  }
});

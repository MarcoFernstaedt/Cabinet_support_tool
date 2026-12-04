import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/auth/passwords.js";
import { SecretBox } from "../src/auth/secrets.js";
import * as totp from "../src/auth/totp.js";
import { buildConsoleApi } from "../src/console-api/server.js";
import { ResultStream } from "../src/console-api/stream.js";
import { developmentIssuingKey } from "../src/pki/issuing.js";
import { approveEnrollment, createBootstrapToken, submitEnrollment } from "../src/services/enrollment.js";
import { launchChromium } from "./browser-launch.js";
import { createTestDatabase, startFeed } from "./database.js";
import { csrFor, ecKey, tempDir } from "./helpers.js";

const dist = join(resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".."), "console", "dist");
const skip = existsSync(join(dist, "index.html")) ? false : "build the console first (console/dist)";

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      server.close(error => error ? reject(error) : resolvePort(port));
    });
  });
}

test("an Admin can rename a cabinet to its reported PC name", { skip, timeout: 240_000 }, async t => {
  const browser = await launchChromium();
  try {
    const db = await createTestDatabase();
    let stream: ResultStream | undefined;
    let app: Awaited<ReturnType<typeof buildConsoleApi>> | undefined;
    t.after(async () => {
      await app?.close();
      await stream?.stop();
      await db.drop();
    });

    const key = await developmentIssuingKey(tempDir());
    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    const secrets = new SecretBox(randomBytes(32).toString("base64"));
    let clock = Date.now();
    stream = new ResultStream(await startFeed(db), db.app);
    await stream.start();
    app = await buildConsoleApi({ pool: db.app, secrets, issuingKey: key, origin, stream, staticDir: dist, logger: false, now: () => clock });
    await app.listen({ host: "127.0.0.1", port });

    const password = "correct horse battery staple";
    const secret = totp.newSecret();
    const adminId = randomUUID();
    await db.app.query(`INSERT INTO users (id, username, name, role, password_hash, must_change_password, totp_enabled, totp_secret_enc, tour_completed)
                        VALUES ($1, 'ada.admin', 'Ada Admin', 'admin', $2, 0, 1, $3, 1)`, [adminId, await hashPassword(password), secrets.seal(secret)]);
    const code = () => {
      clock += 30_000;
      return totp.code(secret, totp.stepAt(clock));
    };

    const { token } = await createBootstrapToken(db.app, adminId);
    const requestId = await submitEnrollment(db.app, {
      csr: csrFor(ecKey()),
      bootstrapToken: token,
      fingerprints: {
        hostname: "CAB-ICU", serialNumber: null, macAddresses: [], provisionedClient: null, provisionedSite: null,
        onlineSince: "2026-10-06T08:00:00Z", osVersion: "Windows 10", agentVersion: "0.4.0",
      },
    }, "127.0.0.1");
    const { cabinetId } = await approveEnrollment(db.app, key, requestId, {
      clientName: "Acme Health", siteName: "North", cabinetName: "ICU cabinet", role: "standalone",
    }, adminId);

    const page = await browser.newPage();
    await page.goto(origin);
    await page.getByLabel("Username").fill("ada.admin");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByLabel(/6-digit code/).fill(code());
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("heading", { name: "Fleet", level: 1 }).waitFor();

    await page.goto(`${origin}/cabinets/${cabinetId}`);
    await page.getByRole("heading", { name: "ICU cabinet", level: 1, exact: true }).waitFor();
    await page.getByText(/^PC name: CAB-ICU\b/).waitFor();
    const mismatch = page.getByText("does not match the cabinet name", { exact: true });
    await mismatch.waitFor();

    const usePcName = page.getByRole("button", { name: /^Use the PC name/ });
    const saveName = page.getByRole("button", { name: "Save name", exact: true });
    await usePcName.click();
    await saveName.waitFor();
    assert.equal(await page.getByLabel("Cabinet name", { exact: true }).inputValue(), "CAB-ICU");
    await saveName.click();

    const dialog = page.getByRole("dialog", { name: "Confirm with your authenticator", exact: true });
    await dialog.getByText(/Rename ICU cabinet to CAB-ICU/).waitFor();
    await dialog.getByLabel("Authenticator code").fill(code());
    await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
    const renamedHeading = page.getByRole("heading", { name: "CAB-ICU", level: 1, exact: true });
    await renamedHeading.waitFor();
    await mismatch.waitFor({ state: "detached" });
    const result = await db.app.query<{ name: string }>("SELECT name FROM cabinets WHERE id = $1", [cabinetId]);
    assert.equal(result.rows[0]?.name, "CAB-ICU");

    await page.reload();
    await renamedHeading.waitFor();
    assert.equal(await usePcName.count(), 0, "matching names hide the PC name suggestion");
    assert.equal(await page.locator("h1").count(), 1, "one main heading");
    assert.equal(await page.getByRole("button", { name: "", exact: true }).count(), 0, "every button has an accessible name");
  } finally {
    await browser.close();
  }
});

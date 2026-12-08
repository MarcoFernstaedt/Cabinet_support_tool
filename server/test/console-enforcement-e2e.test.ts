// The Enforcement panel on a cabinet's Standards tab, in a real browser (fleet-management plan, PR 4). It shows every enforceable
// standard with its mode; an Admin switches a category between hold and observe and the change sticks; a Tier 1 person sees the same
// panel but no hold/observe buttons (the gate is the server's, as on every other write surface). No network standard ever appears.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { writeFileSync } from "node:fs";
import { ListSigningKeys } from "../src/services/approved-list-signing.js";
import { recordHeartbeat } from "../src/services/cabinets.js";
import { tempDir } from "./helpers.js";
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

test("Fleet standards saves and stamps the affected role, then uploads an offline signature", { skip, timeout: 120_000 }, async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const der = publicKey.export({ type: "spki", format: "der" });
  const keyId = createHash("sha256").update(der).digest("hex");
  const folder = tempDir();
  writeFileSync(join(folder, "approved-list-keys.json"),
    JSON.stringify({ version: 1, keys: [{ keyId, name: "Test key", publicKey: der.toString("base64") }] }));
  const c = await startConsole(dist, { listKeys: ListSigningKeys.fromFolder(folder) });
  try {
    const browser = await launchChromium();
    try {
      const [client, site, satellite, sync] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
      await c.db.app.query("INSERT INTO clients (id,name) VALUES ($1,'Client')", [client]);
      await c.db.app.query("INSERT INTO sites (id,client_id,name) VALUES ($1,$2,'Site')", [site, client]);
      await c.db.app.query(`INSERT INTO cabinets (id,site_id,name,role,status)
        VALUES ($1,$3,'Satellite','satellite','active'),($2,$3,'Sync','sync','active')`, [satellite, sync, site]);
      const page = await (await browser.newContext()).newPage();
      await c.signIn(page);
      await page.goto(`${c.origin}/admin/fleet-standards`);
      await page.getByRole("heading", { name: "Fleet standards" }).waitFor();
      await page.getByRole("heading", { name: "Affected cabinets" }).waitFor();
      assert.match(await page.getByText(/2 cabinets · 0 current · 0 pending signatures/).innerText(), /2 cabinets/);
      assert.deepEqual((await c.db.app.query("SELECT cabinet_id FROM enforcement_policies")).rows, []);
      const scope = page.getByRole("combobox", { name: "Scope", exact: true });
      await scope.selectOption("role");
      assert.equal(await scope.inputValue(), "role");
      await page.getByRole("combobox", { name: "Role", exact: true }).selectOption("satellite");
      const disabledList = page.getByRole("group", { name: "Services kept disabled" });
      await disabledList.getByText("Inherited", { exact: true }).waitFor();
      await disabledList.getByLabel("Service key names").fill("ExampleSvc");
      await disabledList.getByRole("button", { name: "Save list" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
      await page.getByText(/1 stamped, 0 already current/).waitFor();
      await disabledList.getByText("Exception", { exact: true }).waitFor();
      await disabledList.getByText(/Overrides No services/).waitFor();

      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download the batch to sign" }).click();
      const stream = await (await download).createReadStream();
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(chunk);
      const { policies } = JSON.parse(Buffer.concat(chunks).toString()) as {
        policies: { cabinetId: string; revision: string; document: string }[];
      };
      assert.deepEqual(policies.map(p => p.cabinetId.toLowerCase()), [satellite]);
      const [policy] = policies;
      assert.ok(policy);
      const status = () => page.evaluate(async id => (await fetch(`/api/cabinets/${id}/enforcement`)).json(), satellite);
      assert.equal((await status()).pendingRevision, policy.revision);
      const signature = {
        keyId, algorithm: "ecdsa-p256-sha256",
        signature: sign("sha256", Buffer.from(policy.document, "base64"), privateKey).toString("base64"),
      };
      const signatures = [{ cabinetId: policy.cabinetId, revision: policy.revision, signature }];
      await page.getByLabel("Upload the signatures file").setInputFiles({
        name: "batch.signatures.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ signatures })),
      });
      await page.getByText("Signed.", { exact: true }).waitFor();
      const after = await status();
      assert.equal(after.pendingRevision, null);
      assert.equal(after.signedRevision, policy.revision);
      const beat = (id: string) => recordHeartbeat(c.db.app, id, { agentVersion: "0.4.0", uptimeSeconds: 100, readOnlyMode: false });
      assert.equal((await beat(satellite)).enforcementSigned?.document, policy.document);
      assert.equal((await beat(sync)).enforcementSigned, null);

      await c.addUser("fleet.support", "tier1");
      await c.db.app.query("UPDATE users SET tour_completed = 1 WHERE username = 'fleet.support'");
      const reader = await (await browser.newContext()).newPage();
      await c.signInAs(reader, "fleet.support");
      const statusCode = await reader.evaluate(async () => (await fetch("/api/admin/enforcement/standards?level=fleet")).status);
      assert.equal(statusCode, 200);
      await reader.goto(`${c.origin}/admin/fleet-standards`);
      await reader.getByRole("heading", { name: "Admin only" }).waitFor();
    } finally { await browser.close(); }
  } finally { await c.close(); }
});

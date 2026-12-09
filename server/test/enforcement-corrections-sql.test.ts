// Recording the broker's corrections and the enforcement-failed alert, on a real SQL Server (docs/spec/09-open-decisions.md
// "Enforcement engine (§5.4)"). Every kind-enforcement event is recorded; corrections that held never raise an alert, however many; a
// failure raises one per category, folds, and closes when that category is corrected again (never by a correction older than the
// failure); and the acked revision from a heartbeat is stored so the console can see a lag.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { storeEvents } from "../src/services/events.js";
import { cabinetCorrections, CORRECTIONS_KEPT_DAYS, pruneOldEnforcementCorrections } from "../src/services/enforcement-corrections.js";
import { recordHeartbeat } from "../src/services/cabinets.js";
import { ISSUE } from "../src/services/rules.js";
import type { Event } from "../src/contracts.js";

const id = { client: randomUUID(), site: randomUUID(), cabinet: randomUUID() };
const rev = "9b74c9897bac770ffc029102a200c5de1cb9d5f6b2f3d2b2f5e8a1c0d3e4f5a6";
const correction = (category: string, over: Record<string, unknown> = {}): Event => ({
  eventId: randomUUID(), kind: "enforcement", occurredAt: new Date().toISOString(), severityHint: "minor",
  detail: { message: `put back ${category}`, fields: { category, revision: rev, ...over } },
});

let db: TestDatabase;
const count = async (sql: string, p: unknown[]) => Number((await db.app.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0);

test("only a put-back that fails raises an alert, and it closes when the standard is held again", async t => {
  db = await createTestDatabase();
  t.after(async () => { await db.drop(); });
  await db.app.query(`INSERT INTO clients ([id],[name]) VALUES ($1,$2)`, [id.client, "Corrections client"]);
  await db.app.query(`INSERT INTO sites ([id],[client_id],[name]) VALUES ($1,$2,$3)`, [id.site, id.client, "Corrections site"]);
  await db.app.query(`INSERT INTO cabinets ([id],[site_id],[name],[role],[status]) VALUES ($1,$2,$3,$4,$5)`, [id.cabinet, id.site, "Corrections cabinet", "satellite", "active"]);

  const openAlerts = () => count("SELECT COUNT(*) AS n FROM alerts WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved'", [id.cabinet, ISSUE.enforcementFailed]);

  // Corrections that held, however many and with or without an outcome field, are recorded and raise nothing: that is the hold working.
  const oldAgentCorrection = correction("firewall.policy");
  await storeEvents(db.app, id.cabinet, { events: [oldAgentCorrection] });
  for (let i = 1; i < 8; i++) await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy", i % 2 ? { outcome: "corrected" } : {})] });
  assert.equal(await count("SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1 AND outcome = 'corrected'", [id.cabinet]), 8);
  assert.equal((await db.app.query<{ found: string | null }>("SELECT [found] AS found FROM enforcement_corrections WHERE event_id = $1", [oldAgentCorrection.eventId])).rows[0]?.found, null);
  assert.equal((await cabinetCorrections(db.app, id.cabinet)).find(c => c.category === "firewall.policy")?.found, null);
  assert.equal(await openAlerts(), 0, "successful put-backs never alert");

  // A failure raises a major alert for its category; another failure folds into it.
  await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy", { outcome: "failed" })] });
  await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy", { outcome: "failed" })] });
  assert.equal(await openAlerts(), 1, "one alert per category, folding");
  assert.equal(await count("SELECT COUNT(*) AS n FROM alerts WHERE cabinet_id = $1 AND signature = $2 AND severity = 'major'", [id.cabinet, `enforcement_failed|${id.cabinet}|firewall.policy`]), 1);

  // A failure in another category is its own alert; a correction in an unrelated category closes neither.
  await storeEvents(db.app, id.cabinet, { events: [correction("services.disabled", { outcome: "failed", found: "service=BioScanSvc;startType=Automatic" })] });
  await storeEvents(db.app, id.cabinet, { events: [correction("usb.suspendOff", { found: "suspendOff=false" })] });
  assert.equal(await openAlerts(), 2);

  // The firewall held again: its alert closes by itself, the other stays open.
  const firewallHeld = correction("firewall.policy", { outcome: "corrected", found: "domain=on" });
  firewallHeld.occurredAt = new Date(Date.now() + 1_000).toISOString();
  await storeEvents(db.app, id.cabinet, { events: [firewallHeld] });
  assert.equal(await openAlerts(), 1);
  assert.equal(await count("SELECT COUNT(*) AS n FROM alerts WHERE cabinet_id = $1 AND signature = $2 AND state = 'resolved'", [id.cabinet, `enforcement_failed|${id.cabinet}|firewall.policy`]), 1);

  // An unknown outcome is not trusted as a failure (the contract refuses it; this is the server's guard).
  await storeEvents(db.app, id.cabinet, { events: [correction("usb.suspendOff", { outcome: "maybe" })] });
  assert.equal(await openAlerts(), 1);

  // The console view groups the last day by category, with its failures.
  const grouped = Object.fromEntries((await cabinetCorrections(db.app, id.cabinet)).map(g => [g.category, g]));
  assert.equal(grouped["firewall.policy"]?.count, 11);
  assert.equal(grouped["firewall.policy"]?.failed, 2);
  assert.equal(grouped["firewall.policy"]?.found, "domain=on");
  assert.equal(grouped["services.disabled"]?.failed, 1);
  assert.equal(grouped["services.disabled"]?.found, "service=BioScanSvc;startType=Automatic");
  assert.equal(grouped["usb.suspendOff"]?.failed, 0);
  assert.equal(grouped["usb.suspendOff"]?.found, "suspendOff=false");

  // A correction that happened before the open failure (an event arriving late) leaves the alert open; a newer one closes it.
  const tenMinutesAgo = new Date(Date.now() - 10 * 60_000).toISOString();
  await storeEvents(db.app, id.cabinet, { events: [{ ...correction("services.disabled"), occurredAt: tenMinutesAgo }] });
  assert.equal(await openAlerts(), 1, "an older correction never closes a newer failure");
  await storeEvents(db.app, id.cabinet, { events: [correction("services.disabled")] });
  assert.equal(await openAlerts(), 0);

  // A correction whose category is not a known standard is not recorded (a guard; the contract requires a known one).
  await storeEvents(db.app, id.cabinet, { events: [correction("network.something")] });
  assert.equal(await count("SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1 AND category = 'network.something'", [id.cabinet]), 0);

  // A heartbeat that reports the held revision records the acknowledgement; a steady revision writes nothing new.
  await db.app.query("INSERT INTO enforcement_policies (cabinet_id, revision) VALUES ($1, $2)", [id.cabinet, rev]);
  await recordHeartbeat(db.app, id.cabinet, { agentVersion: "0.4.0", uptimeSeconds: 100, readOnlyMode: false, enforcement: { revision: rev } });
  assert.equal(await count("SELECT COUNT(*) AS n FROM enforcement_policies WHERE cabinet_id = $1 AND acked_revision = $2", [id.cabinet, rev]), 1);

  // Retention: corrections older than the kept days go, in audited batches; the recent ones (the alert's window) stay.
  const recent = await count("SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1", [id.cabinet]);
  await db.app.query("INSERT INTO enforcement_corrections (cabinet_id, category, revision, at) VALUES ($1, 'usb.suspendOff', $2, DATEADD(day, -$3, SYSUTCDATETIME()))",
    [id.cabinet, rev, CORRECTIONS_KEPT_DAYS + 1]);
  const cutoff = new Date(Date.now() - CORRECTIONS_KEPT_DAYS * 86_400_000);
  assert.equal(await pruneOldEnforcementCorrections(db.app, cutoff, { batch: 1, pauseMs: 0, timeoutMs: 30_000 }), 1);
  assert.equal(await count("SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1", [id.cabinet]), recent, "only the old one was removed");
  assert.equal(await count("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'retention.batch' AND details LIKE '%enforcement_corrections%'", []), 1, "the batch was audited");
  await assert.rejects(() => pruneOldEnforcementCorrections(db.app, new Date(Number.NaN)), "an unusable cut-off removes nothing");
});

// Recording the broker's corrections and the repeated-correction alert, on a real SQL Server (docs/spec/09-open-decisions.md
// "Enforcement engine (§5.4)"). A kind-enforcement event is recorded as a correction; when one category keeps drifting on a cabinet in
// the window, the repeated-correction alert is raised and folds; a different category is its own alert; and the acked revision from a
// heartbeat is stored so the console can see a lag.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { storeEvents } from "../src/services/events.js";
import { cabinetCorrections, CORRECTIONS_KEPT_DAYS, pruneOldEnforcementCorrections, REPEATED_CORRECTION_COUNT } from "../src/services/enforcement-corrections.js";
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

test("broker corrections are recorded and a category that keeps drifting raises one folding alert", async t => {
  db = await createTestDatabase();
  t.after(async () => { await db.drop(); });
  await db.app.query(`INSERT INTO clients ([id],[name]) VALUES ($1,$2)`, [id.client, "Corrections client"]);
  await db.app.query(`INSERT INTO sites ([id],[client_id],[name]) VALUES ($1,$2,$3)`, [id.site, id.client, "Corrections site"]);
  await db.app.query(`INSERT INTO cabinets ([id],[site_id],[name],[role],[status]) VALUES ($1,$2,$3,$4,$5)`, [id.cabinet, id.site, "Corrections cabinet", "satellite", "active"]);

  const alertCount = () => count("SELECT COUNT(*) AS n FROM alerts WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved'", [id.cabinet, ISSUE.enforcementRepeated]);

  // Below the threshold: corrections are recorded, no alert yet.
  for (let i = 0; i < REPEATED_CORRECTION_COUNT - 1; i++) await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy")] });
  assert.equal(await count("SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1 AND category = 'firewall.policy'", [id.cabinet]), REPEATED_CORRECTION_COUNT - 1);
  assert.equal(await alertCount(), 0, "not raised before the threshold");

  // The one that reaches the threshold raises the alert; further ones fold into it (occurrences climb, no new alert).
  await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy")] });
  assert.equal(await alertCount(), 1);
  await storeEvents(db.app, id.cabinet, { events: [correction("firewall.policy")] });
  assert.equal(await alertCount(), 1, "the same category folds into one alert");
  const occ = await count("SELECT occurrences AS n FROM alerts WHERE cabinet_id = $1 AND signature = $2", [id.cabinet, `enforcement_repeated|${id.cabinet}|firewall.policy`]);
  assert.ok(occ >= 2, "the alert's occurrences climb as corrections keep coming");

  // A different category is its own alert, and only once it crosses the threshold.
  for (let i = 0; i < REPEATED_CORRECTION_COUNT - 1; i++) await storeEvents(db.app, id.cabinet, { events: [correction("services.disabled")] });
  assert.equal(await alertCount(), 1, "the other category has not crossed the threshold");
  await storeEvents(db.app, id.cabinet, { events: [correction("services.disabled")] });
  assert.equal(await alertCount(), 2, "a second category raises its own alert");

  // The console view groups the recent corrections by category.
  const grouped = await cabinetCorrections(db.app, id.cabinet);
  const byCat = Object.fromEntries(grouped.map(g => [g.category, g.count]));
  assert.equal(byCat["firewall.policy"], REPEATED_CORRECTION_COUNT + 1);
  assert.equal(byCat["services.disabled"], REPEATED_CORRECTION_COUNT);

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

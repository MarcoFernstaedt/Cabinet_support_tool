import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDatabase } from "./database.js";
import { enforcementStandards } from "../src/services/enforcement-standards.js";
import { enforcementPolicy } from "../src/services/enforcement.js";
import { assembleEnforcement } from "../src/services/enforcement-signing.js";
import { setDisabled } from "../src/services/disabled-services.js";

test("fleet standards resolve at each scope and count cabinets beyond the display limit", async t => {
  const db = await createTestDatabase();
  t.after(() => db.drop());
  const admin = { userId: randomUUID(), role: "admin" };
  await db.app.query("INSERT INTO users (id, username, name, role) VALUES ($1, 'standards.admin', 'Standards Admin', 'admin')", [admin.userId]);
  const [client, site, otherSite, first, second, third] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await db.app.query("INSERT INTO clients (id,name) VALUES ($1,'Client')", [client]);
  await db.app.query("INSERT INTO sites (id,client_id,name) VALUES ($1,$3,'First'),($2,$3,'Second')", [site, otherSite, client]);
  await db.app.query(`INSERT INTO cabinets (id,site_id,name,role,status)
    VALUES ($1,$4,'First','satellite','active'),($2,$4,'Second','sync','active'),($3,$5,'Third','satellite','active')`,
  [first, second, third, site, otherSite]);
  const fleet = { level: "fleet" } as const;
  const disabled = async (target: Parameters<typeof enforcementStandards>[1]) =>
    (await enforcementStandards(db.app, target)).standards.find(item => item.category === "services.disabled")!;
  assert.equal((await disabled(fleet)).source, "none");
  await setDisabled(db.app, admin.userId, "fleet", "fleet", ["FleetSvc"]);
  assert.deepEqual((await disabled(fleet)).desired, ["FleetSvc"]);
  assert.equal((await disabled(fleet)).source, "fleet");
  await setDisabled(db.app, admin.userId, "site", site, ["SiteSvc"]);
  assert.deepEqual((await disabled({ level: "site", id: site })).desired, ["SiteSvc"]);
  assert.equal((await disabled({ level: "site", id: site })).source, "site");
  assert.equal((await disabled({ level: "site", id: otherSite })).source, "fleet");

  assert.deepEqual((await disabled({ level: "site", id: site })).inherited, { desired: ["FleetSvc"], source: "fleet" });
  await setDisabled(db.app, admin.userId, "site", site, null);
  assert.equal((await disabled({ level: "site", id: site })).own, null);
  assert.deepEqual((await disabled({ level: "site", id: site })).desired, ["FleetSvc"]);

  await db.app.query("UPDATE clients SET sync_ports = $2 WHERE id = $1", [client, [1433]]);
  await db.app.query("UPDATE sites SET sync_ports = $2 WHERE id = $1", [site, []]);
  await db.app.query("UPDATE cabinets SET sync_cabinet_id = $2 WHERE id = $1", [first, second]);
  const siteStandards = await enforcementStandards(db.app, { level: "site", id: site });
  assert.deepEqual(siteStandards.syncPorts?.effective, []);
  assert.equal(siteStandards.syncPorts?.source, "site");
  assert.deepEqual(siteStandards.syncPorts?.client, [1433]);
  assert.equal(siteStandards.cabinets.find(row => row.id.toLowerCase() === first)?.sync?.role, "satellite");
  const link = siteStandards.cabinets.find(row => row.id.toLowerCase() === first)?.sync;
  assert.equal(link?.role === "satellite" && link.syncCabinet?.id.toLowerCase(), second);

  // Model the cabinet whose signed policy is already current before another is stamped.
  const signed = (await enforcementPolicy(db.app, second)).revision;
  await db.app.query("INSERT INTO enforcement_policies (cabinet_id,revision,acked_revision) VALUES ($1,$2,$3)", [second, signed, "0".repeat(64)]);
  await assembleEnforcement(db.app, admin, { level: "cabinet", id: first });
  const pending = (await enforcementStandards(db.app, fleet)).cabinets.find(cabinet => cabinet.id.toLowerCase() === first)!;
  assert.equal(pending.pendingRevision, pending.currentRevision);
  assert.deepEqual((await enforcementStandards(db.app, fleet)).summary,
    { cabinets: 3, current: 1, pending: 1, lagging: 1, readOnly: 0 });

  await db.app.query(`WITH numbers AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM numbers WHERE n < 498)
    INSERT INTO cabinets (id,site_id,name,role,status,read_only)
    SELECT NEWID(),$1,CONCAT('Cabinet ',n),'satellite','active',1 FROM numbers OPTION (MAXRECURSION 0)`, [site]);
  const capped = await enforcementStandards(db.app, fleet);
  assert.equal(capped.cabinets.length, 500);
  assert.deepEqual(capped.summary, { cabinets: 501, current: 1, pending: 1, lagging: 1, readOnly: 498 });
});

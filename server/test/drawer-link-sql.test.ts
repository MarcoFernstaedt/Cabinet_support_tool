// The drawer link alert (plan-to-completion PR 2), through the real configuration ingest on a real SQL Server. The judgement alone,
// on plain items, is tested without a database at the end of this file.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { configHash, type Item } from "../src/services/config-canonical.js";
import { ingestAndEvaluate } from "../src/services/config-service.js";
import { checkDrawerLink, drawerLinkIn } from "../src/services/drawer-link.js";
import { setDrawerAddresses } from "../src/services/drawer-addresses.js";
import { ISSUE } from "../src/services/rules.js";

let db: TestDatabase;
const admin = randomUUID(), client = randomUUID(), site = randomUUID();
const cab = { a: randomUUID(), noDrawer: randomUUID(), second: randomUUID() };
const start = Date.now() - 60 * 60_000;
const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();

type Adapter = { name: string; type?: string; connected?: unknown; addresses?: unknown };
// Hostile values (a string for a flag, numbers in the address list) go in as the agent could send them, so the type is set aside here.
const adapter = (a: Adapter): Item => ({ key: `adapter:${a.name}`, values: { type: a.type ?? "ethernet", connected: a.connected ?? true, addresses: a.addresses ?? [] } as unknown as Item["values"] });
const lan = adapter({ name: "Ethernet", addresses: ["10.4.0.21/24"] });
const drawer = (o: Partial<Adapter> = {}) => adapter({ name: "Ethernet 2", addresses: ["172.23.0.1/24"], ...o });
const report = (cabinetId: string, minutes: number, items: Item[]) =>
  ingestAndEvaluate(db.app, cabinetId, [{ observedAt: at(minutes), category: "network", hash: configHash(items), truncated: false, items }] as never, "agent");
const open = async (cabinetId: string) => (await db.app.query<{ title: string; severity: string }>(
  "SELECT title, severity FROM alerts WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved'", [cabinetId, ISSUE.drawerLink])).rows;

test.before(async () => {
  db = await createTestDatabase();
  await db.app.query(`INSERT INTO users ([id],[username],[name],[role]) VALUES ($1,'drawer.admin','Drawer Admin','admin')`, [admin]);
  await db.app.query("INSERT INTO clients (id, name) VALUES ($1, 'Drawer client')", [client]);
  await db.app.query("INSERT INTO sites (id, client_id, name) VALUES ($1, $2, 'Drawer site')", [site, client]);
  for (const [name, k] of Object.entries(cab))
    await db.app.query("INSERT INTO cabinets (id, site_id, name, role, status) VALUES ($1, $2, $3, 'satellite', 'active')", [k, site, `Drawer ${name}`]);
});
test.after(async () => { await db?.drop(); });

test("a lost drawer link raises one major alert naming the adapter, and closes when the address is back", async () => {
  await report(cab.a, 0, [lan, drawer()]);
  assert.deepEqual(await open(cab.a), []);

  // The cable is pulled: the adapter is still listed, but disconnected. One major alert, naming the adapter and the address.
  await report(cab.a, 10, [lan, drawer({ connected: false })]);
  const raised = await open(cab.a);
  assert.equal(raised.length, 1);
  assert.equal(raised[0]!.severity, "major");
  assert.match(raised[0]!.title, /^Drawer link lost: Ethernet 2 no longer holds 172\.23\.0\.1 \(last reported \d{4}-\d\d-\d\d \d\d:\d\d UTC\)$/);

  // Another change while it is still lost folds into the same alert.
  await report(cab.a, 20, [lan, drawer({ connected: false, addresses: [] })]);
  assert.equal((await open(cab.a)).length, 1);

  // The address is back: the alert closes by itself, audited as an automatic close.
  await report(cab.a, 30, [lan, drawer()]);
  assert.deepEqual(await open(cab.a), []);
  const closed = (await db.app.query<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'alert.resolve' AND actor_id = 'drawer-link'")).rows[0]!;
  assert.equal(Number(closed.n), 1);

  // A drawer adapter that fell back to a self-assigned address, or is only on Wi-Fi, is not a drawer link.
  await report(cab.a, 40, [lan, drawer({ addresses: ["169.254.7.9/16"] })]);
  assert.equal((await open(cab.a)).length, 1);
  await report(cab.a, 50, [lan, drawer({ type: "wifi" })]);
  assert.equal((await open(cab.a)).length, 1);
  await report(cab.a, 60, [lan, drawer({ addresses: ["172.23.0.7/24"] })]);
  assert.deepEqual(await open(cab.a), [], "an address on the drawer network is the link, even when it is not the listed one");
});

test("a cabinet that has never reported a drawer link raises nothing", async () => {
  await report(cab.noDrawer, 0, [lan]);
  await report(cab.noDrawer, 10, [lan, adapter({ name: "Ethernet 2", connected: false })]);
  assert.deepEqual(await open(cab.noDrawer), []);
  assert.equal(await checkDrawerLink(db.app, cab.noDrawer), "never");
  assert.equal(await checkDrawerLink(db.app, randomUUID()), "unknown");
});

test("a second drawer address the Admin adds counts as the link", async () => {
  await setDrawerAddresses(db.app, admin, [{ address: "172.23.0.1", prefixLength: 24 }, { address: "192.168.250.1", prefixLength: 24 }]);
  await report(cab.second, 0, [lan, drawer({ addresses: ["192.168.250.1/24"] })]);
  await report(cab.second, 10, [lan]);
  assert.match((await open(cab.second))[0]?.title ?? "", /^Drawer link lost: Ethernet 2 no longer holds 192\.168\.250\.1 /);
  await report(cab.second, 20, [lan, drawer({ addresses: ["192.168.250.1/24"] })]);
  assert.deepEqual(await open(cab.second), []);
});

test("only a well-formed, connected adapter other than Wi-Fi on a drawer network is the link", () => {
  const nets = [{ address: "172.23.0.1", prefixLength: 24 }];
  assert.deepEqual(drawerLinkIn([lan, drawer()], nets), { adapter: "Ethernet 2", address: "172.23.0.1" });
  assert.deepEqual(drawerLinkIn([drawer({ type: "other" })], nets), { adapter: "Ethernet 2", address: "172.23.0.1" });
  for (const hostile of [
    drawer({ connected: "true" }),                    // not a boolean
    drawer({ connected: 1 }),
    drawer({ addresses: "172.23.0.1/24" }),           // not a list
    drawer({ addresses: [172, 23, 0, 1] }),
    drawer({ addresses: [null, {}, "", "/24"] }),
    drawer({ addresses: ["172.23.0.256/24", "172.23.0/24", "172.23.0.1.5/24", "x172.23.0.1"] }),
    drawer({ addresses: ["172.24.0.1/24"] }),          // next network over
    { key: "route:172.23.0.0/24 via 0.0.0.0", values: { connected: true, addresses: ["172.23.0.1/24"] } },
    { key: "adapter:Ethernet 2", values: null } as unknown as Item,
  ]) assert.equal(drawerLinkIn([hostile], nets), null, JSON.stringify(hostile));
  assert.equal(drawerLinkIn([drawer()], []), null, "no drawer networks, no link");
});

// The demo simulator keeps answering while it sends its heartbeats: the once-a-minute sweep of every simulated cabinet runs beside the
// ticks, not inside one, so a read issued during a sweep (a diagnosis started at that moment) is answered at once rather than after the
// whole sweep. Before, a sweep held the tick for seconds idle and far longer on a loaded server, and a diagnosis could run out its minute.
// And a command whose lease runs out while its answer waits is answered once, though the next take hands it over again.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DemoSimulator, enableDemo } from "../src/demo/demo.js";
import { ALL_CONDITIONS } from "./demo-conditions.js";
import { issueFromConsole } from "../src/services/console-commands.js";
import { createTestDatabase, type TestDatabase } from "./database.js";

let db: TestDatabase;
let owner: string;

test.before(async () => {
  db = await createTestDatabase();
  owner = randomUUID();
  await db.app.query(`INSERT INTO users (id, username, name, role, password_hash) VALUES ($1, 'demo.owner', 'Demo owner', 'admin', 'x')`, [owner]);
  await enableDemo(db.app, owner, ALL_CONDITIONS);
});
test.after(async () => { await db.drop(); });

test("a command issued while the heartbeat sweep runs is answered without waiting for the sweep", async () => {
  const sim = new DemoSimulator(db.app, () => {}, 50, [10, 20]);
  try {
    const healthy = (await db.app.query<{ id: string }>("SELECT TOP (1) id FROM cabinets WHERE demo_scenario = 'healthy' ORDER BY name")).rows[0]!.id;
    // The first tick is due a sweep: it starts it and returns at once.
    const started = Date.now();
    await sim.tick();
    // The tick came back while the sweep is still going (a finished sweep would settle before the next turn of the event loop), and
    // well inside the sweep's own seconds; the time bound is loose on purpose, so a slow test machine does not fail it.
    const sweep = sim.settled();
    const stillSweeping = await Promise.race([sweep.then(() => false), new Promise<boolean>(r => setImmediate(() => r(true)))]);
    assert.ok(stillSweeping, "the tick waited for the sweep to finish");
    assert.ok(Date.now() - started < 5_000, `the tick waited ${Date.now() - started} ms`);
    let swept = false;
    void sweep.then(() => { swept = true; });
    // A read issued now is taken and answered by the next ticks while the sweep goes on.
    const command = await issueFromConsole(db.app, { userId: owner, role: "admin" }, healthy, "system.info", {});
    sim.start();
    let status = "queued";
    for (const end = Date.now() + 5_000; Date.now() < end && status !== "succeeded"; await new Promise(r => setTimeout(r, 20)))
      status = (await db.app.query<{ status: string }>("SELECT status FROM commands WHERE id = $1", [command.commandId])).rows[0]!.status;
    assert.equal(status, "succeeded");
    // The sweep still finishes and every reporting cabinet has its heartbeat.
    await sweep;
    assert.ok(swept);
    const stale = (await db.app.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM cabinets WHERE demo_scenario = 'healthy' AND (last_heartbeat_at IS NULL OR last_heartbeat_at < DATEADD(minute, -1, SYSUTCDATETIME()))")).rows[0]!.n;
    assert.equal(Number(stale), 0);
  } finally { sim.stop(); await sim.settled(); }
});

test("a command offered again while the simulator is still answering it is answered once", async () => {
  const problems: string[] = [];
  const sim = new DemoSimulator(db.app, m => problems.push(m), 50, [1_500, 1_500]);
  try {
    const healthy = (await db.app.query<{ id: string }>("SELECT TOP (1) id FROM cabinets WHERE demo_scenario = 'healthy' ORDER BY name DESC")).rows[0]!.id;
    const status = async (id: string) => (await db.app.query<{ status: string }>("SELECT status FROM commands WHERE id = $1", [id])).rows[0]!.status;
    const first = await issueFromConsole(db.app, { userId: owner, role: "admin" }, healthy, "system.info", {});
    sim.start();
    for (const end = Date.now() + 5_000; Date.now() < end && (await status(first.commandId)) === "queued"; await new Promise(r => setTimeout(r, 10)));
    assert.equal(await status(first.commandId), "delivered");
    // Its lease runs out before the answer is stored (a loaded server), and a second command for the same cabinet arrives: the next
    // take hands the first one over again with the second.
    await db.app.query("UPDATE commands SET lease_until = DATEADD(second, -1, SYSUTCDATETIME()) WHERE id = $1", [first.commandId]);
    const second = await issueFromConsole(db.app, { userId: owner, role: "admin" }, healthy, "system.info", {});
    for (const end = Date.now() + 10_000; Date.now() < end && (await status(second.commandId)) !== "succeeded"; await new Promise(r => setTimeout(r, 20)));
    assert.equal(await status(first.commandId), "succeeded");
    assert.equal(await status(second.commandId), "succeeded");
    // Long enough for a second answer to the first command, had one been scheduled.
    await new Promise(r => setTimeout(r, 2_000));
    assert.deepEqual(problems, []);
  } finally { sim.stop(); await sim.settled(); }
});

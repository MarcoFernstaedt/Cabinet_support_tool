// enforcementPolicy resolves its component reads one at a time, never concurrently. It runs on whatever Queryable the caller passes,
// and assembleEnforcement (stampOne) passes its open transaction; a transaction is a single connection that serves one request at a
// time, so a Promise.all over it makes the second read fail with "another request in progress" and then wedges the transaction's
// rollback -- the server suite hung for CI's whole 40-minute cap before this was fixed. This test pins the invariant without a
// database: a Queryable that rejects a second query while one is in flight makes the old concurrent code reject in milliseconds, and
// the serial code resolves. No SQL Server, so it is a loud, fast guard the next person does not have to wait on CI to see.
import test from "node:test";
import assert from "node:assert/strict";
import { enforcementPolicy } from "../src/services/enforcement.js";
import type { Queryable, QueryResult } from "../src/db/db.js";

const CAB = "00000000-0000-4000-8000-0000000000aa";
const SITE = "00000000-0000-4000-8000-0000000000bb";
const CLIENT = "00000000-0000-4000-8000-0000000000cc";

/** The canned row each of enforcementPolicy's reads needs, keyed by a distinctive fragment of its SQL. Every policy-shaping value is
 *  left unset (null) so the resolver takes its defaults; the point is the call pattern, not the content. */
function cannedRows(sql: string): Record<string, unknown>[] {
  if (sql.includes("SELECT name, role FROM cabinets")) return [{ name: "Test cabinet", role: "satellite" }];
  if (sql.includes("AS site_id")) return [{ site_id: SITE, client_id: CLIENT }]; // enforcementModes: the site/client lookup
  if (sql.includes("WHERE [key] IN")) return []; // enforcementModes: the mode-override settings
  if (sql.includes("k.watched_services AS k")) return [{ k: null, s: null, c: null, f: null, r: null }];
  if (sql.includes("services.disabled.cabinet")) return [{ role: "satellite", kd: null, sd: null, cd: null, fd: null, rd: null }];
  if (sql.includes("s.firewall_policy AS site_policy")) return [{ client_id: CLIENT, site_policy: null, client_policy: null, firewall_profiles: null, read_only: false }];
  if (sql.includes("WHERE [key] = 'firewall.policy'")) return []; // cabinetPolicy falls back to fleetPolicy when no site/client policy
  if (sql.includes("AS fleet")) return [{ site: null, client: null, fleet: null }]; // usbPowerForCabinet
  return [];
}

/** A Queryable that holds one in-flight query at a time: a second query that begins before the first settles throws at once, the way a
 *  real SQL Server transaction connection rejects a concurrent request. The await keeps a query "in flight" across a microtask, so a
 *  Promise.all over this stub overlaps and trips the guard. */
function oneAtATime(): { db: Queryable; maxInFlight: () => number } {
  let inFlight = 0;
  let max = 0;
  const db: Queryable = {
    async query<R = unknown>(text: string): Promise<QueryResult<R>> {
      if (inFlight > 0) throw new Error("another request is in progress on this connection");
      inFlight++;
      max = Math.max(max, inFlight);
      try {
        await Promise.resolve(); // yield, so a concurrent caller would be seen as overlapping
        return { rows: cannedRows(text) as R[], rowCount: cannedRows(text).length };
      } finally {
        inFlight--;
      }
    },
  };
  return { db, maxInFlight: () => max };
}

test("enforcementPolicy reads one at a time, so it is safe on a transaction connection (regression: the Promise.all hang)", async () => {
  const { db, maxInFlight } = oneAtATime();
  const policy = await enforcementPolicy(db, CAB); // rejects here against the old concurrent code
  assert.equal(policy.items.length, 4, "the four enforceable standards are resolved");
  assert.equal(policy.cabinet.role, "satellite");
  assert.equal(maxInFlight(), 1, "never more than one read in flight at once");
});

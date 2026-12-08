// The firewall and time alerts of the cabinets a heartbeat marked (decision-log D206). A heartbeat that reports changed firewall
// profiles or time zone, or a clock that is (or was) off, sets cabinets.conditions_due in the write it already makes; this job judges
// those cabinets a batch at a time, so a fleet's first heartbeats after an install or a restart cost no more than any other heartbeat.

import type { Pool } from "../db/db.js";
import { evaluateDrift } from "./firewall-policy.js";
import { evaluateTime } from "./time.js";

/** Marked cabinets judged in one run; the next run takes the rest. */
export const CONDITIONS_BATCH = 500;
/** Cabinets judged side by side within a batch. */
const AT_ONCE = 4;

/**
 * Takes up to `limit` marked cabinets, clearing their mark, and judges each one's firewall and time alerts, a few side by side (so it
 * takes the pool, never one connection). A cabinet whose judgement failed is marked again, so the next run tries it, and the run
 * fails with the first error; one a heartbeat marks again meanwhile is simply judged again.
 */
export async function judgeDueConditions(db: Pool, limit = CONDITIONS_BATCH): Promise<number> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10_000) throw new Error("a batch is 1 to 10,000 cabinets");
  const ids = (await db.query<{ id: string }>(
    `UPDATE TOP (${limit}) cabinets WITH (READPAST) SET conditions_due = 0 OUTPUT inserted.id WHERE conditions_due = 1`)).rows.map(r => r.id);
  const failed: string[] = [];
  let first: unknown, next = 0;
  const worker = async (): Promise<void> => {
    while (next < ids.length) {
      const cabinetId = ids[next++]!;
      try {
        await evaluateDrift(db, { cabinetId });
        await evaluateTime(db, { cabinetId });
      } catch (e) { if (failed.push(cabinetId) === 1) first = e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, worker));
  if (failed.length > 0) {
    await db.query("UPDATE cabinets SET conditions_due = 1 WHERE id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))", [failed]);
    throw first;
  }
  return ids.length;
}

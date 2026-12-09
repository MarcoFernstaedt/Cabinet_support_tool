// Recording the broker's corrections and the enforcement-failed alert (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").
// When the broker puts an enforced setting back it reports a kind-enforcement event with its outcome; events.ts hands each one here. Every
// one is recorded. Only a failure raises an alert (owner's decision, 2026-12-07): a setting the agent keeps putting back is the hold
// working, while one it cannot hold (Windows refused it, or a group policy wins) leaves the cabinet outside its signed policy. The alert
// closes when the same category is next corrected.
import { ISSUE } from "./rules.js";
import { closeSignatureAlert, upsertAlert } from "./alerts.js";
import type { Queryable } from "../db/db.js";
import { checkRetentionCutoff, inBatches, RETENTION_BATCH, type BatchOptions } from "../db/batches.js";
import type { Event } from "../contracts.js";

/** The categories a correction can name, matching the enforcement engine's enforceable standards. */
const CATEGORY_TITLE: Record<string, string> = {
  "services.watched": "A kept-running service",
  "services.disabled": "A kept-disabled service",
  "firewall.policy": "The firewall policy",
  "usb.suspendOff": "USB selective suspend",
};

/** The window the console's summary counts over. */
export const RECENT_WINDOW_HOURS = 24;

const failedSignature = (cabinetId: string, category: string) => `enforcement_failed|${cabinetId}|${category}`;

/**
 * Records one broker correction or failure. A failure raises (or folds into) the enforcement-failed alert for its category; a correction
 * closes that alert if it is open, unless a failure newer than it is recorded. Runs in the caller's transaction (events.ts storeEvents). A category that is not a known enforceable
 * standard is ignored (the event contract requires one, so this is only a guard); an outcome other than failed counts as corrected,
 * which is what an absent outcome means.
 */
export async function recordEnforcementCorrection(c: Queryable, cabinetId: string, e: Event): Promise<void> {
  const category = e.detail?.fields?.category;
  if (typeof category !== "string" || !(category in CATEGORY_TITLE)) return;
  const revision = typeof e.detail?.fields?.revision === "string" ? e.detail.fields.revision : null;
  const found = typeof e.detail?.fields?.found === "string" ? e.detail.fields.found : null;
  const failed = e.detail?.fields?.outcome === "failed";
  const occurred = new Date(e.occurredAt);
  const at = (Number.isNaN(occurred.getTime()) ? new Date() : occurred).toISOString();
  await c.query("INSERT INTO enforcement_corrections (cabinet_id, category, revision, outcome, event_id, at, [found]) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [cabinetId, category, revision, failed ? "failed" : "corrected", e.eventId, at, found]);
  if (failed) {
    await upsertAlert(c, { cabinetId, issueTypeId: ISSUE.enforcementFailed, severity: "major",
      signature: failedSignature(cabinetId, category), title: `${CATEGORY_TITLE[category]} could not be held`,
      seenAt: new Date(), ruleId: null, eventId: e.eventId });
    return;
  }
  // A correction older than a recorded failure (an event that arrives late) never closes the alert that failure opened. Both times
  // are the cabinet's own clock, so they compare.
  const newerFailure = (await c.query("SELECT TOP 1 1 AS x FROM enforcement_corrections WHERE cabinet_id = $1 AND category = $2 AND outcome = 'failed' AND at > $3",
    [cabinetId, category, at])).rows.length > 0;
  if (!newerFailure)
    await closeSignatureAlert(c, "enforcement", cabinetId, failedSignature(cabinetId, category), "The agent put the standard back and it held.");
}

/** One cabinet's recent corrections and failures, grouped by category, for the console. */
export async function cabinetCorrections(db: Queryable, cabinetId: string): Promise<{ category: string; count: number; failed: number; lastAt: string; found: string | null }[]> {
  const rows = (await db.query<{ category: string; n: number; failed: number; last_at: Date | string; found: string | null }>(
    `WITH recent AS (
       SELECT category, outcome, at, [found], ROW_NUMBER() OVER (PARTITION BY category ORDER BY at DESC) AS latest
         FROM enforcement_corrections WHERE cabinet_id = $1 AND at >= DATEADD(hour, -${RECENT_WINDOW_HOURS}, SYSUTCDATETIME())
     )
     SELECT category, COUNT(*) AS n, SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed, MAX(at) AS last_at,
       (SELECT TOP 1 held.[found] FROM recent AS held WHERE held.category = recent.category AND held.[found] IS NOT NULL ORDER BY held.at DESC) AS found
       FROM recent GROUP BY category ORDER BY category`, [cabinetId])).rows;
  return rows.map(r => ({ category: r.category, count: Number(r.n), failed: Number(r.failed), lastAt: typeof r.last_at === "string" ? r.last_at : r.last_at.toISOString(), found: r.found ?? null }));
}

/** Corrections are kept this many days. Only the last day is ever read; each correction's history stays in the events table. */
export const CORRECTIONS_KEPT_DAYS = 7;

/** Removes corrections from before `cutoff`, in batches, each batch audited (the nightly retention run, maintenance.ts). */
export async function pruneOldEnforcementCorrections(db: Queryable, cutoff: Date, o: BatchOptions = RETENTION_BATCH): Promise<number> {
  checkRetentionCutoff(cutoff);
  return inBatches(db, "DELETE TOP ($1) FROM enforcement_corrections WHERE at < $2", [cutoff], o, { table: "enforcement_corrections", cutoff });
}

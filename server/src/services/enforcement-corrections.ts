// Recording the broker's corrections and the repeated-correction alert (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").
// When the broker puts an enforced setting back it reports a kind-enforcement event; events.ts hands each one here. The correction is
// recorded, and when one category has been put back several times on a cabinet in a short window an alert is raised, so an operator can
// find what keeps changing it (a group policy, another management tool, or a fault) and work with the client's team. The agent is still
// holding the standard; the alert is about the repeated change, not a failure to enforce.
import { ISSUE } from "./rules.js";
import { upsertAlert } from "./alerts.js";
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

/**
 * This many corrections of one category... The agent reports at most one correction per category an hour (EnforcementJournal.ReportEvery),
 * so this is five separate hours with drift, not five put-backs in a burst. */
export const REPEATED_CORRECTION_COUNT = 5;
/** ...within this many hours raises the repeated-correction alert. */
export const REPEATED_CORRECTION_WINDOW_HOURS = 24;

/**
 * Records one broker correction and, when a category keeps drifting on the cabinet, raises (or folds into) the repeated-correction
 * alert. Runs in the caller's transaction (events.ts storeEvents). A correction whose category is not a known enforceable standard is
 * ignored — the event contract requires one, so this is only a guard.
 */
export async function recordEnforcementCorrection(c: Queryable, cabinetId: string, e: Event): Promise<void> {
  const category = e.detail?.fields?.category;
  if (typeof category !== "string" || !(category in CATEGORY_TITLE)) return;
  const revision = typeof e.detail?.fields?.revision === "string" ? e.detail.fields.revision : null;
  const at = new Date(e.occurredAt);
  await c.query("INSERT INTO enforcement_corrections (cabinet_id, category, revision, event_id, at) VALUES ($1, $2, $3, $4, $5)",
    [cabinetId, category, revision, e.eventId, (Number.isNaN(at.getTime()) ? new Date() : at).toISOString()]);
  const recent = Number((await c.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM enforcement_corrections WHERE cabinet_id = $1 AND category = $2 AND at >= DATEADD(hour, -${REPEATED_CORRECTION_WINDOW_HOURS}, SYSUTCDATETIME())`,
    [cabinetId, category])).rows[0]?.n ?? 0);
  if (recent >= REPEATED_CORRECTION_COUNT)
    await upsertAlert(c, { cabinetId, issueTypeId: ISSUE.enforcementRepeated, severity: "minor",
      signature: `enforcement_repeated|${cabinetId}|${category}`, title: `${CATEGORY_TITLE[category]} keeps being put back`,
      seenAt: new Date(), ruleId: null, eventId: e.eventId });
}

/** One cabinet's recent corrections, grouped by category, for the console: how many of each in the alert window. */
export async function cabinetCorrections(db: Queryable, cabinetId: string): Promise<{ category: string; count: number; lastAt: string }[]> {
  const rows = (await db.query<{ category: string; n: number; last_at: Date | string }>(
    `SELECT category, COUNT(*) AS n, MAX(at) AS last_at FROM enforcement_corrections
       WHERE cabinet_id = $1 AND at >= DATEADD(hour, -${REPEATED_CORRECTION_WINDOW_HOURS}, SYSUTCDATETIME())
       GROUP BY category ORDER BY category`, [cabinetId])).rows;
  return rows.map(r => ({ category: r.category, count: Number(r.n), lastAt: typeof r.last_at === "string" ? r.last_at : r.last_at.toISOString() }));
}

/** Corrections are kept this many days. Only the alert window is ever read; each correction's history stays in the events table. */
export const CORRECTIONS_KEPT_DAYS = 7;

/** Removes corrections from before `cutoff`, in batches, each batch audited (the nightly retention run, maintenance.ts). */
export async function pruneOldEnforcementCorrections(db: Queryable, cutoff: Date, o: BatchOptions = RETENTION_BATCH): Promise<number> {
  checkRetentionCutoff(cutoff);
  return inBatches(db, "DELETE TOP ($1) FROM enforcement_corrections WHERE at < $2", [cutoff], o, { table: "enforcement_corrections", cutoff });
}

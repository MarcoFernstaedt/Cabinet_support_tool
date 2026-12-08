// Scenario B, a whole site offline (docs/spec/05-server-spec.md "Offline handling"). Checked every minute: a site whose active cabinets
// (two or more) all stopped reporting within the same 10 minutes, in the last 7 days, gets a major alert on each of them.
// A site whose cabinets are crashing in a loop is a crash incident, not an outage, so a site with an open reboot-loop
// alert is left to that (the NOT EXISTS on ISSUE.rebootLoop below is that rule, not a typo for siteOutage: an open outage alert is simply
// kept up to date by the fold). The alerts close as soon as any cabinet at the site is heard from again. While the fleet's contact is in
// doubt (alerts.ts FleetContact: the server or database was away, or contact fell fleet-wide) no new outage is raised, except at sites
// whose cabinets are all simulated demo cabinets.
import type { Queryable } from "../db/db.js";
import { SITE_OUTAGE_CLOSE_SLICE, closeSiteOutageAlerts, fleetContact, foldAlert, inTransaction, readFleetContact, type FleetContact } from "./alerts.js";
import { OFFLINE_AFTER_MS } from "./cabinets.js";
import { ISSUE } from "./rules.js";

export const TOGETHER_MINUTES = 10;

/** The note an automatic closure carries; the audit entry names the same text. */
export const RESOLUTION = "A cabinet at the site is reporting again.";

export async function checkSiteOutages(db: Queryable, guard: FleetContact = fleetContact): Promise<{ raised: number; resolved: number }> {
  const issue = (await db.query<{ name: string; severity: string }>("SELECT name, severity FROM issue_types WHERE id = $1", [ISSUE.siteOutage])).rows[0];
  if (!issue) return { raised: 0, resolved: 0 };
  const secs = OFFLINE_AFTER_MS / 1000;
  return inTransaction(db, async tx => {
    const judge = guard.judge(await readFleetContact(tx));
    const down = (await tx.query<{ id: string; last_heartbeat_at: Date }>(
      `WITH sites_down AS (
         SELECT k.site_id FROM cabinets k WHERE k.status = 'active'
          GROUP BY k.site_id
         HAVING COUNT(*) >= 2
            AND MIN(CASE WHEN k.last_heartbeat_at IS NOT NULL AND k.last_heartbeat_at < DATEADD(second, -$1, SYSUTCDATETIME()) THEN 1 ELSE 0 END) = 1
            AND MAX(k.last_heartbeat_at) > DATEADD(day, -7, SYSUTCDATETIME())
            AND DATEDIFF_BIG(millisecond, MIN(k.last_heartbeat_at), MAX(k.last_heartbeat_at)) <= $2 * 60000
            AND ($4 = 1 OR MIN(CASE WHEN k.demo_scenario IS NOT NULL THEN 1 ELSE 0 END) = 1)
            AND NOT EXISTS (SELECT 1 FROM alerts a JOIN cabinets y ON y.id = a.cabinet_id
                             WHERE y.site_id = k.site_id AND a.issue_type_id = $3 AND a.state <> 'resolved'))
       SELECT k.id, k.last_heartbeat_at FROM cabinets k JOIN sites_down d ON d.site_id = k.site_id WHERE k.status = 'active'`,
      [secs, TOGETHER_MINUTES, ISSUE.rebootLoop, judge])).rows;
    const now = new Date();
    let raised = 0;
    for (const k of down) {
      const a = await foldAlert(tx, { cabinetId: k.id, issueTypeId: ISSUE.siteOutage, severity: issue.severity, signature: `issue:${ISSUE.siteOutage}`, title: issue.name,
        firstSeen: k.last_heartbeat_at, lastSeen: now, ruleId: null, eventId: null, occurrences: 1 }, "seen");
      if (a.created) raised++;
    }
    // Pick the alerts to close first (a snapshot read under RCSI, no locks on cabinets), then close them by id: the old single UPDATE joined
    // cabinets while heartbeats were writing them, and lost deadlocks against them during a backlog drain.
    const closing = (await tx.query<{ id: string }>(
      `SELECT a.id FROM alerts a JOIN cabinets k ON k.id = a.cabinet_id WHERE a.issue_type_id = $1 AND a.state <> 'resolved'
          AND EXISTS (SELECT 1 FROM cabinets y WHERE y.site_id = k.site_id AND y.status = 'active' AND y.last_heartbeat_at > DATEADD(second, -$2, SYSUTCDATETIME()))`,
      [ISSUE.siteOutage, secs])).rows;
    let resolved = 0;
    // The site's liveness is checked again in the close itself (alerts.ts closeSiteOutageAlerts), and each closure is audited there, in this
    // transaction, through closeAutomatically (F4, D99).
    for (let i = 0; i < closing.length; i += SITE_OUTAGE_CLOSE_SLICE)
      resolved += (await closeSiteOutageAlerts(tx, "site-outage", closing.slice(i, i + SITE_OUTAGE_CLOSE_SLICE).map(r => r.id), secs, RESOLUTION)).length;
    return { raised, resolved };
  });
}

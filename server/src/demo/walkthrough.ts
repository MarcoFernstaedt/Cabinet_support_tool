// The walkthrough's stops (docs/platform/demo.md): the pages of the ordinary demo day that show each part of the console, resolved to
// the simulated cabinets that have something to show there. A stop whose cabinet is not there (demo mode off) is left out, and a real
// cabinet's network page is offered once one has been installed. Read only.
import type { Queryable } from "../db/db.js";
import type { Scenario } from "./fleet.js";

export interface WalkthroughStop { id: string; path: string }

/** Each cabinet stop: the condition the cabinet has on an ordinary day and the tab that shows it. */
const CABINET_STOPS: readonly (readonly [id: string, scenario: Scenario, tab: string])[] = [
  ["dns-cabinet", "net_dns_wrong", "troubleshoot"],
  ["drawer", "drawer_lost", "network"],
  ["scanner", "scanner_flapping", "scanner"],
  ["service", "service_failing", "services"],
  ["enforcement", "enforcement_failed", "standards"],
  ["time", "time_zone_wrong", "time"],
  ["disk", "disk_space_low", "alerts"],
  ["errors", "unknown_errors", "events?log=Application"],
];

export async function walkthroughStops(db: Queryable): Promise<WalkthroughStop[]> {
  const found = (await db.query<{ id: string; scenario: string; site_id: string }>(
    `SELECT x.id, x.scenario, x.site_id FROM (
       SELECT k.id, k.demo_scenario AS scenario, k.site_id, ROW_NUMBER() OVER (PARTITION BY k.demo_scenario ORDER BY s.name, k.name) AS n
         FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients c ON c.id = s.client_id
        WHERE c.demo = 1 AND k.status = 'active' AND k.demo_scenario IN (SELECT value FROM OPENJSON($1))) x
      WHERE x.n = 1`, [JSON.stringify(CABINET_STOPS.map(s => s[1]))])).rows;
  const by = new Map(found.map(r => [r.scenario, r]));
  const stops: WalkthroughStop[] = [];
  // The site with the DNS drift: its page, and the whole-site diagnosis that finds it.
  const dns = by.get("net_dns_wrong");
  if (dns) stops.push({ id: "dns-site", path: `/sites/${dns.site_id}` });
  for (const [id, scenario, tab] of CABINET_STOPS) {
    const k = by.get(scenario);
    if (k) stops.push({ id, path: `/cabinets/${k.id}/${tab}` });
  }
  const real = (await db.query<{ id: string }>(
    "SELECT TOP (1) id FROM cabinets WHERE demo_scenario IS NULL AND status = 'active' ORDER BY created_at DESC")).rows[0];
  if (real) stops.push({ id: "real", path: `/cabinets/${real.id}/network` });
  return stops;
}

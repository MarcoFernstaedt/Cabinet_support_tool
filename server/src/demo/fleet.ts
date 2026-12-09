// The simulated fleet demo mode adds (docs/platform/demo.md). Every client is named "Demo · …" and marked demo in the
// database, so nobody mistakes it for a real customer. Each cabinet has one scenario: the problem it shows.

export type Scenario =
  | "healthy" | "firewall_drift" | "scanner_disconnected" | "scanner_flapping" | "service_failing" | "disk_failing"
  | "bsod" | "offline" | "dns_errors" | "update_failure" | "unknown_errors"
  /** The overnight crash incident: blue screens after a storage driver update; some stuck restarting; the rest fine. */
  | "incident_crash" | "incident_loop" | "incident_ok"
  /** Module 21: a cabinet set to the wrong time zone (Arizona set to Mountain, with daylight saving), and a clock drifting off. */
  | "time_zone_wrong" | "clock_drift"
  /** Scenario B: every cabinet at one site stopped reporting within the same minutes (the site's network went down). */
  | "site_outage"
  /** Network faults a diagnosis finds by comparing the cabinet with its site's baseline, each with a fix the platform can make. */
  | "net_dns_wrong" | "net_static_wrong" | "net_dhcp_failed" | "net_gateway_wrong" | "net_link_slow"
  /** Nothing is plugged into any USB port although a fingerprint scanner is expected: a cabinet alert, not a fleet one. */
  | "net_flaky"
  | "usb_missing"
  /** A drive nearly full: Windows warns, and updates and the application start failing. */
  | "disk_space_low"
  /** Errors from several sources in the event logs: some match an issue type, two are new and wait to be mapped. */
  | "mixed_errors"
  /** Fingerprint scanner errors in the event logs that no rule names yet: the demo for mapping an error to an issue. */
  | "scanner_errors"
  /** A device Windows cannot start for want of a driver (Code 28), with its hardware IDs: the demo for installing a driver from the
   *  Devices and drivers tab (fleet-management plan, PR 3). Not in the seeded fleet; a test sets it on one cabinet. */
  | "device_driver_missing"
  /** The drawer link's adapter lost its drawer address since the last report: a major alert, as at a real clinic. */
  | "drawer_lost"
  /** A standard the broker could not hold: a clinic group policy keeps turning the firewall back on. */
  | "enforcement_failed";

export interface DemoCabinet {
  name: string; role: "sync" | "satellite" | "standalone";
  /** What is wrong with it on an ordinary day. */
  scenario: Scenario;
  /** Still on the release before this one: a rollout has not reached it yet. */
  behind?: boolean;
}
export interface DemoSite { name: string; timeZone: string; subnet: string; cabinets: DemoCabinet[]; /** How this site addresses its cabinets (its network baseline); DHCP unless said. */ addressing?: "dhcp" | "static"; }
export interface DemoClient { name: string; sites: DemoSite[]; }

/**
 * Harbor Pet Hospitals: 80 cabinets in four large sites of 20, numbered g 0-79. The crash incident tests set on them (never on the
 * ordinary day): 60 crashed after a storage driver update (12 still restarting), 20 did not.
 */
export const HARBOR_SITES = ["Boston Harbor", "Portland East", "Providence", "Hartford"];
export const HARBOR_SITE_SIZE = 20;
export const harborAffected = (g: number) => g % 4 !== 3;
/** Never a site's sync cabinet (the first of each site), so no Harbor site loses its sync cabinet to the crash loop. */
export const harborScenario = (g: number): Scenario => !harborAffected(g) ? "incident_ok" : g % 10 === 4 || g % 10 === 7 ? "incident_loop" : "incident_crash";
/** Storage errors before the crash on a few crashed cabinets; the driver on two that did not crash. */
export const harborStorageErrors = (g: number) => harborAffected(g) && g % 9 === 0;
export const harborDriverWithoutCrash = (g: number) => g === 3 || g === 43;
/** What a few Harbor cabinets show on an ordinary day, by their number 0-79 (none of them a sync cabinet). */
const HARBOR_AT_REST: Readonly<Record<number, Scenario>> = { 5: "offline", 27: "drawer_lost", 52: "enforcement_failed", 63: "disk_space_low" };

/** Three Hartford cabinets the agent rollout has not reached yet. */
const HARBOR_BEHIND: readonly number[] = [75, 76, 77];

const c = (name: string, role: DemoCabinet["role"], scenario: Scenario = "healthy"): DemoCabinet => ({ name, role, scenario });

/**
 * The fleet. At rest it looks like an ordinary Monday morning (the plan to completion, kept in the project vault, "The demo fleet at rest"):
 * 16 of the 121 cabinets have something open, 6 of them major, and nothing is fleet-wide.
 */
export const DEMO_FLEET: DemoClient[] = [
  { name: "Demo · Riverside Veterinary Group", sites: [
    { name: "New York – Upper East Side", timeZone: "Eastern Standard Time", subnet: "10.21.4", cabinets: [
      c("Pharmacy Sync", "sync"), c("Surgery", "satellite"), c("ICU", "satellite", "clock_drift"),
      c("Treatment Room", "satellite"), c("Lab", "satellite"),
      c("Exam 1", "satellite"), c("Exam 2", "satellite"), c("Exam 3", "satellite")] },
    // The scanner in Procedure Room has been dropping off since a driver install.
    { name: "Midtown Manhattan", timeZone: "Eastern Standard Time", subnet: "10.21.9", cabinets: [
      c("Midtown Sync", "sync"), c("Exam Room 1", "satellite"), c("Exam Room 2", "satellite"), c("Exam Room 3", "satellite"),
      c("Procedure Room", "satellite", "scanner_flapping"), c("Check-in", "satellite"), c("Operating Room", "satellite"),
      c("Reception", "satellite"), c("Waiting Room", "satellite")] },
    { name: "Phoenix Clinic", timeZone: "US Mountain Standard Time", subnet: "10.33.8", cabinets: [
      c("Main Sync", "sync"), c("Exam Wing", "satellite"), c("Boarding", "satellite", "service_failing"),
      c("Front Desk", "satellite")] },
    // Sole sites: one standalone cabinet each, with no sync cabinet.
    { name: "San Diego Bay", timeZone: "Pacific Standard Time", subnet: "10.45.2", cabinets: [c("Pharmacy", "standalone")] },
    { name: "San Diego Recovery Center", timeZone: "Pacific Standard Time", subnet: "10.45.7", cabinets: [c("Recovery", "standalone", "time_zone_wrong")] },
    { name: "Tucson Walk-in", timeZone: "US Mountain Standard Time", subnet: "10.46.3", cabinets: [c("Intake", "standalone")] },
  ] },
  { name: "Demo · Lakeside Health", sites: [
    { name: "Chicago – Main Pharmacy", timeZone: "Central Standard Time", subnet: "172.20.10", addressing: "static", cabinets: [
      c("Central Sync", "sync"), c("ER North", "satellite"), c("ER South", "satellite"), c("Oncology", "satellite", "update_failure"),
      c("Triage", "satellite")] },
    { name: "Denver ICU", timeZone: "Mountain Standard Time", subnet: "172.20.30", cabinets: [
      c("ICU Sync", "sync", "unknown_errors"), c("Step-down", "satellite", "offline"), c("Rounds", "satellite"), c("Charting", "satellite", "disk_space_low")] },
  ] },
  { name: "Demo · Harbor Pet Hospitals", sites: HARBOR_SITES.map((name, s) => ({
    name, timeZone: "Eastern Standard Time", subnet: `10.6${s}.1`,
    cabinets: Array.from({ length: HARBOR_SITE_SIZE }, (_, i) => {
      const g = s * HARBOR_SITE_SIZE + i;
      const k = c(i === 0 ? "Sync" : `Cabinet ${String(i + 1).padStart(2, "0")}`, i === 0 ? "sync" : "satellite", HARBOR_AT_REST[g] ?? "healthy");
      return HARBOR_BEHIND.includes(g) ? { ...k, behind: true } : k;
    }),
  })) },
  { name: "Demo · Summit Animal Hospitals", sites: [
    { name: "Austin North", timeZone: "Central Standard Time", subnet: "192.168.40", cabinets: [
      c("Front Pharmacy", "sync"), c("Surgery Suite", "satellite"), c("Isolation", "satellite", "bsod"),
      c("Billing", "satellite")] },
    // Site-wide DNS drift: three of the four still point at the old DNS servers. One site diagnosis shows it; one bulk fix repairs it.
    { name: "Dallas Uptown", timeZone: "Central Standard Time", subnet: "192.168.60", cabinets: [
      c("Uptown Sync", "sync", "net_dns_wrong"), c("Uptown Exam 1", "satellite", "net_dns_wrong"), c("Uptown Exam 2", "satellite", "net_dns_wrong"), c("Uptown Exam 3", "satellite")] },
  ] },
];

/** The agent version built from this repository (the Version in each agent project file), which every simulated cabinet reports. A test holds them equal. */
export const DEMO_AGENT_VERSION = "0.5.2";
/** The release before it, still on the few cabinets a rollout has not reached yet. */
export const DEMO_AGENT_VERSION_BEHIND = "0.3.0";

/** The wrong zone a time_zone_wrong cabinet was set to: the classic mistakes (Arizona set to Mountain, which observes daylight saving). */
export function wrongZoneFor(siteZone: string): string {
  return ({ "US Mountain Standard Time": "Mountain Standard Time", "Pacific Standard Time": "US Mountain Standard Time",
    "Central Standard Time": "Eastern Standard Time", "Eastern Standard Time": "Central Standard Time", "Mountain Standard Time": "US Mountain Standard Time" } as Record<string, string>)[siteZone] ?? "Eastern Standard Time";
}
/** How far a clock_drift cabinet's clock is off, in seconds; a healthy cabinet's is within a second. */
export const DRIFT_SECONDS = 437;

/** A stable host name per cabinet, like a real imaging naming scheme. */
export function hostnameFor(siteIndex: number, cabinetIndex: number, role: string): string {
  return `CAB-${String(siteIndex + 1).padStart(2, "0")}${role === "sync" ? "S" : "C"}${String(cabinetIndex + 1).padStart(2, "0")}`;
}

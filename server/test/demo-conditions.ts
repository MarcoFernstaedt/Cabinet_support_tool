// Conditions the ordinary demo day does not have, for the tests that check them: each names the simulated cabinets that show it
// (enableDemo's conditions). The console and the API never set these.
import { cabinetKey } from "../src/demo/demo.js";
import { DEMO_FLEET, HARBOR_SITE_SIZE, HARBOR_SITES, harborScenario, type Scenario } from "../src/demo/fleet.js";

const at = (site: string, list: Record<string, Scenario>) => Object.entries(list).map(([name, s]) => [cabinetKey(site, name), s] as const);

/** Midtown Manhattan's sync failure: the sync cabinet's firewall blocks the satellites, a flaky cable and scanner driver errors. */
export const MIDTOWN: ReadonlyMap<string, Scenario> = new Map([
  ...at("Midtown Manhattan", { "Midtown Sync": "firewall_drift", "Operating Room": "net_flaky", Reception: "scanner_errors", "Waiting Room": "scanner_errors" }),
  ...at("New York – Upper East Side", { "Pharmacy Sync": "firewall_drift" }),
]);

/** The overnight crash at Harbor Pet Hospitals. */
export const CRASH: ReadonlyMap<string, Scenario> = new Map(HARBOR_SITES.flatMap((site, s) =>
  DEMO_FLEET.find(c => c.name === "Demo · Harbor Pet Hospitals")!.sites[s]!.cabinets.map((k, i) => [cabinetKey(site, k.name), harborScenario(s * HARBOR_SITE_SIZE + i)] as const)));

/** One cabinet for each other problem the simulator can show. */
export const PROBLEMS: ReadonlyMap<string, Scenario> = new Map([
  ...at("New York – Upper East Side", { "Pharmacy Sync": "firewall_drift", "Treatment Room": "scanner_disconnected", Lab: "net_static_wrong",
    "Exam 1": "time_zone_wrong", "Exam 2": "time_zone_wrong", "Exam 3": "time_zone_wrong" }),
  ...at("Phoenix Clinic", { "Main Sync": "bsod", "Exam Wing": "time_zone_wrong", "Front Desk": "net_dhcp_failed" }),
  ...at("San Diego Bay", { Pharmacy: "disk_failing" }),
  ...at("Tucson Walk-in", { Intake: "usb_missing" }),
  ...at("Chicago – Main Pharmacy", { "ER North": "dns_errors", Triage: "net_gateway_wrong" }),
  ...at("Denver ICU", { Rounds: "net_link_slow" }),
  ...at("Austin North", { "Surgery Suite": "time_zone_wrong", Billing: "mixed_errors" }),
]);

/** Every condition above at once, as most tests of the simulated fleet want it (where two name a cabinet, Midtown's wins). */
export const ALL_CONDITIONS: ReadonlyMap<string, Scenario> = new Map([...PROBLEMS, ...CRASH, ...MIDTOWN]);

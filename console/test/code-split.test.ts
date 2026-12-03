import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const app = readFileSync(fileURLToPath(new URL("../src/App.tsx", import.meta.url)), "utf8");

const lazyNames = app.match(/const (\w+) = lazy\(\(\) => import\(/g)?.map(m => m.replace(/const (\w+) .*/, "$1")) ?? [];
const staticImports = [...app.matchAll(/^import \{([^}]*)\} from "(\.\/pages\/[^"]+)";/gm)].flatMap(m => m[1]!.split(",").map(s => s.trim().replace(/^type /, "")));

test("the landing shell is eager and the other pages are lazy route chunks", () => {
  assert.ok(staticImports.includes("FleetHome"), "FleetHome is the landing and stays in the entry chunk");

  const mustBeLazy = ["CabinetPage", "ClientPage", "SitePage", "AdminHome", "Baselines", "Upgrades", "Actions", "SoftwareLibrary", "SystemHealth", "Users", "AuditLog", "AlertsPage", "ApprovalQueue", "TriagePage", "IncidentsPage", "FleetOperations", "DemoGuide"];
  for (const name of mustBeLazy) {
    assert.ok(lazyNames.includes(name), `${name} must be a lazy() route chunk, not in the entry bundle`);
    assert.ok(!staticImports.includes(name), `${name} must not be statically imported into the entry bundle`);
  }
});

test("FleetHome's module does not pull the heavy client and site editors into the entry chunk", () => {
  const home = readFileSync(fileURLToPath(new URL("../src/pages/FleetHome.tsx", import.meta.url)), "utf8");
  for (const heavy of ["FirewallPolicy", "SyncCabinets", "ClientScanner", "DeviceSettings", "NetworkDiagnosis", "cabinet/Services", "cabinet/Time"]) {
    assert.ok(!home.includes(heavy), `FleetHome must not import ${heavy}: it would land in the first-paint bundle`);
  }
});

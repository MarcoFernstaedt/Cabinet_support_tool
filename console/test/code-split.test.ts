import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const app = readFileSync(fileURLToPath(new URL("../src/App.tsx", import.meta.url)), "utf8");

const lazyNames = new Set((app.match(/const (\w+) = lazy\(\(\) => import\(/g) ?? []).map(m => m.replace(/const (\w+) .*/, "$1")));
const pageStaticImports = new Set([...app.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(\.\/pages[^"]*)"/g)].flatMap(m => m[1]!.split(",").map(s => s.trim().replace(/^type\s+/, "")).filter(Boolean)));

const dispatch = app.slice(app.indexOf("function Pages("), app.indexOf("function NotFound("));
const rendered = new Set([...dispatch.matchAll(/<([A-Z]\w+)/g)].map(m => m[1]!));
const eager = new Set(["FleetHome", "NotFound", "Link"]);

test("every page in the route dispatch is a lazy chunk, except the eager landing", () => {
  assert.ok(rendered.size > 30, `the route dispatch should render many pages (found ${rendered.size})`);
  for (const name of rendered) {
    if (eager.has(name)) continue;
    assert.ok(lazyNames.has(name), `${name} is reached from the route table but is not a lazy() chunk, so it ships in the entry bundle`);
    assert.ok(!pageStaticImports.has(name), `${name} is statically imported from a page module, so it ships in the entry bundle`);
  }
  assert.ok(pageStaticImports.has("FleetHome"), "FleetHome is the landing and must be a static import");
  assert.ok(!lazyNames.has("FleetHome"), "FleetHome must not be lazy: it is the first-paint landing");
});

test("FleetHome's module does not pull the heavy client and site editors into the entry chunk", () => {
  const home = readFileSync(fileURLToPath(new URL("../src/pages/FleetHome.tsx", import.meta.url)), "utf8");
  for (const heavy of ["FirewallPolicy", "SyncCabinets", "ClientScanner", "DeviceSettings", "NetworkDiagnosis", "cabinet/Services", "cabinet/Time"]) {
    assert.ok(!home.includes(heavy), `FleetHome must not import ${heavy}: it would land in the first-paint bundle`);
  }
});

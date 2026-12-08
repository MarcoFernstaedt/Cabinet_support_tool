import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { consolePages, coverage, pageOf } from "./console-coverage.js";

const ID = "0b9f6c1e-3a2d-4c5b-8e7f-1a2b3c4d5e6f";
const app = `
  if ((m = match("/cabinets/:id", path))) return <C />;
  if ((m = match("/cabinets/:id/:section", path))) return <C />;
  if (match("/admin", path)) return <A />;
  if ((m = match("/admin/baselines/versions/:id", path))) return <V />;
  if ((m = match("/admin/baselines/:id", path))) return <B />;
  if (match("/alerts", path)) return <Al />;`;
const sections = `export const SECTIONS = [
  ["overview", "Overview"], ["events", "Event logs"], ["time", "Time"],
] as const;
export const SECTION_GROUPS = [{ title: "Windows", ids: ["events", "time"] }];`;
const { patterns, tabs } = consolePages(app, sections);
const line = (test: string, url: string) => JSON.stringify({ test, url });

test("the pages are read from the router in its order, and the cabinet's tab pattern becomes one page per tab", () => {
  assert.deepEqual(patterns, ["/cabinets/:id", "/cabinets/:id/:section", "/admin", "/admin/baselines/versions/:id", "/admin/baselines/:id", "/alerts"]);
  assert.deepEqual(tabs, ["overview", "events", "time"], "the side menu's groups repeat ids in pairs, and are not read");
  assert.deepEqual(coverage("", patterns, tabs).missing, ["/", "/admin", "/admin/baselines/versions/:id", "/admin/baselines/:id", "/alerts", "tab overview", "tab events", "tab time"]);
});

test("the real router and tabs are read, and the router's pattern for tabs is still there", () => {
  const real = consolePages(readFileSync(new URL("../../../console/src/App.tsx", import.meta.url), "utf8"), readFileSync(new URL("../../../console/src/lib/sections.ts", import.meta.url), "utf8"));
  assert.ok(real.patterns.length > 30, `only ${real.patterns.length} patterns read`);
  assert.ok(real.tabs.includes("overview") && real.tabs.includes("events"));
  assert.equal(new Set(real.tabs).size, real.tabs.length, "each tab once: the side menu's groups are not tabs");
  assert.throws(() => consolePages(app.replace("/cabinets/:id/:section", "/cabinet/:id/:tab"), sections), /no longer has/);
  assert.throws(() => consolePages(app, "export const SECTIONS = [] as const;"), /no cabinet tabs/);
});

test("an address is the page the console would show for it", () => {
  const at = (u: string) => pageOf(u, patterns, tabs);
  assert.equal(at("http://127.0.0.1:5000/"), "/");
  assert.equal(at("http://127.0.0.1:5000"), "/");
  assert.equal(at("http://127.0.0.1:5000/alerts?view=unrecognized#x"), "/alerts");
  assert.equal(at("http://127.0.0.1:5000/alerts/"), "/alerts");
  assert.equal(at(`http://h/cabinets/${ID}`), "tab overview");
  assert.equal(at(`http://h/cabinets/${ID}/events?log=Application`), "tab events");
  assert.equal(at(`http://h/admin/baselines/versions/${ID}`), "/admin/baselines/versions/:id", "the literal segment wins, as in the router");
  assert.equal(at(`http://h/admin/baselines/${ID}`), "/admin/baselines/:id");
  assert.equal(at("http://h/alerts/../admin"), "/admin", "dot segments are resolved first, as the browser does");
});

test("addresses that are not a console page count for nothing", () => {
  const at = (u: string) => pageOf(u, patterns, tabs);
  for (const u of [
    "about:blank", "data:text/html,<p>", "javascript:alert(1)", "not a url", "",
    "http://h/api/fleet/cabinets", "http://h/cabinets/not-a-uuid", `http://h/cabinets/${ID}/no-such-tab`,
    `http://h/cabinets/${ID}/events/extra`, "http://h/admin/baselines/versions/1",
    `http://h/cabinets/${ID}%2F..%2Fadmin`, "http://h/unknown", `http://h/admin/baselines/%E0%A4%A`,
  ]) assert.equal(at(u), null, u);
});

test("each page lists the test files that opened it, and hostile or broken lines are counted and skipped", () => {
  const recorded = [
    line("console-alerts-e2e.test", "http://h/alerts"),
    line("console-crawl-e2e.test", "http://h/alerts?x=1"),
    line("console-alerts-e2e.test", "http://h/alerts"),
    line("console-screens-e2e.test", `http://h/cabinets/${ID}/time`),
    "not json",
    JSON.stringify({ test: "../../etc/passwd", url: "http://h/admin" }),
    JSON.stringify({ test: "x".repeat(200), url: "http://h/admin" }),
    JSON.stringify({ test: 5, url: "http://h/admin" }),
    JSON.stringify(null),
    JSON.stringify(["http://h/admin"]),
    "",
  ].join("\n");
  const c = coverage(recorded, patterns, tabs);
  assert.deepEqual(c.pages.find(p => p.page === "/alerts")!.tests, ["console-alerts-e2e", "console-crawl-e2e"]);
  assert.deepEqual(c.pages.find(p => p.page === "tab time")!.tests, ["console-screens-e2e"]);
  assert.equal(c.unreadable, 6);
  assert.ok(c.missing.includes("/admin"), "lines that were refused open nothing");
  assert.ok(!c.missing.includes("/alerts"));
});

test("CI records the pages during the server suite and checks them right after it", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/platform-contracts.yml", import.meta.url), "utf8");
  const suite = workflow.indexOf("CONSOLE_PAGES_FILE: ${{ runner.temp }}/console-pages.jsonl");
  const npmTest = workflow.indexOf("npm test 2>&1", suite);
  const check = workflow.indexOf('node dist/test/console-coverage.js "$RUNNER_TEMP/console-pages.jsonl"');
  assert.ok(suite > 0 && npmTest > suite, "the server suite's step sets CONSOLE_PAGES_FILE");
  assert.ok(check > npmTest, "the check runs after the suite");
  assert.equal(workflow.slice(npmTest, check).match(/^ {6}- name:/gm)?.length, 1, "the check is the step right after the suite");
});

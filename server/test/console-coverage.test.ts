import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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

test("the coverage command reports usage, complete coverage, and missing pages with distinct exit codes", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "console-coverage-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("./console-coverage.js", import.meta.url));
  const outputFile = join(directory, "output.log");
  const run = (...args: string[]) => {
    const output = openSync(outputFile, "w");
    try {
      const { status, error } = spawnSync(process.execPath, [script, ...args], { stdio: ["ignore", output, output] });
      assert.ifError(error);
      return { status, output: readFileSync(outputFile, "utf8") };
    } finally {
      closeSync(output);
    }
  };

  const usage = run();
  assert.equal(usage.status, 2, usage.output);
  assert.match(usage.output, /usage:/);

  const real = consolePages(
    readFileSync(new URL("../../../console/src/App.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../../../console/src/lib/sections.ts", import.meta.url), "utf8"),
  );
  const { pages } = coverage("", real.patterns, real.tabs);
  const record = ({ page }: { page: string }) => {
    const path = page.startsWith("tab ")
      ? `/cabinets/${ID}/${page.slice(4)}`
      : page.replace(/:[^/]+/g, parameter => parameter === ":id" ? ID : "example");
    return line("console-coverage.test", `http://localhost${path}`);
  };
  const completeFile = join(directory, "complete.jsonl");
  const missingFile = join(directory, "missing.jsonl");
  writeFileSync(completeFile, pages.map(record).join("\n"));
  writeFileSync(missingFile, pages.filter(p => p.page !== "/alerts").map(record).join("\n"));

  const complete = run(completeFile);
  assert.equal(complete.status, 0, complete.output);
  assert.match(complete.output, /Every console page/);
  const missing = run(missingFile);
  assert.equal(missing.status, 1, missing.output);
  assert.match(missing.output, /1 console page is opened by no browser test: \/alerts\s*$/);
});

test("CI records the pages during the server suite and checks them right after it", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/platform-contracts.yml", import.meta.url), "utf8");
  const stepIndent = /^ +steps:[ \t]*\r?\n( +)- /m.exec(workflow)?.[1];
  assert.ok(stepIndent, "the workflow has steps");
  const steps = workflow.split(new RegExp(`^${stepIndent}- `, "m")).slice(1);
  const suiteRun = /^( +)run: \|[ \t]*\r?\n((?:\1 +[^\n]*\n)*)/m;
  const suite = steps.findIndex(step => /^ +(?:if ! )?npm test 2>&1(?:\s|$)/m.test(suiteRun.exec(step)?.[2] ?? ""));
  assert.ok(suite >= 0, "the server suite runs npm test");
  const env = /^( +)env:[ \t]*\r?\n((?:\1 +[^\n]*\n)*)/m.exec(steps[suite]!);
  assert.ok(env && env[1] === suiteRun.exec(steps[suite]!)?.[1], "the server suite's step has an env block");
  const envIndent = /^( +)[^#\s]/m.exec(env[2]!)?.[1];
  assert.ok(envIndent && env[2]!.split("\n").some(line =>
    line.trimEnd() === envIndent + "CONSOLE_PAGES_FILE: ${{ runner.temp }}/console-pages.jsonl"
  ), "the server suite's step sets CONSOLE_PAGES_FILE");
  assert.match(steps[suite + 1] ?? "", /^ +run: node dist\/test\/console-coverage\.js "\$RUNNER_TEMP\/console-pages\.jsonl"[ \t]*\r?$/m,
    "the check runs in the step right after the suite");
});

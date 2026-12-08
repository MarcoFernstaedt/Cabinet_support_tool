// Which console pages the browser tests open. The pages are read from the console's own router (console/src/App.tsx) and its cabinet
// tabs (console/src/lib/sections.ts); the addresses opened come from the file launchChromium writes when CONSOLE_PAGES_FILE is set.
// Run after the suite: node dist/test/console-coverage.js <pages file>. It prints each page with the test files that opened it and
// fails, naming them, when a page was opened by none, so a new page cannot ship without a browser test that reaches it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORD = /^[a-z0-9-]{1,40}$/i;
const CABINET_TAB = "/cabinets/:id/:section";

/** The console's pages in the order its router tries them. The cabinet's tab pattern becomes one page per tab. */
export function consolePages(appSource: string, sectionsSource: string): { patterns: string[]; tabs: string[] } {
  const patterns = [...appSource.matchAll(/match\("(\/[^"]*)", path\)/g)].map(m => m[1]!);
  const list = /export const SECTIONS = \[([\s\S]*?)\] as const;/.exec(sectionsSource)?.[1] ?? "";
  const tabs = [...list.matchAll(/\["([a-z-]+)", "[^"]+"\]/g)].map(m => m[1]!);
  if (!patterns.includes(CABINET_TAB)) throw new Error(`the console's router no longer has ${CABINET_TAB}; update console-coverage.ts`);
  if (tabs.length === 0) throw new Error("no cabinet tabs found in console/src/lib/sections.ts; update console-coverage.ts");
  return { patterns, tabs };
}

/** The same rule as the console's router: every ":id" a UUID, any other parameter a plain word, the rest literal. */
function matches(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const actual = path.split("/").filter(Boolean);
  if (p.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const seg = p[i]!;
    if (seg.startsWith(":")) {
      let value: string;
      try { value = decodeURIComponent(actual[i]!); } catch { return null; }
      if (!(seg === ":id" ? UUID : WORD).test(value)) return null;
      params[seg.slice(1)] = value;
    } else if (seg !== actual[i]) return null;
  }
  return params;
}

/** The page an address shows ("/", a router pattern, or "tab <name>"), or null for anything that is not a console page. */
export function pageOf(url: string, patterns: readonly string[], tabs: readonly string[]): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const path = u.pathname.replace(/\/+$/, "");
  if (path === "") return "/";
  if (path.startsWith("/api/")) return null;
  for (const pattern of patterns) {
    const m = matches(pattern, path);
    if (!m) continue;
    if (pattern === "/cabinets/:id") return "tab overview";
    if (pattern === CABINET_TAB) return tabs.includes(m.section!) ? `tab ${m.section}` : null;
    return pattern;
  }
  return null;
}

export interface Coverage { pages: { page: string; tests: string[] }[]; missing: string[]; unreadable: number }

/** Each page and the test files that opened it. Lines that are not the recorder's JSON are counted, never trusted. */
export function coverage(recorded: string, patterns: readonly string[], tabs: readonly string[]): Coverage {
  const all = ["/", ...patterns.filter(p => p !== CABINET_TAB && p !== "/cabinets/:id"), ...tabs.map(t => `tab ${t}`)];
  const by = new Map<string, Set<string>>(all.map(p => [p, new Set()]));
  let unreadable = 0;
  for (const line of recorded.split("\n")) {
    if (line.trim() === "") continue;
    let entry: unknown;
    try { entry = JSON.parse(line); } catch { unreadable++; continue; }
    const { test, url } = (entry ?? {}) as { test?: unknown; url?: unknown };
    if (typeof test !== "string" || typeof url !== "string" || !/^[\w.-]{1,120}$/.test(test)) { unreadable++; continue; }
    const page = pageOf(url, patterns, tabs);
    if (page) by.get(page)?.add(test.replace(/\.test$/, ""));
  }
  const pages = all.map(page => ({ page, tests: [...by.get(page)!].sort() }));
  return { pages, missing: pages.filter(p => p.tests.length === 0).map(p => p.page), unreadable };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2];
  if (!file) { console.error("usage: node dist/test/console-coverage.js <file written with CONSOLE_PAGES_FILE>"); process.exit(2); }
  const source = (path: string) => readFileSync(new URL(`../../../console/src/${path}`, import.meta.url), "utf8");
  const { patterns, tabs } = consolePages(source("App.tsx"), source("lib/sections.ts"));
  const c = coverage(readFileSync(file, "utf8"), patterns, tabs);
  for (const p of c.pages) console.log(`${p.page.padEnd(32)} ${p.tests.length ? p.tests.join(", ") : "NONE"}`);
  if (c.unreadable) console.log(`${c.unreadable} unreadable lines skipped`);
  if (c.missing.length) {
    console.error(`\n${c.missing.length} console page${c.missing.length === 1 ? " is" : "s are"} opened by no browser test: ${c.missing.join(", ")}`);
    process.exit(1);
  }
  console.log(`\nEvery console page (${c.pages.length}) is opened by at least one browser test.`);
}

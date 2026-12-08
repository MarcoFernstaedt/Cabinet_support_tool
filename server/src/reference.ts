// The reference in docs/reference is written from the code by this file: the agent's operation catalog, the contracts, the
// server's environment and the console API's routes with the role each needs. `npm run reference` rewrites it; with --check it
// writes nothing and stops with a list of the files that differ, which CI runs on every change.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { ENVIRONMENT } from "./environment.js";
import { ABILITIES, ABILITY_NAMES } from "./services/grants.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const OUT = join(ROOT, "docs", "reference");
const HEADER = (what: string, from: string): string =>
  `# ${what}\n\n\`server/src/reference.ts\` writes this file from ${from}. Do not edit it by hand: run \`npm run reference\` in \`server\`. CI fails when this file and the code disagree.\n`;

const ROLE_NAMES: Readonly<Record<string, string>> = { tier1: "Tier 1", tier2: "Tier 2", admin: "Admin" };
const cell = (text: string): string => text.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
const table = (head: readonly string[], rows: readonly (readonly string[])[]): string =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map(r => `| ${r.map(cell).join(" | ")} |`)].join("\n");

interface Schema { title?: string; description?: string }
const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

// ---- the operation catalog ---------------------------------------------------------------------------------------------------

interface Operation { name: string; kind: string; minimumRole: string; confirm: string; expirySeconds: number; rateClass: string; safetyNet?: boolean }

export function operationsReference(root = ROOT): string {
  const dir = join(root, "contracts", "schemas", "operations");
  const { operations } = readJson<{ operations: Operation[] }>(join(dir, "catalog.json"));
  const confirm: Record<string, string> = { none: "none", click: "a click", code: "an authenticator code" };
  const rows = operations.map(o => {
    const schema = readJson<Schema>(join(dir, `${o.name}.schema.json`));
    return [`\`${o.name}\``, o.kind, ROLE_NAMES[o.minimumRole] ?? o.minimumRole, confirm[o.confirm] ?? o.confirm, String(o.expirySeconds), o.rateClass,
      o.safetyNet ? "yes" : "", schema.description ?? ""];
  });
  const reads = operations.filter(o => o.kind === "read").length;
  return `${HEADER("Agent operations", "`contracts/schemas/operations/catalog.json` and each operation's schema")}
The agent compiles this catalog in and runs nothing else; the server cannot add to it (docs/spec/02-security-model.md control 8).
${operations.length} operations: ${reads} reads and ${operations.length - reads} writes. *Confirmation* is what a person gives before a
write is sent, *expires* is how long a command stays valid after it is issued, and *safety net* marks a network or firewall change
the cabinet reverts by itself if it loses contact with the server for 2 minutes afterwards (docs/spec/04-agent-spec.md "Safety net
for network and firewall changes").

${table(["Operation", "Kind", "Minimum role", "Confirmation", "Expires (s)", "Rate class", "Safety net", "What it does"], rows)}
`;
}

// ---- the contracts -----------------------------------------------------------------------------------------------------------

const FOLDERS: Readonly<Record<string, string>> = {
  envelopes: "Messages between an agent and the agent API",
  agent: "The agent's own files and its broker pipe",
  operations: "Each operation's parameters and result",
  console: "Requests the console API accepts",
  diagnostics: "The diagnostic engine's modules",
  usb: "USB device watch",
};

export function contractsReference(root = ROOT): string {
  const base = join(root, "contracts", "schemas");
  const sections = Object.entries(FOLDERS).map(([folder, title]) => {
    const files = readdirSync(join(base, folder)).filter(f => f.endsWith(".schema.json")).sort();
    const rows = files.map(f => {
      const s = readJson<Schema>(join(base, folder, f));
      return [`[${f.replace(/\.schema\.json$/, "")}](../../contracts/schemas/${folder}/${f})`, s.description ?? s.title ?? ""];
    });
    return `## ${title}\n\n\`contracts/schemas/${folder}\`, ${files.length} schemas.\n\n${table(["Schema", "What it holds"], rows)}`;
  });
  const unknown = readdirSync(base, { withFileTypes: true }).filter(d => d.isDirectory() && !(d.name in FOLDERS)).map(d => d.name);
  if (unknown.length) throw new Error(`contracts/schemas has folders the reference does not describe: ${unknown.join(", ")}. Add them to FOLDERS.`);
  const common = readJson<Schema>(join(base, "common.schema.json"));
  return `${HEADER("Contracts", "the JSON Schemas in `contracts/schemas`")}
Every input is checked against its schema before any other code touches it. \`common.schema.json\` holds the shared definitions:
${common.description ?? ""}

${sections.join("\n\n")}
`;
}

// ---- the server's environment ------------------------------------------------------------------------------------------------

export function environmentReference(): string {
  const rows = ENVIRONMENT.map(v => {
    const takes = v.min !== undefined && v.max !== undefined ? `${v.min} to ${v.max}` : v.values ?? "";
    const notes = [v.required ? "required" : "", v.secret ? "secret" : "", v.testsOnly ? "tests only, refused in production" : ""].filter(Boolean).join(", ");
    return [`\`${v.name}\``, v.readBy, v.default === undefined ? "" : `\`${v.default}\``, takes, notes, v.what];
  });
  return `${HEADER("Server configuration", "`server/src/environment.ts`, the table `config.ts` takes its limits from")}
The server and its command line are configured only by environment variables. A value outside its range stops the process at start
with a message naming the variable. A secret lives in the environment or a secret store, never in a file in the repository.

${table(["Variable", "Read by", "Default", "Takes", "Notes", "What it sets"], rows)}
`;
}

/** Every environment variable the server's code reads, by name. */
export function environmentNamesRead(root = ROOT): Map<string, string> {
  const found = new Map<string, string>();
  const pattern = /env\.([A-Z][A-Z0-9_]+)|env\["([A-Z][A-Z0-9_]+)"\]|\b(?:required|whole|databaseUrl)\((?:[a-z.]+, *)?"([A-Z][A-Z0-9_]+)"\)|env = \{ ([A-Z][A-Z0-9_]+): /g;
  for (const file of sourceFiles(join(root, "server", "src"))) {
    for (const m of readFileSync(file, "utf8").matchAll(pattern)) {
      const name = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (name && !found.has(name)) found.set(name, relative(root, file));
    }
  }
  return found;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : d.name.endsWith(".ts") ? [join(dir, d.name)] : []);
}

// ---- the console API's routes ------------------------------------------------------------------------------------------------

export interface Route { method: string; path: string; access: string; file: string }

/** Routes that answer without a signed-in person, each with what protects it instead. Any other route must check a role. */
export const OPEN_ROUTES: Readonly<Record<string, string>> = {
  "POST /api/auth/login": "anyone: this is the sign-in, limited per account and per address",
  "GET /api/health": "anyone: says only whether the server is up",
  "ALL /api/*": "anyone: any other API path answers not found",
  "GET /*": "anyone: the console's own files, registered only when the console is built",
  "GET /api/install/package": "a site installer's token, which expires and is used up",
};

/**
 * The routes in one file of the console API and the check each makes first: a role (`o.guards.role(request, "tier2")`, or a
 * helper in the same file that makes one, which may also require an ability), or only a live session. A route with neither is
 * left with access "" for the caller to refuse.
 */
export function routesIn(source: string, file: string): Route[] {
  const marks = [...source.matchAll(/\n {2}(?:const (\w+) = (?:async )?\(|app\.(?:get|post|put|delete|patch)\(|app\.)/g)];
  const chunk = (i: number): string => source.slice(marks[i]!.index, i + 1 < marks.length ? marks[i + 1]!.index : source.length);
  const helpers = new Map<string, string>();
  const firstCheck = (text: string): string => {
    for (const c of text.matchAll(/guards\.role\(\w+, "(\w+)"\)|guards\.session\(|\b(\w+)\(request\)/g)) {
      if (c[1]) return c[1];
      if (c[2] && helpers.has(c[2])) return helpers.get(c[2])!;
      if (c[0].startsWith("guards.session")) return "signed in";
    }
    return "";
  };
  for (let changed = true; changed;) {
    changed = false;
    marks.forEach((m, i) => {
      if (!m[1] || helpers.has(m[1])) return;
      let access = firstCheck(chunk(i));
      if (!access) return;
      const ability = chunk(i).match(/\.includes\("(\w+)"\)/)?.[1];
      if (ability && (ABILITIES as readonly string[]).includes(ability)) access = `${access} holding ${ability}`;
      helpers.set(m[1], access);
      changed = true;
    });
  }
  const loops = literalLoops(source);
  const starts = [...source.matchAll(/\bapp\.(get|post|put|delete|patch|all)\(\s*(?:"([^"]+)"|`([^`]+)`)/g)];
  return starts.flatMap((m, i) => {
    const body = source.slice(m.index, i + 1 < starts.length ? starts[i + 1]!.index : source.length);
    const access = firstCheck(body);
    const template = m[2] ?? m[3]!;
    // Inside a loop over a literal list, one registration is one route per entry: each is named, not folded into a braced segment.
    const loop = loops.filter(l => m.index > l.from && m.index < l.to).pop();
    const bindings = loop && loop.names.some(n => template.includes(`\${${n}}`)) ? loop.entries : [{}];
    return bindings.map(b => ({ method: m[1]!.toUpperCase(), path: template.replace(/\$\{(\w+)\}/g, (_, n: string) => b[n] ?? `{${n}}`), access, file }));
  });
}

interface LiteralLoop { from: number; to: number; names: string[]; entries: Record<string, string>[] }

/**
 * The loops over a literal list in a route file (`for (const how of ["a", "b"] as const)`, over tuples,
 * `for (const [path, run] of [["propose", f], ["withdraw", g]] as const)`, or over a list declared by name in the same file as a
 * literal), each with the text it covers: the lines indented
 * deeper than the loop. Each entry binds the loop's names to the string literals at their places; other values bind nothing.
 */
export function literalLoops(source: string): LiteralLoop[] {
  const out: LiteralLoop[] = [];
  for (const m of source.matchAll(/^( *)for \(const (\w+|\[[\w, ]+\]) of (?:\[(.*)\] as const|(\w+))\)/gm)) {
    const indent = m[1]!.length;
    const names = m[2]!.replace(/[[\]\s]/g, "").split(",");
    // A list named in the loop is read from its declaration in the same file, when that is a literal list.
    const list = m[3] ?? new RegExp(`const ${m[4]}(?::[^=]+)? = \\[([\\s\\S]*?)\\];`).exec(source)?.[1];
    if (list === undefined) continue;
    const items = m[2]!.startsWith("[") ? [...list.matchAll(/\[([^\]]*)\]/g)].map(t => t[1]!.split(",")) : list.split(",").map(x => [x]);
    const entries = items.map(parts => Object.fromEntries(names.flatMap((n, k) => {
      const literal = /^\s*"([\w/:-]+)"\s*$/.exec(parts[k] ?? "");
      return literal ? [[n, literal[1]!]] : [];
    })));
    const lineEnd = source.indexOf("\n", m.index);
    let to = lineEnd < 0 ? source.length : lineEnd;
    for (const line of source.slice(to + 1).split("\n")) {
      const depth = line.length - line.trimStart().length;
      if (line.trim() !== "" && (depth < indent || (depth === indent && !line.trimStart().startsWith("}")))) break;
      to += line.length + 1;
      if (depth === indent) break;
    }
    out.push({ from: m.index, to, names, entries });
  }
  return out;
}

export function consoleRoutes(root = ROOT): Route[] {
  const dir = join(root, "server", "src", "console-api");
  const routes = readdirSync(dir).filter(f => f.endsWith(".ts")).sort().flatMap(f => routesIn(readFileSync(join(dir, f), "utf8"), f));
  for (const r of routes) {
    const open = OPEN_ROUTES[`${r.method} ${r.path}`];
    if (open && r.access === "") r.access = open;
  }
  const unguarded = routes.filter(r => r.access === "");
  if (unguarded.length)
    throw new Error(`Console routes with no role check: ${unguarded.map(r => `${r.method} ${r.path} (${r.file})`).join(", ")}. ` +
      "Check a role first, or add the route to OPEN_ROUTES with what protects it.");
  return routes;
}

const accessText = (access: string): string => {
  const [role, , ability] = access.split(" ");
  if (access === "signed in") return "Anyone signed in";
  if (!role || !ROLE_NAMES[role]) return access;
  return ability ? `${ROLE_NAMES[role]}, holding \`${ability}\`` : ROLE_NAMES[role]!;
};

export function permissionsReference(root = ROOT): string {
  const routes = consoleRoutes(root);
  const sorted = [...routes].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  const byAccess = new Map<string, number>();
  const order = (a: string): number => { const i = ["tier1", "tier2", "admin", "signed"].indexOf(a.split(" ")[0]!); return i < 0 ? 9 : i; };
  for (const r of [...routes].sort((a, b) => order(a.access) - order(b.access) || a.access.localeCompare(b.access)))
    byAccess.set(accessText(r.access), (byAccess.get(accessText(r.access)) ?? 0) + 1);
  const abilities = ABILITIES.map(a => [`\`${a}\``, ABILITY_NAMES[a]]);
  return `${HEADER("Console permissions", "the route files in `server/src/console-api`")}
Every check is made on the server; the console hides what a role cannot use, but that is never the protection. Roles rank Tier 1,
Tier 2, Admin, and a route open to a role is open to every role above it. A route open without signing in says what protects it
instead.

${table(["Who may call it", "Routes"], [...byAccess].map(([who, n]) => [who, String(n)]))}

## Abilities

What an Admin can grant a person of any role, for every client or for named ones. An Admin holds every ability. Where the route
does not name one, the service behind a rollout, an action run, a package send or an approval checks it, for the clients the work
reaches.

${table(["Ability", "Shown as"], abilities)}

## Routes

${table(["Method", "Path", "Who may call it", "File"], sorted.map(r => [r.method, `\`${r.path}\``, accessText(r.access), r.file]))}
`;
}

// ---- writing and checking ----------------------------------------------------------------------------------------------------

export function references(root = ROOT): Record<string, string> {
  return {
    "operations.md": operationsReference(root),
    "contracts.md": contractsReference(root),
    "server-configuration.md": environmentReference(),
    "console-permissions.md": permissionsReference(root),
  };
}

function main(): void {
  const check = process.argv.includes("--check");
  const stale: string[] = [];
  for (const [name, text] of Object.entries(references())) {
    const path = join(OUT, name);
    let current = "";
    try { current = readFileSync(path, "utf8"); } catch { /* not written yet */ }
    if (current === text) continue;
    if (check) stale.push(`docs/reference/${name}`);
    else { mkdirSync(OUT, { recursive: true }); writeFileSync(path, text); console.log(`wrote docs/reference/${name}`); }
  }
  if (stale.length) {
    console.error(`The reference differs from the code: ${stale.join(", ")}. Run \`npm run reference\` in server and commit the result.`);
    process.exit(1);
  }
  if (check) console.log("The reference matches the code.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();

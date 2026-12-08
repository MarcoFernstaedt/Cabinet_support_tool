#!/usr/bin/env node
// Checks every link between the repository's own files: relative links in Markdown, inline and reference-style (with their
// #heading); the docs/ paths that code, scripts, configuration and Markdown text name, with the name quoted after the path (a heading,
// or a term in the text); and that the decision log's index lists every entry. Applied migrations are skipped: their text is checksummed
// and never edited. So is the decision log's own text, which records what was true when each entry was written; its links are checked.
// Usage: node scripts/check-links.mjs   (exit code 1 and one line per broken link when any is broken)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "bin", "obj", "TestResults", "artifacts", "coverage"]);
const CODE = [".ts", ".tsx", ".mjs", ".js", ".cs", ".ps1", ".psm1", ".sql", ".sh", ".yml", ".yaml", ".json", ".css", ".html", ".csproj", ".props"];

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) yield* files(join(dir, entry.name)); }
    else yield join(dir, entry.name);
  }
}

const rel = p => relative(root, p).split(sep).join("/");
const applied = new Set(Object.keys(JSON.parse(readFileSync(join(root, "server/migrations/checksums.json"), "utf8"))).map(n => `server/migrations/${n}.sql`));

/** GitHub's heading anchor: lower case, punctuation other than "-" and "_" dropped, each space a "-"; repeats get -1, -2 ... */
function anchors(markdown) {
  const seen = new Map(), out = new Set();
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (line.trimStart().startsWith("```")) { fenced = !fenced; continue; }
    if (fenced) continue;
    const m = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const text = m[1].replace(/`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "");
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/ /g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.add(n === 0 ? base : `${base}-${n}`);
  }
  return out;
}

const anchorCache = new Map();
const anchorsOf = path => { if (!anchorCache.has(path)) anchorCache.set(path, anchors(readFileSync(path, "utf8"))); return anchorCache.get(path); };
const textCache = new Map();
const textOf = path => { if (!textCache.has(path)) textCache.set(path, readFileSync(path, "utf8").replace(/`/g, "").toLowerCase()); return textCache.get(path); };

const broken = [];
const LOG = "docs/platform/decision-log.md";
/** A docs/ path named in plain text, with the heading or term quoted after it, checked from the repository root. */
function checkNamedPaths(file, line, text) {
  for (const m of text.matchAll(/(?<![\w/.-])((?:\.\.\/)*docs\/[\w./-]+?\.md)(?:#([\w-]+))?(?:,? \\?"([^"\\]{3,120})\\?")?/g)) {
    const target = m[1].replace(/^(\.\.\/)+/, "");
    check(file, line, target + (m[2] ? `#${m[2]}` : ""), root);
    const section = m[3]?.replace(/`/g, "").toLowerCase();
    if (section && existsSync(join(root, target)) && !textOf(join(root, target)).includes(section))
      broken.push(`${rel(file)}:${line}: ${target} "${m[3]}" (no such section)`);
  }
}
/** `base` is the folder the target is relative to: the Markdown file's own, or the repository root for a docs/ path named in code. */
function check(from, line, target, base = dirname(from)) {
  const [pathPart, hash] = target.split("#", 2);
  const path = pathPart === "" ? from : resolve(base, decodeURIComponent(pathPart));
  if (!existsSync(path)) { broken.push(`${rel(from)}:${line}: ${target} (no such file)`); return; }
  if (hash && path.endsWith(".md") && statSync(path).isFile() && !anchorsOf(path).has(hash.toLowerCase()))
    broken.push(`${rel(from)}:${line}: ${target} (no heading "${hash}")`);
}

for (const file of files(root)) {
  const name = rel(file);
  if (applied.has(name)) continue;
  if (name.endsWith(".md")) {
    let fenced = false;
    readFileSync(file, "utf8").split("\n").forEach((text, i) => {
      if (text.trimStart().startsWith("```")) { fenced = !fenced; return; }
      if (fenced) return;
      const plain = text.replace(/`[^`]*`/g, "");
      // Inline links, and reference definitions ("[x]: target").
      const targets = [...plain.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map(m => m[1]);
      const definition = /^ {0,3}\[[^\]]+\]:\s*<?([^>\s]+)>?/.exec(plain);
      if (definition) targets.push(definition[1]);
      for (const target of targets) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // https:, mailto: and the like
        check(file, i + 1, target);
      }
      // A docs/ path written as text rather than linked (links themselves were checked above).
      if (name !== LOG) checkNamedPaths(file, i + 1, text.replace(/\]\([^)]*\)/g, "]"));
    });
  } else if (CODE.some(ext => name.endsWith(ext))) {
    readFileSync(file, "utf8").split("\n").forEach((text, i) => checkNamedPaths(file, i + 1, text));
  }
}

const log = join(root, LOG);
if (existsSync(log)) {
  const text = readFileSync(log, "utf8");
  const listed = new Set([...text.matchAll(/\]\(#(d\d+)[\w-]*\)/g)].map(m => m[1]));
  for (const m of text.matchAll(/^## (D\d+)\./gm))
    if (!listed.has(m[1].toLowerCase())) broken.push(`docs/platform/decision-log.md: ${m[1]} is not in the index`);
}

if (broken.length > 0) {
  console.error(`${broken.length} broken link${broken.length === 1 ? "" : "s"}:`);
  for (const b of broken) console.error(`  ${b}`);
  process.exit(1);
}
console.log("Every link between the repository's files resolves.");

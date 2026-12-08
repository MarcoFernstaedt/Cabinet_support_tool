import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../src/config.js";
import { ENVIRONMENT } from "../src/environment.js";
import { consoleRoutes, contractsReference, environmentNamesRead, references, routesIn } from "../src/reference.js";

const root = join(import.meta.dirname, "..", "..", "..");

test("the reference in docs/reference is what the code writes", () => {
  for (const [name, text] of Object.entries(references()))
    assert.equal(readFileSync(join(root, "docs", "reference", name), "utf8"), text, `docs/reference/${name}: run npm run reference`);
});

test("every environment variable the server reads is in the table, and nothing in the table is unread", () => {
  const read = environmentNamesRead();
  const listed = new Set(ENVIRONMENT.map(v => v.name));
  assert.deepEqual([...read.keys()].filter(n => !listed.has(n)).map(n => `${n} (${read.get(n)})`), []);
  assert.deepEqual([...listed].filter(n => !read.has(n)), []);
  assert.equal(listed.size, ENVIRONMENT.length, "a variable is listed twice");
});

const base = { DATABASE_URL: "sqlserver://app:pw@db:1433/cabinet", CONSOLE_ORIGIN: "https://console.example", CONSOLE_SECRET_KEY: "k" };

test("each whole-number range in the table is the one the server enforces at start", () => {
  const ranged = ENVIRONMENT.filter(v => v.min !== undefined && v.max !== undefined);
  assert.ok(ranged.length >= 12);
  for (const v of ranged) {
    for (const ok of [v.min!, v.max!]) assert.doesNotThrow(() => loadConfig({ ...base, [v.name]: String(ok) }), `${v.name}=${ok}`);
    for (const bad of [v.min! - 1, v.max! + 1, `${v.min}.5`, `${v.max! - 1}.5`, "", "ten"])
      if (bad !== "" || v.default !== undefined) assert.throws(() => loadConfig({ ...base, [v.name]: String(bad) }), new RegExp(v.name), `${v.name}=${bad}`);
  }
});

test("an unset whole number takes the table's default", () => {
  const c = loadConfig(base);
  const d = (name: string): number => Number(ENVIRONMENT.find(v => v.name === name)!.default);
  assert.equal(c.agentApi.workers, d("AGENT_API_WORKERS"));
  assert.equal(c.agentApi.port, d("AGENT_API_PORT"));
  assert.deepEqual(c.agentApi.admission, { newConnectionsPerSecond: d("AGENT_NEW_CONNECTIONS_PER_SECOND"),
    requestsPerSecond: d("AGENT_REQUESTS_PER_SECOND"), maxConnectionsPerSource: d("AGENT_MAX_CONNECTIONS_PER_SOURCE"), downloadSlots: d("AGENT_DOWNLOAD_SLOTS") });
  assert.deepEqual(c.database, { agentPoolMax: d("AGENT_DB_POOL_MAX"), consolePoolMax: d("CONSOLE_DB_POOL_MAX"), jobsPoolMax: d("JOBS_DB_POOL_MAX") });
  assert.equal(c.console?.port, d("CONSOLE_PORT"));
  assert.equal(c.packages.maxBytes, d("PACKAGE_MAX_MB") * 1024 * 1024);
});

test("a route's access is the first check it makes, through a helper in the same file or directly", () => {
  const source = `
export async function r(app, o) {
  const asAdmin = (request: X) => o.guards.role(request, "admin");
  const runner = async (request: X) => {
    const u = await o.guards.role(request, "tier1");
    if (!(await abilitiesOf(o.pool, u)).includes("runRollouts")) throw new Refused();
    return u;
  };
  const scope = async (request: X) => { const u = await runner(request); return u; };
  app.get("/a", async request => { await asAdmin(request); });
  app.get("/b", async request => list(await scope(request)));
  for (const how of ["x", "y"])
    app.post(\`/c/:id/\${how}\`, async request => { await o.guards.role(request, "tier2"); });
  app.get("/d", async request => { const v = parse(request); await other(request); return v; });
  app.put("/e", async request => { await o.guards.session(request); await o.guards.role(request, "admin"); });
  app.all("/f", async () => ({}));
}`;
  assert.deepEqual(routesIn(source, "f.ts").map(r => [r.method, r.path, r.access]), [
    ["GET", "/a", "admin"],
    ["GET", "/b", "tier1 holding runRollouts"],
    ["POST", "/c/:id/{how}", "tier2"],
    ["GET", "/d", ""],
    ["PUT", "/e", "signed in"],
    ["ALL", "/f", ""],
  ]);
});

test("a route registered in a loop over a literal list gets one row per entry, named by the entry", () => {
  const source = `
export async function r(app, o) {
  for (const [path, role] of [["propose", "tier2"], ["approve", "admin"]] as const) {
    app.post(\`/v/:id/\${path}\`, async request => { await o.guards.role(request, role === "admin" ? "admin" : "tier2"); });
  }
  const levels: [Level, string][] = [["fleet", "/api/x"], ["site", "/api/sites/:id/x"]];
  for (const [level, path] of levels) {
    app.get(\`\${path}/to-sign\`, async request => { await o.guards.role(request, "admin"); });
  }
  for (const how of ["a", other, "b\\"] as const)
    app.put(\`/w/\${how}\`, async request => { await o.guards.role(request, "tier1"); });
  for (const name of undeclared)
    app.put(\`/u/\${name}\`, async request => { await o.guards.role(request, "tier1"); });
  app.get(\`/after/\${path}\`, async request => { await o.guards.role(request, "tier1"); });
}`;
  assert.deepEqual(routesIn(source, "f.ts").map(r => [r.method, r.path]), [
    ["POST", "/v/:id/propose"], ["POST", "/v/:id/approve"],
    ["GET", "/api/x/to-sign"], ["GET", "/api/sites/:id/x/to-sign"],
    ["PUT", "/w/a"], ["PUT", "/w/{how}"], ["PUT", "/w/{how}"],
    ["PUT", "/u/{name}"],
    ["GET", "/after/{path}"],
  ]);
});

test("a guard in the next route does not count for the one before it", () => {
  const source = `  app.get("/open", async () => 1);\n  app.get("/closed", async request => { await o.guards.role(request, "admin"); });`;
  assert.deepEqual(routesIn(source, "f.ts").map(r => r.access), ["", "admin"]);
});

test("a console route that checks no role stops the reference, naming the route", () => {
  const fake = mkdtempSync(join(tmpdir(), "reference-"));
  cpSync(join(root, "server", "src", "console-api"), join(fake, "server", "src", "console-api"), { recursive: true });
  writeFileSync(join(fake, "server", "src", "console-api", "zz-new-routes.ts"),
    `export async function z(app) {\n  app.post("/api/cabinets/:id/wipe", async request => wipe(request));\n}\n`);
  assert.throws(() => consoleRoutes(fake), /POST \/api\/cabinets\/:id\/wipe \(zz-new-routes\.ts\)/);
  assert.ok(consoleRoutes(root).length > 200);
});

test("a schema folder the reference does not describe stops it", () => {
  const fake = mkdtempSync(join(tmpdir(), "reference-"));
  cpSync(join(root, "contracts", "schemas"), join(fake, "contracts", "schemas"), { recursive: true });
  mkdirSync(join(fake, "contracts", "schemas", "telemetry"));
  assert.throws(() => contractsReference(fake), /telemetry/);
});

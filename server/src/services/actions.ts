import { randomUUID } from "node:crypto";
import { readSchemas } from "@mashura/cabinet-contracts/load";
import type { ActionPropose } from "@mashura/cabinet-contracts/types";
import { consumeStepUpToken } from "../auth/stepup.js";
import { catalog, isOperationName, operations, type OperationName } from "../contracts.js";
import { audit, isUniqueViolation, lock, safeJson, transaction, type Pool, type Queryable } from "../db/db.js";
import { needsCode } from "./commands.js";
import { Refused } from "./errors.js";

export type ActionRisk = "read" | "change" | "high";
export type ActionParameter = NonNullable<ActionPropose["parameters"]>[number];
export type ActionStep = ActionPropose["steps"][number];
type Value = ActionStep["params"][string];
type Scalar = string | number | boolean | string[];

const ACTION_WRITES: readonly OperationName[] = [
  "service.control", "service.setStartType", "network.setDns", "network.renewLease", "network.flushDns", "firewall.setProfile", "firewall.applyPolicy",
  "time.setZone", "time.sync", "power.set", "package.install", "system.restart",
];
export const ACTION_OPERATIONS: readonly OperationName[] = [...[...catalog.values()].filter(e => e.kind === "read").map(e => e.name), ...ACTION_WRITES];

export type FieldType = "choice" | "boolean" | "integer" | "text" | "textList" | "service" | "adapter" | "package";
export interface ActionField { name: string; type: FieldType; required: boolean; choices?: (string | number | boolean)[]; minimum?: number; maximum?: number }
export interface ActionOperation { operation: OperationName; kind: "read" | "write"; risk: ActionRisk; fields: ActionField[] }

const MAX_PENDING_PER_SERIES = 3;
const MAX_PENDING_PER_ADMIN = 10;
const SAMPLE: Record<"service" | "adapter" | "package", Scalar> = { service: "Spooler", adapter: 1, package: "00000000-0000-4000-8000-000000000000" };

type Schema = Record<string, unknown>;
const schemas = new Map(readSchemas().map(s => [s.file, s.schema]));
const common = (schemas.get("common.schema.json")!.$defs ?? {}) as Record<string, Schema>;
const KIND_OF_DEF: Record<string, FieldType> = { serviceName: "service", interfaceIndex: "adapter" };

function resolve(s: Schema): { def: string | null; schema: Schema } {
  const target = typeof s.$ref === "string" ? s.$ref.split("#/$defs/")[1] : undefined;
  if (!target || !common[target]) return { def: null, schema: s };
  const inner = resolve(common[target]);
  return { def: inner.def ?? target, schema: { ...inner.schema, ...Object.fromEntries(Object.entries(s).filter(([k]) => k !== "$ref")) } };
}

function fieldOf(operation: OperationName, name: string, raw: Schema, required: boolean): ActionField {
  if (operation === "package.install" && name === "packageId") return { name, type: "package", required: true };
  const { def, schema } = resolve(raw);
  if (def && KIND_OF_DEF[def]) return { name, type: KIND_OF_DEF[def], required };
  if (Array.isArray(schema.enum)) return { name, type: "choice", required, choices: schema.enum as (string | number)[] };
  if ("const" in schema) return { name, type: "choice", required, choices: [schema.const as string | number | boolean] };
  if (schema.type === "boolean") return { name, type: "boolean", required };
  if (schema.type === "integer") return { name, type: "integer", required, ...(typeof schema.minimum === "number" ? { minimum: schema.minimum } : {}), ...(typeof schema.maximum === "number" ? { maximum: schema.maximum } : {}) };
  if (schema.type === "array") return { name, type: "textList", required };
  return { name, type: "text", required };
}

function paramsSchema(operation: OperationName): Schema {
  const file = schemas.get(`operations/${operation}.schema.json`)!;
  return resolve(((file.$defs ?? {}) as Record<string, Schema>).params ?? {}).schema;
}

const baseRisk = (operation: OperationName): ActionRisk => catalog.get(operation)!.kind === "read" ? "read" : needsCode(operation) ? "high" : "change";
const RANK: Record<ActionRisk, number> = { read: 0, change: 1, high: 2 };

export const ACTION_CATALOG: readonly ActionOperation[] = ACTION_OPERATIONS.map(operation => {
  const p = paramsSchema(operation);
  const required = new Set((p.required as string[] | undefined) ?? []);
  const properties = (p.properties ?? {}) as Record<string, Schema>;
  const names = operation === "package.install" ? ["packageId"] : operation === "firewall.applyPolicy" ? [] : Object.keys(properties);
  return { operation, kind: catalog.get(operation)!.kind, risk: baseRisk(operation), fields: names.map(n => fieldOf(operation, n, properties[n]!, required.has(n))) };
});
const OPERATION = new Map(ACTION_CATALOG.map(o => [o.operation, o]));

const isBinding = (v: Value): v is { fromParameter: string } => typeof v === "object" && v !== null && !Array.isArray(v);

function samples(p: ActionParameter): Scalar[] {
  if (p.kind === "choice") return p.choices.map(c => c.value);
  if (p.kind === "number") return [p.minimum, p.maximum];
  return [SAMPLE[p.kind]];
}

function bound(step: ActionStep, values: ReadonlyMap<string, Scalar>): Record<string, unknown> {
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(step.params).map(([k, v]) => [k, isBinding(v) ? values.get(v.fromParameter) : v]));
  return step.operation === "package.install" ? { ...out, packageType: "driver", sha256: "0".repeat(64) } : out;
}

/** Every step checked against its operation with each parameter's possible values; returns the derived risk. Throws a Refused naming the step. */
export function checkAction(b: ActionPropose): ActionRisk {
  const bad = (why: string): never => { throw new Refused("invalid_action", 400, why, { reason: why }); };
  const params = b.parameters ?? [];
  const byName = new Map<string, ActionParameter>();
  for (const p of params) {
    if (byName.has(p.name)) bad(`the parameter "${p.name}" is declared twice`);
    byName.set(p.name, p);
    if (p.kind === "number" && p.minimum > p.maximum) bad(`the parameter "${p.label}" has a minimum above its maximum`);
    if (p.kind === "choice" && new Set(p.choices.map(c => JSON.stringify(c.value))).size !== p.choices.length) bad(`the parameter "${p.label}" lists a choice twice`);
  }
  const used = new Set<string>();
  b.steps.forEach((step, i) => {
    const at = `step ${i + 1}`;
    if (!isOperationName(step.operation)) bad(`${at}: ${step.operation} is not an operation of the agent`);
    const op = OPERATION.get(step.operation as OperationName);
    if (!op) bad(`${at}: ${step.operation} cannot be used in an action`);
    for (const [name, value] of Object.entries(step.params)) {
      const field = op!.fields.find(f => f.name === name);
      if (!field) bad(`${at}: ${step.operation} has no parameter "${name}"`);
      if (isBinding(value)) {
        const p = byName.get(value.fromParameter);
        if (!p) bad(`${at}: "${name}" is taken from "${value.fromParameter}", which is not a parameter of this action`);
        used.add(value.fromParameter);
        const special = field!.type === "service" || field!.type === "adapter" || field!.type === "package";
        if ((special || p!.kind === "service" || p!.kind === "adapter" || p!.kind === "package") && p!.kind !== field!.type)
          bad(`${at}: "${name}" needs ${special ? `a ${field!.type} picked when it runs` : "a fixed value, a choice or a number"}, not the parameter "${p!.label}"`);
      } else if (field!.type === "adapter") bad(`${at}: the network adapter differs from cabinet to cabinet, so it is picked when the action runs`);
    }
  });
  for (const p of params) if (!used.has(p.name)) bad(`the parameter "${p.label}" is not used by any step`);

  const base = new Map(params.map(p => [p.name, samples(p)[0]!]));
  const cases: { values: Map<string, Scalar>; note: string }[] = [{ values: base, note: "" }];
  for (const p of params) for (const v of samples(p).slice(p.kind === "number" ? 0 : 1)) cases.push({ values: new Map(base).set(p.name, v), note: ` with "${p.label}" set to ${JSON.stringify(v)}` });
  let risk: ActionRisk = "read";
  b.steps.forEach((step, i) => {
    const operation = step.operation as OperationName;
    for (const c of cases) {
      const x = bound(step, c.values);
      if (operation === "firewall.applyPolicy" ? Object.keys(step.params).length > 0 : !operations[operation].params.is(x))
        bad(`step ${i + 1}${c.note}: the parameters do not fit ${operation}`);
    }
    if (RANK[baseRisk(operation)] > RANK[risk]) risk = baseRisk(operation);
  });
  return risk;
}

export interface ActionView {
  id: string; seriesId: string; version: number; name: string; description: string | null; parameters: ActionParameter[]; steps: ActionStep[];
  risk: ActionRisk; fleetAllowed: boolean; state: "proposed" | "signed" | "rejected" | "superseded" | "retired";
  proposedBy: { id: string; name: string }; proposedAt: string; decidedBy: { id: string; name: string } | null; decidedAt: string | null; decisionReason: string | null;
}

type Row = { id: string; series_id: string; version: number; name: string; description: string | null; definition: { parameters: ActionParameter[]; steps: ActionStep[] };
  risk: ActionRisk; state: ActionView["state"]; proposed_by: string; proposed_by_name: string; proposed_at: Date; decided_by: string | null; decided_by_name: string | null;
  decided_at: Date | null; decision_reason: string | null };
const SELECT = `SELECT LOWER(CONVERT(nvarchar(36), a.id)) AS id, LOWER(CONVERT(nvarchar(36), a.series_id)) AS series_id, a.version, a.name, a.description, a.definition, a.risk, a.state,
                       LOWER(CONVERT(nvarchar(36), a.proposed_by)) AS proposed_by, p.name AS proposed_by_name, a.proposed_at,
                       LOWER(CONVERT(nvarchar(36), a.decided_by)) AS decided_by, d.name AS decided_by_name, a.decided_at, a.decision_reason
                  FROM actions a JOIN users p ON p.id = a.proposed_by LEFT JOIN users d ON d.id = a.decided_by`;
const view = (r: Row): ActionView => ({
  id: r.id, seriesId: r.series_id, version: r.version, name: r.name, description: r.description, parameters: r.definition.parameters, steps: r.definition.steps,
  risk: r.risk, fleetAllowed: r.risk === "read", state: r.state, proposedBy: { id: r.proposed_by, name: r.proposed_by_name }, proposedAt: r.proposed_at.toISOString(),
  decidedBy: r.decided_by ? { id: r.decided_by, name: r.decided_by_name ?? "" } : null, decidedAt: r.decided_at?.toISOString() ?? null, decisionReason: r.decision_reason,
});

export async function actionById(db: Queryable, id: string): Promise<ActionView> {
  const r = (await db.query<Row>(`${SELECT} WHERE a.id = TRY_CAST($1 AS uniqueidentifier)`, [id])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such action");
  return view(r);
}

export async function signedActions(db: Queryable): Promise<ActionView[]> {
  return (await db.query<Row>(`${SELECT} WHERE a.state = 'signed' ORDER BY a.name`)).rows.map(view);
}

export async function listActions(db: Queryable): Promise<ActionView[]> {
  return (await db.query<Row>(`${SELECT} ORDER BY CASE a.state WHEN 'proposed' THEN 0 WHEN 'signed' THEN 1 ELSE 2 END, a.name, a.version DESC
                                OFFSET 0 ROWS FETCH NEXT 200 ROWS ONLY`)).rows.map(view);
}

const nameTaken = () => new Refused("name_taken", 409, "another signed action already has this name");

export async function proposeAction(pool: Pool, adminId: string, b: ActionPropose): Promise<string> {
  const risk = checkAction(b);
  const fixedPackages = b.steps.flatMap(s => s.operation === "package.install" && typeof s.params.packageId === "string" ? [s.params.packageId.toLowerCase()] : []);
  const id = randomUUID();
  await transaction(pool, async c => {
    for (const pkg of fixedPackages)
      if (!(await c.query("SELECT 1 FROM packages WHERE id = TRY_CAST($1 AS uniqueidentifier) AND state = 'approved'", [pkg])).rows[0])
        throw new Refused("package_not_approved", 409, "a step installs a package that is not an approved library package");
    let series: string = randomUUID(), version = 1;
    if (b.replaces) {
      const old = (await c.query<{ series_id: string }>("SELECT series_id FROM actions WHERE id = $1 AND state IN ('signed', 'retired')", [b.replaces])).rows[0];
      if (!old) throw new Refused("not_signed", 409, "only a signed or retired action can be given a new version");
      series = old.series_id;
      await lock(c, `action-series:${series.toLowerCase()}`);
      version = Number((await c.query<{ v: number }>("SELECT MAX(version) AS v FROM actions WHERE series_id = $1", [series])).rows[0]!.v) + 1;
      if (Number((await c.query<{ n: number }>("SELECT COUNT(*) AS n FROM actions WHERE series_id = $1 AND state = 'proposed'", [series])).rows[0]!.n) >= MAX_PENDING_PER_SERIES)
        throw new Refused("too_many_proposals", 409, `${MAX_PENDING_PER_SERIES} new versions of this action are already waiting to be signed`);
    }
    if (Number((await c.query<{ n: number }>("SELECT COUNT(*) AS n FROM actions WHERE proposed_by = $1 AND state = 'proposed'", [adminId])).rows[0]!.n) >= MAX_PENDING_PER_ADMIN)
      throw new Refused("too_many_proposals", 409, `you already have ${MAX_PENDING_PER_ADMIN} actions waiting to be signed`);
    if ((await c.query("SELECT 1 FROM actions WHERE name = $1 AND state = 'signed' AND series_id <> $2", [b.name, series])).rows[0]) throw nameTaken();
    await c.query(`INSERT INTO actions (id, series_id, version, name, description, definition, risk, state, proposed_by) VALUES ($1, $2, $3, $4, $5, $6, $7, 'proposed', $8)`,
      [id, series, version, b.name, b.description ?? null, safeJson({ parameters: b.parameters ?? [], steps: b.steps }), risk, adminId]);
    await audit(c, { actorKind: "user", actorId: adminId, action: "action.propose", targetKind: "action", targetId: id, outcome: "succeeded",
      details: { name: b.name, version, risk, steps: b.steps.map(s => s.operation), replaces: b.replaces ?? null } });
  });
  return id;
}

export async function decideAction(pool: Pool, adminId: string, id: string, decision: "sign" | "reject", reason: string, stepUpToken: string): Promise<ActionView> {
  await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, adminId, "action.decide", id, { decision, reason });
    const r = (await c.query<{ series_id: string; version: number; name: string; proposed_by: string }>(
      "SELECT series_id, version, name, proposed_by FROM actions WITH (UPDLOCK, ROWLOCK) WHERE id = $1 AND state = 'proposed'", [id])).rows[0];
    if (!r) throw new Refused("not_pending", 409, "this action is not waiting to be signed (it may already have been decided)");
    if (r.proposed_by.toLowerCase() === adminId.toLowerCase()) throw new Refused("not_yourself", 403, "a second Admin signs an action; nobody decides their own");
    if (decision === "sign") {
      await lock(c, `action-series:${r.series_id.toLowerCase()}`);
      if ((await c.query("SELECT 1 FROM actions WHERE name = $1 AND state = 'signed' AND series_id <> $2", [r.name, r.series_id])).rows[0]) throw nameTaken();
      const newerSigned = (await c.query<{ version: number }>("SELECT TOP (1) version FROM actions WHERE series_id = $1 AND state = 'signed' AND version > $2", [r.series_id, r.version])).rows[0];
      if (newerSigned) throw new Refused("not_newest", 409, `version ${newerSigned.version} of this action is already signed, so this older version cannot take its place`);
      await c.query("UPDATE actions SET state = 'superseded' WHERE series_id = $1 AND state = 'signed'", [r.series_id]);
    }
    await c.query("UPDATE actions SET state = $2, decided_by = $3, decided_at = SYSUTCDATETIME(), decision_reason = $4 WHERE id = $1",
      [id, decision === "sign" ? "signed" : "rejected", adminId, reason]).catch(e => { throw isUniqueViolation(e) ? nameTaken() : e; });
    await audit(c, { actorKind: "user", actorId: adminId, action: `action.${decision}`, targetKind: "action", targetId: id, outcome: "succeeded", details: { reason } });
  });
  return actionById(pool, id);
}

export async function retireAction(pool: Pool, adminId: string, id: string, stepUpToken: string): Promise<void> {
  await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, adminId, "action.retire", id);
    const r = await c.query("UPDATE actions SET state = 'retired', retired_by = $2, retired_at = SYSUTCDATETIME() WHERE id = $1 AND state = 'signed'", [id, adminId]);
    if (r.rowCount !== 1) throw new Refused("not_signed", 409, "this action is not signed, so there is nothing to retire");
    await audit(c, { actorKind: "user", actorId: adminId, action: "action.retire", targetKind: "action", targetId: id, outcome: "succeeded" });
  });
}

import { randomUUID } from "node:crypto";
import { catalog, isOperationName, operations, type OperationName } from "../contracts.js";
import { audit, safeJson, transaction, type Pool, type Queryable } from "../db/db.js";
import { checkRetentionCutoff, inBatches, RETENTION_BATCH, type BatchOptions } from "../db/batches.js";
import { queueActionRunStep } from "./commands.js";
import { unsupportedReason } from "./capabilities.js";
import { assertApprovedTarget, CONTROLLED_OPERATIONS } from "./controlled-targets.js";
import { cabinetPolicy, switchesFor } from "./firewall-policy.js";
import { requireAbility, roleOf, type Ability, type ClientScope } from "./grants.js";
import { consumeStepUpToken } from "../auth/stepup.js";
import { checkWriteAllowed, fleetPause, pauseOnWriteLimit } from "./writes.js";
import { Refused } from "./errors.js";
import type { ActionParameter, ActionRisk, ActionStep } from "./actions.js";

export type Authority = string | { approvalId: string };
export const ACTION_ABILITY: Record<ActionRisk, Ability> = { read: "runReadActions", change: "runChangeActions", high: "runHighActions" };

interface Definition { name: string; parameters: ActionParameter[]; steps: ActionStep[] }
type Scalar = string | number | boolean;
const isBinding = (v: unknown): v is { fromParameter: string } => typeof v === "object" && v !== null && !Array.isArray(v);

export function boundValues(def: Definition, values: Record<string, unknown>): Map<string, Scalar> {
  const out = new Map<string, Scalar>();
  const bad = (why: string): never => { throw new Refused("invalid_values", 400, why); };
  const declared = new Set(def.parameters.map(p => p.name));
  for (const name of Object.keys(values)) if (!declared.has(name)) bad(`"${name}" is not a parameter of this action`);
  for (const p of def.parameters) {
    const v = values[p.name];
    if (v === undefined || v === null) bad(`"${p.label}" needs a value`);
    if (p.kind === "choice") { if (!p.choices.some(c => c.value === v)) bad(`"${p.label}" must be one of its choices`); }
    else if (p.kind === "number") { if (typeof v !== "number" || !Number.isInteger(v) || v < p.minimum || v > p.maximum) bad(`"${p.label}" must be a whole number from ${p.minimum} to ${p.maximum}`); }
    else if (p.kind === "adapter") { if (typeof v !== "number" || !Number.isInteger(v) || v < 1) bad(`"${p.label}" must be a network adapter on the cabinet`); }
    else if (typeof v !== "string" || v.length === 0) bad(`"${p.label}" must be chosen on the cabinet`);
    out.set(p.name, v as Scalar);
  }
  return out;
}

function bind(step: ActionStep, values: ReadonlyMap<string, Scalar>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(step.params).map(([k, v]) => [k, isBinding(v) ? values.get(v.fromParameter) : v]));
}

async function dispatchParams(c: Queryable, cabinetId: string, operation: OperationName, params: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (operation === "package.install") {
    const id = typeof params.packageId === "string" ? params.packageId : "";
    const p = (await c.query<{ type: string; sha256: string | null; state: string }>("SELECT type, sha256, state FROM packages WHERE id = $1", [id])).rows[0];
    if (!p || p.state !== "approved" || !p.sha256) throw new Refused("package_not_approved", 409, "a step installs a package that is not an approved library package");
    return { packageId: id.toLowerCase(), packageType: p.type, sha256: p.sha256 };
  }
  if (operation === "firewall.applyPolicy") return { profiles: switchesFor((await cabinetPolicy(c, cabinetId)).policy) };
  return params;
}

interface StepResult { index: number; operation: OperationName; state: "pending" | "offered" | "succeeded" | "failed" | "skipped"; outcome?: string | null; message?: string | null; finishedAt?: string | null }

async function issueStep(c: Queryable, runId: string, cabinetId: string, issuedBy: string, step: ActionStep, values: ReadonlyMap<string, Scalar>): Promise<string> {
  const operation = step.operation as OperationName;
  const params = await dispatchParams(c, cabinetId, operation, bind(step, values));
  if (CONTROLLED_OPERATIONS.has(operation)) await assertApprovedTarget(c, cabinetId, operation, params);
  return queueActionRunStep(c, { runId, cabinetId, operation, params, issuedBy });
}

export interface RunActionRequest { actionId: string; cabinetId: string; values?: Record<string, unknown> | undefined }

export async function runAction(pool: Pool, userId: string, req: RunActionRequest, authority: Authority): Promise<string> {
  const cabinetId = req.cabinetId.toLowerCase();
  return pauseOnWriteLimit(pool, userId, () => transaction(pool, async c => {
    const a = (await c.query<{ id: string; name: string; risk: ActionRisk; definition: Definition }>(
      "SELECT LOWER(CONVERT(nvarchar(36), id)) AS id, name, risk, definition FROM actions WHERE id = $1 AND state = 'signed'", [req.actionId])).rows[0];
    if (!a) throw new Refused("not_signed", 409, "that action is not signed, so it cannot run");
    const client = (await c.query<{ client_id: string }>(
      "SELECT LOWER(CONVERT(nvarchar(36), s.client_id)) AS client_id FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.id = $1 AND k.status = 'active' AND k.demo_scenario IS NULL", [cabinetId])).rows[0];
    if (!client) throw new Refused("not_found", 404, "no such active cabinet");
    const scope: ClientScope = [client.client_id];
    const role = await roleOf(c, userId);
    if (!role) throw new Refused("forbidden", 403, "unknown or disabled user");
    await requireAbility(c, { userId, role }, ACTION_ABILITY[a.risk], scope);
    if (typeof authority === "string") await consumeStepUpToken(c, authority, userId, "action.run", cabinetId);

    const values = boundValues(a.definition, req.values ?? {});
    const hasWrite = a.definition.steps.some(s => catalog.get(s.operation as OperationName)?.kind === "write");
    if (hasWrite) await checkWriteAllowed(c, userId, cabinetId);
    else if ((await fleetPause(c)).paused) throw new Refused("writes_paused", 409, "writes are paused fleet-wide");

    for (const [i, step] of a.definition.steps.entries()) {
      const operation = step.operation as OperationName;
      if (!isOperationName(operation)) throw new Refused("operation_unsupported", 409, `step ${i + 1} is not a catalog operation`);
      const params = await dispatchParams(c, cabinetId, operation, bind(step, values));
      if (CONTROLLED_OPERATIONS.has(operation)) await assertApprovedTarget(c, cabinetId, operation, params);
      const gap = await unsupportedReason(c, cabinetId, operation, params);
      if (gap) throw new Refused("operation_unsupported", 409, `this cabinet cannot run step ${i + 1} (${operation}): ${gap}`);
    }

    const runId = randomUUID();
    const steps: StepResult[] = a.definition.steps.map((s, i) => ({ index: i, operation: s.operation as OperationName, state: "pending" }));
    const firstCommand = await issueStep(c, runId, cabinetId, userId, a.definition.steps[0]!, values);
    steps[0]!.state = "offered";
    await c.query(`INSERT INTO action_runs (id, action_id, definition, params, risk, state, started_by) VALUES ($1, $2, $3, $4, $5, 'running', $6)`,
      [runId, a.id, safeJson(a.definition), safeJson(req.values ?? {}), a.risk, userId]);
    await c.query(`INSERT INTO action_run_targets (run_id, cabinet_id, state, current_step, steps, command_id) VALUES ($1, $2, 'running', 0, $3, $4)`,
      [runId, cabinetId, safeJson(steps), firstCommand]);
    await audit(c, { actorKind: "user", actorId: userId, action: "action.run", targetKind: "cabinet", targetId: cabinetId, outcome: "succeeded",
      details: { actionRunId: runId, actionId: a.id, action: a.name, risk: a.risk, cabinetId, steps: a.definition.steps.length, ...(typeof authority === "object" ? { approvalId: authority.approvalId } : {}) } });
    return runId;
  }));
}

export async function advanceActionRun(pool: Pool, runId: string): Promise<void> {
  await transaction(pool, async c => {
    const run = (await c.query<{ definition: Definition; started_by: string; state: string }>(
      "SELECT definition, started_by, state FROM action_runs WITH (UPDLOCK, ROWLOCK) WHERE id = $1", [runId])).rows[0];
    if (!run || run.state !== "running") return;
    const t = (await c.query<{ cabinet_id: string; current_step: number; steps: StepResult[]; command_id: string | null }>(
      "SELECT LOWER(CONVERT(nvarchar(36), cabinet_id)) AS cabinet_id, current_step, steps, LOWER(CONVERT(nvarchar(36), command_id)) AS command_id FROM action_run_targets WHERE run_id = $1", [runId])).rows[0];
    if (!t || !t.command_id) return;
    const cmd = (await c.query<{ status: string; code: string | null; message: string | null }>(
      "SELECT status, JSON_VALUE(result, '$.error.code') AS code, JSON_VALUE(result, '$.error.message') AS message FROM commands WHERE id = $1", [t.command_id])).rows[0];
    if (!cmd || cmd.status === "queued" || cmd.status === "delivered") return;

    const steps = t.steps;
    const current = steps[t.current_step]!;
    const finishedAt = new Date().toISOString();
    if (cmd.status === "succeeded") {
      Object.assign(current, { state: "succeeded", outcome: "succeeded", message: null, finishedAt });
      const nextIndex = t.current_step + 1;
      if (nextIndex < steps.length) {
        const values = await runValues(c, runId, run.definition);
        const command = await issueStep(c, runId, t.cabinet_id, run.started_by, run.definition.steps[nextIndex]!, values).catch((e: unknown) => {
          Object.assign(steps[nextIndex]!, { state: "failed", outcome: "refused", message: e instanceof Refused ? e.message : "could not send", finishedAt });
          return null;
        });
        if (command) {
          steps[nextIndex]!.state = "offered";
          await c.query("UPDATE action_run_targets SET current_step = $2, steps = $3, command_id = $4 WHERE run_id = $1", [runId, nextIndex, safeJson(steps), command]);
          return;
        }
        await finishRun(c, runId, "failed", steps, `Step ${nextIndex + 1} could not be sent: ${steps[nextIndex]!.message}`);
        return;
      }
      await c.query("UPDATE action_run_targets SET steps = $2 WHERE run_id = $1", [runId, safeJson(steps)]);
      await finishRun(c, runId, "succeeded", steps, null);
      return;
    }
    const outcome = cmd.status === "rejected" ? "refused" : cmd.status === "expired" ? "timed_out" : "failed";
    const message = cmd.status === "expired" ? "The step was not answered before it expired." : (cmd.message ?? cmd.code ?? "The step failed.");
    Object.assign(current, { state: "failed", outcome, message, finishedAt });
    await finishRun(c, runId, "failed", steps, `Step ${t.current_step + 1} (${current.operation}) ${outcome}: ${message}`);
  });
}

async function runValues(c: Queryable, runId: string, def: Definition): Promise<Map<string, Scalar>> {
  const row = (await c.query<{ params: Record<string, unknown> }>("SELECT params FROM action_runs WHERE id = $1", [runId])).rows[0]!;
  return boundValues(def, row.params);
}

async function finishRun(c: Queryable, runId: string, state: "succeeded" | "failed", steps: StepResult[], message: string | null): Promise<void> {
  await c.query("UPDATE action_run_targets SET state = $2, steps = $3, command_id = NULL, finished_at = SYSUTCDATETIME() WHERE run_id = $1", [runId, state, safeJson(steps)]);
  const r = await c.query("UPDATE action_runs SET state = $2, message = $3, finished_at = SYSUTCDATETIME() WHERE id = $1 AND state = 'running'", [runId, state, message?.slice(0, 500) ?? null]);
  if (r.rowCount === 1)
    await audit(c, { actorKind: "system", actorId: "action-run", action: "action.run.finished", targetKind: "action_run", targetId: runId, outcome: state === "succeeded" ? "succeeded" : "failed",
      details: { actionRunId: runId, state, ...(message ? { message: message.slice(0, 256) } : {}) } });
}

export async function checkActionRuns(pool: Pool): Promise<void> {
  const running = (await pool.query<{ id: string }>("SELECT id FROM action_runs WHERE state = 'running'")).rows;
  for (const r of running) await advanceActionRun(pool, r.id);
}

export interface ActionRunView {
  id: string; action: string; risk: ActionRisk; state: string; cabinet: { id: string; name: string } | null; message: string | null;
  startedBy: { id: string; name: string }; startedAt: string; finishedAt: string | null; currentStep: number;
  steps: { index: number; operation: string; label: string | null; state: string; outcome: string | null; message: string | null; finishedAt: string | null }[];
}

const RUN_SELECT = `SELECT LOWER(CONVERT(nvarchar(36), r.id)) AS id, r.definition, r.risk, r.state, r.message, LOWER(CONVERT(nvarchar(36), r.started_by)) AS started_by, u.name AS started_by_name,
                           r.started_at, r.finished_at, t.current_step, t.steps, LOWER(CONVERT(nvarchar(36), t.cabinet_id)) AS cabinet_id, k.name AS cabinet_name
                      FROM action_runs r JOIN users u ON u.id = r.started_by
                      LEFT JOIN action_run_targets t ON t.run_id = r.id LEFT JOIN cabinets k ON k.id = t.cabinet_id`;
interface RunRow { id: string; definition: Definition; risk: ActionRisk; state: string; message: string | null; started_by: string; started_by_name: string;
  started_at: Date; finished_at: Date | null; current_step: number | null; steps: StepResult[] | null; cabinet_id: string | null; cabinet_name: string | null }

const runView = (r: RunRow): ActionRunView => ({
  id: r.id, action: r.definition.name, risk: r.risk, state: r.state, message: r.message,
  cabinet: r.cabinet_id ? { id: r.cabinet_id, name: r.cabinet_name ?? "" } : null,
  startedBy: { id: r.started_by, name: r.started_by_name }, startedAt: r.started_at.toISOString(), finishedAt: r.finished_at?.toISOString() ?? null,
  currentStep: r.current_step ?? 0,
  steps: (r.steps ?? []).map(s => ({ index: s.index, operation: s.operation, label: r.definition.steps[s.index]?.label ?? null, state: s.state, outcome: s.outcome ?? null, message: s.message ?? null, finishedAt: s.finishedAt ?? null })),
});

export async function actionRunById(db: Queryable, runId: string): Promise<ActionRunView | null> {
  const r = (await db.query<RunRow>(`${RUN_SELECT} WHERE r.id = TRY_CAST($1 AS uniqueidentifier)`, [runId])).rows[0];
  return r ? runView(r) : null;
}

export async function actionRunsForCabinet(db: Queryable, cabinetId: string): Promise<ActionRunView[]> {
  return (await db.query<RunRow>(`${RUN_SELECT} WHERE t.cabinet_id = $1 ORDER BY r.started_at DESC OFFSET 0 ROWS FETCH NEXT 50 ROWS ONLY`, [cabinetId])).rows.map(runView);
}

export async function pruneClosedActionRuns(db: Queryable, cutoff: Date, o: BatchOptions = RETENTION_BATCH): Promise<number> {
  checkRetentionCutoff(cutoff);
  await inBatches(db, "DELETE TOP ($1) t FROM action_run_targets t JOIN action_runs r ON r.id = t.run_id WHERE r.state <> 'running' AND r.finished_at < $2", [cutoff], o,
    { table: "action_run_targets", cutoff });
  return inBatches(db, "DELETE TOP ($1) FROM action_runs WHERE state <> 'running' AND finished_at < $2", [cutoff], o, { table: "action_runs", cutoff });
}

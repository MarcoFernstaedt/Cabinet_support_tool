import { randomUUID } from "node:crypto";
import { paramsHash } from "../auth/canonical.js";
import { consumeStepUpToken } from "../auth/stepup.js";
import { checkRetentionCutoff, inBatches, RETENTION_BATCH, type BatchOptions } from "../db/batches.js";
import { audit, notify, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { holds, requireAbility, type Ability } from "./grants.js";
import type { Role } from "./roles.js";
import { startPackageRollout, startRollout, targetClients, targetRoster, type PackageRolloutRequest, type RolloutRequest, type RolloutTarget } from "./rollouts.js";
import { runAction, ACTION_ABILITY } from "./action-runs.js";

export type ApprovalKind = "rollout" | "packageRollout" | "actionRun";
export type Risk = "change" | "high";
export type ApprovalState = "pending" | "approved" | "denied" | "expired" | "stale" | "executed" | "failed";
export interface Person { userId: string; role: Role }

export const APPROVAL_CHANNEL = "approvals";
export const ESCALATE_AFTER_MINUTES = 5;
export const EXPIRE_AFTER_MINUTES = 30;
const SKIP: Record<Risk, Ability> = { change: "skipApprovalChange", high: "skipApprovalHigh" };
const NEEDS: Record<"rollout" | "packageRollout", Ability> = { rollout: "runRollouts", packageRollout: "runRollouts" };

export interface ActionRunApprovalBody { actionId: string; cabinetId: string; values?: Record<string, unknown> | undefined; target: RolloutTarget }
type Body = (RolloutRequest | PackageRolloutRequest | ActionRunApprovalBody) & { target?: RolloutTarget | undefined };

export function approvalRequired(role: Role, skipHeld: boolean, wide: boolean): boolean {
  if (role === "admin") return false;
  if (wide) return true;
  if (role === "tier2") return false;
  return !skipHeld;
}

export const isWide = (target: RolloutTarget | undefined): boolean => !target || target.kind === "fleet" || target.kind === "client";

export async function needsApproval(db: Queryable, person: Person, risk: Risk, target: RolloutTarget | undefined): Promise<boolean> {
  const skipHeld = await holds(db, person, SKIP[risk], await targetClients(db, target ?? { kind: "fleet" }));
  return approvalRequired(person.role, skipHeld, isWide(target));
}

async function fingerprint(db: Queryable, kind: ApprovalKind, body: Body) {
  const roster = (await targetRoster(db, body.target ?? { kind: "fleet" })).sort((a, b) => (a.id < b.id ? -1 : 1));
  const digest = paramsHash({ kind, body, roster });
  return { digest, cabinets: roster.length, sync: roster.filter(k => k.role === "sync").length };
}

async function describe(db: Queryable, kind: ApprovalKind, body: Body): Promise<string> {
  if (kind === "actionRun") {
    const b = body as ActionRunApprovalBody;
    const name = (await db.query<{ name: string }>("SELECT name FROM actions WHERE id = $1", [b.actionId])).rows[0]?.name ?? "An action";
    const cabinet = (await db.query<{ name: string }>("SELECT name FROM cabinets WHERE id = $1", [b.cabinetId])).rows[0]?.name ?? "a cabinet";
    return `${name} on ${cabinet}`.slice(0, 400);
  }
  const target = body.target ?? { kind: "fleet" };
  const where = target.kind === "fleet" ? "the whole fleet" : target.kind === "cabinets" ? `${target.cabinetIds.length} chosen cabinets`
    : (await db.query<{ name: string }>(`SELECT name FROM ${target.kind === "client" ? "clients" : "sites"} WHERE id = $1`, [target.id])).rows[0]?.name ?? `a ${target.kind}`;
  const what = kind === "rollout" ? `Agent ${(body as RolloutRequest).version} (${(body as RolloutRequest).architecture})`
    : (await db.query<{ name: string; version: string }>("SELECT name, version FROM packages WHERE id = $1", [(body as PackageRolloutRequest).packageId])).rows
      .map(p => `${p.name} ${p.version}`)[0] ?? "A library package";
  return `${what} to ${where}`.slice(0, 400);
}

export async function requestApproval(pool: Pool, requester: Person, kind: ApprovalKind, body: Body, risk: Risk, reason: string | null,
  stepUp: { token: string; params: unknown }): Promise<string> {
  return transaction(pool, async c => {
    if (kind === "actionRun") await consumeStepUpToken(c, stepUp.token, requester.userId, "action.run", (body as ActionRunApprovalBody).cabinetId);
    else await consumeStepUpToken(c, stepUp.token, requester.userId, "rollout.start", "fleet", stepUp.params);
    const ability: Ability = kind === "actionRun" ? ACTION_ABILITY[risk === "high" ? "high" : "change"] : NEEDS[kind];
    await requireAbility(c, requester, ability, await targetClients(c, body.target ?? { kind: "fleet" }));
    const id = randomUUID();
    const { digest, cabinets, sync } = await fingerprint(c, kind, body);
    const summary = await describe(c, kind, body);
    await c.query(`INSERT INTO approval_requests (id, kind, requested_by, request_body, digest, risk, summary, cabinet_count, sync_count, reason, state, escalate_at, expires_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', DATEADD(minute, $11, SYSUTCDATETIME()), DATEADD(minute, $12, SYSUTCDATETIME()))`,
      [id, kind, requester.userId, JSON.stringify(body), digest, risk, summary, cabinets, sync, reason, ESCALATE_AFTER_MINUTES, EXPIRE_AFTER_MINUTES]);
    await audit(c, { actorKind: "user", actorId: requester.userId, action: "approval.request", targetKind: "approval", targetId: id, outcome: "succeeded",
      details: { approvalId: id, kind, risk, summary, cabinets, syncCabinets: sync } });
    await notify(c, APPROVAL_CHANNEL, `${id} requested ${requester.userId}`);
    return id;
  });
}

interface Row {
  id: string; kind: ApprovalKind; requested_by: string; requested_by_name: string; request_body: Body; digest: string; risk: Risk; summary: string;
  cabinet_count: number; sync_count: number; reason: string | null; state: ApprovalState; decided_by: string | null; decided_by_name: string | null;
  decision_reason: string | null; decided_at: Date | null; outcome: string | null; result_id: string | null; created_at: Date; escalate_at: Date;
  expires_at: Date; escalated: boolean | number; now: Date;
}
const SELECT = `SELECT a.id, a.kind, LOWER(CONVERT(nvarchar(36), a.requested_by)) AS requested_by, r.name AS requested_by_name, a.request_body, a.digest, a.risk,
                       a.summary, a.cabinet_count, a.sync_count, a.reason, a.state, LOWER(CONVERT(nvarchar(36), a.decided_by)) AS decided_by,
                       d.name AS decided_by_name, a.decision_reason, a.decided_at, a.outcome, LOWER(CONVERT(nvarchar(36), a.result_id)) AS result_id,
                       a.created_at, a.escalate_at, a.expires_at, a.escalated, SYSUTCDATETIME() AS now
                  FROM approval_requests a JOIN users r ON r.id = a.requested_by LEFT JOIN users d ON d.id = a.decided_by`;

function view(r: Row) {
  const { stepUpToken: _token, ...request } = r.request_body as Body & { stepUpToken?: string };
  return {
    id: r.id.toLowerCase(), kind: r.kind, risk: r.risk, summary: r.summary, cabinets: r.cabinet_count, syncCabinets: r.sync_count, reason: r.reason,
    requestedBy: { id: r.requested_by, name: r.requested_by_name }, request, state: r.state,
    decidedBy: r.decided_by ? { id: r.decided_by, name: r.decided_by_name } : null, decisionReason: r.decision_reason, decidedAt: r.decided_at?.toISOString() ?? null,
    outcome: r.outcome, resultId: r.result_id, createdAt: r.created_at.toISOString(), escalateAt: r.escalate_at.toISOString(), expiresAt: r.expires_at.toISOString(),
    escalated: Boolean(r.escalated),
  };
}
export type ApprovalView = ReturnType<typeof view>;

const mayDecide = (role: Role) => role === "tier2" || role === "admin";

export async function listApprovals(db: Queryable, viewer: Person): Promise<ApprovalView[]> {
  const mine = !mayDecide(viewer.role);
  return (await db.query<Row>(`${SELECT} WHERE (a.state = 'pending' OR a.created_at > DATEADD(day, -7, SYSUTCDATETIME())) ${mine ? "AND a.requested_by = $1" : ""}
                               ORDER BY CASE WHEN a.state = 'pending' THEN 0 ELSE 1 END, a.created_at DESC OFFSET 0 ROWS FETCH NEXT 100 ROWS ONLY`,
    mine ? [viewer.userId] : [])).rows.map(view);
}

export async function approvalById(db: Queryable, viewer: Person, id: string): Promise<ApprovalView> {
  const r = (await db.query<Row>(`${SELECT} WHERE a.id = $1`, [id])).rows[0];
  if (!r || (!mayDecide(viewer.role) && r.requested_by !== viewer.userId.toLowerCase())) throw new Refused("not_found", 404, "no such approval request");
  return view(r);
}

export async function decideApproval(pool: Pool, decider: Person, id: string, decision: "approve" | "deny", reason: string, stepUpToken: string): Promise<ApprovalView> {
  const approved = await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, decider.userId, "approval.decide", id, { decision, reason });
    const r = (await c.query<Row>(`${SELECT.replace("FROM approval_requests a", "FROM approval_requests a WITH (UPDLOCK, ROWLOCK)")} WHERE a.id = $1`, [id])).rows[0];
    if (!r) throw new Refused("not_found", 404, "no such approval request");
    if (r.state !== "pending") throw new Refused("approval_closed", 409, `this request is already ${r.state}`);
    if (r.expires_at <= r.now) {
      await close(c, r.id, "expired", null, null, "It lapsed before anyone decided.");
      throw new Refused("approval_closed", 409, "this request lapsed before anyone decided");
    }
    if (r.requested_by === decider.userId.toLowerCase()) throw new Refused("not_yourself", 409, "nobody approves or denies their own request");
    if (!mayDecide(decider.role)) throw new Refused("forbidden", 403, "only a Tier 2 or an Admin decides approval requests");
    if (decider.role === "admin" && r.escalate_at > r.now)
      throw new Refused("approval_not_yet", 409, `a Tier 2 decides first; it goes to Admins ${ESCALATE_AFTER_MINUTES} minutes after it was asked`);
    if (decision === "deny") {
      await close(c, r.id, "denied", decider.userId, reason, null);
      return null;
    }
    const now = await fingerprint(c, r.kind, r.request_body);
    if (now.digest !== r.digest) {
      await close(c, r.id, "stale", decider.userId, reason, "The cabinets it would reach changed after it was asked; ask again.");
      return null;
    }
    await close(c, r.id, "approved", decider.userId, reason, null);
    return r;
  });
  if (approved) await execute(pool, approved);
  return approvalById(pool, decider, id);
}

async function close(c: Queryable, id: string, state: ApprovalState, decidedBy: string | null, reason: string | null, outcome: string | null): Promise<void> {
  await c.query(`UPDATE approval_requests SET state = $2, decided_by = COALESCE($3, decided_by), decision_reason = COALESCE($4, decision_reason),
                        decided_at = CASE WHEN $3 IS NULL THEN decided_at ELSE SYSUTCDATETIME() END, outcome = COALESCE($5, outcome) WHERE id = $1`,
    [id, state, decidedBy, reason, outcome]);
  await audit(c, { actorKind: decidedBy ? "user" : "system", actorId: decidedBy ?? "approvals", action: `approval.${state}`, targetKind: "approval", targetId: id,
    outcome: "succeeded", details: { approvalId: id, state, ...(reason ? { reason } : {}), ...(outcome ? { outcome } : {}) } });
  await notify(c, APPROVAL_CHANNEL, `${id} ${state}`);
}

async function execute(pool: Pool, r: Row): Promise<void> {
  const authority = { approvalId: r.id.toLowerCase() };
  try {
    const b = r.request_body;
    const resultId = r.kind === "rollout" ? await startRollout(pool, r.requested_by, b as RolloutRequest, authority)
      : r.kind === "packageRollout" ? await startPackageRollout(pool, r.requested_by, b as PackageRolloutRequest, authority)
      : await runAction(pool, r.requested_by, { actionId: (b as ActionRunApprovalBody).actionId, cabinetId: (b as ActionRunApprovalBody).cabinetId, values: (b as ActionRunApprovalBody).values }, authority);
    await transaction(pool, async c => {
      await c.query("UPDATE approval_requests SET result_id = $2 WHERE id = $1", [r.id, resultId]);
      await close(c, r.id, "executed", null, null, "Started.");
    });
  } catch (e) {
    const message = e instanceof Refused ? e.message : "it could not be started";
    await transaction(pool, c => close(c, r.id, "failed", null, null, `Approved, but ${message}.`.slice(0, 500)));
    if (!(e instanceof Refused)) throw e;
  }
}

export async function sweepApprovals(pool: Pool): Promise<{ expired: number; escalated: number }> {
  return transaction(pool, async c => {
    const lapsed = (await c.query<{ id: string }>(
      "SELECT id FROM approval_requests WITH (UPDLOCK, READPAST) WHERE state = 'pending' AND expires_at <= SYSUTCDATETIME()")).rows;
    for (const l of lapsed) await close(c, l.id, "expired", null, null, "It lapsed before anyone decided.");
    const up = (await c.query<{ id: string }>(
      "UPDATE approval_requests SET escalated = 1 OUTPUT inserted.id WHERE state = 'pending' AND escalated = 0 AND escalate_at <= SYSUTCDATETIME()")).rows;
    for (const e of up) await notify(c, APPROVAL_CHANNEL, `${e.id} escalated`);
    return { expired: lapsed.length, escalated: up.length };
  });
}

export async function pruneClosedApprovals(db: Queryable, cutoff: Date, o: BatchOptions = RETENTION_BATCH): Promise<number> {
  checkRetentionCutoff(cutoff);
  return inBatches(db, "DELETE TOP ($1) FROM approval_requests WHERE state NOT IN ('pending', 'approved') AND created_at < $2", [cutoff], o,
    { table: "approval_requests", cutoff });
}

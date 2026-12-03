import type { FastifyInstance } from "fastify";
import { boundTo } from "../auth/stepup.js";
import { consoleBodies } from "../contracts.js";
import { actionById, signedActions } from "../services/actions.js";
import { actionRunById, actionRunsForCabinet, runAction, ACTION_ABILITY } from "../services/action-runs.js";
import { needsApproval, requestApproval } from "../services/approvals.js";
import { holds, type ClientScope } from "../services/grants.js";
import { Refused } from "../services/errors.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function actionRunRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  const clientOf = async (cabinetId: string): Promise<string> => {
    const r = (await o.pool.query<{ client_id: string }>(
      "SELECT LOWER(CONVERT(nvarchar(36), s.client_id)) AS client_id FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.id = $1 AND k.status = 'active'", [cabinetId])).rows[0];
    if (!r) throw new Refused("not_found", 404, "no such active cabinet");
    return r.client_id;
  };
  const maySee = async (userId: string, role: string, cabinetId: string, risk: "read" | "change" | "high", startedById: string): Promise<boolean> => {
    if (role === "admin" || startedById === userId.toLowerCase()) return true;
    const scope: ClientScope = [await clientOf(cabinetId)];
    return holds(o.pool, { userId, role: role as never }, ACTION_ABILITY[risk], scope);
  };

  app.get("/api/actions", async request => { await o.guards.role(request, "tier1"); return signedActions(o.pool); });

  app.post("/api/action-runs", async (request, reply) => {
    const u = await o.guards.role(request, "tier1");
    const b = consoleBodies.actionRun.parse(request.body);
    const cabinetId = b.cabinetId.toLowerCase();
    const action = await actionById(o.pool, b.actionId);
    if (action.state !== "signed") throw new Refused("not_signed", 409, "that action is not signed, so it cannot run");
    const person = { userId: u.userId, role: u.role };
    const target = { kind: "cabinets" as const, cabinetIds: [cabinetId] };
    if (action.risk !== "read" && await needsApproval(o.pool, person, action.risk, target))
      return reply.code(202).send({ approvalId: await requestApproval(o.pool, person, "actionRun",
        { actionId: b.actionId.toLowerCase(), cabinetId, values: b.values, target }, action.risk, b.reason ?? null, { token: boundTo(b.stepUpToken, b), params: undefined }) });
    return reply.code(201).send({ runId: await runAction(o.pool, u.userId, { actionId: b.actionId.toLowerCase(), cabinetId, values: b.values }, boundTo(b.stepUpToken, b)) });
  });

  app.get("/api/action-runs/:id", async request => {
    const u = await o.guards.role(request, "tier1");
    const run = await actionRunById(o.pool, id(request));
    if (!run || !run.cabinet) throw new Refused("not_found", 404, "no such action run");
    if (!(await maySee(u.userId, u.role, run.cabinet.id, run.risk, run.startedBy.id))) throw new Refused("not_found", 404, "no such action run");
    return run;
  });

  app.get("/api/cabinets/:id/action-runs", async request => {
    const u = await o.guards.role(request, "tier1");
    const cabinetId = id(request);
    if (u.role !== "admin" && !(await holds(o.pool, { userId: u.userId, role: u.role }, "runReadActions", [await clientOf(cabinetId)])
      || await holds(o.pool, { userId: u.userId, role: u.role }, "runChangeActions", [await clientOf(cabinetId)])
      || await holds(o.pool, { userId: u.userId, role: u.role }, "runHighActions", [await clientOf(cabinetId)]))) return { runs: [] };
    return { runs: await actionRunsForCabinet(o.pool, cabinetId) };
  });
}

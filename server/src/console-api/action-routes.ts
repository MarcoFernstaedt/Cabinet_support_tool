import type { FastifyInstance } from "fastify";
import { consoleBodies } from "../contracts.js";
import { ACTION_CATALOG, actionById, decideAction, listActions, proposeAction, retireAction } from "../services/actions.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function actionRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  const asAdmin = (request: Parameters<Guards["role"]>[0]) => o.guards.role(request, "admin");

  app.get("/api/admin/actions", async request => { await asAdmin(request); return listActions(o.pool); });
  app.get("/api/admin/actions/catalog", async request => { await asAdmin(request); return ACTION_CATALOG; });
  app.get("/api/admin/actions/:id", async request => { await asAdmin(request); return actionById(o.pool, id(request)); });

  app.post("/api/admin/actions", async (request, reply) => {
    const u = await asAdmin(request);
    return reply.code(201).send({ id: await proposeAction(o.pool, u.userId, consoleBodies.actionPropose.parse(request.body)) });
  });

  app.post("/api/admin/actions/:id/decide", async request => {
    const u = await asAdmin(request);
    const b = consoleBodies.actionDecide.parse(request.body);
    return decideAction(o.pool, u.userId, id(request), b.decision, b.reason, b.stepUpToken);
  });

  app.post("/api/admin/actions/:id/retire", async request => {
    const u = await asAdmin(request);
    await retireAction(o.pool, u.userId, id(request), consoleBodies.stepUpOnly.parse(request.body).stepUpToken);
    return { ok: true };
  });
}

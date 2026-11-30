import type { FastifyInstance } from "fastify";
import { consoleBodies } from "../contracts.js";
import { approvalById, decideApproval, listApprovals } from "../services/approvals.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function approvalRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  app.get("/api/approvals", async request => {
    const u = await o.guards.role(request, "tier1");
    return listApprovals(o.pool, { userId: u.userId, role: u.role });
  });

  app.get("/api/approvals/:id", async request => {
    const u = await o.guards.role(request, "tier1");
    return approvalById(o.pool, { userId: u.userId, role: u.role }, id(request));
  });

  app.post("/api/approvals/:id/decide", async request => {
    const u = await o.guards.role(request, "tier2");
    const b = consoleBodies.approvalDecide.parse(request.body);
    return decideApproval(o.pool, { userId: u.userId, role: u.role }, id(request), b.decision, b.reason, b.stepUpToken);
  });
}

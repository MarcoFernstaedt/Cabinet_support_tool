// The enforcement engine's mode surfaces (fleet-management plan, PR 4; docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").
// PUT sets one category's mode at a scope: Admin only, the fleet default Admin only too, every change audited. Setting a cabinet's
// mode returns its resolved policy so the console can refresh without a second read. The read endpoint itself — a cabinet's resolved
// policy merged with its signing status and corrections — lives in service-routes.ts alongside the signing flow.
//
// Network is never a category: the body schema's enum does not include it, so an "observe network" or "hold network" request is
// refused at the contract, not here.
import type { FastifyInstance } from "fastify";
import { consoleBodies } from "../contracts.js";
import { enforcementPolicy, setEnforcementMode, type ModeLevel } from "../services/enforcement.js";
import { enforcementStandards, standardsTarget } from "../services/enforcement-standards.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function enforcementRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  app.get("/api/admin/enforcement/standards", async request => {
    await o.guards.role(request, "tier1");
    const query = request.query as { level?: string; id?: string; after?: string };
    return enforcementStandards(o.pool, standardsTarget(query), query.after);
  });

  // Set one category's mode at a client, a site or a cabinet (null removes the override). Admin only.
  for (const [level, table] of [["client", "clients"], ["site", "sites"], ["cabinet", "cabinets"]] as const) {
    app.put(`/api/${table}/:id/enforcement/mode`, async request => {
      const u = await o.guards.role(request, "admin");
      const b = consoleBodies.enforcementMode.parse(request.body);
      await setEnforcementMode(o.pool, u.userId, b.category, b.mode, level as ModeLevel, id(request));
      return level === "cabinet" ? enforcementPolicy(o.pool, id(request)) : { ok: true };
    });
  }

  // The fleet default, Admin only.
  app.put("/api/admin/enforcement/mode", async request => {
    const u = await o.guards.role(request, "admin");
    const b = consoleBodies.enforcementMode.parse(request.body);
    await setEnforcementMode(o.pool, u.userId, b.category, b.mode, "fleet", null);
    return { ok: true };
  });
}

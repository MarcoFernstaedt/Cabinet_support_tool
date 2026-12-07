// The low disk space thresholds (plan-to-completion PR 1). The fleet's thresholds, and a cabinet's with where they come from, can be read
// by any signed-in role; setting them at the fleet, a client, a site or a cabinet is Admin only and audited. The body is checked against
// contracts/schemas/console/disk-thresholds.schema.json, and the service refuses a major threshold above its warning one.
import type { FastifyInstance } from "fastify";
import { consoleBodies } from "../contracts.js";
import { cabinetDiskThresholds, fleetDiskThresholds, setDiskThresholds } from "../services/disk-space.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function diskRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  app.get("/api/cabinets/:id/disk-thresholds", async request => {
    await o.guards.role(request, "tier1");
    return cabinetDiskThresholds(o.pool, id(request));
  });

  for (const [level, table] of [["client", "clients"], ["site", "sites"], ["cabinet", "cabinets"]] as const) {
    app.put(`/api/${table}/:id/disk-thresholds`, async request => {
      const u = await o.guards.role(request, "admin");
      const b = consoleBodies.diskThresholds.parse(request.body);
      await setDiskThresholds(o.pool, u.userId, level, id(request), b.thresholds);
      return { ok: true };
    });
  }

  app.get("/api/admin/disk-thresholds", async request => {
    await o.guards.role(request, "tier1");
    return fleetDiskThresholds(o.pool);
  });

  app.put("/api/admin/disk-thresholds", async request => {
    const u = await o.guards.role(request, "admin");
    const b = consoleBodies.diskThresholds.parse(request.body);
    await setDiskThresholds(o.pool, u.userId, "fleet", null, b.thresholds);
    return { ok: true };
  });
}

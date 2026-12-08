// Upgrades (docs/spec/06-console-spec.md "Admin screens": start, pause and roll back staged rollouts, and see
// per-cabinet results). The rollout reads and the rollout actions are for an Admin or a Tier 1 holding Run rollouts,
// scoped to the clients that grant names (D168, D171); release upload and the in-office flag stay Admin only. Every
// change needs a step-up token for that exact action and target, and every body is checked against its contract
// first. A rollback is a new signed release with a higher version, started as its own rollout
// (docs/spec/07-upgrade-channel.md "Downgrades").
//
// Since a release is one version for one Windows architecture (docs/spec/01-architecture.md "The second Windows architecture (32-bit)"), every call that
// names a release names the pair: a body field when there is a JSON body, and the query string when the call is the
// package itself - those bytes are the whole body, so there is no field to put it in.
import { boundTo } from "../auth/stepup.js";
import type { Readable } from "node:stream";
import type { FastifyInstance } from "fastify";
import { consoleBodies } from "../contracts.js";
import { Refused } from "../services/errors.js";
import { isArchitecture, type Architecture } from "../services/package-architecture.js";
import { addRelease, isVersion, listReleases, receiveReleasePackage } from "../services/releases.js";
import { changeRollout, listRollouts, rolloutTargets, setInOffice, startPackageRollout, startRollout, upgradeCandidates, type RolloutTarget } from "../services/rollouts.js";
import { abilitiesOf, grantedClients } from "../services/grants.js";
import { needsApproval, requestApproval } from "../services/approvals.js";
import { id } from "./fleet-routes.js";
import type { ConsoleApiOptions, Guards } from "./server.js";

export async function upgradeRoutes(app: FastifyInstance, o: ConsoleApiOptions & { guards: Guards }): Promise<void> {
  const asAdmin = (request: Parameters<Guards["role"]>[0]) => o.guards.role(request, "admin");
  const asRolloutRunner = async (request: Parameters<Guards["role"]>[0]) => {
    const u = await o.guards.role(request, "tier1");
    if (!(await abilitiesOf(o.pool, { userId: u.userId, role: u.role })).includes("runRollouts"))
      throw new Refused("ability_required", 403, 'this needs "Run rollouts", granted by an Admin');
    return u;
  };
  app.addContentTypeParser("application/octet-stream", (_request, payload, done) => done(null, payload));
  const version = (request: { params: unknown }): string => {
    const v = (request.params as { version?: unknown }).version;
    if (!isVersion(v)) throw new Refused("not_found", 404, "no such release");
    return v;
  };
  const architecture = (request: { query: unknown }): Architecture => {
    const a = (request.query as { architecture?: unknown }).architecture;
    if (!isArchitecture(a)) throw new Refused("invalid_request", 400, "architecture must be windows-x64 or windows-x86");
    return a;
  };

  app.get("/api/admin/releases", async request => { await asAdmin(request); return listReleases(o.pool); });

  app.post("/api/admin/releases", async (request, reply) => {
    const u = await asAdmin(request);
    if (!o.releases) throw new Refused("unavailable", 503, "no update store is configured");
    const b = consoleBodies.releaseCreate.parse(request.body);
    return reply.code(201).send({ version: await addRelease(o.pool, o.releases.keys, u.userId, b.manifest, b.signature, b.architecture, boundTo(b.stepUpToken, b)) });
  });

  // The package zip for a release just added: no second step-up, but only the release's own Admin, only once, and only the exact bytes the signed manifest names.
  app.put("/api/admin/releases/:version/package", async request => {
    const u = await asAdmin(request);
    if (!o.releases) throw new Refused("unavailable", 503, "no update store is configured");
    if (request.headers["content-type"] !== "application/octet-stream") throw new Refused("invalid_request", 415, "send the file as application/octet-stream");
    const v = version(request);
    const a = architecture(request);
    const owner = (await o.pool.query<{ added_by: string }>("SELECT added_by FROM agent_releases WHERE version = $1 AND architecture = $2", [v, a])).rows[0];
    if (owner && owner.added_by !== u.userId) throw new Refused("not_yours", 403, "only the Admin who added this release can upload its package");
    if (Number(request.headers["content-length"] ?? "0") > o.releases.maxBytes) throw new Refused("too_large", 413, "the package is larger than any release may be");
    return receiveReleasePackage(o.pool, o.releases, u.userId, v, a, request.body as Readable);
  });

  const rolloutScope = async (request: Parameters<Guards["role"]>[0]) => {
    const u = await asRolloutRunner(request);
    return grantedClients(o.pool, { userId: u.userId, role: u.role }, "runRollouts");
  };

  app.get("/api/admin/rollouts", async request => listRollouts(o.pool, await rolloutScope(request)));

  app.get("/api/admin/rollouts/:id", async request => {
    const [rollout] = await listRollouts(o.pool, await rolloutScope(request), id(request));
    if (!rollout) throw new Refused("not_found", 404, "no such rollout");
    return { ...rollout, targets: await rolloutTargets(o.pool, rollout.id) };
  });

  app.post("/api/admin/rollouts", async (request, reply) => {
    const u = await asRolloutRunner(request);
    const b = consoleBodies.rolloutStart.parse(request.body);
    const req = { version: b.version, architecture: b.architecture, pilotCabinetIds: b.pilotCabinetIds.map(x => x.toLowerCase()),
      successRatePercent: b.successRatePercent, failureLimitPercent: b.failureLimitPercent, target: b.target as RolloutTarget | undefined, batches: b.batches };
    const person = { userId: u.userId, role: u.role };
    if (await needsApproval(o.pool, person, "change", req.target))
      return reply.code(202).send({ approvalId: await requestApproval(o.pool, person, "rollout", req, "change", b.reason ?? null, { token: boundTo(b.stepUpToken, b), params: undefined }) });
    return reply.code(201).send({ rolloutId: await startRollout(o.pool, u.userId, req, boundTo(b.stepUpToken, b)) });
  });

  app.post("/api/admin/package-rollouts", async (request, reply) => {
    const u = await asRolloutRunner(request);
    const b = consoleBodies.packageRolloutStart.parse(request.body);
    const req = { packageId: b.packageId.toLowerCase(), pilotCabinetIds: b.pilotCabinetIds.map(x => x.toLowerCase()),
      successRatePercent: b.successRatePercent, failureLimitPercent: b.failureLimitPercent, target: b.target as RolloutTarget | undefined, batches: b.batches };
    const person = { userId: u.userId, role: u.role };
    if (await needsApproval(o.pool, person, "change", req.target))
      return reply.code(202).send({ approvalId: await requestApproval(o.pool, person, "packageRollout", req, "change", b.reason ?? null, { token: boundTo(b.stepUpToken, b), params: undefined }) });
    return reply.code(201).send({ rolloutId: await startPackageRollout(o.pool, u.userId, req, boundTo(b.stepUpToken, b)) });
  });

  for (const action of ["pause", "resume", "stop"] as const)
    app.post(`/api/admin/rollouts/:id/${action}`, async request => {
      const u = await asRolloutRunner(request);
      await changeRollout(o.pool, u.userId, id(request), action, consoleBodies.stepUpOnly.parse(request.body).stepUpToken);
      return { ok: true };
    });

  app.get("/api/admin/upgrade-candidates", async request => upgradeCandidates(o.pool, await rolloutScope(request)));

  app.put("/api/admin/cabinets/:id/in-office", async request => {
    const u = await asAdmin(request);
    const b = consoleBodies.cabinetInOffice.parse(request.body);
    await setInOffice(o.pool, u.userId, id(request), b.inOffice, boundTo(b.stepUpToken, b));
    return { ok: true };
  });
}

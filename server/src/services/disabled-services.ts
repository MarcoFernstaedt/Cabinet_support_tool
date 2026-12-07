// Services a cabinet is held to keep DISABLED (docs/spec plan §5.3/§5.4, the "off" side of keep-services-on/off). The counterpart of
// watched-services (the "on" side): there a list of services must always be running; here a list must be kept disabled, set for the
// fleet, a client, a site or a cabinet, the most specific level with a list winning (null inherits, [] disables nothing). It lives in the
// settings table under scope keys, so no migration was needed — the same approach as the USB watch and USB power policies.
//
// This is the policy and its display. Applying it by hand uses the already-approved service.control (stop) and service.setStartType
// (disabled) operations — the Configure "expected vs current, with Apply" model. From PR 5 the agent's broker also holds this list
// automatically (put-back) from the Admin-signed enforcement policy, under the same safeguards the resolved read surfaces here: the
// agent is never asked to disable a service on a cabinet recorded as a sync cabinet, nor one that is also kept running (a conflict).
//
// Levels (most specific wins): cabinet, site, client, role, then fleet. The role level — services.disabled.role.<role>, added in PR 5
// (decision-log "Enforcement engine (§5.4)", confirmed 2026-12-05) — is the fleet-wide-but-role-scoped default, e.g. "SQL kept disabled
// on every satellite", set in one place by an Admin and narrowed per client/site/cabinet where a cabinet needs the service running.
// It reuses the watched-services role *key* pattern (services.X.role.<role>), but sits just ABOVE the fleet default here (a role is a
// subset of the fleet, so it refines it), whereas watched-services keeps its role list — which is baseline-derived, not hand-set — as
// the widest floor. The one deliberate difference keeps "SQL disabled on satellites" working even when a fleet list is also set.
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { parseJson, removeSetting, upsertSetting } from "./settings.js";
import { watchLevels } from "./watched-services.js";

export type DisableLevel = "fleet" | "client" | "site" | "cabinet";
/** The three cabinet roles; a role-level kept-disabled list is keyed by one of these. */
export const CABINET_ROLES = ["sync", "satellite", "standalone"] as const;
export type CabinetRole = (typeof CABINET_ROLES)[number];

export interface DisabledLevels {
  cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null; role: string[] | null;
  /** The list that applies (the most specific level with one), and where it comes from. */
  effective: string[]; source: DisableLevel | "role" | "none";
  /** True when the cabinet's role is sync: a kept-disabled list is never applied there (the safeguard). */
  syncCabinet: boolean;
  /** Names that are also kept running on this cabinet (watched-services): a contradiction the console shows and never applies. */
  conflicts: string[];
}

const FLEET_KEY = "services.disabled";
/** Where one client's, site's or cabinet's own kept-disabled list is stored. The id is lower-cased so it matches the resolver's SQL. */
export const scopeKey = (level: "client" | "site" | "cabinet", id: string): string => `${FLEET_KEY}.${level}.${id.toLowerCase()}`;
/** Where a role's kept-disabled list is stored. Unlike the watched role list (baseline-derived), an Admin sets this one directly. */
export const roleDisableKey = (role: string): string => `${FLEET_KEY}.role.${role}`;

/** A Windows service key name as the contract allows one (common.schema.json serviceName); anything else is never stored or sent. */
const SERVICE_NAME = /^[A-Za-z0-9_.$-](?:[A-Za-z0-9_.$ -]{0,78}[A-Za-z0-9_.$-])?$/;
const MAX_DISABLED = 16;
const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The level that applies: the most specific one with a list (cabinet, site, client, the role default, then the fleet default). */
export function effectiveDisabled(levels: { cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null; role?: string[] | null }): { effective: string[]; source: DisableLevel | "role" | "none" } {
  const all = { ...levels, role: levels.role ?? null };
  for (const level of ["cabinet", "site", "client", "role", "fleet"] as const)
    if (all[level] !== null) return { effective: all[level]!, source: level };
  return { effective: [], source: "none" };
}

const asList = (v: unknown): string[] | null => (Array.isArray(v) ? v as string[] : null);

/**
 * For one cabinet: the kept-disabled list at each level, the one that applies, whether the cabinet is a sync cabinet (never disabled), and
 * any service that is both kept disabled and kept running (a contradiction the console must not apply). A cabinet that does not exist, or
 * was removed, is not found.
 */
export async function disabledLevels(db: Queryable, cabinetId: string): Promise<DisabledLevels> {
  const r = (await db.query<{ role: string; kd: string | null; sd: string | null; cd: string | null; fd: string | null; rd: string | null }>(
    `SELECT k.role AS role,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.cabinet.', LOWER(CONVERT(nvarchar(36), k.id)))) AS kd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.site.', LOWER(CONVERT(nvarchar(36), s.id)))) AS sd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.client.', LOWER(CONVERT(nvarchar(36), c.id)))) AS cd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = $2) AS fd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.role.', k.role)) AS rd
       FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients c ON c.id = s.client_id
      WHERE k.id = $1 AND k.status <> 'removed'`, [cabinetId, FLEET_KEY])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such cabinet");
  const levels = { cabinet: asList(parseJson<unknown>(r.kd)), site: asList(parseJson<unknown>(r.sd)), client: asList(parseJson<unknown>(r.cd)), fleet: asList(parseJson<unknown>(r.fd)), role: asList(parseJson<unknown>(r.rd)) };
  const { effective, source } = effectiveDisabled(levels);
  // The services the cabinet keeps running: a name on both lists cannot be both, so the console shows it and never applies the disable.
  const watched = (await watchLevels(db, cabinetId)).effective.map(n => n.toLowerCase());
  const conflicts = effective.filter(n => watched.includes(n.toLowerCase()));
  return { ...levels, effective, source, syncCabinet: r.role === "sync", conflicts };
}

/** One level's own kept-disabled list (null: it inherits), for a client's, a site's or the fleet's editor. */
export async function disabledForScope(db: Queryable, level: "client" | "site", id: string): Promise<{ own: string[] | null; client: string[] | null; fleet: string[] | null }> {
  const fleet = asList((await db.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [FLEET_KEY])).rows[0]?.value ?? null);
  if (level === "client") {
    const exists = (await db.query("SELECT 1 AS x FROM clients WHERE id = $1 AND removed_at IS NULL", [id])).rows.length > 0;
    if (!exists) throw new Refused("not_found", 404, "no such client");
    const own = asList(parseJson<unknown>((await db.query<{ value: string | null }>("SELECT [value] FROM settings WHERE [key] = $1", [scopeKey("client", id)])).rows[0]?.value ?? null));
    return { own, client: null, fleet };
  }
  const site = (await db.query<{ client: string }>("SELECT LOWER(CONVERT(nvarchar(36), client_id)) AS client FROM sites WHERE id = $1 AND removed_at IS NULL", [id])).rows[0];
  if (!site) throw new Refused("not_found", 404, "no such site");
  const own = asList(parseJson<unknown>((await db.query<{ value: string | null }>("SELECT [value] FROM settings WHERE [key] = $1", [scopeKey("site", id)])).rows[0]?.value ?? null));
  const client = asList(parseJson<unknown>((await db.query<{ value: string | null }>("SELECT [value] FROM settings WHERE [key] = $1", [`${FLEET_KEY}.client.${site.client}`])).rows[0]?.value ?? null));
  return { own, client, fleet };
}

/** The fleet-default kept-disabled list (null: nothing is kept disabled fleet-wide). */
export async function disabledFleet(db: Queryable): Promise<string[] | null> {
  return asList((await db.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [FLEET_KEY])).rows[0]?.value ?? null);
}

/**
 * Sets one level's kept-disabled list (null: inherit). The names were checked against the disabled-services contract by the route; they are
 * checked again here (defence in depth, as watched-services does) before the database is touched, and a non-fleet scope must exist.
 */
export async function setDisabled(pool: Pool, userId: string, level: DisableLevel, id: string, names: string[] | null): Promise<void> {
  if (names !== null && (!Array.isArray(names) || names.length > MAX_DISABLED || new Set(names.map(n => n.toLowerCase())).size !== names.length || !names.every(n => typeof n === "string" && SERVICE_NAME.test(n))))
    throw new Refused("invalid_request", 400, `a kept-disabled list is null or at most ${MAX_DISABLED} different service names`);
  if (level !== "fleet" && !LEVEL_ID.test(id)) throw new Refused("invalid_request", 400, `the ${level} must be a uuid`);
  await transaction(pool, async c => {
    if (level === "fleet") {
      if (names === null) await removeSetting(c, FLEET_KEY);
      else await upsertSetting(c, FLEET_KEY, names, userId);
    } else {
      const found = level === "client" ? await c.query("SELECT 1 AS x FROM clients WHERE id = $1 AND removed_at IS NULL", [id])
        : level === "site" ? await c.query("SELECT 1 AS x FROM sites WHERE id = $1 AND removed_at IS NULL", [id])
        : await c.query("SELECT 1 AS x FROM cabinets WHERE id = $1 AND status <> 'removed'", [id]);
      if (found.rows.length !== 1) throw new Refused("not_found", 404, `no such ${level}`);
      if (names === null) await removeSetting(c, scopeKey(level, id));
      else await upsertSetting(c, scopeKey(level, id), names, userId);
    }
    await audit(c, { actorKind: "user", actorId: userId, action: "service.disabled.set", ...(level === "fleet" ? {} : { targetKind: level, targetId: id }),
      outcome: "succeeded", details: { level, names } });
  });
}

/** A role's own kept-disabled list (null: nothing is kept disabled for the role) and the fleet default, for the role editor. */
export async function disabledRole(db: Queryable, role: string): Promise<{ role: CabinetRole; own: string[] | null; fleet: string[] | null }> {
  if (!(CABINET_ROLES as readonly string[]).includes(role)) throw new Refused("not_found", 404, "no such role");
  const own = asList(parseJson<unknown>((await db.query<{ value: string | null }>("SELECT [value] FROM settings WHERE [key] = $1", [roleDisableKey(role)])).rows[0]?.value ?? null));
  const fleet = await disabledFleet(db);
  return { role: role as CabinetRole, own, fleet };
}

/**
 * Sets a role's kept-disabled list (null: the role keeps nothing disabled, so cabinets of that role fall back to the fleet default).
 * Admin only (the route checks the role). The names are re-checked here (defence in depth) before the database is touched, exactly as
 * setDisabled does. A role-level list is the fleet-wide-but-role-scoped standard, e.g. "SQL kept disabled on every satellite".
 */
export async function setDisabledRole(pool: Pool, userId: string, role: string, names: string[] | null): Promise<void> {
  if (!(CABINET_ROLES as readonly string[]).includes(role)) throw new Refused("invalid_request", 400, "a role is sync, satellite or standalone");
  if (names !== null && (!Array.isArray(names) || names.length > MAX_DISABLED || new Set(names.map(n => n.toLowerCase())).size !== names.length || !names.every(n => typeof n === "string" && SERVICE_NAME.test(n))))
    throw new Refused("invalid_request", 400, `a kept-disabled list is null or at most ${MAX_DISABLED} different service names`);
  await transaction(pool, async c => {
    if (names === null) await removeSetting(c, roleDisableKey(role));
    else await upsertSetting(c, roleDisableKey(role), names, userId);
    await audit(c, { actorKind: "user", actorId: userId, action: "service.disabled.set", outcome: "succeeded", details: { level: "role", role, names } });
  });
}

// Services a cabinet is held to keep DISABLED (docs/spec plan §5.3/§5.4, the "off" side of keep-services-on/off). The counterpart of
// watched-services (the "on" side): there a list of services must always be running; here a list must be kept disabled, set for the
// fleet, a client, a site or a cabinet, the most specific level with a list winning (null inherits, [] disables nothing). It lives in the
// settings table under scope keys, so no migration was needed — the same approach as the USB watch and USB power policies.
//
// This is the policy and its display only. Applying it uses the already-approved service.control (stop) and service.setStartType
// (disabled) operations by hand — the Configure "expected vs current, with Apply" model — so there is no new agent code here. The agent is
// never asked to disable a service on a cabinet recorded as a sync cabinet (a safeguard the resolved read surfaces so the console refuses
// Apply there). Automatic agent-side enforcement (put-back), the server-signed role policy and the handover holds of §5.4 are a separate,
// later build, recorded in docs/spec/09-open-decisions.md.
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { parseJson, removeSetting, upsertSetting } from "./settings.js";
import { watchLevels } from "./watched-services.js";

export type DisableLevel = "fleet" | "client" | "site" | "cabinet";

export interface DisabledLevels {
  cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null;
  /** The list that applies (the most specific level with one), and where it comes from. */
  effective: string[]; source: DisableLevel | "none";
  /** True when the cabinet's role is sync: a kept-disabled list is never applied there (the safeguard). */
  syncCabinet: boolean;
  /** Names that are also kept running on this cabinet (watched-services): a contradiction the console shows and never applies. */
  conflicts: string[];
}

const FLEET_KEY = "services.disabled";
/** Where one client's, site's or cabinet's own kept-disabled list is stored. The id is lower-cased so it matches the resolver's SQL. */
export const scopeKey = (level: "client" | "site" | "cabinet", id: string): string => `${FLEET_KEY}.${level}.${id.toLowerCase()}`;

/** A Windows service key name as the contract allows one (common.schema.json serviceName); anything else is never stored or sent. */
const SERVICE_NAME = /^[A-Za-z0-9_.$-](?:[A-Za-z0-9_.$ -]{0,78}[A-Za-z0-9_.$-])?$/;
const MAX_DISABLED = 16;
const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The level that applies: the most specific one with a list. */
export function effectiveDisabled(levels: { cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null }): { effective: string[]; source: DisableLevel | "none" } {
  for (const level of ["cabinet", "site", "client", "fleet"] as const)
    if (levels[level] !== null) return { effective: levels[level]!, source: level };
  return { effective: [], source: "none" };
}

const asList = (v: unknown): string[] | null => (Array.isArray(v) ? v as string[] : null);

/**
 * For one cabinet: the kept-disabled list at each level, the one that applies, whether the cabinet is a sync cabinet (never disabled), and
 * any service that is both kept disabled and kept running (a contradiction the console must not apply). A cabinet that does not exist, or
 * was removed, is not found.
 */
export async function disabledLevels(db: Queryable, cabinetId: string): Promise<DisabledLevels> {
  const r = (await db.query<{ role: string; kd: string | null; sd: string | null; cd: string | null; fd: string | null }>(
    `SELECT k.role AS role,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.cabinet.', LOWER(CONVERT(nvarchar(36), k.id)))) AS kd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.site.', LOWER(CONVERT(nvarchar(36), s.id)))) AS sd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.disabled.client.', LOWER(CONVERT(nvarchar(36), c.id)))) AS cd,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = $2) AS fd
       FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients c ON c.id = s.client_id
      WHERE k.id = $1 AND k.status <> 'removed'`, [cabinetId, FLEET_KEY])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such cabinet");
  const levels = { cabinet: asList(parseJson<unknown>(r.kd)), site: asList(parseJson<unknown>(r.sd)), client: asList(parseJson<unknown>(r.cd)), fleet: asList(parseJson<unknown>(r.fd)) };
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

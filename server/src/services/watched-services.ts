// Watched services (docs/spec/05-server-spec.md "Watched services"): the services a cabinet keeps running, set for the
// fleet, a client, a site or a cabinet. The most specific level with a list wins; null inherits, [] watches nothing.
// Tier 2 and up set them with a confirmation click; every change is audited. The list reaches the agent with each
// heartbeat answer, and the broker does the restarting.
import { audit, safeJson, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { parseJson, removeSetting, upsertSetting } from "./settings.js";

export type WatchLevel = "fleet" | "client" | "site" | "cabinet";
/**
 * `role` is the widest level and is never set by hand (F7.R4, decision-log D34): it is the services the cabinet's role baseline requires
 * running, stored when that baseline is approved (roleWatched). As with every level, the most specific one with a list wins.
 */
export interface WatchLevels { cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null; role: string[] | null;
  effective: string[]; source: WatchLevel | "role" | "none" }

const FLEET_KEY = "services.watched";
/** Where a role's watched services are kept, derived from its approved baseline. */
export const roleWatchKey = (role: string): string => `services.watched.role.${role}`;
/** A Windows service key name as the contract allows one (common.schema.json serviceName); anything else is not sent to a cabinet. */
const SERVICE_NAME = /^[A-Za-z0-9_.$-](?:[A-Za-z0-9_.$ -]{0,78}[A-Za-z0-9_.$-])?$/;
const MAX_WATCHED = 16;

/**
 * The services a role baseline requires running: required `services` items that are present, or matched without asking for them to be
 * stopped or disabled. Sorted, at most 16 (the heartbeat contract's limit), and only names the contract accepts.
 */
export function roleWatched(content: { items: { category: string; key: string; mode: string; required?: boolean; expect?: Record<string, unknown> | null }[] }): string[] {
  const names = content.items.filter(i => i.category === "services" && i.required === true && i.key.startsWith("service:")
      && (i.mode === "present" || (i.mode === "match" && i.expect?.state !== "stopped" && i.expect?.startType !== "disabled")))
    .map(i => i.key.slice("service:".length)).filter(n => SERVICE_NAME.test(n));
  return [...new Set(names)].sort((a, b) => a.localeCompare(b)).slice(0, MAX_WATCHED);
}

export async function watchLevels(db: Queryable, cabinetId: string): Promise<WatchLevels> {
  // The columns are named k, s, c, f here, which the data layer does not parse as JSON, so they are parsed below.
  const r = (await db.query<{ k: string | null; s: string | null; c: string | null; f: string | null; r: string | null }>(
    `SELECT k.watched_services AS k, s.watched_services AS s, c.watched_services AS c,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = $2) AS f,
            (SELECT TOP (1) [value] FROM settings WHERE [key] = CONCAT('services.watched.role.', k.role)) AS r
       FROM cabinets k JOIN sites s ON s.id = k.site_id JOIN clients c ON c.id = s.client_id WHERE k.id = $1`, [cabinetId, FLEET_KEY])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such cabinet");
  const fleet = parseJson<unknown>(r.f), role = parseJson<unknown>(r.r);
  return effectiveWatched({ cabinet: parseJson<string[]>(r.k), site: parseJson<string[]>(r.s), client: parseJson<string[]>(r.c),
    fleet: Array.isArray(fleet) ? fleet as string[] : null, role: Array.isArray(role) ? role as string[] : null });
}

/** The watched list at the selected scope, before overrides on individual cabinets. */
export async function watchedForScope(db: Queryable, scopes: { client?: string; site?: string; role?: string }): Promise<WatchLevels> {
  const names = async (table: "clients" | "sites", id: string | undefined) =>
    id ? (await db.query<{ names: unknown }>(`SELECT watched_services AS names FROM ${table} WHERE id = $1`, [id])).rows[0]?.names : null;
  const setting = async (key: string) => (await db.query<{ value: unknown }>(
    "SELECT [value] FROM settings WHERE [key] = $1", [key])).rows[0]?.value;
  const list = (value: unknown) => {
    const parsed = parseJson<unknown>(value);
    return Array.isArray(parsed) ? parsed as string[] : null;
  };
  return effectiveWatched({
    cabinet: null, site: list(await names("sites", scopes.site)), client: list(await names("clients", scopes.client)),
    fleet: list(await setting(FLEET_KEY)), role: scopes.role ? list(await setting(roleWatchKey(scopes.role))) : null,
  });
}

/** The level that applies: the most specific one with a list (also used by the heartbeat, which reads the levels in its own statement). */
export function effectiveWatched(given: { cabinet: string[] | null; site: string[] | null; client: string[] | null; fleet: string[] | null; role?: string[] | null }): WatchLevels {
  const levels = { ...given, role: given.role ?? null };
  for (const level of ["cabinet", "site", "client", "fleet", "role"] as const)
    if (levels[level] !== null) return { ...levels, effective: levels[level]!, source: level };
  return { ...levels, effective: [], source: "none" };
}

const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Writes one client's, site's or cabinet's own watched-services list (null: it inherits the level above), in the caller's transaction.
 * This module owns the watched_services column of all three (F21.R2, decision-log D120): the console's list editor writes it here, and so
 * does switching a client's fingerprint scanner on or off (client-scanner.ts). The level, the id and every name (the watched-services
 * contract's rule, at most 16) are checked before the database is touched. Returns whether a live client, site or cabinet took it.
 */
export async function writeWatchedServices(c: Queryable, level: "client" | "site" | "cabinet", id: string, names: readonly string[] | null): Promise<boolean> {
  if (level !== "client" && level !== "site" && level !== "cabinet") throw new Error("a watched list is a client's, a site's or a cabinet's");
  if (typeof id !== "string" || !LEVEL_ID.test(id)) throw new Error(`the ${level} must be a uuid`);
  if (names !== null && (!Array.isArray(names) || names.length > MAX_WATCHED || !names.every(n => typeof n === "string" && SERVICE_NAME.test(n))))
    throw new Error(`a watched list is null or at most ${MAX_WATCHED} service names`);
  const value = names === null ? null : safeJson(names);
  // One fixed statement per level, so the table each writes is in the text (table-ownership.test.ts reads it).
  const r = level === "client" ? await c.query("UPDATE clients SET watched_services = $2 WHERE id = $1 AND removed_at IS NULL", [id, value])
    : level === "site" ? await c.query("UPDATE sites SET watched_services = $2 WHERE id = $1 AND removed_at IS NULL", [id, value])
    : await c.query("UPDATE cabinets SET watched_services = $2 WHERE id = $1 AND status <> 'removed'", [id, value]);
  return r.rowCount === 1;
}

/** Sets one level's list (null: inherit). The names were checked against the watched-services contract by the route. */
export async function setWatched(pool: Pool, userId: string, level: WatchLevel, id: string, names: string[] | null): Promise<void> {
  await transaction(pool, async c => {
    if (level === "fleet") {
      if (names === null) await removeSetting(c, FLEET_KEY);
      else await upsertSetting(c, FLEET_KEY, names, userId);
    } else {
      if (!(await writeWatchedServices(c, level, id, names))) throw new Refused("not_found", 404, `no such ${level}`);
    }
    await audit(c, { actorKind: "user", actorId: userId, action: "watch.set", ...(level === "fleet" ? {} : { targetKind: level, targetId: id }),
      outcome: "succeeded", details: { level, names } });
  });
}

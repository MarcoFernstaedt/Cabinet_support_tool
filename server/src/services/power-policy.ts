// USB power management policy (plan to completion, section 5.5). Windows' USB selective suspend can switch a port off to
// save power and drop a fingerprint scanner or cash drawer until it is touched; the fleet keeps it off, with client and
// site exceptions. This module stores and resolves the policy only — the expected value the console shows beside a
// cabinet's live USB selective suspend reading (power.status), and that the already-approved power.set operation turns
// off. It writes no command and changes nothing on a cabinet.
//
// The policy lives in the settings table (key `power.usbSuspendOff` for the fleet, `power.usbSuspendOff.client.<id>` and
// `power.usbSuspendOff.site.<id>` otherwise, value `{ keepOff: boolean }`), which already has a JSON check on the value,
// so no migration is needed. The most specific level with a value wins; with nothing set anywhere the fleet default is
// "keep off", the platform's recommendation (recorded in docs/spec/09-open-decisions.md).
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { parseJson, removeSetting, upsertSetting } from "./settings.js";
import { ROLE_RANK, type Role } from "./roles.js";

export type UsbPowerLevel = "fleet" | "client" | "site";
export type UsbPowerSource = UsbPowerLevel | "default";

const FLEET_KEY = "power.usbSuspendOff";
const scopeKey = (level: "client" | "site", id: string): string => `${FLEET_KEY}.${level}.${id.toLowerCase()}`;
const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** With nothing set anywhere, the platform keeps USB selective suspend off (section 5.5's fleet default). */
export const USB_SUSPEND_OFF_DEFAULT = true;

export interface UsbPowerLevels {
  /** Each level's own stored value (true = keep off, false = allow), or null when it sets nothing. */
  site: boolean | null; client: boolean | null; fleet: boolean | null;
  /** Whether USB selective suspend must be kept off, and the most specific level that decided it. */
  keepOff: boolean; source: UsbPowerSource;
}

/** The boolean a stored `{ keepOff }` row holds, or null when the row is empty or does not have that shape. */
const storedKeepOff = (raw: unknown): boolean | null => {
  const v = parseJson<{ keepOff?: unknown }>(raw);
  return v !== null && typeof v === "object" && typeof v.keepOff === "boolean" ? v.keepOff : null;
};

/** Resolves {site, client, fleet} stored values into the one that applies, most specific first, else the built-in default. */
function resolve(site: boolean | null, client: boolean | null, fleet: boolean | null): UsbPowerLevels {
  const source: UsbPowerSource = site !== null ? "site" : client !== null ? "client" : fleet !== null ? "fleet" : "default";
  const keepOff = site ?? client ?? fleet ?? USB_SUSPEND_OFF_DEFAULT;
  return { site, client, fleet, keepOff, source };
}

/** The fleet value on its own (null when unset). */
async function fleetKeepOff(db: Queryable): Promise<boolean | null> {
  return storedKeepOff((await db.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [FLEET_KEY])).rows[0]?.value ?? null);
}

/** The policy that applies to one cabinet, resolved through its site and client to the fleet default. */
export async function usbPowerForCabinet(db: Queryable, cabinetId: string): Promise<UsbPowerLevels> {
  const r = (await db.query<{ site: unknown; client: unknown; fleet: unknown }>(
    `SELECT (SELECT [value] FROM settings WHERE [key] = CONCAT('${FLEET_KEY}.site.', LOWER(CONVERT(nvarchar(36), k.site_id)))) AS site,
            (SELECT [value] FROM settings WHERE [key] = CONCAT('${FLEET_KEY}.client.', LOWER(CONVERT(nvarchar(36), s.client_id)))) AS client,
            (SELECT [value] FROM settings WHERE [key] = '${FLEET_KEY}') AS fleet
       FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.id = $1 AND k.status <> 'removed'`, [cabinetId])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such cabinet");
  return resolve(storedKeepOff(r.site), storedKeepOff(r.client), storedKeepOff(r.fleet));
}

/** A site's own value, its client's and the fleet's, and the one that applies — for the site's policy editor. */
export async function usbPowerForSite(db: Queryable, siteId: string): Promise<UsbPowerLevels> {
  const r = (await db.query<{ site: unknown; client: unknown; fleet: unknown }>(
    `SELECT (SELECT [value] FROM settings WHERE [key] = CONCAT('${FLEET_KEY}.site.', LOWER(CONVERT(nvarchar(36), s.id)))) AS site,
            (SELECT [value] FROM settings WHERE [key] = CONCAT('${FLEET_KEY}.client.', LOWER(CONVERT(nvarchar(36), s.client_id)))) AS client,
            (SELECT [value] FROM settings WHERE [key] = '${FLEET_KEY}') AS fleet
       FROM sites s WHERE s.id = $1 AND s.removed_at IS NULL`, [siteId])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such site");
  return resolve(storedKeepOff(r.site), storedKeepOff(r.client), storedKeepOff(r.fleet));
}

/** A client's own value and the fleet's, and the one that applies — for the client's policy editor (a client has no site to resolve). */
export async function usbPowerForClient(db: Queryable, clientId: string): Promise<{ client: boolean | null; fleet: boolean | null; keepOff: boolean; source: "client" | "fleet" | "default" }> {
  const r = (await db.query<{ client: unknown; fleet: unknown }>(
    `SELECT (SELECT [value] FROM settings WHERE [key] = CONCAT('${FLEET_KEY}.client.', LOWER(CONVERT(nvarchar(36), c.id)))) AS client,
            (SELECT [value] FROM settings WHERE [key] = '${FLEET_KEY}') AS fleet
       FROM clients c WHERE c.id = $1 AND c.removed_at IS NULL`, [clientId])).rows[0];
  if (!r) throw new Refused("not_found", 404, "no such client");
  const client = storedKeepOff(r.client), fleet = storedKeepOff(r.fleet);
  const resolved = resolve(null, client, fleet);
  return { client, fleet, keepOff: resolved.keepOff, source: resolved.source === "site" ? "client" : resolved.source };
}

/** The fleet policy on its own, and what applies (the default when unset). */
export async function usbPowerFleet(db: Queryable): Promise<{ fleet: boolean | null; keepOff: boolean; source: "fleet" | "default" }> {
  const fleet = await fleetKeepOff(db);
  return { fleet, keepOff: fleet ?? USB_SUSPEND_OFF_DEFAULT, source: fleet !== null ? "fleet" : "default" };
}

function assertAdmin(role: string): void {
  if (ROLE_RANK[role as Role] !== ROLE_RANK.admin) throw new Refused("forbidden", 403, "only an Admin changes the USB power policy");
}

/**
 * Sets one scope's USB power policy (null clears it, so the level above applies again): an Admin only. The scope must
 * exist. The change and its audit entry commit together. It is a configuration preference and is easily reversed, so,
 * like the time-zone and clock-tolerance defaults, it needs no authenticator code.
 */
export async function setUsbPower(pool: Pool, user: { userId: string; role: string }, level: UsbPowerLevel, scopeId: string | null, keepOff: boolean | null): Promise<void> {
  assertAdmin(user.role);
  if (keepOff !== null && typeof keepOff !== "boolean") throw new Refused("invalid_request", 400, "keepOff is true, false or null");
  if (level !== "fleet" && (typeof scopeId !== "string" || !LEVEL_ID.test(scopeId))) throw new Refused("invalid_request", 400, `a ${level} policy needs an id`);
  await transaction(pool, async c => {
    if (level !== "fleet") {
      const table = level === "client" ? "clients" : "sites";
      const r = await c.query(`SELECT 1 AS x FROM ${table} WHERE id = $1 AND removed_at IS NULL`, [scopeId]);
      if (r.rowCount !== 1) throw new Refused("not_found", 404, `no such ${level}`);
    }
    const before = level === "fleet" ? await fleetKeepOff(c)
      : storedKeepOff((await c.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [scopeKey(level, scopeId!)])).rows[0]?.value ?? null);
    const key = level === "fleet" ? FLEET_KEY : scopeKey(level, scopeId!);
    if (keepOff === null) await removeSetting(c, key);
    else await upsertSetting(c, key, { keepOff }, user.userId);
    await audit(c, { actorKind: "user", actorId: user.userId, action: "power.usb_suspend", ...(level === "fleet" ? {} : { targetKind: level, targetId: scopeId! }),
      outcome: "succeeded", details: { level, before, keepOff } });
  });
}

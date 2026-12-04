// The fleet's drawer-link addresses (fleet-management plan, PR 1). A drawer reaches the cabinet over a spoofed Ethernet link that
// Windows lists on an unidentified network with a fixed address; every cabinet's drawer uses one of a small, known set of these
// addresses. The owner's answer (2026-12-04): there is a primary one (172.23.0.1, mask 255.255.255.0) and at least a second, and the
// set may grow, so the list is console-managed rather than a constant in the code. A cabinet whose Ethernet adapter holds one of
// these addresses is green.
//
// This is the list and its resolution only. It changes nothing on a cabinet: the drawer check (console/src/lib/drawer.ts) and the
// network diagnosis (server/src/diagnose/network-findings.ts) read it to decide what counts as the drawer link and whether it is as it
// should be, and the replacement re-apply uses the old cabinet's own drawer address. It lives in the settings table under one fleet
// key, value `[{ address, prefixLength }]`, which already has a JSON check, so no migration is needed. An Admin sets it.
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { parseJson, removeSetting, upsertSetting } from "./settings.js";
import { DEFAULT_DRAWER_ADDRESSES, type DrawerAddress } from "../diagnose/network-findings.js";

export { DEFAULT_DRAWER_ADDRESSES, type DrawerAddress };

const KEY = "drawer.addresses";
const MAX = 16;
/** An IPv4 address in dotted form, each octet 0..255. No regular expressions touch cabinet input; this validates console input only. */
const IPV4 = /^(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])){3}$/;

/** One stored entry, or null when it is not an `{ address, prefixLength }` with a valid IPv4 address and a 1..32 prefix. */
function one(v: unknown): DrawerAddress | null {
  if (v === null || typeof v !== "object") return null;
  const o = v as { address?: unknown; prefixLength?: unknown };
  if (typeof o.address !== "string" || !IPV4.test(o.address)) return null;
  // 1..32, like network.setIp: a /0 would make isDrawerAddress match every address, so the whole fleet reads as drawer.
  if (typeof o.prefixLength !== "number" || !Number.isInteger(o.prefixLength) || o.prefixLength < 1 || o.prefixLength > 32) return null;
  return { address: o.address, prefixLength: o.prefixLength };
}

/** The stored list with the invalid entries dropped, or null when nothing (valid) is stored. */
function stored(raw: unknown): DrawerAddress[] | null {
  const v = parseJson<unknown>(raw);
  if (!Array.isArray(v)) return null;
  const list = v.map(one).filter((x): x is DrawerAddress => x !== null);
  return list.length > 0 ? list : null;
}

/** The fleet's drawer addresses: what an Admin stored, else the built-in default (never empty). For the drawer check and the diagnosis. */
export async function getDrawerAddresses(db: Queryable): Promise<DrawerAddress[]> {
  return stored((await db.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [KEY])).rows[0]?.value ?? null)
    ?? DEFAULT_DRAWER_ADDRESSES.map(a => ({ ...a }));
}

/** The list and whether it is the Admin's or the built-in default, for the editor. */
export async function drawerAddresses(db: Queryable): Promise<{ addresses: DrawerAddress[]; source: "fleet" | "default" }> {
  const own = stored((await db.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [KEY])).rows[0]?.value ?? null);
  return own ? { addresses: own, source: "fleet" } : { addresses: DEFAULT_DRAWER_ADDRESSES.map(a => ({ ...a })), source: "default" };
}

/**
 * Sets the fleet's drawer addresses (an empty list clears the Admin's list, so the built-in default applies again): an Admin only. The
 * entries were checked against the drawer-addresses contract by the route; they are checked again here (defence in depth) before the
 * database is touched. It is an easily-reversed configuration preference that changes nothing on a cabinet, so, like the time-zone and
 * USB power defaults, it needs no authenticator code.
 */
export async function setDrawerAddresses(pool: Pool, userId: string, addresses: DrawerAddress[]): Promise<void> {
  if (!Array.isArray(addresses) || addresses.length > MAX || addresses.some(a => one(a) === null))
    throw new Refused("invalid_request", 400, `a drawer-address list is at most ${MAX} entries of an IPv4 address and a 1..32 prefix`);
  const seen = new Set(addresses.map(a => `${a.address}/${a.prefixLength}`));
  if (seen.size !== addresses.length) throw new Refused("invalid_request", 400, "the drawer-address list has a duplicate entry");
  await transaction(pool, async c => {
    const before = stored((await c.query<{ value: unknown }>("SELECT [value] FROM settings WHERE [key] = $1", [KEY])).rows[0]?.value ?? null);
    if (addresses.length === 0) await removeSetting(c, KEY);
    else await upsertSetting(c, KEY, addresses, userId);
    await audit(c, { actorKind: "user", actorId: userId, action: "drawer.addresses.set", outcome: "succeeded", details: { before, addresses } });
  });
}

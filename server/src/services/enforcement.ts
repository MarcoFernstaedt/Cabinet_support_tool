// The enforcement engine's desired-state foundation (fleet-management plan, PR 4; docs/spec/09-open-decisions.md "Enforcement engine
// (§5.4)"). It resolves, per cabinet, the enforceable standards — the ones the agent will be told to hold at their desired value — from
// the standards resolvers already in the codebase (watched-services.ts, disabled-services.ts, firewall-policy.ts, power-policy.ts),
// each with its desired value, the level it comes from, and a mode.
//
// The mode is "hold" by default (the agent puts the setting back) and can be set to "observe" (show drift and alert, do not put back)
// per category at the fleet, a client, a site or a cabinet, the most specific level winning, in the settings table (no migration).
// Kept-running services (services.watched) are the one exception: the service watcher keeps them running and the broker never puts them
// back, so that category has no hold/observe choice — it stays in the resolved policy for the console to show, but its mode is fixed. A
// content hash over everything the signed document will carry — the resolved items, the sync-cabinet flag and the conflicts — is the
// policy revision the document carries and the agent acknowledges (PR 5), so two documents that differ in any of those hash differently.
//
// Network is not in this model at all: no network standard is ever enforced (the owner's observe-only decision). This module only reads
// and resolves; nothing here changes a cabinet, signs a document, or touches the agent — that is PR 5.
import { createHash } from "node:crypto";
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { removeSetting, upsertSetting } from "./settings.js";
import { watchLevels } from "./watched-services.js";
import { disabledLevels } from "./disabled-services.js";
import { cabinetPolicy, switchesFor } from "./firewall-policy.js";
import { usbPowerForCabinet } from "./power-policy.js";

/** The standards the engine can hold. Network is deliberately not here. A category added here is one the agent will enforce. */
export const ENFORCEABLE = ["services.watched", "services.disabled", "firewall.policy", "usb.suspendOff"] as const;
export type EnforceCategory = (typeof ENFORCEABLE)[number];
export type Mode = "hold" | "observe";
export type ModeLevel = "fleet" | "client" | "site" | "cabinet";
export const DEFAULT_MODE: Mode = "hold";

/**
 * The categories whose mode an Admin can switch between hold and observe. Kept-running services (services.watched) are deliberately not
 * here: the service watcher keeps them running and the broker never puts them back, so there is no hold/observe choice to make. The
 * category stays in ENFORCEABLE (and in the signed document) so the console can show its desired value, but its mode is fixed at the
 * default and setEnforcementMode refuses it.
 */
export const MODE_SETTABLE: readonly EnforceCategory[] = ["services.disabled", "firewall.policy", "usb.suspendOff"];

/** One resolved standard: its desired value, where that value comes from, and whether it is held or only observed. */
export interface EnforceItem {
  category: EnforceCategory;
  mode: Mode;
  /** The level the mode comes from ("default" when nothing overrides the built-in hold). */
  modeSource: ModeLevel | "default";
  /** The desired value, shaped per category: string[] for the service lists, the three switches for the firewall, boolean for USB. */
  desired: string[] | { domain: boolean; private: boolean; public: boolean } | boolean;
  /** Where the desired value comes from (the existing resolvers' own source), or "none"/"default" when nothing is set. */
  source: string;
}

export interface EnforcementPolicy {
  cabinet: { id: string; name: string; role: string };
  /** Network is never enforced; stated so a reader of the policy is not left wondering where it went. */
  network: "observe-only";
  items: EnforceItem[];
  /** Kept-disabled is never applied on a sync cabinet; the broker (PR 5) honours this. */
  syncCabinet: boolean;
  /** Services that are both kept-running and kept-disabled: a contradiction never enforced either way. */
  conflicts: string[];
  /** A stable hash of the held standards and their desired values: the revision the signed document carries (PR 5). */
  revision: string;
}

const MODE_KEY = (category: EnforceCategory) => `enforcement.mode.${category}`;
/** Where one client's, site's or cabinet's own mode override for a category is stored. The id is lower-cased to match the resolver's SQL. */
export const modeScopeKey = (category: EnforceCategory, level: "client" | "site" | "cabinet", id: string): string =>
  `${MODE_KEY(category)}.${level}.${id.toLowerCase()}`;
const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asMode = (v: unknown): Mode | null => (v === "hold" || v === "observe" ? v : null);

/** The settings key that holds one category's mode override at one level (the fleet key for the fleet, a scoped key otherwise). */
const modeKeyAt = (category: EnforceCategory, level: ModeLevel, cabinetId: string, siteId: string, clientId: string): string =>
  level === "fleet" ? MODE_KEY(category)
    : level === "cabinet" ? modeScopeKey(category, "cabinet", cabinetId)
    : level === "site" ? modeScopeKey(category, "site", siteId)
    : modeScopeKey(category, "client", clientId);

/** The mode for every enforceable category on one cabinet: the most specific level that sets it, else the built-in hold. */
export async function enforcementModes(db: Queryable, cabinetId: string): Promise<Record<EnforceCategory, { mode: Mode; source: ModeLevel | "default" }>> {
  const k = (await db.query<{ site_id: string; client_id: string }>(
    "SELECT s.id AS site_id, s.client_id FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE k.id = $1 AND k.status <> 'removed'", [cabinetId])).rows[0];
  if (!k) throw new Refused("not_found", 404, "no such cabinet");
  const order: ModeLevel[] = ["cabinet", "site", "client", "fleet"];
  // All the keys that could set a mode here (only the settable categories x 4 levels); the lower-casing matches each key's own builder.
  const keys = MODE_SETTABLE.flatMap(c => order.map(l => modeKeyAt(c, l, cabinetId, k.site_id, k.client_id)));
  const params = keys.map((_, i) => `$${i + 1}`).join(", ");
  // The data layer parses the settings `value` column itself (db/json-columns.ts), so a stored "hold"/"observe" arrives as that string.
  const rows = (await db.query<{ key: string; value: unknown }>(
    `SELECT [key], [value] FROM settings WHERE [key] IN (${params})`, keys)).rows;
  const modeByKey = new Map(rows.map(r => [r.key, asMode(r.value)]));
  const out = {} as Record<EnforceCategory, { mode: Mode; source: ModeLevel | "default" }>;
  for (const category of ENFORCEABLE) {
    // services.watched has no settable mode (the service watcher holds it, not the broker), so it is always the default.
    let chosen: { mode: Mode; source: ModeLevel } | null = null;
    if (MODE_SETTABLE.includes(category))
      for (const level of order) {
        const mode = modeByKey.get(modeKeyAt(category, level, cabinetId, k.site_id, k.client_id));
        if (mode && !chosen) chosen = { mode, source: level };
      }
    out[category] = chosen ?? { mode: DEFAULT_MODE, source: "default" };
  }
  return out;
}

/**
 * A stable revision hash over everything the signed document carries that decides what the agent does: the held standards (category,
 * mode, desired value), the cabinet role, the sync-cabinet flag (it gates whether a kept-disabled list is applied) and the conflicts
 * (they gate which services are enforced). Identity (the cabinet's id and name) is deliberately not hashed — a rename is not a policy
 * change. The item order is fixed by the caller, so the same policy hashes the same; any change to a hashed field changes the revision,
 * so the agent can never acknowledge one policy while another is in force.
 */
export function policyRevision(p: { items: readonly EnforceItem[]; role: string; syncCabinet: boolean; conflicts: readonly string[] }): string {
  const canonical = {
    network: "observe-only" as const,
    role: p.role,
    syncCabinet: p.syncCabinet,
    conflicts: [...p.conflicts],
    items: p.items.map(i => ({ category: i.category, mode: i.mode, desired: i.desired })),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

/** The resolved enforcement policy for one cabinet: every enforceable standard with its desired value, source and mode. Not found if removed. */
export async function enforcementPolicy(db: Queryable, cabinetId: string): Promise<EnforcementPolicy> {
  const k = (await db.query<{ name: string; role: string }>("SELECT name, role FROM cabinets WHERE id = $1 AND status <> 'removed'", [cabinetId])).rows[0];
  if (!k) throw new Refused("not_found", 404, "no such cabinet");
  // Resolved sequentially, not with Promise.all: this runs on whatever Queryable the caller passes, and assembleEnforcement resolves a
  // cabinet's policy on its open transaction (stampOne). A transaction is one connection, which serves one request at a time, so firing
  // these reads concurrently there makes the second fail with "another request in progress" and wedges the transaction's rollback. The
  // five reads are small indexed lookups, so running them in turn costs little even on the pool.
  const modes = await enforcementModes(db, cabinetId);
  const watched = await watchLevels(db, cabinetId);
  const disabled = await disabledLevels(db, cabinetId);
  const firewall = await cabinetPolicy(db, cabinetId);
  const usb = await usbPowerForCabinet(db, cabinetId);
  const item = (category: EnforceCategory, desired: EnforceItem["desired"], source: string): EnforceItem =>
    ({ category, mode: modes[category].mode, modeSource: modes[category].source, desired, source });
  const items: EnforceItem[] = [
    item("services.watched", watched.effective, watched.source),
    item("services.disabled", disabled.effective, disabled.source),
    item("firewall.policy", switchesFor(firewall.policy), firewall.source),
    item("usb.suspendOff", usb.keepOff, usb.source),
  ];
  return { cabinet: { id: cabinetId, name: k.name, role: k.role }, network: "observe-only", items,
    syncCabinet: disabled.syncCabinet, conflicts: disabled.conflicts,
    revision: policyRevision({ items, role: k.role, syncCabinet: disabled.syncCabinet, conflicts: disabled.conflicts }) };
}

/**
 * Sets one category's mode override at a level (null removes it, so the level inherits again). "hold" and "observe" only; a non-fleet
 * scope must exist. Admin only (the route checks the role). Audited. Network can never be a category here (it is not enforceable).
 */
export async function setEnforcementMode(pool: Pool, userId: string, category: EnforceCategory, mode: Mode | null, level: ModeLevel, id: string | null): Promise<void> {
  if (!ENFORCEABLE.includes(category)) throw new Refused("invalid_request", 400, "not an enforceable category");
  if (!MODE_SETTABLE.includes(category)) throw new Refused("invalid_request", 400, "kept-running services are held by the service watcher, not the broker; this standard has no settable mode");
  if (mode !== null && mode !== "hold" && mode !== "observe") throw new Refused("invalid_request", 400, "a mode is hold or observe");
  if (level !== "fleet" && (typeof id !== "string" || !LEVEL_ID.test(id))) throw new Refused("invalid_request", 400, `the ${level} must be a uuid`);
  await transaction(pool, async c => {
    if (level === "fleet") {
      if (mode === null) await removeSetting(c, MODE_KEY(category));
      else await upsertSetting(c, MODE_KEY(category), mode, userId);
    } else {
      const found = level === "client" ? await c.query("SELECT 1 AS x FROM clients WHERE id = $1 AND removed_at IS NULL", [id])
        : level === "site" ? await c.query("SELECT 1 AS x FROM sites WHERE id = $1 AND removed_at IS NULL", [id])
        : await c.query("SELECT 1 AS x FROM cabinets WHERE id = $1 AND status <> 'removed'", [id]);
      if (found.rows.length !== 1) throw new Refused("not_found", 404, `no such ${level}`);
      if (mode === null) await removeSetting(c, modeScopeKey(category, level, id!));
      else await upsertSetting(c, modeScopeKey(category, level, id!), mode, userId);
    }
    await audit(c, { actorKind: "user", actorId: userId, action: "enforcement.mode.set", ...(level === "fleet" ? {} : { targetKind: level, targetId: id! }),
      outcome: "succeeded", details: { category, mode, level } });
  });
}

// The drawer link alert (plan-to-completion PR 2). The drawer reaches the cabinet over an Ethernet adapter holding one of the fleet's
// drawer addresses (drawer-addresses.ts). Each time the cabinet reports a changed network, this looks at it: when no connected adapter
// other than Wi-Fi has an address on a drawer network, and one of the cabinet's earlier kept network reports had one, the link was lost
// and a major "Drawer link lost" alert is raised; when the address is back, the alert closes. A cabinet that has never reported a
// drawer link raises nothing. Plain address comparison on what the cabinet already sends; nothing is asked of the cabinet and nothing
// changes on it. A cabinet that is offline sends no network report, so it raises nothing here: the offline alert covers it.
import type { Pool } from "../db/db.js";
import { closeSignatureAlert, upsertAlert } from "./alerts.js";
import { unpackItems, type Category } from "./config-ingest.js";
import type { Item } from "./config-canonical.js";
import { getDrawerAddresses, type DrawerAddress } from "./drawer-addresses.js";
import { clean } from "../diagnose/cabinet-findings.js";
import { isDrawerAddress } from "../diagnose/network-findings.js";
import { ISSUE } from "./rules.js";

const NETWORK: Category = "network";
const CLOSER = "drawer-link";

/** Where a drawer link was found: the adapter's name and its address on a drawer network. */
export interface DrawerLink { adapter: string; address: string }

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
/** A name the cabinet reported, made safe for a title. */
const shown = (name: string) => clean(name, 80) || "the drawer adapter";

/**
 * The drawer link in one network report: the first connected adapter, other than Wi-Fi, with an address on a drawer network. Reads
 * only the fields the agent's network category carries (`adapter:<name>` items with `type`, `connected` and `addresses` as
 * "address/prefix"); anything else, or anything malformed, is not a drawer link.
 */
export function drawerLinkIn(items: readonly Item[], nets: readonly DrawerAddress[]): DrawerLink | null {
  for (const item of items) {
    if (!item.key.startsWith("adapter:")) continue;
    const v = item.values ?? {};
    if (v.connected !== true || text(v.type) === "wifi" || !Array.isArray(v.addresses)) continue;
    for (const entry of v.addresses) {
      const address = text(entry)?.split("/")[0];
      if (address && isDrawerAddress(address, nets)) return { adapter: item.key.slice("adapter:".length), address };
    }
  }
  return null;
}

/** "2026-12-07 10:42 UTC": the minute the drawer address was last reported, for the alert's title. */
const minute = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

export type DrawerLinkCheck = "present" | "lost" | "never" | "unknown";

/**
 * Judges a cabinet's drawer link from its network as it stands now, after a network report was stored. Raises the alert on a loss
 * (folding into the open one if the link is still lost), closes it when the link is back. Returns what it found.
 */
export async function checkDrawerLink(pool: Pool, cabinetId: string): Promise<DrawerLinkCheck> {
  // The kept network versions, newest first; the first is the one in force.
  const versions = (await pool.query<{ id: string; items: Buffer; last_observed_at: Date; current: number }>(
    `SELECT v.id, v.items, v.last_observed_at, CASE WHEN c.version_id = v.id THEN 1 ELSE 0 END AS [current]
       FROM config_versions v LEFT JOIN config_current c ON c.cabinet_id = v.cabinet_id AND c.category = v.category
      WHERE v.cabinet_id = $1 AND v.category = $2 ORDER BY v.id DESC`, [cabinetId, NETWORK])).rows;
  const now = versions[0];
  if (!now || Number(now.current) !== 1) return "unknown";
  const nets = await getDrawerAddresses(pool);
  const signature = `drawer_link|${cabinetId.toLowerCase()}`;

  if (drawerLinkIn(unpackItems(now.items), nets)) {
    await closeSignatureAlert(pool, CLOSER, cabinetId, signature, "The drawer address is back on a connected adapter.");
    return "present";
  }
  let before: { link: DrawerLink; at: Date } | null = null;
  for (const v of versions.slice(1)) {
    const link = drawerLinkIn(unpackItems(v.items), nets);
    if (link) { before = { link, at: v.last_observed_at }; break; }
  }
  if (!before) return "never";
  await upsertAlert(pool, {
    cabinetId, issueTypeId: ISSUE.drawerLink, severity: "major", signature, seenAt: new Date(), ruleId: null, eventId: null,
    title: `Drawer link lost: ${shown(before.link.adapter)} no longer holds ${before.link.address} (last reported ${minute(before.at)})`.slice(0, 300),
  });
  return "lost";
}

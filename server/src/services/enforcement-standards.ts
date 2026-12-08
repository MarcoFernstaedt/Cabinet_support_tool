// The standards at a selected level, and what each cabinet there is actually due to hold.
import { fleetSyncPorts, resolveSyncPorts, syncPortsForClient, syncPortsForSite } from "./device-settings.js";
import { cabinetSync } from "./sync-cabinets.js";
import type { Pool } from "../db/db.js";
import { CABINET_ROLES, disabledFleet, disabledForScope, disabledLevels, disabledRole, effectiveDisabled } from "./disabled-services.js";
import { enforcementModesForScope, enforcementPolicy, MODE_SETTABLE, type EnforceCategory, type EnforceItem } from "./enforcement.js";
import { cabinetCorrections } from "./enforcement-corrections.js";
import type { EnforcementSigningStatus } from "./enforcement-signing.js";
import { Refused } from "./errors.js";
import { clientPolicy, fleetPolicy, sitePolicy, switchesFor } from "./firewall-policy.js";
import { USB_SUSPEND_OFF_DEFAULT, usbPowerFleet, usbPowerForClient, usbPowerForSite } from "./power-policy.js";
import { effectiveWatched, watchedForScope, watchLevels } from "./watched-services.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSize = 500;
export type StandardsTarget = { level: "fleet" } | { level: "role" | "client" | "site" | "cabinet"; id: string };

export function standardsTarget(query: { level?: unknown; id?: unknown; after?: unknown }): StandardsTarget {
  const { level, id, after } = query;
  if (after !== undefined && (typeof after !== "string" || !uuid.test(after)))
    throw new Refused("invalid_request", 400, "the cabinet cursor must be a uuid");
  if (level === "fleet") return { level };
  if (typeof id === "string") {
    if (level === "role" && CABINET_ROLES.some(role => role === id)) return { level, id };
    if ((level === "client" || level === "site" || level === "cabinet") && uuid.test(id)) return { level, id };
  }
  throw new Refused("invalid_request", 400, "choose a scope with a valid id");
}

type Standard = Omit<EnforceItem, "mode" | "modeSource"> & Partial<Pick<EnforceItem, "mode" | "modeSource">>;
type Desired = Pick<Standard, "desired" | "source">;
type EditorStandard = Standard & { editable: boolean; own: EnforceItem["desired"] | null; inherited?: Desired };
type CabinetRow = { id: string; hostname: string | null; name: string; role: string; siteId: string; status: string; readOnly: boolean;
  signedRevision: string | null; pendingRevision: string | null; ackedRevision: string | null };

function displayStandard(item: EnforceItem, role?: string): Standard {
  const { mode, modeSource, ...value } = item;
  if (value.source === "role") value.source = `role:${role}`;
  return MODE_SETTABLE.includes(item.category) ? { ...value, mode, modeSource } : value;
}

function serviceValue(value: { effective: string[]; source: string }, role?: string): Desired {
  return { desired: value.effective, source: value.source === "role" ? `role:${role}` : value.source };
}

async function scopedStandards(db: Pool, target: StandardsTarget): Promise<EditorStandard[]> {
  if (target.level === "cabinet") {
    const policy = await enforcementPolicy(db, target.id);
    const watched = await watchLevels(db, target.id);
    const disabled = await disabledLevels(db, target.id);
    return policy.items.map(item => {
      const own = item.category === "services.watched" ? watched.cabinet : item.category === "services.disabled" ? disabled.cabinet : null;
      const fallback = item.category === "services.watched" ? effectiveWatched({ ...watched, cabinet: null })
        : item.category === "services.disabled" ? effectiveDisabled({ ...disabled, cabinet: null }) : null;
      return { ...displayStandard(item, policy.cabinet.role), own, editable: fallback !== null,
        ...(fallback && { inherited: serviceValue(fallback, policy.cabinet.role) }) };
    });
  }

  const level = target.level;
  const id = "id" in target ? target.id : "";
  const siteFirewall = level === "site" ? await sitePolicy(db, id) : null;
  const firewall = siteFirewall ?? (level === "client" ? await clientPolicy(db, id) : null);
  const scopes = siteFirewall ? { site: id, client: siteFirewall.clientId }
    : level === "client" ? { client: id } : level === "role" ? { role: id } : {};
  const watched = await watchedForScope(db, scopes);
  const disabled = level === "site" || level === "client" ? await disabledForScope(db, level, id)
    : level === "role" ? { ...await disabledRole(db, id), client: null } : { own: await disabledFleet(db), client: null, fleet: null };
  const disabledScopes = { cabinet: null, site: level === "site" ? disabled.own : null,
    client: level === "client" ? disabled.own : disabled.client, role: level === "role" ? disabled.own : null,
    fleet: level === "fleet" ? disabled.own : disabled.fleet };
  const off = effectiveDisabled(disabledScopes);
  const usb = level === "site" ? await usbPowerForSite(db, id) : level === "client" ? await usbPowerForClient(db, id) : await usbPowerFleet(db);
  const modes = await enforcementModesForScope(db, scopes);
  const item = (category: EnforceCategory, desired: EnforceItem["desired"], source: string,
    own: EditorStandard["own"], editable: boolean, inherited: Desired): EditorStandard => ({
    ...displayStandard({ category, desired, source, mode: modes[category].mode, modeSource: modes[category].source }, scopes.role),
    own, editable, ...(level !== "fleet" && { inherited }),
  });
  const firewallValue = switchesFor(firewall?.policy ?? await fleetPolicy(db));
  const inheritedFirewall = siteFirewall?.client ?? firewall?.fleet;
  const clientUsb = "client" in usb ? usb.client : null;
  const inheritedUsb = level === "site" && clientUsb !== null ? { desired: clientUsb, source: "client" }
    : { desired: usb.fleet ?? USB_SUSPEND_OFF_DEFAULT, source: usb.fleet === null ? "default" : "fleet" };
  return [
    item("services.watched", watched.effective, watched.source, watched[level], level !== "role",
      serviceValue(effectiveWatched({ ...watched, [level]: null }), scopes.role)),
    item("services.disabled", off.effective, off.source, disabled.own, true,
      serviceValue(effectiveDisabled({ ...disabledScopes, [level]: null }), scopes.role)),
    item("firewall.policy", firewallValue, firewall?.source ?? "fleet",
      firewall?.own ? switchesFor(firewall.own) : level === "fleet" ? firewallValue : null, level !== "role",
      { desired: inheritedFirewall ? switchesFor(inheritedFirewall) : firewallValue, source: siteFirewall?.client ? "client" : "fleet" }),
    item("usb.suspendOff", usb.keepOff, usb.source, usb.source === level ? usb.keepOff : null, level !== "role", inheritedUsb),
  ];
}

export async function enforcementStandards(db: Pool, target: StandardsTarget, after?: string) {
  const standards = await scopedStandards(db, target);
  const predicate = { fleet: "", role: "AND k.role = $1", client: "AND s.client_id = $1", site: "AND k.site_id = $1", cabinet: "AND k.id = $1" }[target.level];
  const rows = (await db.query<CabinetRow>(
    `SELECT k.id, k.name, k.hostname, k.role, k.site_id AS siteId, k.status, k.read_only AS readOnly,
            p.revision AS signedRevision, p.pending_revision AS pendingRevision, p.acked_revision AS ackedRevision
       FROM cabinets k JOIN sites s ON s.id = k.site_id
       LEFT JOIN enforcement_policies p ON p.cabinet_id = k.id
      WHERE k.status = 'active' ${predicate} ORDER BY k.id`, "id" in target ? [target.id] : [])).rows;
  const start = after ? rows.findIndex(row => row.id.toLowerCase() === after.toLowerCase()) + 1 : 0;
  if (after && start === 0) throw new Refused("not_found", 404, "the cabinet cursor is no longer in this scope");
  const page = rows.slice(start, start + pageSize);
  const sitePorts = new Map<string, ReturnType<typeof syncPortsForSite>>();
  function portsForSite(id: string) {
    let ports = sitePorts.get(id);
    if (!ports) {
      ports = syncPortsForSite(db, id);
      sitePorts.set(id, ports);
    }
    return ports;
  }
  const syncPorts = target.level === "fleet" ? resolveSyncPorts({ site: null, client: null, fleet: await fleetSyncPorts(db) })
    : target.level === "client" ? await syncPortsForClient(db, target.id)
    : target.level === "site" ? await portsForSite(target.id)
    : target.level === "cabinet" && rows[0] ? await portsForSite(rows[0].siteId) : null;
  const visible = new Set(page.map(row => row.id));
  const summary = { cabinets: rows.length, current: 0, pending: 0, lagging: 0, readOnly: 0 };
  // A signed policy outside the displayed page can still be current. Unsigned policies outside it need no resolution.
  const resolve = rows.filter(row => visible.has(row.id) || row.signedRevision !== null);
  const cabinets = [];
  for (let offset = 0; offset < resolve.length; offset += 12) {
    const batch = await Promise.all(resolve.slice(offset, offset + 12).map(async row => {
      const policy = await enforcementPolicy(db, row.id);
      const status: EnforcementSigningStatus = { cabinetId: row.id, signedRevision: row.signedRevision,
        pendingRevision: row.pendingRevision, ackedRevision: row.ackedRevision, currentRevision: policy.revision };
      if (status.signedRevision === status.currentRevision) summary.current++;
      if (!visible.has(row.id)) return null;
      const [corrections, sync, syncPorts] = await Promise.all([
        cabinetCorrections(db, row.id), cabinetSync(db, row.id), portsForSite(row.siteId),
      ]);
      return { ...row, ...status, standards: policy.items.map(item => displayStandard(item, row.role)),
        syncCabinet: policy.syncCabinet, conflicts: policy.conflicts, corrections, sync, syncPorts,
        correctionCount: corrections.reduce((count, item) => count + item.count, 0) };
    }));
    cabinets.push(...batch.filter(row => row !== null));
  }
  for (const row of rows) {
    if (row.pendingRevision !== null) summary.pending++;
    if (row.ackedRevision !== null && row.ackedRevision !== row.signedRevision) summary.lagging++;
    if (row.readOnly) summary.readOnly++;
  }
  return { standards, cabinets, summary, syncPorts, network: "observe-only" as const,
    next: start + page.length < rows.length ? page.at(-1)?.id ?? null : null };
}

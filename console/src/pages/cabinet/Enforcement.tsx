// How a cabinet's enforceable standards are enforced (fleet-management plan, PR 4). The server resolves, per cabinet, the standards the
// agent will be told to hold at their desired value — kept-running services, kept-disabled services, the firewall policy and USB
// selective-suspend-off — each with its desired value, where that value comes from, and a mode: "hold" (the agent puts it back) or
// "observe" (watch and alert only). An Admin switches a category between hold and observe for this cabinet; everyone else reads it.
//
// This is the read-and-mode surface. From agent 0.4.0 the broker puts a held standard back when it drifts (the firewall policy, USB
// selective suspend and kept-disabled services; kept-running stays the service watcher's job); an older agent still only observes.
// Network is never here: no network standard is ever enforced.
import { useState } from "react";
import { useLoad } from "../../lib/useLoad";
import { api, describeError } from "../../lib/api";
import { atLeast, useSession } from "../../lib/session";
import { Badge } from "../../components/ui";

type Mode = "hold" | "observe";
type Category = "services.watched" | "services.disabled" | "firewall.policy" | "usb.suspendOff";
interface Item {
  category: Category;
  mode: Mode;
  modeSource: "fleet" | "client" | "site" | "cabinet" | "default";
  desired: string[] | { domain: boolean; private: boolean; public: boolean } | boolean;
  source: string;
}
interface Policy {
  cabinet: { id: string; name: string; role: string };
  network: "observe-only";
  items: Item[];
  syncCabinet: boolean;
  conflicts: string[];
  revision: string;
  signedRevision: string | null;
  pendingRevision: string | null;
  ackedRevision: string | null;
  currentRevision: string;
  signing?: { enabled: boolean };
  corrections: { category: string; count: number; failed: number; lastAt: string }[];
}

const LABEL: Record<Category, string> = {
  "services.watched": "Services kept running",
  "services.disabled": "Services kept disabled",
  "firewall.policy": "Firewall policy",
  "usb.suspendOff": "USB selective suspend",
};
const SOURCE: Record<string, string> = { cabinet: "This cabinet", site: "The site", client: "The client", fleet: "Fleet default", role: "The role",
  default: "Built-in default", none: "Not set" };

type LifecycleState = "current" | "awaiting assembly" | "awaiting signature" | "signed — not delivered" | "holding" | "cannot hold" | "read-only — not enforced";

const STATE_TONE: Record<LifecycleState, "ok" | "warn" | "crit" | "info" | "off"> = {
  current: "ok", "awaiting assembly": "warn", "awaiting signature": "warn", "signed — not delivered": "info",
  holding: "ok", "cannot hold": "crit", "read-only — not enforced": "off",
};

function lifecycleState(data: Policy, readOnly: boolean | null): LifecycleState {
  if (readOnly) return "read-only — not enforced";
  if (data.signing && !data.signing.enabled) return "cannot hold";
  if (data.currentRevision !== data.signedRevision) return data.pendingRevision === data.currentRevision ? "awaiting signature" : "awaiting assembly";
  if (data.ackedRevision !== data.signedRevision) return "signed — not delivered";
  const holding = data.items.some(item => item.category === "services.watched" ? (item.desired as string[]).length > 0 : item.mode === "hold");
  return holding ? "holding" : "current";
}

function correctionLine(corrections: Policy["corrections"]): string | null {
  const shown = corrections.filter(c => c.count > 0);
  if (shown.length === 0) return null;
  return shown.map(c => `${LABEL[c.category as Category] ?? c.category} corrected ${c.count} ${c.count === 1 ? "time" : "times"}, last ${new Date(c.lastAt).toLocaleString()}`).join("; ");
}

function Revision({ value }: { value: string | null }) {
  return value ? <code title={value}>{value.slice(0, 8)}</code> : <span className="muted">None</span>;
}

function describeDesired(item: Item): string {
  if (item.category === "firewall.policy") {
    const p = item.desired as { domain: boolean; private: boolean; public: boolean };
    return (["domain", "private", "public"] as const).map(k => `${k[0]!.toUpperCase()}${k.slice(1)} ${p[k] ? "on" : "off"}`).join(", ");
  }
  if (item.category === "usb.suspendOff") return (item.desired as boolean) ? "Kept off" : "Allowed";
  const names = item.desired as string[];
  return names.length ? names.join(", ") : "None";
}

export function Enforcement({ cabinetId, readOnly, onChanged }: { cabinetId: string; readOnly: boolean | null; onChanged?: () => void }) {
  const { me } = useSession();
  const { data, problem, reload } = useLoad<Policy>(`/api/cabinets/${cabinetId}/enforcement`);
  const canWrite = atLeast(me, "admin");
  const [busy, setBusy] = useState<Category | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setMode = async (category: Category, mode: Mode) => {
    setBusy(category);
    setError(null);
    try {
      await api("PUT", `/api/cabinets/${cabinetId}/enforcement/mode`, { category, mode });
      reload();
      onChanged?.();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="panel" aria-labelledby="enforcement-heading">
      <h2 id="enforcement-heading">Enforcement</h2>
      <p className="muted small">The standards the agent holds at their value. <strong>Hold</strong> puts a drifted setting back (from agent
        0.4.0: the firewall policy, USB selective suspend and kept-disabled services; kept-running stays the service watcher's job);
        <strong>Observe</strong> watches and alerts but changes nothing. A read-only cabinet is never put back. No network standard is ever
        enforced.</p>
      {problem && <p className="error" role="alert">{problem} <button className="btn small" onClick={reload}>Try again</button></p>}
      {error && <p className="error" role="alert">{error}</p>}
      {data && (
        <div className="table-wrap"><table className="table compact">
          <caption className="sr-only">Enforcement policy and revision lifecycle.</caption>
          <thead><tr><th scope="col">Desired value</th><th scope="col">Resolved source</th><th scope="col">Current revision</th>
            <th scope="col">Signed revision</th><th scope="col">Agent-acknowledged revision</th><th scope="col">State</th></tr></thead>
          <tbody><tr>
            <td className="small wrap">{data.items.map(item => `${LABEL[item.category]}: ${describeDesired(item)}`).join("; ")}</td>
            <td className="small wrap">{data.items.map(item => `${LABEL[item.category]}: ${SOURCE[item.source] ?? item.source}`).join("; ")}</td>
            <td><Revision value={data.currentRevision} /></td><td><Revision value={data.signedRevision} /></td><td><Revision value={data.ackedRevision} /></td>
            <td><Badge tone={STATE_TONE[lifecycleState(data, readOnly)]}>{lifecycleState(data, readOnly)}</Badge></td>
          </tr></tbody>
        </table></div>
      )}
      {data && correctionLine(data.corrections) && <p className="muted small">{correctionLine(data.corrections)}</p>}
      {data && (
        <table className="table compact">
          <caption className="sr-only">The mode for each enforceable standard.</caption>
          <thead><tr><th scope="col">Standard</th><th scope="col">Mode</th>
            {canWrite && <th scope="col">Change</th>}</tr></thead>
          <tbody>{data.items.map(item => {
            // Kept-running services are held by the service watcher, not the broker, so they carry no hold/observe choice here.
            const watched = item.category === "services.watched";
            const disabledOnSync = item.category === "services.disabled" && data.syncCabinet;
            return (
              <tr key={item.category}>
                <th scope="row">{LABEL[item.category]}</th>
                <td>
                  {watched
                    ? <span className="muted small">Service watcher</span>
                    : <>
                        <Badge tone={item.mode === "hold" ? "ok" : "info"}>{item.mode === "hold" ? "Hold" : "Observe"}</Badge>
                        {item.modeSource !== "default" && item.modeSource !== "cabinet" &&
                          <span className="muted small"> (from {SOURCE[item.modeSource]?.toLowerCase() ?? item.modeSource})</span>}
                      </>}
                </td>
                {canWrite && <td>
                  {watched
                    ? <span className="muted small" role="note">Kept running by the service watcher.</span>
                    : <>
                        <div className="row gap">
                          <button className="btn small" disabled={busy === item.category || item.mode === "hold"}
                            onClick={() => setMode(item.category, "hold")}>Hold</button>
                          <button className="btn small" disabled={busy === item.category || item.mode === "observe"}
                            onClick={() => setMode(item.category, "observe")}>Observe</button>
                        </div>
                        {disabledOnSync && <p className="muted small" role="note">Not applied on a sync cabinet.</p>}
                      </>}
                </td>}
              </tr>
            );
          })}</tbody>
        </table>
      )}
      {data && data.conflicts.length > 0 &&
        <p className="error small" role="note">Both kept running and kept disabled, so neither is enforced: {data.conflicts.join(", ")}.</p>}
    </section>
  );
}

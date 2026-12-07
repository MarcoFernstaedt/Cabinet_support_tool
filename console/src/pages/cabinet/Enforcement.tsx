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
}

const LABEL: Record<Category, string> = {
  "services.watched": "Services kept running",
  "services.disabled": "Services kept disabled",
  "firewall.policy": "Firewall policy",
  "usb.suspendOff": "USB selective suspend",
};
const SOURCE: Record<string, string> = { cabinet: "This cabinet", site: "The site", client: "The client", fleet: "Fleet default",
  default: "Built-in default", none: "Not set" };

function describeDesired(item: Item): string {
  if (item.category === "firewall.policy") {
    const p = item.desired as { domain: boolean; private: boolean; public: boolean };
    return (["domain", "private", "public"] as const).map(k => `${k[0]!.toUpperCase()}${k.slice(1)} ${p[k] ? "on" : "off"}`).join(", ");
  }
  if (item.category === "usb.suspendOff") return (item.desired as boolean) ? "Kept off" : "Allowed";
  const names = item.desired as string[];
  return names.length ? names.join(", ") : "None";
}

export function Enforcement({ cabinetId, onChanged }: { cabinetId: string; onChanged?: () => void }) {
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
        <table className="table">
          <caption className="sr-only">Each enforceable standard with its desired value, where it comes from, and its mode.</caption>
          <thead><tr><th scope="col">Standard</th><th scope="col">Desired</th><th scope="col">Comes from</th><th scope="col">Mode</th>
            {canWrite && <th scope="col">Change</th>}</tr></thead>
          <tbody>{data.items.map(item => {
            // Kept-running services are held by the service watcher, not the broker, so they carry no hold/observe choice here.
            const watched = item.category === "services.watched";
            const disabledOnSync = item.category === "services.disabled" && data.syncCabinet;
            return (
              <tr key={item.category}>
                <th scope="row">{LABEL[item.category]}</th>
                <td className="small wrap">{describeDesired(item)}</td>
                <td className="small">{SOURCE[item.source] ?? item.source}</td>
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

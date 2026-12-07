// Alert notification routes on the Admin settings page (plan-to-completion PR 7, decision-log D195). The server never sends an address
// back: a route shows its host. Its signing key is shown once, when the route is added.
import { useState } from "react";
import { api, describeError } from "../../lib/api";
import { fullTime } from "../../lib/time";
import { Badge, Empty } from "../../components/ui";
import { useStepUp } from "../../components/StepUp";
import { useLoad } from "../../lib/useLoad";

type Kind = "teams" | "slack" | "generic";
interface Route {
  id: string; name: string; kind: Kind; host: string; clientId: string | null; clientName: string | null; cabinetAlerts: boolean; digest: boolean; systemHealth: boolean;
  lastOkAt: string | null; lastErrorAt: string | null; lastError: string | null; failures: number; waiting: number;
}
const KIND: Record<Kind, string> = { teams: "Microsoft Teams (Workflows webhook)", slack: "Slack (incoming webhook)", generic: "Any endpoint (the platform's JSON)" };
const EMPTY = { name: "", kind: "teams" as Kind, url: "", clientId: "", cabinetAlerts: true, digest: true, systemHealth: false };

function receives(r: Route): string {
  return [r.cabinetAlerts && "major alerts, opened and closed", r.digest && "a daily digest of minor alerts", r.systemHealth && "System health alerts"].filter(Boolean).join(", ");
}

export function NotificationRoutes() {
  const { data, problem, reload } = useLoad<Route[]>("/api/admin/notification-routes");
  const clients = useLoad<{ id: string; name: string }[]>("/api/admin/clients");
  const step = useStepUp();
  const [form, setForm] = useState(EMPTY);
  const [done, setDone] = useState<string | null>(null);
  const [key, setKey] = useState<{ name: string; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof EMPTY>) => setForm(f => ({ ...f, ...patch }));

  const add = () => {
    const body = { name: form.name.trim(), kind: form.kind, url: form.url.trim(), clientId: form.clientId || null,
      cabinetAlerts: form.cabinetAlerts, digest: form.digest, systemHealth: form.clientId ? false : form.systemHealth };
    step.ask("notify.route_create", "fleet", <p>Send alerts to {body.name} at {(() => { try { return new URL(body.url).host; } catch { return "this address"; } })()}.</p>,
      async token => {
        const r = await api<{ id: string; signingKey: string }>("POST", "/api/admin/notification-routes", { ...body, stepUpToken: token });
        setKey({ name: body.name, key: r.signingKey }); setForm(EMPTY); setDone(`Route ${body.name} added.`); reload();
      }, body);
  };
  const remove = (r: Route) => step.ask("notify.route_remove", r.id, <p>Stop sending alerts to {r.name} ({r.host}).</p>,
    async token => { await api("POST", `/api/admin/notification-routes/${r.id}/remove`, { stepUpToken: token }); setDone(`Route ${r.name} removed.`); reload(); });
  const test = async (r: Route) => {
    setError(null);
    try { await api("POST", `/api/admin/notification-routes/${r.id}/test`, {}); setDone(`A test message to ${r.name} is on its way (within a minute).`); reload(); }
    catch (e) { setError(describeError(e)); }
  };

  return (
    <section className="panel" aria-labelledby="s-notify">
      <h2 id="s-notify">Alert notifications</h2>
      <p className="muted small">New major alerts and their closing go to these webhooks, grouped by site; minor alerts come once a day as a digest. Messages carry
        cabinet, site and alert facts only. The address carries its own access token, so after saving only its host is shown.</p>
      {done && <p className="notice ok" role="status">{done}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {key && (
        <div className="notice warn" role="status">
          <p>Signing key for {key.name}, shown this once. A receiver that checks signatures needs it: X-Mashura-Signature is v1= and the HMAC-SHA256,
            in hex, of the X-Mashura-Timestamp value, a full stop, and the body.</p>
          <code>{key.key}</code> <button className="btn small" type="button" onClick={() => setKey(null)}>I have kept it</button>
        </div>)}
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && (data.length === 0 ? <Empty>No routes: alerts show only in the console.</Empty> : (
        <table>
          <thead><tr><th scope="col">Route</th><th scope="col">Sends</th><th scope="col">Last delivery</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.map(r => (
            <tr key={r.id}>
              <td><strong>{r.name}</strong><div className="small">{KIND[r.kind]} at {r.host}{r.clientName ? `, ${r.clientName} only` : ""}</div></td>
              <td className="small">{receives(r)}</td>
              <td className="small">{r.failures > 0 ? <><Badge tone="crit">failing</Badge> {r.lastError} since {fullTime(r.lastErrorAt)}</>
                : r.lastOkAt ? <>sent {fullTime(r.lastOkAt)}</> : "nothing sent yet"}{r.waiting > 0 ? `; ${r.waiting} waiting` : ""}</td>
              <td className="row gap"><button className="btn small" type="button" onClick={() => void test(r)}>Send a test</button>
                <button className="btn small danger" type="button" onClick={() => remove(r)} aria-label={`Remove route ${r.name}`}>Remove</button></td>
            </tr>))}
          </tbody>
        </table>))}
      <form className="form" onSubmit={e => { e.preventDefault(); add(); }} aria-label="Add a notification route">
        <h3>Add a route</h3>
        <div className="row gap wrap">
          <label className="field inline"><span>Name</span><input required maxLength={80} value={form.name} onChange={e => set({ name: e.target.value })} /></label>
          <label className="field inline"><span>Kind</span>
            <select value={form.kind} onChange={e => set({ kind: e.target.value as Kind })}>
              {(Object.keys(KIND) as Kind[]).map(k => <option key={k} value={k}>{KIND[k]}</option>)}
            </select></label>
          <label className="field inline"><span>Clients</span>
            <select value={form.clientId} onChange={e => set({ clientId: e.target.value })}>
              <option value="">Every client</option>
              {(clients.data ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
        </div>
        <label className="field"><span>Webhook address (https)</span>
          <input required type="url" pattern="https://.*" maxLength={2000} autoComplete="off" spellCheck={false} value={form.url} onChange={e => set({ url: e.target.value })} /></label>
        <fieldset className="row gap wrap"><legend>Send</legend>
          <label className="field inline"><input type="checkbox" checked={form.cabinetAlerts} onChange={e => set({ cabinetAlerts: e.target.checked })} /><span>Major alerts, opened and closed</span></label>
          <label className="field inline"><input type="checkbox" checked={form.digest} onChange={e => set({ digest: e.target.checked })} /><span>Daily digest of minor alerts</span></label>
          <label className="field inline"><input type="checkbox" disabled={!!form.clientId} checked={!form.clientId && form.systemHealth} onChange={e => set({ systemHealth: e.target.checked })} />
            <span>System health alerts (backup, jobs, database, certificates){form.clientId ? ": only on a route for every client" : ""}</span></label>
        </fieldset>
        <button className="btn primary" type="submit" disabled={!form.cabinetAlerts && !form.digest && !(form.systemHealth && !form.clientId)}>Add route</button>
      </form>
      {step.dialog}
    </section>
  );
}

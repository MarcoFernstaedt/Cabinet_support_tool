import { useState } from "react";
import { PortsEditor } from "../../components/DeviceSettings";
import { CabinetSyncLine, type CabinetSync } from "../../components/SyncCabinets";
import { Breadcrumbs } from "../../components/Layout";
import { ConfirmDialog, StepUpDialog } from "../../components/ui";
import { api, ApiError, describeError } from "../../lib/api";
import { assembleSavedStandards, readSignatures, saveStandard, type Scope } from "../../lib/fleet-standards";
import { Link } from "../../lib/router";
import type { SitePage } from "../../lib/site-cabinets";
import { useEverySiteCabinet } from "../../lib/useEverySiteCabinet";
import { useLoad } from "../../lib/useLoad";
import type { KnownClient } from "./Admin";

const categories = {
  "services.watched": "Services kept running",
  "services.disabled": "Services kept disabled",
  "firewall.policy": "Firewall policy",
  "usb.suspendOff": "USB selective suspend",
};
const profiles = ["domain", "private", "public"] as const;
type Category = keyof typeof categories;
type Value = boolean | string[] | Record<typeof profiles[number], boolean>;
type Mode = "hold" | "observe";
type Standard = { category: Category; desired: Value; source: string; mode?: Mode; modeSource?: string };
type EditorStandard = Standard & { own: Value | null; editable: boolean; inherited?: Pick<Standard, "desired" | "source"> };
type SyncPorts = { site: number[] | null; client: number[] | null; fleet: number[] | null;
  effective: number[]; source: "site" | "client" | "fleet" | "none" };
type Cabinet = { id: string; name: string; hostname: string | null; role: string; readOnly: boolean; syncCabinet: boolean;
  siteId: string; sync: CabinetSync | null; syncPorts: SyncPorts | null;
  conflicts: string[]; correctionCount: number; corrections: { failed: number }[]; standards: Standard[];
  signedRevision: string | null; pendingRevision: string | null; ackedRevision: string | null; currentRevision: string };
type Standards = { syncPorts: SyncPorts | null; standards: EditorStandard[]; cabinets: Cabinet[]; next: string | null;
  summary: { cabinets: number; current: number; pending: number; lagging: number; readOnly: number } };
type Level = Scope["level"];
type Change = { path: string; body: Record<string, unknown>; description: string; action?: string; confirm?: boolean };
const levels: { level: Level; label: string }[] = [
  { level: "fleet", label: "Fleet baseline" }, { level: "role", label: "Role exceptions" }, { level: "client", label: "Client exceptions" },
  { level: "site", label: "Site exceptions" }, { level: "cabinet", label: "Cabinet exceptions" },
];

function standardsPath(scope: Scope, after?: string | null) {
  const query = new URLSearchParams({ level: scope.level });
  if (scope.id) query.set("id", scope.id);
  if (after) query.set("after", after);
  return `/api/admin/enforcement/standards?${query}`;
}

export function FleetStandards() {
  const [level, setLevel] = useState<Level>("fleet");
  const [role, setRole] = useState("sync");
  const [clientId, setClientId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [cabinetId, setCabinetId] = useState("");
  const [saving, setSaving] = useState(false);
  const clients = useLoad<KnownClient[]>(level === "fleet" || level === "role" ? null : "/api/admin/clients");
  const client = clients.data?.find(c => c.id === clientId);
  const site = useEverySiteCabinet<{ id: string; name: string }, SitePage<{ id: string; name: string }>>(level === "cabinet" && siteId ? siteId : null);
  const id = { fleet: null, role, client: clientId, site: siteId, cabinet: cabinetId }[level];
  const scope: Scope | null = level === "fleet" ? { level, id: null } : id ? { level, id } : null;
  const standards = useLoad<Standards>(scope ? standardsPath(scope) : null);
  return <div className="page">
    <Breadcrumbs items={[{ label: "Admin", to: "/admin" }, { label: "Fleet standards" }]} />
    <h1>Fleet standards</h1>
    <fieldset className="panel row gap wrap" disabled={saving}>
      <label className="field"><span>Scope</span>
        <select aria-label="Scope" value={level} onChange={event => setLevel(event.target.value as Level)}>
          {levels.map(({ level, label }) => <option key={level} value={level}>{label}</option>)}
        </select>
      </label>
      {level === "role" && <label className="field"><span>Role</span>
        <select aria-label="Role" value={role} onChange={e => setRole(e.target.value)}>
          <option value="sync">Sync</option><option value="satellite">Satellite</option><option value="standalone">Standalone</option>
        </select>
      </label>}
      {level !== "fleet" && level !== "role" && <label className="field"><span>Client</span>
        <select value={clientId} onChange={e => { setClientId(e.target.value); setSiteId(""); setCabinetId(""); }}>
          <option value="">Choose a client</option>
          {clients.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>}
      {(level === "site" || level === "cabinet") && client && <label className="field"><span>Site</span>
        <select value={siteId} onChange={e => { setSiteId(e.target.value); setCabinetId(""); }}>
          <option value="">Choose a site</option>
          {client.sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>}
      {level === "cabinet" && siteId && <label className="field"><span>Cabinet</span>
        <select value={cabinetId} onChange={e => setCabinetId(e.target.value)}>
          <option value="">Choose a cabinet</option>
          {site.data?.cabinets.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      </label>}
      {(clients.problem || site.problem) && <p role="alert">{clients.problem || site.problem}</p>}
    </fieldset>
    <SigningPanel disabled={saving} onChange={standards.reload} />
    {scope && <ScopeStandards key={standardsPath(scope)} scope={scope} data={standards} saving={saving} onSaving={setSaving} />}
  </div>;
}

function ScopeStandards({ scope, data, saving, onSaving }: {
  scope: Scope; data: { data: Standards | null; problem: string | null; reload: () => void }; saving: boolean; onSaving: (saving: boolean) => void;
}) {
  const [change, setChange] = useState<Change | null>(null);
  const [report, setReport] = useState<{ text: string; problem?: boolean } | null>(null);

  async function save(change: Change, token?: string) {
    if (saving) return;
    setReport(null);
    onSaving(true);
    let saved = false;
    try {
      const result = await saveStandard(async () => {
        await api("PUT", change.path, token ? { ...change.body, stepUpToken: token } : change.body);
        saved = true;
      }, () => assembleSavedStandards(scope,
        after => api<Standards>("GET", standardsPath(scope, after)),
        target => api("POST", "/api/admin/enforcement/assemble", target)));
      const waiting = result.alreadyStamped ? ` ${result.alreadyStamped} already waiting for a signature.` : "";
      setReport({ text: `${result.stamped} stamped, ${result.current} already current.${waiting}` });
    } catch (error) {
      if (!saved) throw error;
      setReport({ text: `Standard saved. Assembly did not finish. ${error instanceof ApiError ? describeError(error) : (error as Error).message}`, problem: true });
    } finally {
      if (saved) data.reload();
      onSaving(false);
    }
  }

  function requestSave(change: Change) {
    if (change.confirm || change.action) setChange(change);
    else void save(change).catch(error => setReport({ text: describeError(error), problem: true }));
  }

  const target = scope.id ?? "fleet";
  return <>
    <section className="panel stack">
      <h2>{scope.level === "fleet" ? "Fleet baseline" : `${scope.level === "role" ? `role:${scope.id}` : scope.level} exceptions`}</h2>
      <p>Network settings are observe-only. Kept-running services have no hold or observe mode. A service on both lists is left alone. Sync cabinets skip the kept-disabled list. Read-only cabinets never put settings back.</p>
      {data.problem && <p className="error" role="alert">{data.problem}</p>}
      {!data.data && !data.problem && <p role="status">Loading standards…</p>}
      {data.data?.standards.map(standard =>
        <StandardEditor key={`${standard.category}-${JSON.stringify([standard.own, standard.desired])}`}
          scope={scope} standard={standard} disabled={saving} onChange={requestSave} />)}
      {report && <p className={report.problem ? "error" : "ok"} role={report.problem ? "alert" : "status"}>{report.text}</p>}
    </section>
    {data.data && <>
      <SyncPoint scope={scope} ports={data.data.syncPorts} disabled={saving} onSaved={data.reload} />
      <CabinetState data={data.data} disabled={saving} onChanged={data.reload} />
    </>}
    {change?.confirm && <ConfirmDialog open confirmLabel="Confirm"
      description={<p>{change?.description} The affected policies will be prepared for offline signing.</p>}
      onConfirm={() => save(change)} onClose={() => setChange(null)} />}
    {change?.action && <StepUpDialog open action={change.action} target={target} params={change.body}
      description={<p>{change.description} The affected policies will be prepared for offline signing.</p>}
      onToken={token => save(change, token)} onClose={() => setChange(null)} />}
  </>;
}

function standardText(standard: Omit<Standard, "category">): string {
  const { desired } = standard;
  const value = Array.isArray(desired) ? desired.join(", ") || "No services"
    : typeof desired === "boolean" ? desired ? "Keep off" : "Allow"
    : profiles.map(profile => `${profile} ${desired[profile] ? "on" : "off"}`).join(", ");
  return `${value} (from ${standard.source})${standard.mode ? ` · ${standard.mode} (from ${standard.modeSource})` : ""}`;
}

function StandardEditor({ scope, standard, disabled, onChange }: {
  scope: Scope; standard: EditorStandard; disabled: boolean; onChange: (change: Change) => void;
}) {
  const [value, setValue] = useState(standard.own ?? standard.desired);
  const label = categories[standard.category];
  const prefix = scope.level === "fleet" ? "/api/admin" : `/api/${scope.level}s/${scope.id}`;
  const service = standard.category === "services.watched" ? "watched-services" : "disabled-services";
  function edit(next: Value | null) {
    const description = next === null ? `Clear the override for ${label.toLowerCase()} at this scope.`
      : `Set ${label.toLowerCase()} to ${standardText({ ...standard, desired: next, source: scope.level, mode: undefined })}.`;
    if (Array.isArray(standard.desired)) {
      const path = scope.level === "role" ? `/api/admin/disabled-services/role/${scope.id}` : `${prefix}/${service}`;
      onChange({ path, body: { names: next }, description, confirm: true });
    } else if (standard.category === "firewall.policy") {
      const policy = next === null ? null : Object.fromEntries(profiles.map(profile => [profile, (next as Record<typeof profile, boolean>)[profile] ? "on" : "off"]));
      onChange({ path: `${prefix}/firewall-policy`, body: { policy }, description, action: `${scope.level}.firewall_policy` });
    } else {
      onChange({ path: scope.level === "fleet" ? "/api/settings/usb-power" : `${prefix}/usb-power`, body: { keepOff: next }, description });
    }
  }

  function setMode(mode: Mode | null) {
    onChange({ path: `${prefix}/enforcement/mode`, body: { category: standard.category, mode },
      description: mode ? `Set ${label.toLowerCase()} to ${mode} at this scope.`
        : `Clear the mode override for ${label.toLowerCase()} at this scope.` });
  }

  return <fieldset className="stack" disabled={disabled}>
    <legend><strong>{label}</strong></legend>
    <p><strong>{scope.level === "fleet" ? "Baseline" : standard.own !== null &&
      standard.source === (scope.level === "role" ? `role:${scope.id}` : scope.level) ? "Exception" : "Inherited"}</strong> · {standardText(standard)}</p>
    {scope.level !== "fleet" && standard.own !== null && standard.inherited && (standard.source === standard.inherited.source
      ? <p>Role approval supplies {standardText({ desired: standard.own, source: `role:${scope.id}` })} when no fleet list is set.</p>
      : <p>Overrides {standardText(standard.inherited)}.</p>)}
    {scope.level === "role" && standard.category === "services.watched" && <p>Manage the role list by approving the role baseline.</p>}
    {standard.editable && <div className="row gap wrap">
      {Array.isArray(value) ? <>
        <label className="field"><span>Service key names (one per line)</span>
          <textarea defaultValue={value.join("\n")} onChange={e => setValue(e.target.value.split("\n").map(s => s.trim()).filter(Boolean))} />
        </label>
        <button className="btn" onClick={() => edit(value)}>Save list</button>
      </> : typeof value === "boolean" ? <>
        <label className="field"><span>Desired setting</span>
          <select value={String(value)} onChange={e => setValue(e.target.value === "true")}>
            <option value="true">Keep off</option><option value="false">Allow</option>
          </select>
        </label>
        <button className="btn" onClick={() => edit(value)}>Save policy</button>
      </> : <>
        {profiles.map(profile => <label key={profile} className="field"><span>{profile}</span>
          <select value={String(value[profile])} onChange={e => setValue({ ...value, [profile]: e.target.value === "true" })}>
            <option value="true">On</option><option value="false">Off</option>
          </select>
        </label>)}
        <button className="btn" onClick={() => edit(value)}>Save policy</button>
      </>}
      {standard.own !== null && !(scope.level === "fleet" && standard.category === "firewall.policy")
        && <button className="btn ghost" onClick={() => edit(null)}>{scope.level === "fleet" ? "Reset baseline" : "Clear exception"}</button>}
    </div>}
    {standard.mode && scope.level !== "role" && <div className="row gap wrap" aria-label={`${label} enforcement mode`}>
      <button className="btn" onClick={() => setMode("hold")} disabled={standard.mode === "hold" && standard.modeSource === scope.level}>Hold</button>
      <button className="btn" onClick={() => setMode("observe")} disabled={standard.mode === "observe" && standard.modeSource === scope.level}>Observe</button>
      {standard.modeSource === scope.level && <button className="btn ghost" onClick={() => setMode(null)}>Clear mode override</button>}
    </div>}
  </fieldset>;
}

function portsText(ports: number[]) {
  return ports.join(", ") || "No TCP ports";
}

function SyncPoint({ scope, ports, disabled, onSaved }: {
  scope: Scope; ports: SyncPorts | null; disabled: boolean; onSaved: () => void;
}) {
  const { level, id } = scope;
  const editor = level === "fleet" ? { endpoint: "/api/settings/sync-ports", action: "settings.sync" }
    : level === "client" ? { endpoint: `/api/clients/${id}/sync-ports`, action: "client.sync" }
    : level === "site" ? { endpoint: `/api/sites/${id}/sync`, action: "site.sync" } : null;
  const current = level === "fleet" || level === "client" || level === "site" ? ports?.[level] ?? null : null;
  const clientPorts = level === "site" ? ports?.client ?? null : null;
  const fallback = clientPorts ?? ports?.fleet;
  const inherited = level === "fleet" ? "No TCP ports are configured fleet-wide."
    : fallback != null ? `${portsText(fallback)} (from ${clientPorts !== null ? "client" : "fleet"})` : "No TCP ports configured above this scope";
  return <section className="panel stack">
    <h2>Sync point</h2>
    {ports
      ? <p><strong>{level === "fleet" ? "Baseline" : current !== null ? "Exception" : "Inherited"}</strong> · {portsText(ports.effective)} (from {ports.source === "none" ? "no configured scope" : ports.source})</p>
      : <p>Sync ports resolve by site. See each cabinet below.</p>}
    {current !== null && level !== "fleet" && <p>Overrides {inherited}.</p>}
    {ports && editor && <PortsEditor {...editor} key={JSON.stringify(current)} current={current}
      inherited={<>{inherited}</>} target={id ?? "fleet"} what={level === "fleet" ? "the fleet" : `this ${level}`}
      editable={!disabled} onSaved={onSaved} />}
  </section>;
}

const groups = ["Waiting for your signature", "Lagging", "Read-only", "Current", "Awaiting assembly"] as const;
function cabinetGroup(cabinet: Cabinet): typeof groups[number] {
  if (cabinet.readOnly) return "Read-only";
  if (cabinet.pendingRevision) return "Waiting for your signature";
  if (cabinet.ackedRevision && cabinet.ackedRevision !== cabinet.signedRevision) return "Lagging";
  return cabinet.signedRevision === cabinet.currentRevision ? "Current" : "Awaiting assembly";
}

function CabinetState({ data: { cabinets, summary }, disabled, onChanged }: {
  data: Standards; disabled: boolean; onChanged: () => void;
}) {
  return <section className="panel stack">
    <h2>Affected cabinets</h2>
    <p>{summary.cabinets} cabinets · {summary.current} current · {summary.pending} pending signatures · {summary.lagging} lagging · {summary.readOnly} read-only</p>
    {summary.cabinets > cabinets.length && <p>Showing the first {cabinets.length} cabinets.</p>}
    {groups.map(group => {
      const rows = cabinets.filter(cabinet => cabinetGroup(cabinet) === group);
      return rows.length > 0 && <section key={group}>
        <h3>{group}</h3>
        <ul className="stack">
          {rows.map(cabinet => <li key={cabinet.id}>
            <Link to={`/cabinets/${cabinet.id}/standards`}>{cabinet.hostname || cabinet.name}</Link> · {cabinet.role} · {cabinet.correctionCount} correction records in the last 24 hours
            {cabinet.corrections.some(item => item.failed) && ` (${cabinet.corrections.reduce((sum, item) => sum + item.failed, 0)} failed)`}
            <div>
              <strong>Sync point</strong>{" "}
              <CabinetSyncLine cabinet={{ id: cabinet.id, name: cabinet.name, site: { id: cabinet.siteId } }}
                sync={cabinet.sync} admin={!disabled && cabinet.sync?.role === "satellite" && cabinet.sync.state === "unassigned"}
                onChanged={onChanged} />
              {cabinet.syncPorts && cabinet.role !== "standalone" &&
                <p>Sync ports: {portsText(cabinet.syncPorts.effective)} (from {cabinet.syncPorts.source === "none" ? "no configured scope" : cabinet.syncPorts.source})</p>}
            </div>
            <details>
              <summary>Revisions and effective standards</summary>
              <dl>
                <dt>Desired revision</dt><dd><code>{cabinet.currentRevision}</code></dd>
                <dt>Signed revision</dt><dd><code>{cabinet.signedRevision ?? "—"}</code></dd>
                <dt>Pending revision</dt><dd><code>{cabinet.pendingRevision ?? "—"}</code></dd>
                <dt>Acknowledged revision</dt><dd><code>{cabinet.ackedRevision ?? "—"}</code></dd>
                {cabinet.standards.map(standard => <div key={standard.category}>
                  <dt>{categories[standard.category]}</dt><dd>{standardText(standard)}</dd>
                </div>)}
              </dl>
              {cabinet.syncCabinet && <p>Sync cabinet. The kept-disabled list is skipped.</p>}
              {cabinet.conflicts.length > 0 && <p>Services on both lists are left alone ({cabinet.conflicts.join(", ")}).</p>}
              {cabinet.readOnly && <p>This cabinet is read-only.</p>}
            </details>
          </li>)}
        </ul>
      </section>;
    })}
  </section>;
}

function SigningPanel({ disabled, onChange }: { disabled: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [results, setResults] = useState<{ cabinetId: string; revision: string; text: string }[]>([]);
  async function download() {
    setProblem("");
    setNotice("");
    setBusy(true);
    try {
      const { policies, pending, signing } = await api<{ policies: unknown[]; pending: number; signing: { enabled: boolean } }>("GET", "/api/admin/enforcement/to-sign?limit=2000");
      if (!signing.enabled) setNotice("An Admin signing key must be configured to accept signatures.");
      if (!policies.length) { setNotice("No policies are waiting for a signature."); return; }
      const href = URL.createObjectURL(new Blob([JSON.stringify({ policies }, null, 2)], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href, download: "enforcement-to-sign.json" }).click();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      if (pending > policies.length) setNotice(`This file contains ${policies.length} of ${pending} pending policies. Download the next batch after uploading signatures for this one.`);
    } catch (error) { setProblem(describeError(error)); }
    finally { setBusy(false); }
  }

  async function upload(file: File) {
    setBusy(true);
    setProblem("");
    setNotice("");
    setResults([]);
    try {
      const signatures = readSignatures(await file.text());
      for (const entry of signatures) {
        let text = "Signed.";
        try { await api("POST", `/api/cabinets/${encodeURIComponent(entry.cabinetId)}/enforcement/signature`, entry); }
        catch (error) {
          if (error instanceof ApiError && error.code === "signature_invalid") text = "The signature does not verify. Sign the file you downloaded for this revision and upload the file the script wrote.";
          else if (error instanceof ApiError && error.code === "conflict") text = "This revision is no longer waiting for a signature. Download the batch again.";
          else text = describeError(error);
        }
        setResults(previous => [...previous, { cabinetId: entry.cabinetId, revision: entry.revision, text }]);
      }
      onChange();
    } catch (error) { setProblem(error instanceof Error ? error.message : "Could not read the signatures file."); }
    finally { setBusy(false); }
  }

  return <section className="panel stack">
    <h2>Sign pending policies</h2>
    <p>Download pending policies across the fleet, sign the file offline with <code>Sign-EnforcementPolicy.ps1</code>, then upload the signatures file it writes.</p>
    <fieldset className="row gap wrap" disabled={disabled || busy}>
      <button className="btn" onClick={() => void download()}>Download the batch to sign</button>
      <label className="field"><span>Upload the signatures file</span>
        <input type="file" accept=".json,application/json" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }} />
      </label>
    </fieldset>
    {notice && <p role="status">{notice}</p>}
    {problem && <p className="error" role="alert">{problem}</p>}
    {results.length > 0 && <ul aria-label="Signature results">{results.map((result, index) =>
      <li key={index}><Link to={`/cabinets/${result.cabinetId}/standards`}>{result.cabinetId}</Link> · <code>{result.revision}</code> · <span>{result.text}</span></li>)}</ul>}
  </section>;
}

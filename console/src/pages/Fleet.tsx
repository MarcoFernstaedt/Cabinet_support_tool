import { PAGE_SIZE, Pager, usePaged } from "../components/Pager";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ZONE_NAMES, zoneName } from "./cabinet/Time";
import { PortsEditor, ScannerIdsEditor } from "../components/DeviceSettings";
import { SiteSync, type SiteSyncInfo } from "../components/SyncCabinets";
import { ClientScannerPanel, type ClientScannerState } from "../components/ClientScanner";
import { api, describeError } from "../lib/api";
import { useAction } from "../lib/useAction";
import { useLoad } from "../lib/useLoad";
import { Link } from "../lib/router";
import { atLeast, useSession } from "../lib/session";
import { ago } from "../lib/time";
import { architectureLabel } from "../lib/architecture";
import { Breadcrumbs } from "../components/Layout";
import { Badge, ConfirmDialog, OnlineBadge, StepUpDialog } from "../components/ui";
import { AlertCount } from "./FleetHome";
import { useAlertNews } from "../lib/commands";
import { DemoTag } from "../components/DemoBanner";
import { BulkPolicyApply, describePolicy, PolicyEditor, type Policy } from "../components/FirewallPolicy";
import { WatchListEditor, DisabledListEditor } from "./cabinet/Services";
import { useStartDiagnosis } from "./NetworkDiagnosis";

interface ClientDetail { id: string; name: string; writePaused: boolean;
  scanner: { hardwareIds: string[] | null; fleetHardwareIds: string[] | null }; syncPorts: { ports: number[] | null; fleetPorts: number[] | null };
  fingerprintScanner: ClientScannerState | null;
  /** The client's default zone for its sites, and the fleet's it falls back to. */
  timeZone: { own: string | null; fleet: string | null };
  /** The client's clock tolerance for its sites, and the fleet's (null: the built-in 120 seconds) it falls back to. */
  clockTolerance?: { own: number | null; fleet: number | null };
  sites: { id: string; name: string; cabinets: number; offline: number; openAlerts: number; openMajor: number }[]; }

export function ClientPage({ id }: { id: string }) {
  const { me } = useSession();
  const { data, problem, reload } = useLoad<ClientDetail>(`/api/fleet/clients/${id}`);
  useAlertNews(reload);
  const sitesPaged = usePaged(data?.sites ?? []);
  const total = data?.sites.reduce((n, s) => n + s.cabinets, 0) ?? 0;
  const offline = data?.sites.reduce((n, s) => n + s.offline, 0) ?? 0;
  const alerts = data?.sites.reduce((n, s) => n + s.openMajor, 0) ?? 0;
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Fleet", to: "/" }, { label: data?.name ?? "Client" }]} />
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && (<>
        <h1>{data.name}</h1>
        <div className="totals"><span><strong>{data.sites.length}</strong> sites</span><span><strong>{total}</strong> cabinets</span><span><strong>{offline}</strong> offline</span><span><strong>{alerts}</strong> major {alerts === 1 ? "alert" : "alerts"}</span></div>
        <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Sites of {data.name}</caption>
          <thead><tr><th scope="col">Site</th><th scope="col">Cabinets</th><th scope="col">Offline</th><th scope="col">Alerts</th></tr></thead>
          <tbody>{sitesPaged.rows.map(s => (
            <tr key={s.id}><th scope="row"><Link to={`/sites/${s.id}`}>{s.name}</Link></th><td>{s.cabinets}</td>
              <td>{s.offline > 0 ? <Badge tone="warn">{s.offline} offline</Badge> : <Badge tone="ok">All online</Badge>}</td>
              <td><AlertCount open={s.openAlerts} major={s.openMajor} /></td></tr>))}
          </tbody>
        </table></div>
        <Pager {...sitesPaged} label="sites" />
        <section className="panel" aria-labelledby="client-scanner">
          <h2 id="client-scanner">Fingerprint scanner for {data.name}</h2>
          <ClientScannerPanel key={`fs-${data.id}`} clientId={data.id} name={data.name} state={data.fingerprintScanner} admin={atLeast(me, "admin")} onSaved={reload} />
          {data.fingerprintScanner?.enabled !== false && <ScannerIdsEditor key={data.id} label="This client's scanner IDs" current={data.scanner.hardwareIds}
            inherited={data.scanner.fleetHardwareIds ? <>the fleet default applies (<code>{data.scanner.fleetHardwareIds.join(", ")}</code>).</> : "cabinets find the scanner automatically (the Biometric device)."}
            endpoint={`/api/clients/${data.id}/scanner`} action="client.scanner" target={data.id} what={`every cabinet of ${data.name}`} editable={atLeast(me, "tier2")} onSaved={reload} />}
        </section>
        <section className="panel" aria-labelledby="client-ports">
          <h2 id="client-ports">Sync cabinet ports for {data.name}</h2>
          <PortsEditor key={data.id} current={data.syncPorts.ports}
            inherited={data.syncPorts.fleetPorts?.length ? <>the fleet default applies (<strong>{data.syncPorts.fleetPorts.join(", ")}</strong>).</> : "no ports are set, so only ping and DNS tests run."}
            endpoint={`/api/clients/${data.id}/sync-ports`} action="client.sync" target={data.id} what={`every site of ${data.name}`} editable={atLeast(me, "admin")} onSaved={reload} />
        </section>
        <WatchedServices key={`watch-${data.id}`} level="clients" id={data.id} name={data.name} editable={atLeast(me, "tier2")} />
        <DisabledServices key={`disabled-${data.id}`} level="clients" id={data.id} name={data.name} editable={atLeast(me, "tier2")} />
        <TimeZoneEditor key={`tz-${data.id}`} id={`client-tz-${data.id}`} heading={`Time zone for ${data.name}'s sites`} endpoint={`/api/clients/${data.id}/time-zone`}
          current={data.timeZone.own} inherited={data.timeZone.fleet ? { zone: data.timeZone.fleet, from: "the fleet default" } : null}
          what={`sites of ${data.name} without their own`} editable={atLeast(me, "tier2")} onSaved={reload} />
        <ClockToleranceEditor key={`tol-${data.id}`} id={`client-tol-${data.id}`} heading={`Clock tolerance for ${data.name}'s sites`}
          endpoint={`/api/clients/${data.id}/clock-tolerance`} current={data.clockTolerance?.own ?? null}
          inherited={data.clockTolerance?.fleet != null ? { seconds: data.clockTolerance.fleet, from: "the fleet default" } : { seconds: CLOCK_TOLERANCE_DEFAULT, from: "the built-in default" }}
          editable={atLeast(me, "tier2")} onSaved={reload} />
        <ClientFirewallPolicy key={data.id} clientId={data.id} name={data.name} editable={atLeast(me, "admin")} />
        <UsbPowerEditor key={`usb-${data.id}`} heading={`USB power for ${data.name}'s cabinets`} endpoint={`/api/clients/${data.id}/usb-power`} scope="client" editable={atLeast(me, "admin")} />
        <BulkPolicyApply key={`bulk-${data.id}`} scope="client" id={data.id} name={data.name} allowed={atLeast(me, "tier1")} />
      </>)}
    </div>
  );
}

export interface CabinetRow { id: string; name: string; demo?: boolean; role: string; status: string; online: boolean; lastHeartbeatAt: string | null; agentVersion: string | null; architecture: string | null; readOnly: boolean | null; hostname: string | null; openAlerts: number; unsignedUpgrades?: boolean; syncUnassigned?: boolean;
  /** No approved baseline applies to it yet. */
  baselineRequired?: boolean; }
export interface SiteDetail { id: string; name: string; client: { id: string; name: string }; timeZone: string | null; networkBaseline: Baseline | null;
  /** The zone its cabinets are held to and where it comes from (site, client or fleet; null: none is checked). */
  timeZoneApplies?: { zone: string | null; source: "site" | "client" | "fleet" | null };
  /** How far its cabinets' clocks may be off before their alert opens, and where that comes from. */
  clockTolerance?: { own: number | null; client: number | null; seconds: number; source: "site" | "client" | "fleet" | "default" };
  sync: SiteSyncInfo;
  scanner: { hardwareIds: string[] | null; clientHardwareIds: string[] | null; fleetHardwareIds: string[] | null };
  /** One page of the site's cabinets (the server pages them, D81); `cabinetCount` is all of them. */
  cabinets: CabinetRow[]; cabinetCount: number; cabinetsPage: { limit: number; offset: number; hasMore: boolean }; }

export const roleLabel = (r: string) => ({ sync: "Sync", satellite: "Satellite", standalone: "Standalone" } as Record<string, string>)[r] ?? r;

export function SitePage({ id }: { id: string }) {
  const { me } = useSession();
  // The server sends one page of the site's cabinets at a time (D81): a site can have more than one response holds.
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [id]);
  const loaded = useLoad<SiteDetail>(`/api/fleet/sites/${id}?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`);
  // While the next page loads, the site stays on screen, so the panels below it keep what is being typed in them.
  const last = useRef<SiteDetail | null>(null);
  if (loaded.data) last.current = loaded.data;
  const data = loaded.data ?? (last.current?.id === id ? last.current : null);
  const { problem, reload } = loaded;
  useAlertNews(reload);
  const count = data?.cabinetCount ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const cabinetsPaged = { rows: data?.cabinets ?? [], page: Math.min(page, pages - 1), pages, total: count, size: PAGE_SIZE, setPage };
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Fleet", to: "/" }, ...(data ? [{ label: data.client.name, to: `/clients/${data.client.id}` }] : []), { label: data?.name ?? "Site" }]} />
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && (<>
        <h1>{data.name}</h1>
        <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Cabinets at {data.name}</caption>
          <thead><tr><th scope="col">Cabinet</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Last heard</th><th scope="col">Agent</th><th scope="col">Read-only</th><th scope="col">Baseline</th><th scope="col">Alerts</th></tr></thead>
          <tbody>{cabinetsPaged.rows.map(c => (
            <tr key={c.id}>
              <th scope="row"><Link to={`/cabinets/${c.id}`}>{c.name}</Link>{c.demo && <> <DemoTag /></>}{c.hostname && <div className="muted small">{c.hostname}</div>}</th>
              <td>{roleLabel(c.role)}{c.syncUnassigned && <div><Badge tone="warn">Enrollment incomplete</Badge></div>}</td><td><OnlineBadge online={c.online} /></td><td>{ago(c.lastHeartbeatAt)}</td>
              <td>{c.agentVersion ?? "unknown"}{architectureLabel(c.architecture) && <div className="muted small">{architectureLabel(c.architecture)}</div>}
                {c.unsignedUpgrades && <div><Badge tone="warn">Test build</Badge></div>}</td><td>{c.readOnly ? "Yes" : "No"}</td>
              <td>{c.baselineRequired ? <Badge tone="warn">Baseline required</Badge> : <span className="muted">In force</span>}</td>
              <td>{c.openAlerts > 0 ? <Link to={`/cabinets/${c.id}/alerts`}>{c.openAlerts} open</Link> : <span className="muted">None</span>}</td>
            </tr>))}
          </tbody>
        </table></div>
        <Pager {...cabinetsPaged} label="cabinets" />
        <SiteStandards key={`std-${data.id}`} siteId={data.id} name={data.name} role={me.role} onSaved={reload} />
        <SiteNetwork key={`net-${data.id}`} siteId={data.id} name={data.name} baseline={data.networkBaseline} cabinets={data.cabinetCount} editable={atLeast(me, "tier2")} onSaved={reload} />
        <SiteTimeZone key={`tz-${data.id}`} siteId={data.id} name={data.name} current={data.timeZone} applies={data.timeZoneApplies} editable={atLeast(me, "tier2")} onSaved={reload} />
        <SiteClockTolerance key={`tol-${data.id}`} siteId={data.id} name={data.name} tolerance={data.clockTolerance} editable={atLeast(me, "tier2")} onSaved={reload} />
        <SiteFirewallPolicy key={`fw-${data.id}`} siteId={data.id} name={data.name} editable={atLeast(me, "admin")} />
        <UsbPowerEditor key={`usb-${data.id}`} heading={`USB power at ${data.name}`} endpoint={`/api/sites/${data.id}/usb-power`} scope="site" editable={atLeast(me, "admin")} />
        <SiteSync key={data.id} siteId={data.id} name={data.name} sync={data.sync} editable={atLeast(me, "admin")} onSaved={reload} />
        <section className="panel" aria-labelledby="site-scanner">
          <h2 id="site-scanner">Fingerprint scanner at {data.name}</h2>
          <ScannerIdsEditor key={data.id} label="This site's scanner IDs" current={data.scanner.hardwareIds}
            inherited={data.scanner.clientHardwareIds ? <>the client's setting applies (<code>{data.scanner.clientHardwareIds.join(", ")}</code>).</>
              : data.scanner.fleetHardwareIds ? <>the fleet default applies (<code>{data.scanner.fleetHardwareIds.join(", ")}</code>).</> : "cabinets find the scanner automatically (the Biometric device)."}
            endpoint={`/api/sites/${data.id}/scanner`} action="site.scanner" target={data.id} what={`every cabinet at ${data.name}`} editable={atLeast(me, "tier2")} onSaved={reload} />
        </section>
        <WatchedServices key={`watch-${data.id}`} level="sites" id={data.id} name={data.name} editable={atLeast(me, "tier2")} />
        <DisabledServices key={`disabled-${data.id}`} level="sites" id={data.id} name={data.name} editable={atLeast(me, "tier2")} />
        <BulkPolicyApply key={`bulk-${data.id}`} scope="site" id={data.id} name={data.name} allowed={atLeast(me, "tier1")} />
      </>)}
    </div>
  );
}

interface Standards {
  clientId: string;
  current: { networkBaseline: Baseline | null; timeZone: string | null; inheritedTimeZone: string | null; siteFirewall: Policy | null; inheritedFirewall: Policy; inheritedFirewallFrom: "client" | "fleet" };
  suggested: { networkBaseline: { baseline: Baseline; fromCabinet: { id: string; name: string }; readAt: string } | null;
    timeZone: { timeZone: string; fromCabinet: { id: string; name: string } } | null; firewall: { policy: Policy; fromCabinet: { id: string; name: string } } | null };
}

/**
 * Onboarding for a site: the three standards cabinets are compared with (network baseline, time zone, firewall policy), each with a
 * button to adopt what a cabinet here already reports. Those settings only say what "right" looks like; nothing changes on a cabinet.
 * The server checks the role and the authenticator code for each save.
 */
function SiteStandards({ siteId, name, role, onSaved }: { siteId: string; name: string; role: string; onSaved: () => void }) {
  const { data, reload } = useLoad<Standards>(`/api/sites/${siteId}/standards`);
  const [ask, setAsk] = useState<null | "baseline" | "firewall">(null);
  const [problem, setProblem] = useState<string | null>(null);
  const timeZone = useAction();
  const diagnose = useStartDiagnosis();
  // F6.R3: every standard at once, from this site's own cabinets or copied from a site set up the way this one should be.
  const sites = useLoad<{ id: string; name: string; sites: { id: string; name: string }[] }[]>(role === "admin" ? "/api/admin/clients" : null);
  const [applying, setApplying] = useState<null | { from: "suggested" | { siteId: string }; parts: string[]; what: string }>(null);
  const [copyFrom, setCopyFrom] = useState("");
  const [applied, setApplied] = useState<string | null>(null);
  if (!data) return null;
  const canTier2 = role === "tier2" || role === "admin", canAdmin = role === "admin";
  const { current: cur, suggested: sug } = data;
  const done = () => { reload(); onSaved(); };
  const rows: { label: string; value: ReactNode | null; action: ReactNode }[] = [
    { label: "Network",
      value: cur.networkBaseline ? <>{cur.networkBaseline.addressing === "dhcp" ? "DHCP" : "Fixed addresses"}, gateway <code>{cur.networkBaseline.gateway}</code>, DNS <code>{cur.networkBaseline.dnsServers.join(", ")}</code></> : null,
      action: cur.networkBaseline || !canTier2 ? null : sug.networkBaseline
        ? <button className="btn" onClick={() => setAsk("baseline")}>Use {sug.networkBaseline.fromCabinet.name}'s network</button>
        : <button className="btn" disabled={diagnose.busy} onClick={() => void diagnose.start({ siteId })}>Read the network first</button> },
    { label: "Time zone", value: cur.timeZone ? zoneName(cur.timeZone) : null,
      action: cur.timeZone || !canTier2 || !sug.timeZone ? null : <button className="btn" onClick={async () => {
        if (await timeZone.run(() => api("PUT", `/api/sites/${siteId}/time-zone`, { timeZone: sug.timeZone!.timeZone }))) done();
      }}>Use {zoneName(sug.timeZone.timeZone)} (from {sug.timeZone.fromCabinet.name})</button> },
    { label: "Firewall", value: cur.siteFirewall ? describePolicy(cur.siteFirewall) : null,
      action: cur.siteFirewall || !canAdmin || !sug.firewall ? null : <button className="btn" onClick={() => setAsk("firewall")}>Use {sug.firewall.fromCabinet.name}'s settings for this site</button> },
  ];
  const missing = rows.filter(r => !r.value).length;
  const PART_NAME: Record<string, string> = { networkBaseline: "network", timeZone: "time zone", firewall: "firewall policy" };
  const suggestedParts = [...(!cur.networkBaseline && sug.networkBaseline ? ["networkBaseline"] : []), ...(!cur.timeZone && sug.timeZone ? ["timeZone"] : []),
    ...(!cur.siteFirewall && sug.firewall ? ["firewall"] : [])];
  return (
    <section className="panel" aria-labelledby={`std-${siteId}`}>
      <h2 id={`std-${siteId}`}>Standards for {name}</h2>
      <ul className="plain">{rows.map(r => (
        <li key={r.label} className="row gap wrap"><strong>{r.label}:</strong> {r.value ?? <span className="muted">Not set{r.label === "Firewall" ? `; ${cur.inheritedFirewallFrom === "client" ? "the client's policy" : "the fleet default"} applies (${describePolicy(cur.inheritedFirewall)})`
          : r.label === "Time zone" && cur.inheritedTimeZone ? `; ${zoneName(cur.inheritedTimeZone)} applies from the client or fleet` : ""}</span>} {r.action}</li>))}</ul>
      {canAdmin && (
        <div className="row gap wrap">
          {suggestedParts.length > 1 && <button className="btn" onClick={() => setApplying({ from: "suggested", parts: suggestedParts, what: `what this site's cabinets report for its ${suggestedParts.map(p => PART_NAME[p]).join(", ")}` })}>
            Apply all {suggestedParts.length} suggestions</button>}
          <label className="field inline"><span>Copy the standards of</span><select value={copyFrom} onChange={e => setCopyFrom(e.target.value)}>
            <option value="">another site…</option>
            {(sites.data ?? []).flatMap(c => c.sites.filter(s => s.id !== siteId).map(s => <option key={s.id} value={s.id}>{c.name} / {s.name}</option>))}</select></label>
          <button className="btn" disabled={!copyFrom} onClick={() => setApplying({ from: { siteId: copyFrom }, parts: ["networkBaseline", "timeZone", "firewall"], what: "the other site's own network, time zone and firewall policy" })}>Copy</button>
          {sites.problem && <span className="error small" role="alert">Could not read the sites: {sites.problem} <button type="button" className="btn small" onClick={() => sites.reload()}>Try again</button></span>}
        </div>)}
      {applied && <p className="ok" role="status">{applied}</p>}
      {applying && <StepUpDialog open action="site.apply_standards" target={siteId} params={{ from: applying.from, parts: applying.parts }} onClose={() => setApplying(null)}
        description={<p>Set <strong>{name}</strong>'s standards to {applying.what}. Each one is set as if it were set on its own; nothing changes on a cabinet.</p>}
        onToken={async token => {
          try {
            const r = await api<{ applied: string[]; skipped: { part: string; why: string }[] }>("POST", `/api/sites/${siteId}/standards/apply`, { from: applying.from, parts: applying.parts, stepUpToken: token });
            setApplied(`Set: ${r.applied.map(p => PART_NAME[p]).join(", ")}.${r.skipped.length ? ` Not set: ${r.skipped.map(x => `${PART_NAME[x.part]} (${x.why})`).join("; ")}.` : ""}`);
            done();
          } catch (e) { setProblem(describeError(e)); throw e; }
        }} />}
      {diagnose.problem && <p className="error" role="alert">{diagnose.problem}</p>}
      {(problem ?? timeZone.problem) && <p className="error" role="alert">{problem ?? timeZone.problem}</p>}
      {sug.networkBaseline && !cur.networkBaseline && <ConfirmDialog open={ask === "baseline"} onClose={() => setAsk(null)}
        description={<p>Set the network baseline for <strong>{name}</strong> from <strong>{sug.networkBaseline.fromCabinet.name}</strong>: {sug.networkBaseline.baseline.addressing === "dhcp" ? "DHCP" : "fixed addresses"}, gateway {sug.networkBaseline.baseline.gateway}/{sug.networkBaseline.baseline.prefixLength}, DNS {sug.networkBaseline.baseline.dnsServers.join(", ")}. Check that this cabinet's network is the right one first. Nothing changes on a cabinet.</p>}
        onConfirm={async () => { try { await api("PUT", `/api/sites/${siteId}/network-baseline`, { baseline: sug.networkBaseline!.baseline }); done(); } catch (e) { setProblem(describeError(e)); throw e; } }} />}
      {sug.firewall && !cur.siteFirewall && <StepUpDialog open={ask === "firewall"} action="site.firewall_policy" target={siteId} params={{ policy: sug.firewall.policy }} onClose={() => setAsk(null)}
        description={<p>Set the firewall policy for <strong>{name}</strong> to <strong>{describePolicy(sug.firewall.policy)}</strong>, as {sug.firewall.fromCabinet.name} has it now. It applies to this site only. Nothing changes on a cabinet until someone applies it.</p>}
        onToken={async token => { try { await api("PUT", `/api/sites/${siteId}/firewall-policy`, { policy: sug.firewall!.policy, stepUpToken: token }); done(); } catch (e) { setProblem(describeError(e)); throw e; } }} />}
    </section>
  );
}

export interface Baseline { addressing: "dhcp" | "static"; prefixLength: number; gateway: string; dnsServers: string[] }

/**
 * The site's network: its baseline (what the network should look like), and the diagnosis of every cabinet here at once. A
 * baseline changes nothing on a cabinet; it is what the diagnosis compares each cabinet with. Tier 2 and up set it.
 */
export function SiteNetwork({ siteId, name, baseline, cabinets, editable, onSaved }: { siteId: string; name: string; baseline: Baseline | null; cabinets: number; editable: boolean; onSaved: () => void }) {
  const diagnose = useStartDiagnosis();
  const [form, setForm] = useState({ addressing: baseline?.addressing ?? "dhcp", prefixLength: String(baseline?.prefixLength ?? 24), gateway: baseline?.gateway ?? "", dns: baseline?.dnsServers.join(", ") ?? "" });
  const [pending, setPending] = useState<{ baseline: Baseline | null } | undefined>();
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Opened from the demo guide: run the diagnosis straight away.
  useEffect(() => { if (new URLSearchParams(window.location.search).get("diagnose") === "network") void diagnose.start({ siteId }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const parsed = (): Baseline => ({ addressing: form.addressing as "dhcp" | "static", prefixLength: Number(form.prefixLength), gateway: form.gateway.trim(), dnsServers: form.dns.split(/[\s,]+/).filter(Boolean) });
  return (
    <section className="panel" aria-labelledby={`net-${siteId}`}>
      <div className="panel-head">
        <div>
          <h2 id={`net-${siteId}`}>Network at {name}</h2>
        </div>
        <button className="btn primary" data-tour="site-diagnose" onClick={() => void diagnose.start({ siteId })} disabled={diagnose.busy || cabinets === 0 || cabinets > 60}>
          {diagnose.busy ? "Starting…" : `Diagnose network (${cabinets} ${cabinets === 1 ? "cabinet" : "cabinets"})`}</button>
      </div>
      {diagnose.problem && <p className="error" role="alert">{diagnose.problem}</p>}
      {baseline
        ? <p>Baseline: <strong>{baseline.addressing === "dhcp" ? "addresses from DHCP" : "fixed addresses"}</strong>, gateway <code>{baseline.gateway}</code>/{baseline.prefixLength}, DNS <code>{baseline.dnsServers.join(", ")}</code>.</p>
        : <p className="notice warn">No baseline is set for this site, so the diagnosis cannot tell whether an address, gateway or DNS server is wrong.{editable ? " Set it below." : " A Tier 2 person can set it."}</p>}
      {editable && (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending({ baseline: parsed() }); }}>
          <label className="field inline"><span>Addresses</span>
            <select value={form.addressing} onChange={e => setForm(f => ({ ...f, addressing: e.target.value as "dhcp" | "static" }))}><option value="dhcp">From DHCP</option><option value="static">Fixed</option></select></label>
          <label className="field inline"><span>Gateway</span><input required value={form.gateway} onChange={e => setForm(f => ({ ...f, gateway: e.target.value }))} placeholder="10.21.4.1" size={14} /></label>
          <label className="field inline"><span>Prefix length</span><input required inputMode="numeric" value={form.prefixLength} onChange={e => setForm(f => ({ ...f, prefixLength: e.target.value.replace(/\D/g, "") }))} size={3} /></label>
          <label className="field inline"><span>DNS servers (up to 4)</span><input required value={form.dns} onChange={e => setForm(f => ({ ...f, dns: e.target.value }))} placeholder="10.21.4.10, 10.21.4.11" size={26} /></label>
          <button className="btn" type="submit">Save baseline</button>
          {baseline && <button className="btn ghost" type="button" onClick={() => { setProblem(null); setSaved(false); setPending({ baseline: null }); }}>Remove</button>}
          {saved && <span className="ok" role="status">Saved.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>)}
      <ConfirmDialog open={pending !== undefined} onClose={() => setPending(undefined)}
        description={<p>{pending?.baseline ? <>Set the network baseline for <strong>{name}</strong>: {pending.baseline.addressing === "dhcp" ? "DHCP" : "fixed addresses"}, gateway {pending.baseline.gateway}/{pending.baseline.prefixLength}, DNS {pending.baseline.dnsServers.join(", ")}.</> : <>Remove the network baseline for <strong>{name}</strong>.</>} Nothing changes on a cabinet.</p>}
        onConfirm={async () => {
          try { await api("PUT", `/api/sites/${siteId}/network-baseline`, { baseline: pending?.baseline ?? null }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); throw e; }
        }} />
    </section>
  );
}

const ZONE_FROM: Record<string, string> = { client: "the client's default", fleet: "the fleet default" };

/**
 * The time zone a site's cabinets should use (module 21): the site's own, else the client's, else the fleet's. Setting it changes
 * nothing on a cabinet: cabinets in another zone get a minor "Wrong time zone" alert, and are corrected from their Time section or
 * Fleet operations. Tier 2 and up.
 */
export function SiteTimeZone({ siteId, name, current, applies, editable, onSaved }: { siteId: string; name: string; current: string | null;
  applies?: { zone: string | null; source: string | null } | undefined; editable: boolean; onSaved: () => void }) {
  const inherited = !current && applies?.zone && applies.source ? { zone: applies.zone, from: ZONE_FROM[applies.source] ?? applies.source } : null;
  return <TimeZoneEditor id={`tz-${siteId}`} heading={`Time zone at ${name}`} endpoint={`/api/sites/${siteId}/time-zone`} current={current} inherited={inherited}
    what={`${name}'s cabinets`} editable={editable} onSaved={onSaved} />;
}

/** One level's time zone (a site's, a client's default or the fleet default), with what applies when it sets none. */
export function TimeZoneEditor({ id, heading, endpoint, current, inherited, what, editable, onSaved }: { id: string; heading: string; endpoint: string; current: string | null;
  inherited: { zone: string; from: string } | null; what: string; editable: boolean; onSaved: () => void }) {
  const [zone, setZone] = useState(current ?? "");
  const { run, problem, saved } = useAction();
  const save = async () => { if (await run(() => api("PUT", endpoint, { timeZone: zone || null }))) onSaved(); };
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      {!current && <p className="muted">{inherited ? <>Not set here; {inherited.from} applies: <strong>{zoneName(inherited.zone)}</strong>.</> : `Not set here or above, so no zone is checked for ${what}.`}</p>}
      {editable ? (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); void save(); }}>
          <label className="field inline"><span>Time zone</span>
            <select value={zone} onChange={e => setZone(e.target.value)}>
              <option value="">{inherited ? `Not set (use ${inherited.from})` : "Not set"}</option>
              {Object.entries(ZONE_NAMES).map(([z, label]) => <option key={z} value={z}>{label}</option>)}
            </select></label>
          <button className="btn" disabled={zone === (current ?? "")}>Save</button>
          {saved && <span className="ok" role="status">Saved. Cabinets are compared with it at once.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>) : current && <p>{zoneName(current)}</p>}
    </section>
  );
}

/** The clock tolerance when no site, client or fleet setting gives one, and the highest any of them may set (D109). */
export const CLOCK_TOLERANCE_DEFAULT = 120;
const TOLERANCE_FROM: Record<string, string> = { client: "the client's default", fleet: "the fleet default", default: "the built-in default" };

/** How far a site's cabinets' clocks may be off before their minor "Clock is off" alert opens: the site's own, else the client's, else the fleet's. Tier 2 and up. */
export function SiteClockTolerance({ siteId, name, tolerance, editable, onSaved }: { siteId: string; name: string;
  tolerance?: { own: number | null; seconds: number; source: string } | undefined; editable: boolean; onSaved: () => void }) {
  const inherited = tolerance && tolerance.own === null ? { seconds: tolerance.seconds, from: TOLERANCE_FROM[tolerance.source] ?? tolerance.source } : null;
  return <ClockToleranceEditor id={`tol-${siteId}`} heading={`Clock tolerance at ${name}`} endpoint={`/api/sites/${siteId}/clock-tolerance`}
    current={tolerance?.own ?? null} inherited={inherited} editable={editable} onSaved={onSaved} />;
}

/**
 * One level's clock tolerance (a site's, a client's default or the fleet default), with what applies when it sets none. From 10 to 120
 * seconds: the agent refuses commands from a server more than two minutes ahead of its clock, so a looser tolerance would hide that.
 * The server checks the range and the role; this form only helps.
 */
export function ClockToleranceEditor({ id, heading, endpoint, current, inherited, editable, onSaved }: { id: string; heading: string; endpoint: string;
  current: number | null; inherited: { seconds: number; from: string } | null; editable: boolean; onSaved: () => void }) {
  const [value, setValue] = useState(current === null ? "" : String(current));
  const { run, problem, saved } = useAction();
  const save = async () => { if (await run(() => api("PUT", endpoint, { seconds: value === "" ? null : Number(value) }))) onSaved(); };
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      <p className="muted">How far a cabinet's clock may be from the server's before it gets a minor "Clock is off" alert.
        {current === null && inherited && <> Not set here; {inherited.from} applies: <strong>{inherited.seconds} seconds</strong>.</>}</p>
      {editable ? (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); void save(); }}>
          <label className="field inline"><span>Seconds (10 to 120, empty to inherit)</span>
            <input type="number" min={10} max={CLOCK_TOLERANCE_DEFAULT} step={1} value={value} onChange={e => setValue(e.target.value)} /></label>
          <button className="btn" disabled={value === (current === null ? "" : String(current))}>Save</button>
          {saved && <span className="ok" role="status">Saved. Cabinets are checked against it at once.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>) : current !== null && <p>{current} seconds</p>}
    </section>
  );
}

const USB_FROM: Record<string, string> = { client: "the client's policy", fleet: "the fleet default", default: "the built-in default (keep off)" };

/**
 * The USB power policy (plan to completion, section 5.5): keep Windows' USB selective suspend off, set for the fleet with client and site
 * exceptions, so a port is not switched off and a fingerprint scanner or cash drawer dropped. An Admin changes it; the most specific level
 * with a value wins, and with nothing set anywhere the built-in fleet default (keep off) applies.
 */
export function UsbPowerEditor({ heading, endpoint, scope, editable }: { heading: string; endpoint: string; scope: "fleet" | "client" | "site"; editable: boolean }) {
  const { data, reload } = useLoad<{ keepOff: boolean; source: string; site?: boolean | null; client?: boolean | null; fleet?: boolean | null }>(endpoint);
  const [choice, setChoice] = useState<"keep" | "allow" | "inherit" | null>(null);
  const { run, problem, saved } = useAction();
  if (!data) return null;
  const own = scope === "site" ? (data.site ?? null) : scope === "client" ? (data.client ?? null) : (data.fleet ?? null);
  const current: "keep" | "allow" | "inherit" = own === true ? "keep" : own === false ? "allow" : scope === "fleet" ? "keep" : "inherit";
  const shown = choice ?? current;
  const save = async () => {
    const keepOff = shown === "keep" ? true : shown === "allow" ? false : null;
    if (await run(() => api("PUT", endpoint, { keepOff }))) { setChoice(null); reload(); }
  };
  return (
    <section className="panel" aria-labelledby={`usbpower-${scope}`}>
      <h2 id={`usbpower-${scope}`}>{heading}</h2>
      <p className="muted">Windows' USB selective suspend can switch a port off to save power and drop a fingerprint scanner or cash drawer until it is touched. Keeping it off avoids that.
        {own === null && scope !== "fleet" && <> Not set here; {USB_FROM[data.source] ?? data.source} applies (<strong>{data.keepOff ? "keep off" : "allowed"}</strong>).</>}</p>
      {editable ? (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); void save(); }}>
          <label className="field inline"><span>USB selective suspend</span>
            <select value={shown} onChange={e => setChoice(e.target.value as "keep" | "allow" | "inherit")}>
              <option value="keep">Keep off</option>
              <option value="allow">Allowed</option>
              {scope !== "fleet" && <option value="inherit">Inherit the level above</option>}
            </select></label>
          <button className="btn" disabled={shown === current}>Save</button>
          {saved && <span className="ok" role="status">Saved.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>
      ) : <p>{current === "keep" ? "Keep off" : current === "allow" ? "Allowed" : "Inherited"}</p>}
    </section>
  );
}

/** The services this client's (or site's) cabinets keep running (milestone 10); Tier 2 and up change the list. */
export function WatchedServices({ level, id, name, editable }: { level: "clients" | "sites"; id: string; name: string; editable: boolean }) {
  const { data, reload } = useLoad<{ own: string[] | null; client: string[] | null; fleet: string[] | null; roles?: Record<string, string[]> }>(`/api/${level}/${id}/watched-services`);
  const roles = Object.entries(data?.roles ?? {});
  // With no client or fleet list, each cabinet falls back to its role's list (F7.R4, D34): say so, role by role, rather than "none".
  const above = data?.client ? <>the client's list applies (<code>{data.client.join(", ") || "none"}</code>).</>
    : data?.fleet ? <>the fleet default applies (<code>{data.fleet.join(", ") || "none"}</code>).</>
    : roles.length > 0 ? <>each cabinet keeps its role's required services running ({roles.map(([r, n], i) => <span key={r}>{i > 0 && "; "}{r}: <code>{n.join(", ") || "none"}</code></span>)}). A list saved here replaces them for every cabinet here, so it starts from all of them.</>
    : null;
  // A new list starts from the one it replaces, so adding a service never drops what was already kept running.
  const startFrom = data?.client ?? data?.fleet ?? [...new Set(roles.flatMap(([, n]) => n))];
  return (
    <section className="panel" aria-labelledby={`${level}-watched`}>
      <h2 id={`${level}-watched`}>Watched services for {name}</h2>
      {data && <WatchListEditor endpoint={`/api/${level}/${id}/watched-services`} own={data.own} inherited={above} startFrom={startFrom}
        what={level === "clients" ? `every cabinet of ${name}` : `every cabinet at ${name}`} editable={editable} onSaved={reload} />}
    </section>
  );
}

/** The services this client's (or site's) cabinets keep disabled (plan §5.3); Tier 2 and up change the list. */
export function DisabledServices({ level, id, name, editable }: { level: "clients" | "sites"; id: string; name: string; editable: boolean }) {
  const { data, reload } = useLoad<{ own: string[] | null; client: string[] | null; fleet: string[] | null }>(`/api/${level}/${id}/disabled-services`);
  const above = data?.client ? <>the client's list applies (<code>{data.client.join(", ") || "none"}</code>).</>
    : data?.fleet ? <>the fleet default applies (<code>{data.fleet.join(", ") || "none"}</code>).</>
    : null;
  return (
    <section className="panel" aria-labelledby={`${level}-disabled`}>
      <h2 id={`${level}-disabled`}>Services kept disabled for {name}</h2>
      {data && <DisabledListEditor endpoint={`/api/${level}/${id}/disabled-services`} own={data.own} inherited={above}
        what={level === "clients" ? `every cabinet of ${name}` : `every cabinet at ${name}`} editable={editable} onSaved={reload} />}
    </section>
  );
}

/** A site's own firewall policy (Admin, with a code), or the client's, else the fleet default, when it has none. */
export function SiteFirewallPolicy({ siteId, name, editable }: { siteId: string; name: string; editable: boolean }) {
  const { data, reload } = useLoad<{ own: Policy | null; client: Policy | null; fleet: Policy }>(`/api/sites/${siteId}/firewall-policy`);
  return (
    <section className="panel" aria-labelledby={`site-firewall-${siteId}`}>
      <h2 id={`site-firewall-${siteId}`}>Firewall policy at {name}</h2>
      {data && <PolicyEditor current={data.own} inherited={data.client ?? data.fleet} inheritedName={data.client ? "the client's policy" : "the fleet default"}
        endpoint={`/api/sites/${siteId}/firewall-policy`} action="site.firewall_policy" target={siteId} what={name} editable={editable} onSaved={reload} />}
    </section>
  );
}

/** A client's own firewall policy (Admin, with a code), or the fleet default when it has none. */
export function ClientFirewallPolicy({ clientId, name, editable }: { clientId: string; name: string; editable: boolean }) {
  const { data, reload } = useLoad<{ own: Policy | null; fleet: Policy }>(`/api/clients/${clientId}/firewall-policy`);
  return (
    <section className="panel" aria-labelledby="client-firewall">
      <h2 id="client-firewall">Firewall policy for {name}</h2>
      {data && <PolicyEditor current={data.own} inherited={data.fleet} endpoint={`/api/clients/${clientId}/firewall-policy`} action="client.firewall_policy"
        target={clientId} what={name} editable={editable} onSaved={reload} />}
    </section>
  );
}

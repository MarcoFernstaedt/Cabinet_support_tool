// Editors for the device settings that follow the client: the fingerprint scanner's hardware IDs and the sync
// cabinet's TCP ports. Each level (fleet, client, site, cabinet) is edited the same way; an empty value removes
// that level's setting so the level above applies. The server enforces roles and needs a step-up for each change.
import { useState, type ReactNode } from "react";
import { api, describeError } from "../lib/api";
import { parseSyncPorts, SYNC_PORTS_RULE } from "../lib/ports";
import { parseDrawerAddresses, type DrawerAddress } from "../lib/drawer";
import { ConfirmDialog, StepUpDialog } from "./ui";

export const SCANNER_SOURCE: Record<string, string> = {
  cabinet: "this cabinet's own setting", site: "the site's setting", client: "the client's setting", fleet: "the fleet default",
  automatic: "automatic detection: the cabinet finds its scanner itself (the Biometric device)",
};
export const PORTS_SOURCE: Record<string, string> = { site: "this site's own setting", client: "the client's default", fleet: "the fleet default", none: "no setting (no ports set)" };

const parseIds = (text: string) => text.split(/\s+/).map(s => s.trim()).filter(Boolean);

/** The fleet's drawer-link addresses (fleet-management plan, PR 1): one of them on a cabinet's Ethernet adapter counts as the drawer. */
export function DrawerAddressesEditor({ current, source, editable, onSaved }: {
  current: DrawerAddress[]; source: "fleet" | "default"; editable: boolean; onSaved: () => void;
}) {
  const [text, setText] = useState(current.map(a => `${a.address}/${a.prefixLength}`).join("\n"));
  const [pending, setPending] = useState<DrawerAddress[] | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { list, valid } = parseDrawerAddresses(text);
  return (
    <div className="stack">
      <p>In use: <strong>{current.map(a => `${a.address}/${a.prefixLength}`).join(", ") || "none"}</strong>{" "}
        {source === "default" ? "(the built-in default; no list has been set)." : "(set here)."}</p>
      {editable && (
        <form className="stack" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending(list); }}>
          <label className="field"><span>Drawer addresses (one per line, <code>172.23.0.1/24</code> or <code>172.23.0.1 255.255.255.0</code>; empty to restore the default)</span>
            <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={"172.23.0.1/24"} /></label>
          <div className="row gap"><button className="btn" disabled={!valid || list.length > 16}>Save</button>
            {!valid && <span className="error">Each line is an IPv4 address with an optional /prefix or mask; no duplicates.</span>}
            {list.length > 16 && <span className="error">At most 16 addresses.</span>}
            {saved && <span className="ok" role="status">Saved. Drawer checks use it right away.</span>}</div>
          {problem && <p className="error" role="alert">{problem}</p>}
        </form>)}
      {/* No authenticator code: this only changes what counts as the drawer link, on no cabinet; it is Admin-only and audited. */}
      <ConfirmDialog open={pending !== undefined} onClose={() => setPending(undefined)}
        description={<p>{pending && pending.length ? <>Use <code>{pending.map(a => `${a.address}/${a.prefixLength}`).join(", ")}</code> as the fleet's drawer addresses.</>
          : <>Clear the drawer-address list, so the built-in default applies again.</>}{" "}This changes what the drawer check treats as the drawer link; nothing changes on the cabinets themselves.</p>}
        onConfirm={async () => {
          try { await api("PUT", "/api/settings/drawer-addresses", { addresses: pending ?? [] }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); throw e; }
        }} />
    </div>
  );
}

export interface DiskThresholds { warnPercent: number; warnFreeGb: number; majorPercent: number; majorFreeGb: number }
const DISK_FIELDS: [keyof DiskThresholds, string, number, number][] = [
  ["warnPercent", "Warn below percent free", 1, 50], ["warnFreeGb", "and below GB free", 1, 1024],
  ["majorPercent", "Major below percent free", 0, 50], ["majorFreeGb", "or below GB free", 0, 1024],
];
const describeDisk = (t: DiskThresholds) =>
  `warn below ${t.warnPercent}% and below ${t.warnFreeGb} GB, major below ${t.majorPercent}% or below ${t.majorFreeGb} GB`;

/**
 * The fleet's low disk space thresholds (plan-to-completion PR 1). Client, site and cabinet exceptions are set through the API until
 * the settings table (PRs 29 and 30) takes them over. The server checks the values again; this only keeps a bad one from being sent.
 */
export function DiskThresholdsEditor({ current, source, editable, onSaved }: {
  current: DiskThresholds; source: "fleet" | "default"; editable: boolean; onSaved: () => void;
}) {
  const [form, setForm] = useState<Record<keyof DiskThresholds, string>>({
    warnPercent: String(current.warnPercent), warnFreeGb: String(current.warnFreeGb), majorPercent: String(current.majorPercent), majorFreeGb: String(current.majorFreeGb) });
  const [pending, setPending] = useState<DiskThresholds | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const values = Object.fromEntries(DISK_FIELDS.map(([k]) => [k, /^[0-9]{1,4}$/.test(form[k]) ? Number(form[k]) : NaN])) as unknown as DiskThresholds;
  const inRange = DISK_FIELDS.every(([k, , min, max]) => values[k] >= min && values[k] <= max);
  const ordered = inRange && values.majorPercent <= values.warnPercent && values.majorFreeGb <= values.warnFreeGb;
  return (
    <div className="stack">
      <p>In use: <strong>{describeDisk(current)}</strong> {source === "default" ? "(the built-in default; none have been set)." : "(set here)."}</p>
      {editable && (
        <form className="stack" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending(values); }}>
          <div className="row gap">
            {DISK_FIELDS.map(([k, label, min, max]) => (
              <label key={k} className="field"><span>{label}</span>
                <input type="number" inputMode="numeric" min={min} max={max} step={1} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></label>))}
          </div>
          <div className="row gap"><button className="btn" disabled={!ordered}>Save</button>
            {source === "fleet" && <button type="button" className="btn ghost" onClick={() => { setProblem(null); setSaved(false); setPending(null); }}>Restore the default</button>}
            {!inRange && <span className="error">Whole numbers: percents up to 50, sizes up to 1024 GB; a warning needs at least 1 of each.</span>}
            {inRange && !ordered && <span className="error">The major percent and size must not be above the warning ones.</span>}
            {saved && <span className="ok" role="status">Saved. The next hourly disk check uses it.</span>}</div>
          {problem && <p className="error" role="alert">{problem}</p>}
        </form>)}
      {/* No authenticator code: this only changes when the disk alert is raised, on no cabinet; it is Admin-only and audited. */}
      <ConfirmDialog open={pending !== undefined} onClose={() => setPending(undefined)}
        description={<p>{pending ? <>Alert the fleet's drives: {describeDisk(pending)}.</> : <>Remove the fleet's thresholds, so the built-in default applies again.</>}
          {" "}Client, site and cabinet exceptions stay as they are. This changes when the disk alert is raised; nothing changes on the cabinets themselves.</p>}
        onConfirm={async () => {
          try { await api("PUT", "/api/admin/disk-thresholds", { thresholds: pending ?? null }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); throw e; }
        }} />
    </div>
  );
}

/** One level's scanner hardware IDs. */
export function ScannerIdsEditor({ label, current, inherited, endpoint, action, target, what, editable, onSaved }: {
  label: string; current: string[] | null; inherited: ReactNode; endpoint: string; action: string; target: string; what: string; editable: boolean; onSaved: () => void;
}) {
  const [text, setText] = useState((current ?? []).join("\n"));
  const [pending, setPending] = useState<string[] | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const ids = parseIds(text);
  return (
    <div className="stack">
      <p>{current?.length ? <>Set here: <code>{current.join(", ")}</code></> : <>Nothing set here; {inherited}</>}</p>
      {editable && (
        <form className="stack" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending(ids.length ? ids : null); }}>
          <label className="field"><span>{label} (one per line; a vendor ID such as <code>USB\VID_1234</code> matches every model from that vendor; empty to remove)</span>
            <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={"USB\\VID_1234\nUSB\\VID_1234&PID_5678"} /></label>
          <div className="row gap"><button className="btn" disabled={ids.length > 16}>Save</button>
            {ids.length > 16 && <span className="error">At most 16 IDs.</span>}
            {saved && <span className="ok" role="status">Saved. Cabinets use it from their next heartbeat.</span>}</div>
          {problem && <p className="error" role="alert">{problem}</p>}
        </form>)}
      {/* No authenticator code: this only changes which device the scanner checks look at, on no cabinet; it is role-limited and audited. */}
      <ConfirmDialog open={pending !== undefined} onClose={() => setPending(undefined)}
        description={<p>{pending ? <>Use <code>{pending.join(", ")}</code> as the fingerprint scanner for {what}.</> : <>Remove the scanner IDs set for {what}.</>}
          {" "}This changes which device the scanner checks look at; nothing changes on the cabinets themselves.</p>}
        onConfirm={async () => {
          try { await api("PUT", endpoint, { hardwareIds: pending ?? null }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); throw e; }
        }} />
    </div>
  );
}

/** One level's sync cabinet TCP ports (client or fleet; a site's are edited with its address). */
export function PortsEditor({ current, inherited, endpoint, action, target, what, editable, onSaved }: {
  current: number[] | null; inherited: ReactNode; endpoint: string; action: string; target: string; what: string; editable: boolean; onSaved: () => void;
}) {
  const [text, setText] = useState((current ?? []).join(", "));
  const [pending, setPending] = useState<number[] | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { ports, valid } = parseSyncPorts(text);
  return (
    <div className="stack">
      <p>{current ? <>Set here: <strong>{current.length ? current.join(", ") : "none"}</strong></> : <>Nothing set here; {inherited}</>}</p>
      {editable && (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending(ports.length ? ports : null); }}>
          <label className="field inline"><span>TCP ports (up to 4, comma separated; empty to remove)</span><input value={text} placeholder="e.g. 1433, 5000" onChange={e => setText(e.target.value)} /></label>
          <button className="btn" disabled={!valid}>Save</button>
          {!valid && <span className="error">{SYNC_PORTS_RULE}</span>}
          {saved && <span className="ok" role="status">Saved.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>)}
      <StepUpDialog open={pending !== undefined} action={action} target={target} onClose={() => setPending(undefined)} params={{ ports: pending ?? null }}
        description={<p>{pending ? <>Use ports <strong>{pending.join(", ")}</strong> for the sync cabinet tests of {what}.</> : <>Remove the sync ports set for {what}.</>}</p>}
        onToken={async token => {
          try { await api("PUT", endpoint, { ports: pending ?? null, stepUpToken: token }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); }
        }} />
    </div>
  );
}

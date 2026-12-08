// The walkthrough (docs/platform/demo.md): a small panel at the side of the page, not a popup, that goes through the console one area
// at a time on the ordinary demo day. Each step opens the page, points at what it is about and says how it is used; nothing has to be
// done to go on, and nothing it suggests trying can spoil a later step. The person can skip, go back, stop or start again at any time.
// Its position is kept for this browser tab only.
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, describeError } from "../lib/api";
import { useSession } from "../lib/session";
import { StepUpDialog } from "./ui";
import { useRouter } from "../lib/router";
import { currentPath } from "../lib/base";
import { useSpotlight, type Target } from "../lib/spotlight";

/** Where each walkthrough stop is on this server's demo fleet (GET /api/demo/walkthrough), by its id. */
type Stops = Record<string, string>;
interface Step {
  title: string; body: string;
  /** A fixed page, or the stop whose page this is ("" stays on the page the step before opened). */
  path: string | { stop: string };
  target?: Target;
  /** What to say when the control never shows up (nothing has happened yet that would put it there). */
  missing?: string;
  /** Gets the page ready when the step is reached without the person having done the earlier click. */
  ensure?: (ctx: { navigate: (to: string) => void; stops: Stops }) => Promise<void>;
}
const stop = (id: string) => ({ stop: id });
const pathOf = (s: Step, stops: Stops): string | null => typeof s.path === "string" ? s.path : stops[s.path.stop] ?? null;

/** The whole-site diagnosis: if the person skipped the click, run it for them and open its page. */
const siteCheck: Step["ensure"] = async ({ navigate, stops }) => {
  if (currentPath().startsWith("/network/diagnosis/")) return;
  const siteId = stops["dns-site"]?.split("/")[2];
  if (!siteId) return;
  for (let tries = 0; tries < 30; tries++) {
    try { const r = await api<{ batchId: string }>("POST", "/api/diagnose/network", { siteId }); navigate(`/network/diagnosis/${r.batchId}`); return; }
    catch (e) { if (!(e instanceof ApiError) || e.status !== 429) return; await new Promise(r => setTimeout(r, 2000)); }
  }
};

export const TOURS: Record<string, { name: string; steps: Step[] }> = {
  walkthrough: { name: "The console", steps: [
    { title: "Fleet", body: "Every client, site and cabinet, with its status and open alerts. On an ordinary day most cabinets are fine; the few that are not are what a support desk works through.", path: "/" },
    { title: "Alerts", body: "Every open alert, the most severe first. Each opens with its evidence, the cabinet's recent changes and the runbook for it. Alerts close by themselves once the cabinet reads clean.", path: "/alerts" },
    { title: "A site", body: "One page for the whole site: every cabinet with its role, status and open alerts, plus the site's network baseline and standards. Three of these four cabinets still point at the site's old DNS servers.", path: stop("dns-site") },
    { title: "Site-wide network diagnosis", body: "Checks every cabinet at the site against its baseline in one run: link, address, gateway, DNS, the sync cabinet and the firewall. Try it: Diagnose network for the whole site.", path: stop("dns-site"), target: { selector: '[data-tour="site-diagnose"]' } },
    { title: "Diagnosis results", body: "Results are grouped by cause, each with its evidence and the cabinets it affects. One confirmed fix sets the right DNS servers on all three; the site is checked again afterwards.", path: "", target: { selector: '[data-tour^="group-"]' }, ensure: siteCheck },
    { title: "Diagnose one cabinet", body: "The same checks for one cabinet, in order, stopping at the first broken layer with the readings behind it.", path: stop("dns-cabinet"), target: { selector: '[data-tour="diagnose-cabinet"]' } },
    { title: "Drawer check", body: "This cabinet's drawer adapter lost its fixed address this morning. Check drawer tests the adapter, its IPv4 settings, packet counters and the firewall, which must be off, and sets the drawer address back with a confirmation.", path: stop("drawer"), target: { selector: '[data-tour="drawer-check"]' } },
    { title: "Fingerprint scanner", body: "Each disconnect with its time, USB port and the driver installed before it. A drop after a driver install points to the driver; a drop with no change points to the cable or port.", path: stop("scanner"), target: { selector: '[data-tour="scanner-drops"]' } },
    { title: "Services", body: "The services the client keeps running, with their state and start type. The scanner service here will not start; a Tier 1 can start it or set its start type back, with an authenticator code, and the change is read back from the cabinet.", path: stop("service") },
    { title: "Standards and enforcement", body: "What the client requires of every cabinet (firewall off, the scanner service running) and what the cabinet's broker put back. Here a clinic group policy keeps turning the firewall on, so the standard could not be held.", path: stop("enforcement"), target: { selector: 'section[aria-labelledby="enforcement-heading"]' } },
    { title: "Time", body: "The cabinet's time zone and clock against the site's. This one is set to the wrong zone; correcting it is one confirmed change.", path: stop("time") },
    { title: "A cabinet's alerts", body: "A drive below its free-space limits raises a warning, and major below the lower limit. Nothing is ever cleaned up on a cabinet; the alert links the runbook.", path: stop("disk") },
    { title: "Unrecognized errors", body: "Events that match no rule are listed, not discarded. Group them by source to see which error repeats, then map it to an issue type (log, source and event ID, never a pattern).", path: "/alerts?view=unrecognized" },
    { title: "Event logs", body: "Filter logs by level, time, source and event ID. Each entry shows how many other cabinets logged it in the last 30 days, so a local fault stands apart from a fleet-wide one.", path: stop("errors"), target: { selector: '[data-tour="event-entry"]' } },
    { title: "Known fixes", body: "A fix saved by a Tier 1 stays private until an Admin, or a Tier 2 with permission, approves it. Approved fixes show on the next alert like it, with the differences between the two cabinets.", path: "/fixes", target: { selector: '[data-tour="fix-approve"]' }, missing: "Nothing is waiting for approval right now." },
    { title: "Incidents", body: "Crashes on several cabinets after the same change are grouped into one incident, with what the crashed cabinets have in common. An ordinary day has none.", path: "/incidents" },
    { title: "Fleet operations", body: "Read-only checks, Windows updates, library packages and agent upgrades across many cabinets at once, each with its own limits and confirmation.", path: "/fleet-operations" },
    { title: "Enrollment: install the agent", body: "Create a single-use installer and double-click it on the cabinet, next to the agent files. The agent connects out over mutual TLS; nothing connects in.", path: "/admin/setup", target: { selector: '[data-tour="create-token"]' } },
    { title: "Enrollment: approve the cabinet", body: "Check the host name and serial number, then assign a client, site, name and role, and choose its baseline. Nothing is accepted until an Admin approves it.", path: "/admin/pending", target: { selector: '[data-tour="approve-cabinet"]' }, missing: "Nothing is waiting yet. A computer shows up here within a minute of running the installer, and this list refreshes by itself." },
    { title: "Live verification", body: "Runs the read-only checks against the real machine: system, event logs, services, firewall, time, network, performance and listening ports. Each reports what it read, or why it could not.", path: "/admin/setup#live-check", target: { selector: '[data-tour="live-run"]' } },
    { title: "A live cabinet's network", body: "Network shows packet loss, jitter and a hop-by-hop path, and Diagnose network checks each layer on the real machine. If the site has no baseline yet, set one from this cabinet.", path: stop("real"), target: { selector: '[data-tour="diagnose"]' } },
  ] },
};

const KEY = "demo-tour";
type Place = { tour: string; step: number };
const read = (): Place | null => {
  try {
    const v = sessionStorage.getItem(KEY)?.split(":");
    return v && v[0] && v[0] in TOURS && Number.isInteger(Number(v[1])) ? { tour: v[0], step: Number(v[1]) } : null;
  } catch { return null; }
};
const write = (p: Place | null) => { try { if (p === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, `${p.tour}:${p.step}`); } catch { /* storage unavailable */ } };

/** Starts the walkthrough from anywhere (Settings, the demo guide, the banner). */
export function startDemoTour(tour = "walkthrough") { window.dispatchEvent(new CustomEvent("demo-tour", { detail: tour })); }

export function DemoTour() {
  const { navigate, path } = useRouter();
  const [place, setPlace] = useState<Place | null>(read);
  // Null until the stops are known for this server's demo fleet.
  const [stops, setStops] = useState<Stops | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const { me } = useSession();
  // The walkthrough needs the demo fleet: with demo mode off, an Admin confirms turning it on.
  const [setup, setSetup] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const start = useCallback((tour: string) => { write({ tour, step: 0 }); setPlace({ tour, step: 0 }); setOpening(currentPath()); }, []);
  useEffect(() => {
    const on = async (e: Event) => {
      const tour = (e as CustomEvent<string>).detail ?? "walkthrough";
      setNotice(null);
      try {
        const status = await api<{ enabled: boolean }>("GET", "/api/demo");
        if (status.enabled) start(tour);
        else if (me.role === "admin") setSetup(tour);
        else setNotice("Demo mode is off. Ask an Admin to turn it on, then start the walkthrough.");
      } catch (err) { setNotice(describeError(err)); }
    };
    window.addEventListener("demo-tour", on);
    return () => window.removeEventListener("demo-tour", on);
  }, [me.role, start]);
  // Read again at every step: a cabinet enrolled during the walkthrough adds its last stop. That stop comes last, so no earlier step moves.
  useEffect(() => {
    if (place === null) return;
    api<{ stops: { id: string; path: string }[] }>("GET", "/api/demo/walkthrough")
      .then(r => setStops(Object.fromEntries(r.stops.map(x => [x.id, x.path]))), () => setStops(s => s ?? {}));
  }, [place?.tour, place?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  // Steps whose page is not on this server (no real cabinet yet, say) are left out.
  const steps = place && stops ? TOURS[place.tour]!.steps.filter(s => pathOf(s, stops) !== null) : [];
  const go = useCallback((n: number | null) => {
    if (n === null || !place) { write(null); setPlace(null); return; }
    const next = { tour: place.tour, step: n };
    write(next); setPlace(next);
    const s = steps[n];
    if (!s || !stops) return;
    const to = pathOf(s, stops);
    if (to) navigate(to);
    if (s.ensure) void s.ensure({ navigate, stops });
  }, [steps, stops, navigate, place]);
  // Starting the walkthrough takes you to its first page, once the stops are known.
  useEffect(() => {
    if (opening === null || place === null || stops === null) return;
    setOpening(null);
    // Only if you are still where you started: if you have already clicked on, leave the page alone.
    if (path === opening || currentPath() === opening) go(place.step);
  }, [opening, place, stops, go, path]);
  const step = place?.step ?? null;
  const { found, el: targetEl, spot, pos, dim, panel, lookAgain } = useSpotlight(place ? steps[place.step]?.target : undefined, `${place?.tour}:${place?.step}:${path}`);
  // "Focus" in the guide turns the dimming off.
  const [focus, setFocus] = useState(true);
  const body = { enabled: true as const };
  const dialog = (
    <StepUpDialog open={setup !== null} action="demo.change" target="fleet" params={body} onClose={() => setSetup(null)}
      description={<p>The walkthrough uses the simulated fleet. This adds it for all users. Real cabinets are never touched.</p>}
      onToken={async token => {
        const tour = setup!;
        await api("PUT", "/api/admin/demo", { ...body, stepUpToken: token });
        window.dispatchEvent(new Event("demo-changed"));
        start(tour);
      }} />
  );
  if (place === null || step === null || !steps[step]) return (<>
    {dialog}
    {notice && <aside className="demo-tour" role="alert"><p>{notice}</p><button className="btn small" onClick={() => setNotice(null)}>Close</button></aside>}
  </>);
  const s = steps[step];
  return (<>
    {dialog}
    {focus && dim && spot && <div className="tour-spot" aria-hidden="true" style={spot} />}
    <aside ref={panel} className={`demo-tour${left ? " left" : ""}${pos ? " anchored" : ""}`} aria-labelledby="demo-tour-title" aria-live="polite" style={pos ? { top: pos.top, left: pos.left } : undefined}>
      <p className="muted small">Walkthrough · {TOURS[place.tour]!.name} · step {step + 1} of {steps.length}</p>
      <h2 id="demo-tour-title">{s.title}</h2>
      <p>{s.body}</p>
      {found === "looking" && <p className="muted small" role="status">Finding it on the page…</p>}
      {found === "missing" && <p className="small error" role="status">{s.missing ?? "It isn't on this page yet."} Try Look again.</p>}
      <div className="row gap wrap">
        <button className="btn small" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
        {step < steps.length - 1 ? <button className="btn small primary" onClick={() => go(step + 1)}>Next</button>
          : <button className="btn small primary" onClick={() => go(null)}>Finish</button>}
        {found === "missing" && <button className="btn small ghost" onClick={() => { go(step); lookAgain(); }}>Look again</button>}
        {targetEl && <button className="btn small ghost" aria-pressed={focus} onClick={() => setFocus(f => !f)} title="Dim everything except what this step is about">Focus {focus ? "on" : "off"}</button>}
        <button className="btn small ghost" onClick={() => setLeft(l => !l)} aria-label="Move this panel to the other side of the screen" title="Move panel">{left ? "⇥" : "⇤"}</button>
        <button className="btn small ghost" onClick={() => go(null)} aria-label="Stop the walkthrough">Stop</button>
      </div>
    </aside>
  </>);
}

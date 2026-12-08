// The demo guide (docs/platform/demo.md): what demo mode is and the walkthrough that teaches the console on it. Everyone signed in can
// read it; only an Admin turns demo mode on, off or resets it (Admin → Settings).
import { Link } from "../lib/router";
import { atLeast, useSession } from "../lib/session";
import { useLoad } from "../lib/useLoad";
import { Badge } from "../components/ui";
import { DemoTag } from "../components/DemoBanner";
import { startDemoTour } from "../components/DemoTour";

export function DemoGuide() {
  const { me } = useSession();
  const demo = useLoad<{ enabled: boolean; cabinets: number }>("/api/demo");
  return (
    <div className="page narrow">
      <h1>Demo guide</h1>
      <p>Simulated clients, sites and cabinets alongside the real fleet, on an ordinary day: most cabinets are fine and a few have the
        everyday problems a support desk sees. Simulated cabinets are tagged <DemoTag />; real ones show "Live agent".</p>
      <ul className="links">
        <li>Same server paths as a real agent: heartbeats, events, checks and fixes, each verified.</li>
        <li>Isolated from real cabinets in both directions.</li>
        <li>Roles and confirmations apply as for real cabinets.</li>
      </ul>
      <p className="row gap wrap">
        {demo.data?.enabled ? <Badge tone="info">Demo mode is on: {demo.data.cabinets} simulated cabinets</Badge> : <Badge tone="off">Demo mode is off</Badge>}
        <button className="btn primary" onClick={() => startDemoTour()}>Start the walkthrough</button>
        {atLeast(me, "admin") && <Link to="/admin/settings#demo">Turn on, off or reset in Settings</Link>}
      </p>
      <p>The walkthrough goes through the console one area at a time, on the demo cabinets that have something to show there. Every
        step is a real page: try anything it points at, or skip ahead.</p>
      <h2 style={{ marginTop: "var(--space-4, 1.5rem)" }}>Live agent</h2>
      <p>For real Windows data, enroll a test computer from <Link to="/admin/setup">Admin → Install an agent</Link>. Independent of demo mode.</p>
    </div>
  );
}

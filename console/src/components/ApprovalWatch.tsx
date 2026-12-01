import { useState } from "react";
import { api } from "../lib/api";
import { reachText, RISK_TEXT, decisionText, type Approval } from "../lib/approvals";
import { useApprovalNews } from "../lib/commands";
import { Link } from "../lib/router";
import { atLeast, useSession } from "../lib/session";
import { useLoad } from "../lib/useLoad";

const RUNG_KEY = "approvals.rung";

function ringOnce(id: string): void {
  try {
    const rung = new Set<string>(JSON.parse(localStorage.getItem(RUNG_KEY) ?? "[]") as string[]);
    if (rung.has(id)) return;
    rung.add(id);
    localStorage.setItem(RUNG_KEY, JSON.stringify([...rung].slice(-200)));
  } catch { return; }
  try {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    tone.frequency.value = 880;
    tone.connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.2);
  } catch { return; }
}

export function ApprovalWatch() {
  const { me } = useSession();
  const decides = atLeast(me, "tier2");
  const list = useLoad<Approval[]>(decides ? "/api/approvals" : null);
  const [decided, setDecided] = useState<Approval[]>([]);
  useApprovalNews(n => {
    if (decides) {
      list.reload();
      if (n.state === "requested") ringOnce(n.id);
    }
    if (n.state !== "requested" && n.state !== "escalated")
      void api<Approval>("GET", `/api/approvals/${n.id}`).then(a => {
        if (a.requestedBy.id.toLowerCase() === me.id.toLowerCase() && a.state !== "pending" && a.state !== "approved") setDecided(d => [a, ...d.filter(x => x.id !== a.id)].slice(0, 3));
      }, () => undefined);
  });
  const pending = (list.data ?? []).filter(a => a.state === "pending" && a.requestedBy.id.toLowerCase() !== me.id.toLowerCase());
  if (pending.length === 0 && decided.length === 0) return null;
  return (
    <aside className="toasts approvals" aria-label="Approval requests">
      {pending.map(a => (
        <div key={a.id} className="toast warn" role="alert">
          <strong>Approval needed · {RISK_TEXT[a.risk]}</strong>
          <p>{a.summary}</p>
          <p className="small">{a.requestedBy.name} asks, for {reachText(a)}.{a.reason ? ` “${a.reason}”` : ""}</p>
          <div className="row gap">
            <Link to={`/approvals/${a.id}`} className="btn small primary">Review</Link>
            <Link to="/approvals" className="btn small">All requests</Link>
          </div>
        </div>))}
      {decided.map(a => (
        <div key={a.id} className={`toast ${a.state === "executed" ? "ok" : "crit"}`} role="status">
          <strong>Your request</strong>
          <p>{decisionText(a)}</p>
          <button className="btn small" onClick={() => setDecided(d => d.filter(x => x.id !== a.id))}>Dismiss</button>
        </div>))}
    </aside>
  );
}

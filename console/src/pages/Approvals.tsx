import { useState } from "react";
import { api } from "../lib/api";
import { canDecide, reachText, RISK_TEXT, STATE_TEXT, type Approval } from "../lib/approvals";
import { useApprovalNews } from "../lib/commands";
import { Link } from "../lib/router";
import { useSession } from "../lib/session";
import { fullTime } from "../lib/time";
import { useLoad } from "../lib/useLoad";
import { Breadcrumbs } from "../components/Layout";
import { Empty } from "../components/ui";
import { useStepUp } from "../components/StepUp";

export function ApprovalQueue() {
  const { data, problem, reload } = useLoad<Approval[]>("/api/approvals");
  useApprovalNews(() => reload());
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Approvals" }]} />
      <h1>Approvals</h1>
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && (data.length === 0 ? <Empty>No approval requests in the last 7 days.</Empty> : (
        <table className="table compact">
          <caption className="sr-only">Approval requests, open first</caption>
          <thead><tr><th scope="col">Request</th><th scope="col">Asked by</th><th scope="col">Reaches</th><th scope="col">Risk</th><th scope="col">State</th><th scope="col">Asked</th></tr></thead>
          <tbody>{data.map(a => (
            <tr key={a.id}>
              <th scope="row"><Link to={`/approvals/${a.id}`}>{a.summary}</Link></th>
              <td>{a.requestedBy.name}</td><td>{reachText(a)}</td><td>{RISK_TEXT[a.risk]}</td><td>{STATE_TEXT[a.state]}</td><td>{fullTime(a.createdAt)}</td>
            </tr>))}</tbody>
        </table>))}
    </div>
  );
}

export function ApprovalDetail({ id }: { id: string }) {
  const { me } = useSession();
  const { data, problem, reload } = useLoad<Approval>(`/api/approvals/${id}`);
  useApprovalNews(n => { if (n.id === id) reload(); });
  const step = useStepUp();
  const [reason, setReason] = useState("");
  const decide = (decision: "approve" | "deny") => step.ask("approval.decide", id,
    <p>{decision === "approve" ? "Approve" : "Deny"} <strong>{data?.summary}</strong>: “{reason}”.</p>,
    async token => { await api("POST", `/api/approvals/${id}/decide`, { decision, reason, stepUpToken: token }); setReason(""); reload(); }, { decision, reason });
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Approvals", to: "/approvals" }, { label: data?.summary ?? "Request" }]} />
      <h1>{data?.summary ?? "Approval request"}</h1>
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && <>
        <dl className="summary-grid">
          <div><dt>State</dt><dd>{STATE_TEXT[data.state]}</dd></div>
          <div><dt>Asked by</dt><dd>{data.requestedBy.name}</dd></div>
          <div><dt>Reaches</dt><dd>{reachText(data)}</dd></div>
          <div><dt>Risk</dt><dd>{RISK_TEXT[data.risk]}</dd></div>
          <div><dt>Their reason</dt><dd>{data.reason ?? <span className="muted">None given</span>}</dd></div>
          <div><dt>Asked</dt><dd>{fullTime(data.createdAt)}</dd></div>
          <div><dt>Lapses</dt><dd>{fullTime(data.expiresAt)}</dd></div>
          {data.decidedBy && <div><dt>Decided by</dt><dd>{data.decidedBy.name}: {data.decisionReason}</dd></div>}
          {data.outcome && <div><dt>Outcome</dt><dd>{data.outcome}</dd></div>}
        </dl>
        <section className="panel" aria-labelledby="request-detail">
          <h2 id="request-detail">Exactly what runs</h2>
          <pre className="small">{JSON.stringify(data.request, null, 2)}</pre>
        </section>
        {canDecide(data, me, Date.now()) && (
          <section className="panel" aria-labelledby="decide">
            <h2 id="decide">Decide</h2>
            <label className="field"><span>Reason (sent to {data.requestedBy.name})</span>
              <textarea value={reason} maxLength={500} onChange={e => setReason(e.target.value.replace(/[<>]/g, ""))} /></label>
            <div className="row gap">
              <button className="btn primary" disabled={!reason.trim()} onClick={() => decide("approve")}>Approve…</button>
              <button className="btn danger" disabled={!reason.trim()} onClick={() => decide("deny")}>Deny…</button>
            </div>
          </section>)}
      </>}
      {step.dialog}
    </div>
  );
}

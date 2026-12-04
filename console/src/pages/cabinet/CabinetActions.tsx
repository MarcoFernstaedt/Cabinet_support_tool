import { useEffect, useState } from "react";
import { api, describeError } from "../../lib/api";
import { RISK_TEXT, type Action, type ActionParameter } from "../../lib/actions";
import { fullTime } from "../../lib/time";
import { useLoad } from "../../lib/useLoad";
import { Badge, Empty } from "../../components/ui";
import { useStepUp } from "../../components/StepUp";

const RISK_TONE = { read: "info", change: "warn", high: "crit" } as const;
const STEP_TONE: Record<string, "ok" | "warn" | "crit" | "info" | "off"> = { succeeded: "ok", offered: "info", pending: "off", failed: "crit", skipped: "off" };
const RUN_TONE: Record<string, "ok" | "warn" | "crit" | "info" | "off"> = { succeeded: "ok", running: "info", failed: "crit", stopped: "off" };

interface Step { index: number; operation: string; label: string | null; state: string; outcome: string | null; message: string | null; finishedAt: string | null }
interface Run { id: string; action: string; risk: "read" | "change" | "high"; state: string; message: string | null; startedBy: { name: string }; startedAt: string; steps: Step[] }

export function CabinetActions({ cabinetId, cabinetName }: { cabinetId: string; cabinetName: string }) {
  const { data: actions, problem } = useLoad<Action[]>("/api/actions");
  const { data: runData, reload } = useLoad<{ runs: Run[] }>(`/api/cabinets/${cabinetId}/action-runs`);
  const runs = runData?.runs ?? [];
  useEffect(() => {
    if (!runs.some(r => r.state === "running")) return;
    const timer = setInterval(() => reload(), 2000);
    return () => clearInterval(timer);
  }, [runs.some(r => r.state === "running"), reload]);
  return (
    <div className="stack">
      <section className="panel" aria-labelledby="run-action">
        <h2 id="run-action">Run an action</h2>
        {problem && <p className="error" role="alert">{problem}</p>}
        {actions && (actions.length === 0 ? <Empty>No signed actions yet. An Admin builds and signs them under Admin › Actions.</Empty>
          : <RunForm cabinetId={cabinetId} cabinetName={cabinetName} actions={actions} onRan={reload} />)}
      </section>
      <section className="panel" aria-labelledby="run-history">
        <h2 id="run-history">Recent runs</h2>
        {runs.length === 0 ? <Empty>No action has been run on this cabinet.</Empty> : (
          <ul className="plain stack">{runs.map(r => (
            <li key={r.id} className="panel">
              <div className="row gap between wrap">
                <strong>{r.action}</strong>
                <span className="row gap"><Badge tone={RISK_TONE[r.risk]}>{RISK_TEXT[r.risk]}</Badge><Badge tone={RUN_TONE[r.state] ?? "off"}>{r.state}</Badge></span>
              </div>
              <p className="small muted">Started by {r.startedBy.name}, {fullTime(r.startedAt)}.{r.message ? ` ${r.message}` : ""}</p>
              <ol className="plain">{r.steps.map(s => (
                <li key={s.index} className="row gap wrap">
                  <Badge tone={STEP_TONE[s.state] ?? "off"}>{s.state}</Badge>
                  <code>{s.label ?? s.operation}</code>
                  {s.message && <span className="small muted">{s.message}</span>}
                </li>))}</ol>
            </li>))}</ul>)}
      </section>
    </div>
  );
}

function RunForm({ cabinetId, cabinetName, actions, onRan }: { cabinetId: string; cabinetName: string; actions: Action[]; onRan: () => void }) {
  const [pick, setPick] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const step = useStepUp();
  const { data: packages } = useLoad<{ id: string; name: string; version: string }[]>("/api/packages");
  const action = actions.find(a => a.id === pick) ?? actions[0];
  if (!action) return null;
  const typed = (p: ActionParameter): unknown => {
    const raw = values[p.name] ?? "";
    if (p.kind === "choice") return p.choices.find(c => String(c.value) === raw)?.value ?? raw;
    if (p.kind === "number" || p.kind === "adapter") return raw === "" ? undefined : Number(raw);
    return raw === "" ? undefined : raw;
  };
  const body = () => ({ actionId: action.id, cabinetId, values: Object.fromEntries(action.parameters.map(p => [p.name, typed(p)]).filter(([, v]) => v !== undefined)) });
  const run = () => step.ask("action.run", cabinetId,
    <p>Run <strong>{action.name}</strong> on <strong>{cabinetName}</strong>. {RISK_TEXT[action.risk]}.</p>,
    async token => {
      try {
        const sent = await api<{ runId?: string; approvalId?: string }>("POST", "/api/action-runs", { ...body(), stepUpToken: token });
        setNote(sent.approvalId ? `${action.name} is waiting for approval.` : `${action.name} is running.`);
        onRan();
      } catch (e) { setNote(describeError(e)); }
    }, body());
  return (
    <>
      <div className="row gap wrap">
        <label className="field inline"><span>Action</span>
          <select value={action.id} onChange={e => { setPick(e.target.value); setValues({}); }}>
            {actions.map(a => <option key={a.id} value={a.id}>{a.name} · {RISK_TEXT[a.risk]}</option>)}</select></label>
      </div>
      {action.description && <p className="small muted">{action.description}</p>}
      <div className="row gap wrap">
        {action.parameters.map(p => (
          <label key={p.name} className="field inline"><span>{p.label}</span>
            {p.kind === "choice" ? (
              <select value={values[p.name] ?? ""} onChange={e => setValues(v => ({ ...v, [p.name]: e.target.value }))}>
                <option value="">Choose…</option>{p.choices.map(c => <option key={String(c.value)} value={String(c.value)}>{c.label}</option>)}</select>
            ) : p.kind === "package" ? (
              <select value={values[p.name] ?? ""} onChange={e => setValues(v => ({ ...v, [p.name]: e.target.value }))}>
                <option value="">Choose a package…</option>{(packages ?? []).map(k => <option key={k.id} value={k.id}>{k.name} {k.version}</option>)}</select>
            ) : (
              <input inputMode={p.kind === "number" || p.kind === "adapter" ? "numeric" : undefined} value={values[p.name] ?? ""}
                placeholder={p.kind === "service" ? "service name" : p.kind === "adapter" ? "adapter number" : p.kind === "number" ? `${p.minimum} to ${p.maximum}` : ""}
                onChange={e => setValues(v => ({ ...v, [p.name]: e.target.value.replace(/[\u0000-\u001f\u007f]/g, "") }))} />
            )}
          </label>))}
      </div>
      <div className="row gap"><button className="btn primary" onClick={run}>Run…</button></div>
      {note && <p className="notice">{note}</p>}
      {step.dialog}
    </>
  );
}

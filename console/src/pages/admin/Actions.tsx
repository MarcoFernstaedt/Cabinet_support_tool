import { useState } from "react";
import { api, describeError } from "../../lib/api";
import {
  canDecide, compatible, draftBody, draftFrom, emptyDraft, emptyValue, KIND_TEXT, nextParameterName, previewRisk, RISK_TEXT, STATE_TEXT, stepText,
  type Action, type ActionField, type ActionOperation, type Draft, type DraftParameter, type DraftStep, type ParameterKind,
} from "../../lib/actions";
import { Link, useRouter } from "../../lib/router";
import { useSession } from "../../lib/session";
import { fullTime } from "../../lib/time";
import { useLoad } from "../../lib/useLoad";
import { Breadcrumbs } from "../../components/Layout";
import { Badge, Empty } from "../../components/ui";
import { useStepUp } from "../../components/StepUp";

const RISK_TONE = { read: "info", change: "warn", high: "crit" } as const;

export function Actions() {
  const { data, problem } = useLoad<Action[]>("/api/admin/actions");
  const [building, setBuilding] = useState(false);
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Admin", to: "/admin" }, { label: "Actions" }]} />
      <div className="row between"><h1>Actions</h1>{!building && <button className="btn primary" onClick={() => setBuilding(true)}>Build an action</button>}</div>
      <p className="muted small">Support tasks built from the agent's fixed operations. A second Admin signs each one, and each new version, before anyone can run it.</p>
      {building && <ActionBuilder start={emptyDraft()} onCancel={() => setBuilding(false)} />}
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && (data.length === 0 ? <Empty>No actions yet.</Empty> : (
        <table className="table compact">
          <caption className="sr-only">Actions, waiting first</caption>
          <thead><tr><th scope="col">Action</th><th scope="col">Version</th><th scope="col">Risk</th><th scope="col">Steps</th><th scope="col">State</th><th scope="col">Built by</th><th scope="col">Signed or rejected by</th></tr></thead>
          <tbody>{data.map(a => (
            <tr key={a.id}>
              <th scope="row"><Link to={`/admin/actions/${a.id}`}>{a.name}</Link></th>
              <td>{a.version}</td><td><Badge tone={RISK_TONE[a.risk]}>{RISK_TEXT[a.risk]}</Badge></td><td>{a.steps.length}</td>
              <td>{STATE_TEXT[a.state]}</td><td>{a.proposedBy.name}</td><td>{a.decidedBy?.name ?? <span className="muted">-</span>}</td>
            </tr>))}</tbody>
        </table>))}
    </div>
  );
}

export function ActionDetail({ id }: { id: string }) {
  const { me } = useSession();
  const { data, problem, reload } = useLoad<Action>(`/api/admin/actions/${id}`);
  const step = useStepUp();
  const [reason, setReason] = useState("");
  const [building, setBuilding] = useState(false);
  const decide = (decision: "sign" | "reject") => step.ask("action.decide", id,
    <p>{decision === "sign" ? "Sign" : "Reject"} <strong>{data?.name}</strong> version {data?.version}: “{reason}”.</p>,
    async token => { await api("POST", `/api/admin/actions/${id}/decide`, { decision, reason, stepUpToken: token }); setReason(""); reload(); }, { decision, reason });
  const retire = () => step.ask("action.retire", id, <p>Retire <strong>{data?.name}</strong>. Nobody can run it until a new version is signed.</p>,
    async token => { await api("POST", `/api/admin/actions/${id}/retire`, { stepUpToken: token }); reload(); });
  return (
    <div className="page">
      <Breadcrumbs items={[{ label: "Admin", to: "/admin" }, { label: "Actions", to: "/admin/actions" }, { label: data?.name ?? "Action" }]} />
      <h1>{data?.name ?? "Action"}</h1>
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && <>
        {data.description && <p>{data.description}</p>}
        <dl className="summary-grid">
          <div><dt>State</dt><dd>{STATE_TEXT[data.state]}</dd></div>
          <div><dt>Version</dt><dd>{data.version}</dd></div>
          <div><dt>Risk</dt><dd><Badge tone={RISK_TONE[data.risk]}>{RISK_TEXT[data.risk]}</Badge></dd></div>
          <div><dt>Whole fleet</dt><dd>{data.fleetAllowed ? "May run fleet-wide" : "Stops at one client"}</dd></div>
          <div><dt>Built by</dt><dd>{data.proposedBy.name}, {fullTime(data.proposedAt)}</dd></div>
          {data.decidedBy && <div><dt>{data.state === "rejected" ? "Rejected by" : "Signed by"}</dt><dd>{data.decidedBy.name}: {data.decisionReason}</dd></div>}
        </dl>
        <section className="panel" aria-labelledby="parameters">
          <h2 id="parameters">Filled in when it runs</h2>
          {data.parameters.length === 0 ? <p className="muted">Nothing: every step is fixed.</p> : (
            <ul className="plain">{data.parameters.map(p => <li key={p.name}><strong>{p.label}</strong>: {KIND_TEXT[p.kind]}
              {p.kind === "choice" && ` (${p.choices.map(c => c.label).join(", ")})`}{p.kind === "number" && ` (${p.minimum} to ${p.maximum})`}</li>)}</ul>)}
        </section>
        <section className="panel" aria-labelledby="steps">
          <h2 id="steps">Steps, in order</h2>
          <ol>{data.steps.map((s, i) => <li key={i}><code>{stepText(s, data.parameters)}</code></li>)}</ol>
        </section>
        {canDecide(data, me) && (
          <section className="panel" aria-labelledby="decide">
            <h2 id="decide">Sign or reject</h2>
            <label className="field"><span>Reason (shown with the action)</span>
              <textarea value={reason} maxLength={500} onChange={e => setReason(e.target.value.replace(/[<>]/g, ""))} /></label>
            <div className="row gap">
              <button className="btn primary" disabled={!reason.trim()} onClick={() => decide("sign")}>Sign…</button>
              <button className="btn danger" disabled={!reason.trim()} onClick={() => decide("reject")}>Reject…</button>
            </div>
          </section>)}
        {data.state === "proposed" && !canDecide(data, me) && <p className="notice">A second Admin signs this; nobody signs their own.</p>}
        {(data.state === "signed" || data.state === "retired") && !building && (
          <div className="row gap">
            <button className="btn" onClick={() => setBuilding(true)}>New version</button>
            {data.state === "signed" && <button className="btn danger" onClick={retire}>Retire…</button>}
          </div>)}
        {building && <ActionBuilder start={draftFrom(data)} onCancel={() => setBuilding(false)} />}
      </>}
      {step.dialog}
    </div>
  );
}

function ActionBuilder({ start, onCancel }: { start: Draft; onCancel: () => void }) {
  const { data: catalog, problem } = useLoad<ActionOperation[]>("/api/admin/actions/catalog");
  const { data: packages } = useLoad<{ id: string; name: string; version: string }[]>("/api/packages");
  const { navigate } = useRouter();
  const [draft, setDraft] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setParam = (i: number, change: Partial<DraftParameter>) => setDraft(d => ({ ...d, parameters: d.parameters.map((p, j) => (j === i ? { ...p, ...change } : p)) }));
  const setStep = (i: number, change: (s: DraftStep) => DraftStep) => setDraft(d => ({ ...d, steps: d.steps.map((s, j) => (j === i ? change(s) : s)) }));
  const moveStep = (i: number, by: number) => setDraft(d => {
    const steps = [...d.steps];
    [steps[i], steps[i + by]] = [steps[i + by]!, steps[i]!];
    return { ...d, steps };
  });
  if (problem) return <p className="error" role="alert">{problem}</p>;
  if (!catalog) return null;
  const risk = previewRisk(draft, catalog);
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const { id } = await api<{ id: string }>("POST", "/api/admin/actions", draftBody(draft, catalog));
      navigate(`/admin/actions/${id}`);
    } catch (e) { setError(describeError(e)); } finally { setBusy(false); }
  };
  return (
    <section className="panel" aria-labelledby="builder">
      <h2 id="builder">{draft.replaces ? "New version" : "Build an action"}</h2>
      <div className="row gap wrap">
        <label className="field inline"><span>Name</span><input value={draft.name} maxLength={80} onChange={e => setDraft(d => ({ ...d, name: e.target.value.replace(/[<>]/g, "") }))} /></label>
        <label className="field inline grow"><span>Description</span><input value={draft.description} maxLength={500} onChange={e => setDraft(d => ({ ...d, description: e.target.value.replace(/[<>]/g, "") }))} /></label>
      </div>

      <h3>Filled in when it runs</h3>
      {draft.parameters.length > 0 && (
        <table className="table compact">
          <thead><tr><th scope="col">Label</th><th scope="col">Kind</th><th scope="col">Choices or range</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>{draft.parameters.map((p, i) => (
            <tr key={p.name}>
              <td><input aria-label={`Parameter ${i + 1} label`} value={p.label} maxLength={60} onChange={e => setParam(i, { label: e.target.value.replace(/[<>]/g, "") })} /></td>
              <td><select aria-label={`Parameter ${i + 1} kind`} value={p.kind} onChange={e => setParam(i, { kind: e.target.value as ParameterKind })}>
                {(Object.keys(KIND_TEXT) as ParameterKind[]).map(k => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}</select></td>
              <td>{p.kind === "choice" && <input aria-label={`Parameter ${i + 1} choices`} placeholder="restart, start" value={p.choices} onChange={e => setParam(i, { choices: e.target.value })} />}
                {p.kind === "number" && <span className="row gap">
                  <input aria-label={`Parameter ${i + 1} minimum`} inputMode="numeric" size={6} value={p.minimum} onChange={e => setParam(i, { minimum: e.target.value.replace(/[^\d-]/g, "") })} />
                  <input aria-label={`Parameter ${i + 1} maximum`} inputMode="numeric" size={6} value={p.maximum} onChange={e => setParam(i, { maximum: e.target.value.replace(/[^\d-]/g, "") })} /></span>}</td>
              <td><button type="button" className="btn small" onClick={() => setDraft(d => ({ ...d, parameters: d.parameters.filter((_, j) => j !== i) }))}>Remove</button></td>
            </tr>))}</tbody>
        </table>)}
      <button type="button" className="btn small" disabled={draft.parameters.length >= 8}
        onClick={() => setDraft(d => ({ ...d, parameters: [...d.parameters, { name: nextParameterName(d.parameters), label: "", kind: "choice", choices: "", minimum: "", maximum: "" }] }))}>Add a parameter</button>

      <h3>Steps, in order</h3>
      <ol className="plain">{draft.steps.map((s, i) => {
        const op = catalog.find(o => o.operation === s.operation);
        return (
          <li key={i} className="panel">
            <div className="row gap wrap">
              <label className="field inline"><span>Step {i + 1}</span>
                <select aria-label={`Step ${i + 1} operation`} value={s.operation} onChange={e => setStep(i, () => ({ operation: e.target.value, values: {} }))}>
                  <optgroup label="Reads">{catalog.filter(o => o.kind === "read").map(o => <option key={o.operation} value={o.operation}>{o.operation}</option>)}</optgroup>
                  <optgroup label="Changes">{catalog.filter(o => o.kind === "write").map(o => <option key={o.operation} value={o.operation}>{o.operation} · {RISK_TEXT[o.risk]}</option>)}</optgroup>
                </select></label>
              <button type="button" className="btn small" disabled={i === 0} aria-label={`Move step ${i + 1} up`} onClick={() => moveStep(i, -1)}>Up</button>
              <button type="button" className="btn small" disabled={i === draft.steps.length - 1} aria-label={`Move step ${i + 1} down`} onClick={() => moveStep(i, 1)}>Down</button>
              <button type="button" className="btn small" aria-label={`Remove step ${i + 1}`} onClick={() => setDraft(d => ({ ...d, steps: d.steps.filter((_, j) => j !== i) }))}>Remove</button>
            </div>
            {op && op.fields.length > 0 && (
              <div className="row gap wrap">{op.fields.map(f => (
                <FieldInput key={f.name} step={i + 1} field={f} value={s.values[f.name] ?? emptyValue()} parameters={draft.parameters.filter(p => compatible(f, p))} packages={packages ?? []}
                  onChange={v => setStep(i, x => ({ ...x, values: { ...x.values, [f.name]: v } }))} />))}
              </div>)}
          </li>);
      })}</ol>
      <button type="button" className="btn small" disabled={draft.steps.length >= 10}
        onClick={() => setDraft(d => ({ ...d, steps: [...d.steps, { operation: catalog[0]!.operation, values: {} }] }))}>Add a step</button>

      <p className="small">Risk, worked out from the steps: <strong>{risk ? RISK_TEXT[risk] : "-"}</strong>. {risk === "read" ? "Read-only actions may run fleet-wide." : "Actions that change anything stop at one client."}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row gap">
        <button className="btn primary" disabled={busy || !draft.name.trim() || draft.steps.length === 0} onClick={submit}>{busy ? "Sending…" : "Send for signing"}</button>
        <button className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}

function FieldInput({ step, field, value, parameters, packages, onChange }: {
  step: number; field: ActionField; value: { from: "fixed" | "parameter"; text: string; parameter: string }; parameters: DraftParameter[];
  packages: { id: string; name: string; version: string }[]; onChange: (v: { from: "fixed" | "parameter"; text: string; parameter: string }) => void;
}) {
  const label = `Step ${step} ${field.name}`;
  const fixedAllowed = field.type !== "adapter";
  const source = fixedAllowed ? value.from : "parameter";
  const fixed = field.type === "choice" || field.type === "boolean" ? (
    <select aria-label={label} value={value.text} onChange={e => onChange({ ...value, text: e.target.value })}>
      <option value="">{field.required ? "Choose…" : "Leave out"}</option>
      {(field.type === "boolean" ? [true, false] : field.choices ?? []).map(c => <option key={String(c)} value={String(c)}>{String(c)}</option>)}
    </select>
  ) : field.type === "package" ? (
    <select aria-label={label} value={value.text} onChange={e => onChange({ ...value, text: e.target.value })}>
      <option value="">Choose a package…</option>{packages.map(p => <option key={p.id} value={p.id}>{p.name} {p.version}</option>)}
    </select>
  ) : (
    <input aria-label={label} value={value.text} maxLength={field.type === "textList" ? 260 : 256} inputMode={field.type === "integer" ? "numeric" : undefined}
      placeholder={field.type === "textList" ? "comma separated" : field.type === "integer" && field.maximum !== undefined ? `${field.minimum ?? 0} to ${field.maximum}` : ""}
      onChange={e => onChange({ ...value, text: e.target.value.replace(/[\u0000-\u001f\u007f]/g, "") })} />
  );
  return (
    <fieldset className="field inline">
      <legend>{field.name}{field.required ? "" : " (optional)"}</legend>
      <select aria-label={`${label} source`} value={source} onChange={e => onChange({ ...value, from: e.target.value as "fixed" | "parameter" })}>
        {fixedAllowed && <option value="fixed">Fixed</option>}
        <option value="parameter">From a parameter</option>
      </select>
      {source === "fixed" ? fixed : (
        <select aria-label={`${label} parameter`} value={value.parameter} onChange={e => onChange({ ...value, from: "parameter", parameter: e.target.value })}>
          <option value="">{parameters.length ? "Choose…" : "Add a fitting parameter first"}</option>
          {parameters.map(p => <option key={p.name} value={p.name}>{p.label || p.name}</option>)}
        </select>)}
    </fieldset>
  );
}

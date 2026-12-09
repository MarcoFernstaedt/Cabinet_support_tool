import { useState } from "react";
import { api, describeError } from "../lib/api";
import { StepUpDialog } from "./ui";

export type Switch = "on" | "off";
export type Policy = { domain: Switch; private: Switch; public: Switch };
const PROFILES = ["domain", "private", "public"] as const;
const NAME = { domain: "Domain", private: "Private", public: "Public" } as const;
export const describePolicy = (p: Policy) => PROFILES.map(k => `${NAME[k]} ${p[k]}`).join(", ");

/** One level's policy: a client's own (or none, so the fleet default applies), or the fleet default itself. */
export function PolicyEditor({ current, inherited, inheritedName = "the fleet default", endpoint, action, target, what, editable, onSaved }: {
  current: Policy | null; inherited: Policy | null;
  /** What applies when nothing is set here: "the fleet default", or for a site "the client's policy" when the client has one. */
  inheritedName?: string;
  endpoint: string; action: string; target: string; what: string; editable: boolean; onSaved: () => void;
}) {
  const [form, setForm] = useState<Policy>(current ?? inherited ?? { domain: "off", private: "off", public: "off" });
  const [pending, setPending] = useState<Policy | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return (
    <div className="stack">
      <p>{current ? <>Set here: <strong>{describePolicy(current)}</strong></> : inherited ? <>Nothing set here; {inheritedName} applies: <strong>{describePolicy(inherited)}</strong>.</> : null}</p>
      {editable && (
        <form className="row gap wrap" onSubmit={e => { e.preventDefault(); setProblem(null); setSaved(false); setPending(form); }}>
          {PROFILES.map(k => (
            <label key={k} className="field inline"><span>{NAME[k]}</span>
              <select value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value as Switch }))}>
                <option value="off">Off</option><option value="on">On</option></select></label>))}
          <button className="btn" type="submit">Save</button>
          {current && inherited && <button className="btn ghost" type="button" onClick={() => { setProblem(null); setSaved(false); setPending(null); }}>Use {inheritedName}</button>}
          {saved && <span className="ok" role="status">Saved. Sign the new revision for cabinets to follow it.</span>}
          {problem && <span className="error" role="alert">{problem}</span>}
        </form>)}
      <StepUpDialog open={pending !== undefined} action={action} target={target} onClose={() => setPending(undefined)} params={{ policy: pending ?? null }}
        description={<p>{pending ? <>Set the firewall policy for {what} to <strong>{describePolicy(pending)}</strong>.</> : <>Remove {what}'s own policy, so {inheritedName} applies.</>}
          {" "}Saving changes what those cabinets are held to once the new revision is signed.</p>}
        onToken={async token => {
          try { await api("PUT", endpoint, { policy: pending ?? null, stepUpToken: token }); setSaved(true); onSaved(); }
          catch (e) { setProblem(describeError(e)); throw e; }
        }} />
    </div>
  );
}

import { useState } from "react";
import { api } from "../lib/api";
import { ABILITIES, ABILITY_NAMES, grantsOf, scopesOf, scopeText, type Ability, type Grant, type Scope } from "../lib/abilities";
import { useLoad } from "../lib/useLoad";
import { useStepUp } from "./StepUp";

interface GrantRow extends Grant { clientName: string | null }
interface ClientRow { id: string; name: string }

export function UserGrants({ userId, name }: { userId: string; name: string }) {
  const grants = useLoad<GrantRow[]>(`/api/admin/users/${userId}/grants`);
  const clients = useLoad<ClientRow[]>("/api/fleet/clients");
  const step = useStepUp();
  const [draft, setDraft] = useState<Record<Ability, Scope> | null>(null);
  const [saved, setSaved] = useState(false);
  if (!grants.data || !clients.data) return grants.problem || clients.problem ? <p className="error" role="alert">{grants.problem ?? clients.problem}</p> : null;
  const current = scopesOf(grants.data);
  const editing = draft ?? current;
  const nameOf = (id: string) => clients.data!.find(c => c.id.toLowerCase() === id.toLowerCase())?.name ?? id;
  const changed = JSON.stringify(grantsOf(editing)) !== JSON.stringify(grantsOf(current));
  const set = (ability: Ability, scope: Scope) => { setSaved(false); setDraft({ ...editing, [ability]: scope }); };
  const save = () => {
    const list = grantsOf(editing);
    step.ask("user.grants", userId, <p>Set what <strong>{name}</strong> may do: {list.length ? list.map(g => `${ABILITY_NAMES[g.ability]} (${g.clientId ? nameOf(g.clientId) : "every client"})`).join("; ") : "nothing"}.</p>,
      async token => { await api("PUT", `/api/admin/users/${userId}/grants`, { grants: list, stepUpToken: token }); setDraft(null); setSaved(true); grants.reload(); }, { grants: list });
  };
  return (
    <section className="panel" aria-labelledby="abilities">
      <h2 id="abilities">Abilities</h2>
      <p className="muted small">What this person may do beyond their role, for every client or for chosen ones. The server checks each one.</p>
      {saved && <p className="notice ok" role="status">Abilities saved.</p>}
      <table className="table compact">
        <caption className="sr-only">Abilities granted to {name}</caption>
        <thead><tr><th scope="col">Ability</th><th scope="col">Granted for</th><th scope="col">Clients</th></tr></thead>
        <tbody>{ABILITIES.map(ability => {
          const scope = editing[ability];
          return (
            <tr key={ability}>
              <th scope="row">{ABILITY_NAMES[ability]}</th>
              <td>
                <label className="sr-only" htmlFor={`scope-${ability}`}>{ABILITY_NAMES[ability]} granted for</label>
                <select id={`scope-${ability}`} value={scope.kind} onChange={e => set(ability, e.target.value === "clients" ? { kind: "clients", ids: [] } : { kind: e.target.value as "none" | "all" })}>
                  <option value="none">Not granted</option><option value="all">Every client</option><option value="clients">Chosen clients</option>
                </select>
              </td>
              <td>{scope.kind === "clients"
                ? <div className="row gap wrap">{clients.data!.map(c => (
                    <label key={c.id} className="check small"><input type="checkbox" checked={scope.ids.includes(c.id.toLowerCase())}
                      onChange={e => set(ability, { kind: "clients", ids: e.target.checked ? [...scope.ids, c.id.toLowerCase()] : scope.ids.filter(x => x !== c.id.toLowerCase()) })} /> {c.name}</label>))}</div>
                : <span className="muted small">{scopeText(scope, nameOf)}</span>}</td>
            </tr>);
        })}</tbody>
      </table>
      <div className="row gap">
        <button className="btn primary" disabled={!changed || ABILITIES.some(a => editing[a].kind === "clients" && (editing[a] as { ids: string[] }).ids.length === 0)} onClick={save}>Save abilities</button>
        {changed && <button className="btn" onClick={() => setDraft(null)}>Undo changes</button>}
      </div>
      {step.dialog}
    </section>
  );
}

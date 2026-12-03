import { Pager, usePaged } from "../components/Pager";
import { WindowsInFleet } from "../components/WindowsInFleet";
import { useLoad } from "../lib/useLoad";
import { Link } from "../lib/router";
import { atLeast, useSession } from "../lib/session";
import { Badge, Empty } from "../components/ui";
import { useAlertNews } from "../lib/commands";
import { DemoTag } from "../components/DemoBanner";

interface ClientRow { id: string; name: string; demo?: boolean; sites: number; cabinets: number; offline: number; openAlerts: number; openMajor: number; }

export function AlertCount({ major }: { open?: number; major?: number }) {
  if (!major) return <Badge tone="ok">No major alerts</Badge>;
  return <Badge tone="crit">{major} major</Badge>;
}

export function FleetHome() {
  const { me } = useSession();
  const { data, problem, reload } = useLoad<ClientRow[]>("/api/fleet/clients");
  useAlertNews(reload);
  const paged = usePaged(data ?? []);
  return (
    <div className="page">
      <h1>Fleet</h1>
      {problem && <p className="error" role="alert">{problem}</p>}
      {data && data.length === 0 && <Empty>No cabinets have been approved yet. {atLeast(me, "admin")
        ? <>Set up from <Link to="/admin/setup">Admin → Setup</Link>: create your team, install the agent on a cabinet, then approve it.</>
        : "An admin approves new cabinets under Admin → Pending cabinets."}</Empty>}
      {data && data.length > 0 && (
        <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Clients</caption>
          <thead><tr><th scope="col">Client</th><th scope="col">Sites</th><th scope="col">Cabinets</th><th scope="col">Offline</th><th scope="col">Alerts</th></tr></thead>
          <tbody>{paged.rows.map(c => (
            <tr key={c.id}>
              <th scope="row"><Link to={`/clients/${c.id}`}>{c.name}</Link>{c.demo && <> <DemoTag /></>}</th>
              <td>{c.sites}</td><td>{c.cabinets}</td>
              <td>{c.offline > 0 ? <Badge tone="warn">{c.offline} offline</Badge> : <Badge tone="ok">All online</Badge>}</td>
              <td><AlertCount open={c.openAlerts} major={c.openMajor} /></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      <Pager {...paged} label="clients" />
      <WindowsInFleet />
    </div>
  );
}

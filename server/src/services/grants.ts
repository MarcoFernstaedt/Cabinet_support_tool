import type { UserGrantsSet } from "@mashura/cabinet-contracts/types";

export type Ability = UserGrantsSet["grants"][number]["ability"];
import { consumeStepUpToken } from "../auth/stepup.js";
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import type { Role } from "./roles.js";


export const ABILITIES: readonly Ability[] = [
  "runRollouts", "configureCabinets", "changeRoles", "sendPackages", "runReadActions", "runChangeActions", "runHighActions",
  "runSqlReads", "runSqlChanges", "skipApprovalChange", "skipApprovalHigh",
];

export const ABILITY_NAMES: Readonly<Record<Ability, string>> = {
  runRollouts: "Run rollouts", configureCabinets: "Configure cabinets", changeRoles: "Change roles and hand over sync",
  sendPackages: "Send library packages", runReadActions: "Run read actions", runChangeActions: "Run change actions",
  runHighActions: "Run high-risk actions", runSqlReads: "Run SQL reads", runSqlChanges: "Run SQL changes",
  skipApprovalChange: "Run changes without approval", skipApprovalHigh: "Run high-risk work without approval",
};

export interface Grant { ability: Ability; clientId: string | null }
export interface GrantView extends Grant { clientName: string | null; grantedBy: string; grantedAt: string }
export interface Holder { userId: string; role: Role }
export type ClientScope = readonly string[] | "all";

export async function grantsOf(db: Queryable, userId: string): Promise<GrantView[]> {
  return (await db.query<{ ability: Ability; client_id: string | null; client_name: string | null; granted_by: string; granted_at: Date }>(
    `SELECT g.ability, LOWER(CONVERT(nvarchar(36), g.client_id)) AS client_id, c.name AS client_name, b.name AS granted_by, g.granted_at
       FROM user_grants g JOIN users b ON b.id = g.granted_by LEFT JOIN clients c ON c.id = g.client_id
      WHERE g.user_id = $1 ORDER BY g.ability, c.name`, [userId])).rows
    .map(r => ({ ability: r.ability, clientId: r.client_id, clientName: r.client_name, grantedBy: r.granted_by, grantedAt: r.granted_at.toISOString() }));
}

export async function abilitiesOf(db: Queryable, holder: Holder): Promise<Ability[]> {
  if (holder.role === "admin") return [...ABILITIES];
  return (await db.query<{ ability: Ability }>("SELECT DISTINCT ability FROM user_grants WHERE user_id = $1", [holder.userId])).rows.map(r => r.ability).sort();
}

export async function setGrants(pool: Pool, adminId: string, userId: string, grants: readonly Grant[], stepUpToken: string): Promise<void> {
  const wanted = grants.map(g => ({ ability: g.ability, clientId: g.clientId === null ? null : g.clientId.toLowerCase() }));
  if (new Set(wanted.map(g => `${g.ability} ${g.clientId ?? "all"}`)).size !== wanted.length)
    throw new Refused("grant_listed_twice", 400, "the list grants the same ability for the same client twice");
  await transaction(pool, async c => {
    await consumeStepUpToken(c, stepUpToken, adminId, "user.grants", userId, { grants });
    const person = (await c.query<{ status: string; username: string }>("SELECT status, username FROM users WHERE id = $1", [userId])).rows[0];
    if (!person || person.status === "deleted") throw new Refused("not_found", 404, "no such account");
    const clients = [...new Set(wanted.flatMap(g => g.clientId === null ? [] : [g.clientId]))];
    if (clients.length) {
      const known = (await c.query<{ id: string }>("SELECT LOWER(CONVERT(nvarchar(36), id)) AS id FROM clients WHERE id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))", [clients])).rows;
      if (known.length !== clients.length) throw new Refused("not_found", 404, "one of the clients does not exist");
    }
    const before = (await grantsOf(c, userId)).map(g => ({ ability: g.ability, clientId: g.clientId }));
    await c.query("DELETE FROM user_grants WHERE user_id = $1", [userId]);
    if (wanted.length)
      await c.query(`INSERT INTO user_grants (user_id, ability, client_id, granted_by)
                     SELECT $1, g.ability, g.client_id, $2 FROM OPENJSON($3) WITH (ability nvarchar(32) '$.ability', client_id uniqueidentifier '$.clientId') AS g`,
        [userId, adminId, wanted]);
    await audit(c, { actorKind: "user", actorId: adminId, action: "user.grants", targetKind: "user", targetId: userId, outcome: "succeeded",
      details: { username: person.username, before, after: wanted } });
  });
}

export async function holds(db: Queryable, holder: Holder, ability: Ability, scope: ClientScope): Promise<boolean> {
  if (holder.role === "admin") return true;
  const rows = (await db.query<{ client_id: string | null }>(
    "SELECT LOWER(CONVERT(nvarchar(36), g.client_id)) AS client_id FROM user_grants g JOIN users u ON u.id = g.user_id WHERE g.user_id = $1 AND g.ability = $2 AND u.status = 'active'",
    [holder.userId, ability])).rows;
  if (rows.some(r => r.client_id === null)) return true;
  if (scope === "all") return false;
  const covered = new Set(rows.map(r => r.client_id));
  return scope.length > 0 && scope.every(id => covered.has(id.toLowerCase()));
}

export async function grantedClients(db: Queryable, holder: Holder, ability: Ability): Promise<ClientScope> {
  if (holder.role === "admin") return "all";
  const rows = (await db.query<{ client_id: string | null }>(
    "SELECT LOWER(CONVERT(nvarchar(36), g.client_id)) AS client_id FROM user_grants g JOIN users u ON u.id = g.user_id WHERE g.user_id = $1 AND g.ability = $2 AND u.status = 'active'",
    [holder.userId, ability])).rows;
  return rows.some(r => r.client_id === null) ? "all" : rows.map(r => r.client_id!);
}

export async function requireAbility(db: Queryable, holder: Holder, ability: Ability, scope: ClientScope): Promise<void> {
  if (!(await holds(db, holder, ability, scope)))
    throw new Refused("ability_required", 403, `this needs "${ABILITY_NAMES[ability]}" for ${scope === "all" ? "every client" : "the clients it reaches"}, granted by an Admin`);
}

export async function roleOf(db: Queryable, userId: string): Promise<Role | null> {
  return (await db.query<{ role: Role }>("SELECT role FROM users WHERE id = $1 AND status = 'active'", [userId])).rows[0]?.role ?? null;
}

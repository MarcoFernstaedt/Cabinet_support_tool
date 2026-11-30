export const ABILITIES = [
  "runRollouts", "configureCabinets", "changeRoles", "sendPackages", "runReadActions", "runChangeActions", "runHighActions",
  "runSqlReads", "runSqlChanges", "skipApprovalChange", "skipApprovalHigh",
] as const;
export type Ability = (typeof ABILITIES)[number];

export const ABILITY_NAMES: Readonly<Record<Ability, string>> = {
  runRollouts: "Run rollouts", configureCabinets: "Configure cabinets", changeRoles: "Change roles and hand over sync",
  sendPackages: "Send library packages", runReadActions: "Run read actions", runChangeActions: "Run change actions",
  runHighActions: "Run high-risk actions", runSqlReads: "Run SQL reads", runSqlChanges: "Run SQL changes",
  skipApprovalChange: "Run changes without approval", skipApprovalHigh: "Run high-risk work without approval",
};

export interface Grant { ability: Ability; clientId: string | null }
export type Scope = { kind: "none" } | { kind: "all" } | { kind: "clients"; ids: string[] };

export function scopesOf(grants: readonly Grant[]): Record<Ability, Scope> {
  const out = Object.fromEntries(ABILITIES.map(a => [a, { kind: "none" } as Scope])) as Record<Ability, Scope>;
  for (const g of grants) {
    const current = out[g.ability];
    if (g.clientId === null || current.kind === "all") out[g.ability] = { kind: "all" };
    else out[g.ability] = { kind: "clients", ids: [...(current.kind === "clients" ? current.ids : []), g.clientId].sort() };
  }
  return out;
}

export function grantsOf(scopes: Readonly<Record<Ability, Scope>>): Grant[] {
  return ABILITIES.flatMap((ability): Grant[] => {
    const s = scopes[ability];
    return s.kind === "all" ? [{ ability, clientId: null }] : s.kind === "clients" ? [...new Set(s.ids)].sort().map(clientId => ({ ability, clientId })) : [];
  });
}

export function scopeText(scope: Scope, clientName: (id: string) => string): string {
  if (scope.kind === "none") return "Not granted";
  if (scope.kind === "all") return "Every client";
  return scope.ids.length ? scope.ids.map(clientName).sort().join(", ") : "No client chosen";
}

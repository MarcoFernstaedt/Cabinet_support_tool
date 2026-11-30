export interface Approval {
  id: string; kind: "rollout" | "packageRollout"; risk: "change" | "high"; summary: string; cabinets: number; syncCabinets: number; reason: string | null;
  requestedBy: { id: string; name: string }; request: Record<string, unknown>; state: ApprovalState;
  decidedBy: { id: string; name: string } | null; decisionReason: string | null; decidedAt: string | null; outcome: string | null; resultId: string | null;
  createdAt: string; escalateAt: string; expiresAt: string; escalated: boolean;
}
export type ApprovalState = "pending" | "approved" | "denied" | "expired" | "stale" | "executed" | "failed";

export const STATE_TEXT: Readonly<Record<ApprovalState, string>> = {
  pending: "Waiting for a decision", approved: "Approved, starting", denied: "Denied", expired: "Lapsed undecided",
  stale: "Out of date: the cabinets changed", executed: "Approved and started", failed: "Approved, but could not start",
};

export const RISK_TEXT: Readonly<Record<Approval["risk"], string>> = { change: "Change", high: "High risk" };

export function reachText(a: Pick<Approval, "cabinets" | "syncCabinets">): string {
  const cabinets = `${a.cabinets} ${a.cabinets === 1 ? "cabinet" : "cabinets"}`;
  return a.syncCabinets ? `${cabinets}, ${a.syncCabinets} of them ${a.syncCabinets === 1 ? "a sync cabinet" : "sync cabinets"}` : cabinets;
}

export function canDecide(a: Pick<Approval, "state" | "requestedBy" | "escalateAt">, me: { id: string; role: string }, now: number): boolean {
  if (a.state !== "pending" || a.requestedBy.id.toLowerCase() === me.id.toLowerCase()) return false;
  if (me.role === "tier2") return true;
  return me.role === "admin" && Date.parse(a.escalateAt) <= now;
}

export function decisionText(a: Pick<Approval, "state" | "summary" | "decidedBy" | "decisionReason" | "outcome">): string {
  const who = a.decidedBy ? ` by ${a.decidedBy.name}` : "";
  const why = a.decisionReason ? `: ${a.decisionReason}` : "";
  const after = a.outcome ? ` ${a.outcome}` : "";
  return `${a.summary}: ${STATE_TEXT[a.state as ApprovalState].toLowerCase()}${who}${why}.${after}`.replace(/\.\.$/, ".");
}

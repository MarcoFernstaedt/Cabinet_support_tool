// The per-cabinet enforcement-policy signing flow (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"; owner's decision,
// 2026-12-05, "per-cabinet document, signed in one automated batch"). The server resolves each cabinet's policy and stamps the exact
// bytes an Admin must sign (assembleEnforcement); an Admin downloads the batch (enforcementToSign), signs each document on their own
// computer with the list-signing key (agent/install/Sign-EnforcementPolicy.ps1), and uploads the signatures (signEnforcement). A
// signature that verifies over the exact stamped bytes, with a key the agents hold, promotes the stamped policy to the one in force;
// the heartbeat then delivers it (cabinets.ts). The policy in force stays until a new one is signed, so a fleet default moving reaches
// no cabinet until an Admin has signed it — the same second-person-in-the-loop guarantee as the signed approved list.
//
// No signing key ever lives on the server. This module resolves, stamps and verifies; it never signs.
import { audit, transaction, type Pool, type Queryable } from "../db/db.js";
import { Refused } from "./errors.js";
import { assertOwner } from "./approved-apps.js";
import { enforcementPolicy } from "./enforcement.js";
import { policyDocumentBytes, openSignedEnforcement } from "./enforcement-document.js";
import type { ListSigningKeys } from "./approved-list-signing.js";
import type { EnforcementPolicySignature } from "../contracts.js";

const LEVEL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where a signing batch is scoped to: one cabinet, a site's cabinets, a client's cabinets, or the whole fleet. */
export type AssembleTarget =
  | { level: "fleet" }
  | { level: "client" | "site" | "cabinet"; id: string };

/** The signed policy in force for one cabinet, as the heartbeat delivers it; null before the first policy is signed. */
export interface SignedEnforcement { document: string; signature: EnforcementPolicySignature }

/** One cabinet's signing state, for the console. */
export interface EnforcementSigningStatus {
  cabinetId: string;
  /** The revision of the policy in force (what the broker obeys now), or null when none is signed yet. */
  signedRevision: string | null;
  /** The revision the server has stamped and is waiting for an Admin to sign, or null when the policy in force is current. */
  pendingRevision: string | null;
  /** The revision the broker last reported it is enforcing, or null before it has acknowledged one: lets the console see a lag. */
  ackedRevision: string | null;
  /** The revision the resolver computes right now: equal to signedRevision when nothing has drifted since it was signed. */
  currentRevision: string;
}

/** The ids of the active cabinets a target covers, in a stable order. A removed cabinet is never included. */
async function cabinetsInTarget(db: Queryable, target: AssembleTarget): Promise<string[]> {
  if (target.level === "cabinet") {
    if (!LEVEL_ID.test(target.id)) throw new Refused("invalid_request", 400, "the cabinet must be a uuid");
    const r = await db.query<{ id: string }>("SELECT id FROM cabinets WHERE id = $1 AND status <> 'removed'", [target.id]);
    return r.rows.map(x => x.id);
  }
  if (target.level === "site") {
    if (!LEVEL_ID.test(target.id)) throw new Refused("invalid_request", 400, "the site must be a uuid");
    return (await db.query<{ id: string }>("SELECT id FROM cabinets WHERE site_id = $1 AND status <> 'removed' ORDER BY id", [target.id])).rows.map(x => x.id);
  }
  if (target.level === "client") {
    if (!LEVEL_ID.test(target.id)) throw new Refused("invalid_request", 400, "the client must be a uuid");
    return (await db.query<{ id: string }>(
      "SELECT k.id FROM cabinets k JOIN sites s ON s.id = k.site_id WHERE s.client_id = $1 AND k.status <> 'removed' ORDER BY k.id", [target.id])).rows.map(x => x.id);
  }
  return (await db.query<{ id: string }>("SELECT id FROM cabinets WHERE status <> 'removed' ORDER BY id")).rows.map(x => x.id);
}

/**
 * Resolves one cabinet's policy and, when it differs from both the policy in force and the one already stamped, stamps the exact bytes
 * for signing (a fresh issuedAt, stored as written). Idempotent: a cabinet whose in-force policy is already current clears any stale
 * stamp; a cabinet already stamped at the current revision is left untouched, so re-running the batch never invalidates bytes an Admin
 * is about to sign. Returns what it did. Runs inside the caller's transaction.
 */
async function stampOne(c: Queryable, cabinetId: string, now: string): Promise<"current" | "stamped" | "already-stamped"> {
  const resolved = await enforcementPolicy(c, cabinetId);
  const row = (await c.query<{ revision: string | null; pending_revision: string | null }>(
    "SELECT [revision], [pending_revision] FROM enforcement_policies WHERE cabinet_id = $1", [cabinetId])).rows[0];
  const signedRevision = row?.revision ?? null;
  const pendingRevision = row?.pending_revision ?? null;
  if (signedRevision === resolved.revision) {
    // The policy in force is current; drop a stamp left over from a change that was undone before it was signed.
    if (pendingRevision !== null) await c.query(
      "UPDATE enforcement_policies SET [pending_revision] = NULL, [pending_document] = NULL, [pending_at] = NULL WHERE cabinet_id = $1", [cabinetId]);
    return "current";
  }
  if (pendingRevision === resolved.revision) return "already-stamped";
  const document = policyDocumentBytes(resolved, now).toString("base64");
  if (row) await c.query(
    "UPDATE enforcement_policies SET [pending_revision] = $2, [pending_document] = $3, [pending_at] = $4 WHERE cabinet_id = $1",
    [cabinetId, resolved.revision, document, now]);
  else await c.query(
    "INSERT INTO enforcement_policies (cabinet_id, pending_revision, pending_document, pending_at) VALUES ($1, $2, $3, $4)",
    [cabinetId, resolved.revision, document, now]);
  return "stamped";
}

/**
 * Assembles the policies to sign for a target (a cabinet, a site, a client, or the fleet): stamps the exact bytes for every cabinet
 * whose resolved policy differs from the one in force. Admin only. Each cabinet is stamped in its own transaction, so a large scope
 * makes progress even if it is interrupted, and one slow cabinet does not hold a lock over the rest. Returns how many were stamped,
 * were already current, or were already stamped at the current revision. A fleet-wide run over a very large fleet is a maintenance
 * operation; scope it per client or site where the fleet is large.
 */
export async function assembleEnforcement(pool: Pool, user: { userId: string; role: string }, target: AssembleTarget): Promise<{ cabinets: number; stamped: number; current: number; alreadyStamped: number }> {
  assertOwner(user.role);
  const ids = await cabinetsInTarget(pool, target);
  if (target.level === "cabinet" && ids.length === 0) throw new Refused("not_found", 404, "no such cabinet");
  const now = new Date().toISOString();
  let stamped = 0, current = 0, alreadyStamped = 0;
  for (const id of ids) {
    const outcome = await transaction(pool, c => stampOne(c, id, now));
    if (outcome === "stamped") stamped++;
    else if (outcome === "current") current++;
    else alreadyStamped++;
  }
  await transaction(pool, c => audit(c, { actorKind: "user", actorId: user.userId, action: "enforcement.assemble",
    ...(target.level === "fleet" ? {} : { targetKind: target.level, targetId: target.id }), outcome: "succeeded",
    details: { level: target.level, cabinets: ids.length, stamped, current, alreadyStamped } }));
  return { cabinets: ids.length, stamped, current, alreadyStamped };
}

/** One cabinet's document awaiting a signature, as an Admin downloads it to sign. */
export interface PolicyToSign { cabinetId: string; revision: string; document: string; fileName: string; stampedAt: string }

/** The cabinets whose policy is awaiting a signature, oldest stamp first, so an Admin can sign them in a batch. */
export async function enforcementToSign(db: Queryable, limit = 500): Promise<PolicyToSign[]> {
  const n = Math.max(1, Math.min(2000, Math.trunc(limit)));
  const rows = (await db.query<{ cabinet_id: string; pending_revision: string; pending_document: string; pending_at: string | Date }>(
    `SELECT TOP (${n}) cabinet_id, pending_revision, pending_document, pending_at FROM enforcement_policies
      WHERE pending_revision IS NOT NULL ORDER BY pending_at, cabinet_id`)).rows;
  return rows.map(r => ({ cabinetId: r.cabinet_id, revision: r.pending_revision, document: r.pending_document,
    stampedAt: typeof r.pending_at === "string" ? r.pending_at : r.pending_at.toISOString(),
    fileName: `enforcement-${r.cabinet_id.slice(0, 8)}-${r.pending_revision.slice(0, 8)}.json` }));
}

/** How many cabinets are awaiting a signature: the size of the batch to sign. */
export async function enforcementPendingCount(db: Queryable): Promise<number> {
  return Number((await db.query<{ n: number }>("SELECT COUNT(*) AS n FROM enforcement_policies WHERE pending_revision IS NOT NULL")).rows[0]?.n ?? 0);
}

/**
 * Puts a signed policy in force for one cabinet. The signature must verify over the exact bytes the server stamped for this cabinet and
 * revision (what enforcementToSign offered), with a key the agents hold; anything else is refused and audited, and nothing changes.
 * Admin only. On success the stamped policy becomes the one in force and the stamp is cleared.
 */
export async function signEnforcement(pool: Pool, user: { userId: string; role: string }, cabinetId: string, revision: string,
  signature: EnforcementPolicySignature, keys: ListSigningKeys): Promise<{ revision: string }> {
  assertOwner(user.role);
  if (!LEVEL_ID.test(cabinetId)) throw new Refused("invalid_request", 400, "the cabinet must be a uuid");
  if (keys.count === 0) throw new Refused("signing_off", 409, "no list-signing key is set up, so policies are not signed");
  const outcome = await transaction(pool, async c => {
    const row = (await c.query<{ pending_revision: string | null; pending_document: string | null }>(
      "SELECT [pending_revision], [pending_document] FROM enforcement_policies WITH (UPDLOCK, ROWLOCK) WHERE cabinet_id = $1", [cabinetId])).rows[0];
    if (!row || row.pending_revision === null || row.pending_document === null)
      throw new Refused("conflict", 409, "this cabinet's policy is not awaiting a signature");
    if (row.pending_revision !== revision)
      throw new Refused("conflict", 409, `revision ${revision} of this cabinet's policy is not the one awaiting a signature`);
    const opened = openSignedEnforcement(keys, row.pending_document, signature);
    if (!opened.ok) return { refused: opened } as const;
    // The signed document must be the one stamped for this cabinet and revision: the bytes are already byte-identical (verified over
    // them), and these two checks make the mismatch legible rather than relying on the hash alone.
    if (opened.document.cabinetId.toLowerCase() !== cabinetId.toLowerCase() || opened.document.revision !== revision)
      return { refused: { ok: false, reason: "document", why: "the signed policy is for a different cabinet or revision" } as const };
    await c.query(
      `UPDATE enforcement_policies SET [revision] = $2, [document] = $3, [signature] = $4, [signed_at] = SYSUTCDATETIME(), [signed_by] = $5,
          [pending_revision] = NULL, [pending_document] = NULL, [pending_at] = NULL WHERE cabinet_id = $1`,
      [cabinetId, revision, row.pending_document, JSON.stringify(signature), user.userId]);
    await audit(c, { actorKind: "user", actorId: user.userId, action: "enforcement.sign", targetKind: "cabinet", targetId: cabinetId,
      outcome: "succeeded", details: { revision, keyId: signature.keyId } });
    return { ok: true as const };
  });
  if ("ok" in outcome) return { revision };
  // A refused signature changes nothing, and is recorded on its own so the record outlives the refusal.
  await transaction(pool, c => audit(c, { actorKind: "user", actorId: user.userId, action: "enforcement.sign", targetKind: "cabinet", targetId: cabinetId,
    outcome: "refused", details: { revision, reason: outcome.refused.reason, keyId: signature.keyId } }));
  throw new Refused("signature_invalid", 422, outcome.refused.why);
}

/** Drops a cabinet's stamped-but-unsigned policy; the policy in force stays as it is. Admin only. */
export async function discardPendingEnforcement(pool: Pool, user: { userId: string; role: string }, cabinetId: string): Promise<void> {
  assertOwner(user.role);
  if (!LEVEL_ID.test(cabinetId)) throw new Refused("invalid_request", 400, "the cabinet must be a uuid");
  await transaction(pool, async c => {
    const r = await c.query(
      "UPDATE enforcement_policies SET [pending_revision] = NULL, [pending_document] = NULL, [pending_at] = NULL WHERE cabinet_id = $1 AND pending_revision IS NOT NULL",
      [cabinetId]);
    if (r.rowCount !== 1) throw new Refused("not_found", 404, "no policy is awaiting a signature for this cabinet");
    await audit(c, { actorKind: "user", actorId: user.userId, action: "enforcement.discard", targetKind: "cabinet", targetId: cabinetId, outcome: "succeeded" });
  });
}

/** One cabinet's signing state for the console: what is in force, what is stamped, and what the resolver computes now. */
export async function enforcementSigningStatus(db: Queryable, cabinetId: string): Promise<EnforcementSigningStatus> {
  const resolved = await enforcementPolicy(db, cabinetId); // throws not_found for a removed/unknown cabinet
  const row = (await db.query<{ revision: string | null; pending_revision: string | null; acked_revision: string | null }>(
    "SELECT [revision], [pending_revision], [acked_revision] FROM enforcement_policies WHERE cabinet_id = $1", [cabinetId])).rows[0];
  return { cabinetId, signedRevision: row?.revision ?? null, pendingRevision: row?.pending_revision ?? null,
    ackedRevision: row?.acked_revision ?? null, currentRevision: resolved.revision };
}

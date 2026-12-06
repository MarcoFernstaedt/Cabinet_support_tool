// The signed enforcement policy (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). A cabinet's broker will put drifted
// settings back by itself — stop a kept-disabled service, reopen a firewall profile, hold USB selective suspend off — which is exactly
// the privileged power the agent's two-process split and the signed approved list exist to deny a compromised server. So the policy a
// broker obeys is Admin-signed, never server-signed: the server resolves and writes each cabinet's exact bytes (policyDocumentBytes),
// an Admin signs them on their own computer (agent/install/Sign-EnforcementPolicy.ps1, mirroring Sign-ApprovedList.ps1), and the broker
// checks the signature against the public keys compiled into the agent before it holds anything (openSignedEnforcement).
//
// The policy is per-cabinet (the owner's decision, 2026-12-05): the server resolves every cabinet's policy and the Admin signs the
// batch in one offline ceremony. The keys are the same list-signing keys as the approved list (ListSigningKeys); the document's product
// field keeps the two signatures from ever being confused — a signature over an approved list can never verify as an enforcement policy.
import { SCHEMA_DIR } from "@mashura/cabinet-contracts/load";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { enforcementPolicyFiles, ContractError, type EnforcementPolicy as PolicyDocument, type EnforcementPolicySignature } from "../contracts.js";
import { compareVersions } from "./releases.js";
import { ListSigningKeys } from "./approved-list-signing.js";
import type { EnforcementPolicy as ResolvedPolicy } from "./enforcement.js";

export const ENFORCEMENT_PRODUCT = "mashura-enforcement-policy";
/** The largest document accepted: four standards with at most 16 service names each fit in well under this. */
export const MAX_ENFORCEMENT_DOCUMENT_BYTES = 16 * 1024;

/**
 * The first agent version that knows the heartbeat answer's enforcement field. The answer's contract is closed, so an older agent
 * refuses an answer that carries it; any 0.4.0 pre-release counts, since it was built from the same contract.
 */
export const ENFORCEMENT_FROM_AGENT = "0.4.0-0";

/** Whether an agent of this version may be sent the signed enforcement policy. */
export function knowsEnforcement(agentVersion: string): boolean {
  try { return compareVersions(agentVersion, ENFORCEMENT_FROM_AGENT) >= 0; } catch { return false; }
}

/** The one place the Admin list-signing keys are loaded for enforcement: the same keys and trust folder as the approved list. */
export function enforcementKeys(folder?: string): ListSigningKeys {
  return folder ? ListSigningKeys.fromFolder(folder) : ListSigningKeys.fromFolder();
}

/** The contract role of a resolved cabinet, or null when it is not one the policy can carry (the DB CHECK makes this unreachable). */
function policyRole(role: string): PolicyDocument["role"] | null {
  return role === "sync" || role === "satellite" || role === "standalone" ? role : null;
}

/** The wire item for one resolved standard, shaped per category exactly as the contract's oneOf requires. */
function wireItem(item: ResolvedPolicy["items"][number]): PolicyDocument["items"][number] {
  return { category: item.category, mode: item.mode, desired: item.desired } as PolicyDocument["items"][number];
}

/**
 * The exact bytes an Admin signs for one cabinet's policy. Built once, from the resolved policy the server already computed, and stored
 * as written: nothing re-serialises it later, so the bytes the Admin signed are the bytes the cabinet's broker checks. The revision is
 * the resolved policy's own revision (enforcement.ts policyRevision over the same items, role, sync-cabinet flag and conflicts), so a
 * document and the state it describes can never disagree.
 */
export function policyDocumentBytes(resolved: ResolvedPolicy, issuedAt: string): Buffer {
  const role = policyRole(resolved.cabinet.role);
  if (!role) throw new Error(`cabinet ${resolved.cabinet.id} has a role the policy cannot carry: ${resolved.cabinet.role}`);
  const document: PolicyDocument = {
    product: ENFORCEMENT_PRODUCT,
    cabinetId: resolved.cabinet.id,
    role,
    syncCabinet: resolved.syncCabinet,
    revision: resolved.revision,
    issuedAt,
    items: resolved.items.map(wireItem),
    conflicts: [...resolved.conflicts],
  };
  enforcementPolicyFiles.document.parse(document);
  const bytes = Buffer.from(JSON.stringify(document), "utf8");
  if (bytes.length > MAX_ENFORCEMENT_DOCUMENT_BYTES) throw new Error("the enforcement policy is larger than a signed policy may be");
  return bytes;
}

export type OpenedPolicy =
  | { ok: true; bytes: Buffer; document: PolicyDocument }
  | { ok: false; reason: "key" | "signature" | "document"; why: string };

/**
 * Checks a signed policy: the base64 is canonical and small, the signature verifies with a pinned key over those exact bytes, and only
 * then is the document parsed and held to its contract. The order matters: nothing in an unsigned document is read. The server uses it
 * to refuse a wrong signature at upload; the agent's broker runs the same check again and is the one that counts.
 */
export function openSignedEnforcement(keys: ListSigningKeys, documentBase64: string, signature: EnforcementPolicySignature): OpenedPolicy {
  const bytes = Buffer.from(documentBase64, "base64");
  // Canonical base64 only, so the bytes checked are exactly the bytes stored and sent on.
  if (bytes.length === 0 || bytes.length > MAX_ENFORCEMENT_DOCUMENT_BYTES || bytes.toString("base64") !== documentBase64)
    return { ok: false, reason: "document", why: `the policy is not canonical base64 of at most ${MAX_ENFORCEMENT_DOCUMENT_BYTES} bytes` };
  if (!enforcementPolicyFiles.signature.is(signature)) return { ok: false, reason: "signature", why: "the signature is not an ECDSA P-256 policy signature" };
  const signed = keys.verify(bytes, signature);
  if (signed === "key") return { ok: false, reason: "key", why: "the policy is signed with a key the agents do not hold" };
  if (signed === "signature") return { ok: false, reason: "signature", why: "the policy's signature does not verify" };
  let document: PolicyDocument;
  try { document = enforcementPolicyFiles.document.parse(JSON.parse(bytes.toString("utf8")) as unknown); }
  catch (e) { return { ok: false, reason: "document", why: e instanceof ContractError ? "the signed policy does not match its contract" : "the signed policy is not JSON" }; }
  if (document.product !== ENFORCEMENT_PRODUCT) return { ok: false, reason: "document", why: "the signed document is not an enforcement policy" };
  return { ok: true, bytes, document };
}

type AssembleScope = { level: "fleet"; id: null } | { level: "client" | "site" | "cabinet"; id: string };
export type Scope = AssembleScope | { level: "role"; id: string };
type Assembly = { stamped: number; current: number; alreadyStamped: number };

export async function saveStandard<T>(write: () => Promise<unknown>, assemble: () => Promise<T>): Promise<T> {
  await write();
  return assemble();
}

export async function assembleSavedStandards(scope: Scope,
  readPage: (after: string | null) => Promise<{ cabinets: { id: string }[]; next: string | null }>,
  assemble: (target: AssembleScope) => Promise<Assembly>): Promise<Assembly> {
  if (scope.level !== "role") return assemble(scope);
  // The assembly API takes a cabinet, site, client or fleet. Walk the role's cabinets so a role save does not stamp other roles.
  const ids = new Set<string>();
  let after: string | null = null;
  do {
    const page = await readPage(after);
    for (const cabinet of page.cabinets) ids.add(cabinet.id);
    after = page.next;
  } while (after);

  const total = { stamped: 0, current: 0, alreadyStamped: 0 };
  const failed: string[] = [];
  for (const id of ids) {
    try {
      const result = await assemble({ level: "cabinet", id });
      total.stamped += result.stamped;
      total.current += result.current;
      total.alreadyStamped += result.alreadyStamped;
    } catch {
      failed.push(id);
    }
  }
  if (failed.length) throw new Error(`${total.stamped} stamped, ${total.current} already current. Assembly failed for ${failed.length} of ${ids.size} cabinets.`);
  return total;
}

interface Signature {
  cabinetId: string;
  revision: string;
  signature: { keyId: string; algorithm: "ecdsa-p256-sha256"; signature: string };
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const revision = /^[a-f0-9]{64}$/i;

function isSignature(value: unknown): value is Signature {
  const entry = value as Partial<Signature> | null;
  return !!entry && typeof entry.cabinetId === "string" && uuid.test(entry.cabinetId)
    && typeof entry.revision === "string" && revision.test(entry.revision)
    && typeof entry.signature?.keyId === "string" && entry.signature.algorithm === "ecdsa-p256-sha256"
    && typeof entry.signature.signature === "string" && entry.signature.signature.length > 0;
}

export function readSignatures(text: string): Signature[] {
  const problem = "Choose the signatures file written by Sign-EnforcementPolicy.ps1.";
  let file: { signatures?: unknown } | null;
  try { file = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error(problem); }
  if (!Array.isArray(file?.signatures) || file.signatures.length === 0 || !file.signatures.every(isSignature))
    throw new Error(problem);
  return file.signatures.map(({ cabinetId, revision, signature: { keyId, algorithm, signature } }) =>
    ({ cabinetId, revision, signature: { keyId, algorithm, signature } }));
}

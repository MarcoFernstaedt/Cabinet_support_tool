// Signing the enforcement policy, on a real SQL Server (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"; owner's decision,
// 2026-12-05, per-cabinet batch signing). With an Admin list-signing key set up, the server stamps each changed cabinet's exact bytes;
// only a signature over those exact bytes, from a key the agents hold, puts the policy in force; the heartbeat answer then carries the
// signed document; and a later change to a governing standard waits for a fresh signature while the policy in force stays on the wire.
// No signing key ever lives on the server, so this never signs — it resolves, stamps and verifies.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID, sign, type KeyObject } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestDatabase, type TestDatabase } from "./database.js";
import { ListSigningKeys } from "../src/services/approved-list-signing.js";
import { knowsEnforcement, openSignedEnforcement } from "../src/services/enforcement-document.js";
import { assembleEnforcement, discardPendingEnforcement, enforcementPendingCount, enforcementSigningStatus, enforcementToSign, signEnforcement } from "../src/services/enforcement-signing.js";
import { setEnforcementMode } from "../src/services/enforcement.js";
import { recordHeartbeat } from "../src/services/cabinets.js";
import { Refused } from "../src/services/errors.js";
import type { EnforcementPolicySignature } from "../src/contracts.js";

const admin = { userId: randomUUID(), role: "admin" };
const tier2 = { userId: randomUUID(), role: "tier2" };
const id = { client: randomUUID(), site: randomUUID(), cabinet: randomUUID() };

function makeKey(): { privateKey: KeyObject; folder: string; keys: ListSigningKeys; keyId: string } {
  const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  const keyId = createHash("sha256").update(der).digest("hex");
  const folder = mkdtempSync(join(tmpdir(), "enf-trust-"));
  writeFileSync(join(folder, "approved-list-keys.json"), JSON.stringify({ version: 1, keys: [{ keyId, name: "Test policy key", publicKey: der.toString("base64") }] }));
  return { privateKey: pair.privateKey, folder, keys: ListSigningKeys.fromFolder(folder), keyId };
}
const signWith = (key: { privateKey: KeyObject; keyId: string }, documentBase64: string): EnforcementPolicySignature => ({
  keyId: key.keyId, algorithm: "ecdsa-p256-sha256",
  signature: sign("sha256", Buffer.from(documentBase64, "base64"), { key: key.privateKey, dsaEncoding: "der" }).toString("base64"),
});

let db: TestDatabase;
const beat = () => recordHeartbeat(db.app, id.cabinet, { agentVersion: "0.4.0", uptimeSeconds: 100, readOnlyMode: false });
const refused = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: unknown) => e instanceof Refused && e.code === code, `expected ${code}`);
};

test("signing the enforcement policy: stamped, offered, signed, carried, re-stamped on change, and refused when anything is off", async t => {
  db = await createTestDatabase();
  t.after(async () => { await db.drop(); });
  await db.app.query(`INSERT INTO users ([id],[username],[name],[role]) VALUES ($1,'enf.owner','Enf Owner','admin'), ($2,'enf.tier2','Enf Tier2','tier2')`, [admin.userId, tier2.userId]);
  await db.app.query(`INSERT INTO clients ([id],[name]) VALUES ($1,$2)`, [id.client, "Enforcement client"]);
  await db.app.query(`INSERT INTO sites ([id],[client_id],[name]) VALUES ($1,$2,$3)`, [id.site, id.client, "Enforcement site"]);
  await db.app.query(`INSERT INTO cabinets ([id],[site_id],[name],[role],[status]) VALUES ($1,$2,$3,$4,$5)`, [id.cabinet, id.site, "Enforcement cabinet", "satellite", "active"]);
  const key = makeKey();
  const stranger = makeKey();
  const noKeys = mkdtempSync(join(tmpdir(), "no-enf-keys-"));
  writeFileSync(join(noKeys, "approved-list-keys.json"), JSON.stringify({ version: 1, keys: [] }));
  const none = ListSigningKeys.fromFolder(noKeys);

  // Nothing in force before the first policy is signed.
  assert.equal((await beat()).enforcementSigned, null);
  const before = await enforcementSigningStatus(db.app, id.cabinet);
  assert.equal(before.signedRevision, null);
  assert.equal(before.pendingRevision, null);
  assert.match(before.currentRevision, /^[0-9a-f]{64}$/);

  // Assemble the fleet (one cabinet): its policy is stamped for signing. Running it again stamps nothing new.
  assert.deepEqual(await assembleEnforcement(db.app, admin, { level: "fleet" }), { cabinets: 1, stamped: 1, current: 0, alreadyStamped: 0 });
  assert.deepEqual(await assembleEnforcement(db.app, admin, { level: "fleet" }), { cabinets: 1, stamped: 0, current: 0, alreadyStamped: 1 });
  assert.equal(await enforcementPendingCount(db.app), 1);

  // The document offered is this cabinet's policy at the current revision, and the offered bytes verify as an enforcement policy.
  const toSign = (await enforcementToSign(db.app))[0]!;
  assert.equal(toSign.cabinetId.toLowerCase(), id.cabinet);
  assert.equal(toSign.revision, before.currentRevision);
  const doc = JSON.parse(Buffer.from(toSign.document, "base64").toString("utf8"));
  assert.deepEqual({ product: doc.product, cabinetId: doc.cabinetId.toLowerCase(), role: doc.role, revision: doc.revision },
    { product: "mashura-enforcement-policy", cabinetId: id.cabinet, role: "satellite", revision: before.currentRevision });
  assert.equal(doc.items.length, 4, "the four enforceable standards are carried");
  assert.equal(openSignedEnforcement(key.keys, toSign.document, signWith(key, toSign.document)).ok, true);

  // Refused, audited, and nothing changes: another key, a signature over other bytes, the wrong revision, a Tier 2 account.
  await refused(signEnforcement(db.app, admin, id.cabinet, toSign.revision, signWith(stranger, toSign.document), key.keys), "signature_invalid");
  await refused(signEnforcement(db.app, admin, id.cabinet, toSign.revision, signWith(key, Buffer.from("other").toString("base64")), key.keys), "signature_invalid");
  await refused(signEnforcement(db.app, admin, id.cabinet, "0".repeat(64), signWith(key, toSign.document), key.keys), "conflict");
  await refused(signEnforcement(db.app, tier2, id.cabinet, toSign.revision, signWith(key, toSign.document), key.keys), "forbidden");
  assert.equal((await beat()).enforcementSigned, null);
  const audited = (await db.app.query<{ n: number }>(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'enforcement.sign' AND outcome = 'refused'`)).rows[0]!.n;
  assert.equal(Number(audited), 2, "each bad signature is audited");

  // Without a key set up, signing is off; and no key in the store never signs.
  await refused(signEnforcement(db.app, admin, id.cabinet, toSign.revision, signWith(key, toSign.document), none), "signing_off");

  // The right signature puts the policy in force, and the heartbeat answer carries the signed document.
  const signature = signWith(key, toSign.document);
  assert.deepEqual(await signEnforcement(db.app, admin, id.cabinet, toSign.revision, signature, key.keys), { revision: toSign.revision });
  const after = await enforcementSigningStatus(db.app, id.cabinet);
  assert.equal(after.signedRevision, toSign.revision);
  assert.equal(after.pendingRevision, null);
  const answer = await beat();
  assert.equal(answer.enforcementSigned?.document, toSign.document);
  assert.deepEqual(answer.enforcementSigned?.signature, signature);
  assert.equal(openSignedEnforcement(key.keys, answer.enforcementSigned!.document, answer.enforcementSigned!.signature).ok, true);
  assert.equal((await enforcementToSign(db.app)).length, 0, "nothing left to sign");
  await refused(signEnforcement(db.app, admin, id.cabinet, toSign.revision, signature, key.keys), "conflict");

  // Changing a governing standard (firewall mode to observe) re-stamps: the old signed policy stays in force and on the wire until re-signed.
  await setEnforcementMode(db.app, admin.userId, "firewall.policy", "observe", "fleet", null);
  const changed = await enforcementSigningStatus(db.app, id.cabinet);
  assert.notEqual(changed.currentRevision, after.signedRevision, "the resolved revision moved");
  assert.deepEqual(await assembleEnforcement(db.app, admin, { level: "cabinet", id: id.cabinet }), { cabinets: 1, stamped: 1, current: 0, alreadyStamped: 0 });
  assert.equal((await enforcementSigningStatus(db.app, id.cabinet)).pendingRevision, changed.currentRevision);
  assert.equal((await beat()).enforcementSigned?.document, toSign.document, "the policy in force stays until the new one is signed");

  // Discarding the stamped change leaves the policy in force as it is; discarding again is not found.
  await discardPendingEnforcement(db.app, admin, id.cabinet);
  assert.equal((await enforcementSigningStatus(db.app, id.cabinet)).pendingRevision, null);
  assert.equal((await enforcementSigningStatus(db.app, id.cabinet)).signedRevision, after.signedRevision);
  await refused(discardPendingEnforcement(db.app, admin, id.cabinet), "not_found");

  // Re-stamp and sign the new revision: it replaces the one in force, and the wire carries the new bytes.
  await assembleEnforcement(db.app, admin, { level: "site", id: id.site });
  const next = (await enforcementToSign(db.app))[0]!;
  assert.equal(next.revision, changed.currentRevision);
  await signEnforcement(db.app, admin, id.cabinet, next.revision, signWith(key, next.document), key.keys);
  assert.equal((await beat()).enforcementSigned?.document, next.document);
  assert.equal((await enforcementSigningStatus(db.app, id.cabinet)).signedRevision, next.revision);

  // Assemble a cabinet that is already current now stamps nothing.
  assert.deepEqual(await assembleEnforcement(db.app, admin, { level: "cabinet", id: id.cabinet }), { cabinets: 1, stamped: 0, current: 1, alreadyStamped: 0 });

  // A signature for a different cabinet never verifies against this cabinet's stamp.
  await setEnforcementMode(db.app, admin.userId, "usb.suspendOff", "observe", "fleet", null);
  await assembleEnforcement(db.app, admin, { level: "cabinet", id: id.cabinet });
  const other = (await enforcementToSign(db.app))[0]!;
  const forged = { ...JSON.parse(Buffer.from(other.document, "base64").toString("utf8")), cabinetId: randomUUID() };
  const forgedB64 = Buffer.from(JSON.stringify(forged), "utf8").toString("base64");
  // A signature over bytes naming another cabinet cannot be uploaded here: the stored bytes are this cabinet's, so it fails to verify.
  await refused(signEnforcement(db.app, admin, id.cabinet, other.revision, signWith(key, forgedB64), key.keys), "signature_invalid");

  // A role change makes the signed policy stale: the document carries the role it was signed for, so the server stops serving it until
  // it is re-signed at the new role (the console sees it because the role is in the revision, so the current revision has moved too).
  assert.equal((await beat()).enforcementSigned?.document, next.document, "the satellite policy is served before the role changes");
  await db.app.query("UPDATE cabinets SET role = 'standalone' WHERE id = $1", [id.cabinet]);
  assert.equal((await beat()).enforcementSigned, null, "a signed policy for the old role is not served after a role change");
  // Re-assemble and re-sign at the new role: the freshly signed standalone policy is served again.
  await assembleEnforcement(db.app, admin, { level: "cabinet", id: id.cabinet });
  const reRole = (await enforcementToSign(db.app))[0]!;
  assert.equal(JSON.parse(Buffer.from(reRole.document, "base64").toString("utf8")).role, "standalone", "the re-stamped policy carries the new role");
  await signEnforcement(db.app, admin, id.cabinet, reRole.revision, signWith(key, reRole.document), key.keys);
  assert.equal((await beat()).enforcementSigned?.document, reRole.document, "the re-signed policy at the new role is served again");

  // An unknown cabinet has no signing state.
  await refused(enforcementSigningStatus(db.app, randomUUID()), "not_found");
  await refused(assembleEnforcement(db.app, admin, { level: "cabinet", id: randomUUID() }), "not_found");
});

test("only agents that know the enforcement field are sent it", () => {
  assert.equal(knowsEnforcement("0.3.0"), false);
  assert.equal(knowsEnforcement("0.3.9"), false);
  assert.equal(knowsEnforcement("0.4.0-dev.1"), true);
  assert.equal(knowsEnforcement("0.4.0"), true);
  assert.equal(knowsEnforcement("1.0.0"), true);
  assert.equal(knowsEnforcement("not a version"), false);
});

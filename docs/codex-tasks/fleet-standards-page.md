# Fleet standards: one page that sets the standards and drives the signed path

Owner-approved scope (2026-12-08). The owner's words: *"For services they all have nearly the same, so it must be simple to
set a baseline for the entire fleet in one page — from firewalls to services enabled on sync and satellites and which should be
disabled. I don't want users to need to click 'Apply policy' — it should be applied automatically by the agent when it changes."*
Asked how far the signing should go, he chose: **assemble automatically on save, keep the Admin signature as one batch click.**
So: no server-side signing key, no auto-signing, no new trust model.

## The gap this closes

The agent-side automatic enforcement already exists and is decided (`docs/spec/09-open-decisions.md` "Enforcement engine
(§5.4)"; `docs/platform/decision-log.md` D184/D185; owner's decision 2026-12-05, PR 5 review 2026-12-06). What is missing is the
**console**: nothing calls `POST /api/admin/enforcement/assemble` or `GET /api/admin/enforcement/to-sign`, so the only path an
operator can actually reach from the UI is the older per-cabinet `firewall.applyPolicy` command behind the Writes page — the
"Apply policy" click the owner wants gone. Build the console half; change nothing on the agent and nothing in the trust model.

## Read first — do not rebuild any of this

- `server/src/services/enforcement.ts` — `enforcementPolicy(db, cabinetId)`: every enforceable standard's desired value, the
  level it comes from, its `hold`/`observe` mode, the conflict and sync-cabinet safeguards, and the content-hash revision.
- `server/src/services/enforcement-signing.ts` — `assembleEnforcement` (stamps each affected cabinet's exact bytes, per-cabinet
  transaction, idempotent), `enforcementToSign` (batch: base64 `document`, `fileName`, `stampedAt`), `signEnforcement` (verifies
  over the exact bytes and promotes), `discardPendingEnforcement`, `enforcementSigningStatus`
  (`signedRevision`/`pendingRevision`/`ackedRevision`/`currentRevision`), `enforcementPendingCount`.
- `server/src/services/enforcement-document.ts` — `policyDocumentBytes`, `openSignedEnforcement`.
- `server/src/services/enforcement-corrections.ts` — `cabinetCorrections`: what the cabinet put back, and what failed.
- Routes already wired: `server/src/console-api/service-routes.ts:246-282` —
  `POST /api/admin/enforcement/assemble {level,id}`, `GET /api/admin/enforcement/to-sign`,
  `GET /api/cabinets/:id/enforcement`, `POST /api/cabinets/:id/enforcement/signature {cabinetId,revision,signature}`,
  `POST /api/cabinets/:id/enforcement/discard`.
- `agent/install/Sign-EnforcementPolicy.ps1` — the offline batch signer. It reads a file holding
  `{ "policies": [ {cabinetId, revision, document, fileName, stampedAt}, … ] }` and writes the signatures file. Its header
  records the owner's option A: one ceremony signs the whole batch.
- Console today: `console/src/pages/cabinet/Enforcement.tsx` reads one cabinet's enforcement and sets a category's mode. The
  **approved-list ceremony in `console/src/pages/admin/ApprovedApps.tsx`** (download the `to-sign` document, sign offline, upload
  the signature file, per-cabinet server errors surfaced) is the pattern to mirror.
- The standards' write routes (reuse them; add none):
  firewall `server/src/console-api/firewall-routes.ts:26,40,49`; kept-disabled services
  `server/src/console-api/service-routes.ts:96-141` (cabinet, client, site, fleet, and role at
  `/api/admin/disabled-services/role/:role`); watched services `service-routes.ts:80-89` (fleet) and the cabinet-level pair.
- Rules that must survive: no signing key on the server; a policy reaches a cabinet only with an Admin signature that verifies
  against a key compiled into the agent; kept-running (`services.watched`) has **no** hold/observe mode; a service that is both
  kept-running and kept-disabled is enforced neither way; kept-disabled is never enforced on a sync cabinet; a role change keeps
  the old signed policy until an Admin re-signs (`09-open-decisions.md:566-580`); network stays observe-only. Read-only cabinets
  are never put back.

## Build

### 1. `server/src/services/enforcement-standards.ts` + one read route

`GET /api/admin/enforcement/standards?level=fleet|role|client|site|cabinet&id=<uuid|role>` (tier1, read only) returning:

- `standards`: for each enforceable standard the scope can set, its effective desired value **and the level that value comes
  from** (`fleet`, `role:<role>`, `client`, `site`, `cabinet`), reusing the existing resolvers —
  `server/src/services/firewall-policy.ts`, `disabled-services.ts`, `watched-services.ts` — so the page never re-implements
  precedence. Include the standard's mode where it has one, and the conflict/sync/read-only facts that make a value inert.
- `cabinets`: the active cabinets the scope covers with `{id, hostname, role, status}`, their `enforcementSigningStatus`, and
  their correction count. Cap the list (500) and return the true totals separately.
- `summary`: `{cabinets, current, pending, lagging, readOnly}`, where `lagging` means `ackedRevision` is neither null nor equal to
  `signedRevision`.
- Add no table, no migration, no write path, and no change to `assemble`/`to-sign`/`signature`.

### 2. `console/src/pages/admin/FleetStandards.tsx` + route registration

Register it exactly like the neighbours (`console/src/App.tsx:25,37-39,123,139` and the admin nav list).

- **Scope picker**: Fleet / Role (sync, satellite, standalone) / Client / Site / Cabinet, with the effective value and its source
  level shown for each standard.
- **Editors** writing through the existing PUT routes, with the same step-up/confirmation pattern the existing pages use.
- **Automatic assembly**: after a successful standard write the page itself calls `POST /api/admin/enforcement/assemble` for the
  affected scope and reports "N stamped, M already current". This is the whole point: the operator never looks for an Apply
  button, and never has to remember to assemble.
- **State panel**: affected cabinets grouped into current / waiting for your signature / lagging / read-only, each row linking to
  the cabinet, showing the four revisions and the corrections; the fences above shown as plain information, not errors.
- **One signing ceremony**: "Download the batch to sign" writes `GET /api/admin/enforcement/to-sign` as a `.json` file with the
  `{policies:[…]}` shape `Sign-EnforcementPolicy.ps1` reads; "Upload the signatures file" posts each signature in it to
  `POST /api/cabinets/:id/enforcement/signature` and shows each result, using the server's own words for refusals
  (`signature_invalid` → sign the file you downloaded; `conflict` → no longer waiting for a signature), as `ApprovedApps.tsx:180-200`
  does. The page never signs anything itself.
- The page must not offer a hold/observe control for kept-running services, must not be reachable by a non-Admin write, and must
  not assemble on load (only after a write).

### 3. Tests — write them first, watch them fail, then implement

- `server/test/enforcement-standards.test.ts`: DB-backed. A saved fleet standard moves the scope's reported effective value and
  its source level; a site override wins for that site only; a three-cabinet scope reports current/pending as one is stamped;
  the totals are honest when the per-cabinet list is capped.
- Extend `server/test/console-enforcement-e2e.test.ts`: after a standard write and the page's automatic assemble, `to-sign` lists
  the affected cabinets; signing with the test key flips `pendingRevision` → `signedRevision`; the heartbeat then carries the new
  revision; a role-scoped (`satellite`) kept-disabled list does not reach a `sync` cabinet.
- Console: extend the console suites where a page's data flow is covered; `npm run typecheck` must pass.

### 4. Docs

- A new `docs/platform/decision-log.md` entry (next free number) recording: standards are assembled automatically on save, the
  Admin signature stays a single offline batch ceremony, no server-side key, and the console page is the one place to set them.
- List the page in `docs/spec/06-console-spec.md` where the admin pages are listed. Do not rewrite §5.4.

## Do not touch

`agent/**` (no agent change, no heartbeat contract change), the signing or verification code, the step-up requirements, the mode
semantics, the network observe-only rule, the Baselines pages, and the existing per-cabinet `firewall.applyPolicy` command.

## Acceptance

Run these and paste the real output in your final message:

- `cd server && npm run build && node --test dist/test/enforcement-standards.test.js dist/test/enforcement-routes.test.js dist/test/enforcement-signing-sql.test.js`
- the wider server suite as far as the local SQL Server lets you (see `server/README.md:198`; the DB is at `localhost:1433`) —
  say plainly which files you could not run and why.
- `cd console && npm run typecheck && npm test`

Leave the changes in the working tree; do not commit, push or open a pull request. Never write a secret into the repository or
your report. Match the surrounding comment voice (comments say *why*, in the repo's own words).

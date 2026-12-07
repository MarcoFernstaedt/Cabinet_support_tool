# Mashura Cabinet Fleet Management Platform: plan to completion

Approved by the owner on 2026-11-30 (decision-log D167), after an adversarial review (two independent passes, each
checking the other's findings against the repository; the refuted claims are recorded at the end) and the owner's
decisions, which are folded in below and listed under "Decided by the owner".

Status: #355, #356 and #359 are merged (#359 as `773bf59a`). Item 0, capability reporting, is built (D167, migration `0046`),
and so are section 1 for rollouts (D168 to D171) and the first part of section 3 (D172): several canaries (D166, rebuilt from draft #360,
which is closed unmerged, with no migration), canaries that must succeed, sync cabinets first and one change per sync group.
About 70 PRs remain in all, one feature each.

## 0. Capability reporting and the preflight (built, D167)

- Every heartbeat carries the digest of the agent's capability report: the catalog operations it has a handler for,
  the package types it installs, its Windows product, build and revision, and its architecture. The server asks for
  the full report when it holds none matching that digest and agent version, recomputes the digest, and keeps the
  report only when it matches.
- An agent that sends no digest is held to the operations every agent had before reports began, so nothing changes
  for the fleet as it is.
- A command the cabinet's report does not cover is refused (`operation_unsupported`) before it is queued, on every
  path: a single command, a bulk command, a fleet job (skipped as not applicable), the firewall bulk preview and apply, and a
  package rollout (left out and counted; a first cabinet that cannot install it is refused).
- The cabinet page shows the Windows version and what the agent can run.

## Starting point

**On main:**
- the agent, with its fixed operations, and enrollment;
- diagnostics, alerts and fleet patterns;
- crash incidents, and the attributes the affected cabinets share;
- baselines (fleet, role, model, client, site, cabinet), with drift;
- process expectations and watched services;
- firewall policy and fleet jobs;
- cabinet replacement with automatic re-apply;
- runbooks;
- the software library: driver and MSI, upload checked, a second Admin approves, the cabinet checks hash,
  signature and publisher;
- approvals by authenticator code, and the audit chain;
- rollouts with a target (cabinet, cabinets, site, client, fleet), a canary and chosen batches, for agent releases
  and library packages;
- the write pause, enforced where a command is **delivered** as well as where it is issued, and `cabinets.read_only`
  never NULL;
- a local service-recovery timer in the broker (a service the platform keeps running is put back without the server).

**Speed, stated as configuration rather than a promise:** the agent holds one long-poll request open, default 25 s
and configurable 15–110 s, with a heartbeat default of 300 s (60–900 s); a console action normally reaches a cabinet
within about a second, and both a poll and a heartbeat count as contact. The measured 8,000-cabinet p95 delivery
reaches 51 s on 4G links. Read `docs/platform/performance.md` before promising a latency. Cabinets accept no
incoming connections, and this stays.

**What exists and is easy to mistake for missing:** the console already has a per-subscriber SSE stream at
`/api/stream` (`server/src/console-api/stream.ts`) with the session re-checked every 25 s; the agent already reads
TPM presence and version, already recovers kept services locally, and already allows programs by full path through
a fixed allowlist that includes `w32tm.exe` and `wusa.exe`; the server already gates some features on agent version
(the heartbeat gates the scanner and the signed list). Anything new below should extend these, not restate them.

## How every PR is built

**PR shape:**
- One feature per PR, with its fixes folded in while it is open.
- At most two open at once.
- Contracts, migrations, server, console and tests move together.

**Checks:**
- Every input is checked against its JSON Schema first.
- Every permission is checked on the server and on the agent. The console hiding a button is never the protection.
- **Every new path is reviewed against spec 02 and the threat model before it merges**, not before field rollout.
  The findings are fixed in the same PR, or the path is gated off.

**What each PR carries:**
- a decision-log entry;
- a test that fails without the change;
- hostile-input tests;
- the local full run;
- for anything the console shows, click-through browser tests with screenshot comparison, **against synthetic data
  only**. No capture, trace, video, download or failure attachment may contain a real cabinet's data, and CI's
  artifact paths are allowlisted. A test fails if a SQL result area is captured.

**React:**
- An effect is used only to stay in step with something outside React: a network connection, a timer, the DOM.
- Derived data is calculated while rendering, and actions happen in click handlers.
- One small shared data loader, with no new dependency.
- A test fails if an effect is used for anything else.

## Fixed rules that stay

- no shell, eval or generic run-a-command path;
- programs started by full path with argument arrays;
- the network process never runs as administrator, and the broker opens no network connection;
- no secrets in the repository or logs;
- the Security log is never read;
- no regular expressions in symptom rules.

**Changed by the owner:** the cabinet application's database may be queried, **only** as described in section 6,
and only while every document that says otherwise has been corrected in the same PR (section 6.5).

## Data protection — wherever a query result appears

This section governs every path a query result or a query parameter takes. It exists because section 6 is the first
thing the platform does that can hold patient or medication data.

- **Classification.** Query text, parameters and results are classified as clinical data, recorded in
  `docs/platform/data-classification.md`, with the retention of each stated there.
- **Results are not stored.** Not in the database, not in `commands.result` (`server/src/services/commands.ts:259`,
  pruned at 90 days by `clearOldCommandResults`), not in the agent's on-disk result outbox
  (`agent/src/Cabinet.Agent.Core/Server/ResultOutbox.cs:79`, which persists every result body before posting), not
  in structured logs, not in a browser cache or a shared loader. A test proves a result is absent from both durable
  stores after a run, and after a disconnect and retry.
- **Parameters are not copied into the audit as values.** The audit records the query's immutable revision, the
  parameter *names and types*, the cabinet, the row count, the outcome and a keyed commitment over the request.
  Where a parameter value is itself an identifier, it is never written to the audit, the command history or a log.
- **The audit is already append-only** (`commands` refuses updates and deletes); anything clinical must not enter it.
- **In the browser.** Results are returned `Cache-Control: no-store`, are never written to `localStorage` or any
  other browser persistence (an alarm acknowledgement ID in `localStorage` is the existing pattern and is not
  followed here — only opaque IDs may cross tabs), and are cleared on navigation, expiry, logout or a withdrawn
  grant. A two-account browser test covers back navigation and a second tab.
- **Failures are redacted.** A SQL failure becomes a fixed code plus a correlation ID before it leaves the agent.
  Provider error text, a rejected request body and a database name never travel. A test seeds sentinel values into
  provider errors and asserts they are absent from the result, the log and the browser.
- **Nothing is stored for a case.** Cases live in Salesforce. The platform keeps no case records and no case
  storage; "Copy case notes" copies a plain-text summary for pasting into Salesforce and stores nothing.
- **No production data in tests.** Fixtures are synthetic, screenshots are of synthetic data, and a clinical
  session can never reach a CI artifact.

## 1. Permissions and approvals (the base for everything after)

### 1.1 Grantable abilities (built, D168)

An Admin grants each one to a person of any role (Tier 1 included) and can withdraw it. Each grant and withdrawal is
audited.

The abilities:
- run rollouts;
- configure cabinets;
- change a cabinet's role or hand over sync;
- send library packages;
- run actions, by risk level (read, change, high);
- run SQL reads;
- run SQL changes;
- run without approval, per risk level.

**Scope, not just level.** A grant names the clients it applies to. A SQL read grant additionally names the approved
queries it covers. A request that resolves to a cabinet outside the grant's clients is refused, whatever
the role, and the refusal is tested with two clients.

**Revocation reaches work in flight.** The existing rule is that a fleet job rechecks permissions when it issues a
batch and lets already-issued commands finish. This plan adds: the requester's grant and scope are rechecked before
**every undispatched step**, queued writes that are no longer permitted are withdrawn rather than delivered, and the
console shows which commands were already delivered. A test withdraws a grant between approval, queueing, delivery
and the second step of an action.

### 1.2 Approval requests (built for rollouts, D169)

When a person without "run without approval" starts anything above read level, the server creates an approval
request. The request holds:
- who asked, and the action or query with its exact parameters;
- the target (cabinet, site, client or fleet), how many cabinets that is, and which of them are sync cabinets;
- the risk level, what it will change, and the person's reason.

**The two flows are named apart.** This one is an **approval request** — a Tier 2 decision on a request, with a
reason and an expiry. The second-Admin authenticator-code flow in section 2.1 and for library packages is a
**signature**. They have different actors, lifetimes and refusal paths, and the console labels them differently
wherever both can appear.

**One decision table, on the server.** Ability, bypass grant, risk level and scope resolve to exactly one outcome
(allow, require an approval, refuse) in one table, checked before dispatch. Section 6.3's rules and section 1.1's
bypass grants are readings of that table, not separate rules.

How Tier 2 sees it:
- Every signed-in Tier 2 and Admin gets a pop-up that stays until the request is decided.
- It survives page changes, works across tabs and has a sound.
- It reaches them live over the existing `/api/stream` connection (SSE, no new dependency), delivered to admins and
  Tier 2 only. **The stream carries an opaque request ID and its risk, never the parameters or the target's
  contents**; the queue and detail pages fetch the body, authorized by the same scope rule as section 1.1. A test
  proves a Tier 1 subscriber receives no approval event, and an out-of-scope Tier 2 receives no detail.
- The sound rings once per user per request, across tabs and reconnects.

How it is decided:
- Tier 2 approves or denies, with a reason required either way, and **with a fresh step-up of their own** even when
  a bypass grant exists. The existing routes require transaction-bound step-up for protected operations
  (`server/src/console-api/upgrade-routes.ts`); approval preserves that and never substitutes for it.
- The requester sees the decision and the reason at once.
- On approval the request runs **once**: the decision atomically consumes the request into a uniquely keyed job, so
  two tabs deciding together, or a scheduler crashing after dispatch, cannot run it twice. Tested both ways.
- An approvals queue page also lists open and recent requests.

Rules:
- nobody approves their own request;
- the approval is tied to a hash of the exact request — **the canonical parameter map, the query or action
  revision, the resolved cabinet IDs, each resolved cabinet's role, the batch policy and the expiry**. A site can
  gain a cabinet between request and approval; that changes the set and refuses the approval, and the same check
  runs again at dispatch;
- with no Tier 2 decision in 5 minutes, the request goes to Admins. Who may decide in each phase is explicit, and
  the server refuses a premature decision rather than trusting the console;
- it lapses after 30 minutes;
- an approval runs once;
- fleet-wide or client-wide requests always need approval and always start with a canary batch of at least two;
- every step is audited, with parameter values that are identifiers excluded (see the data-protection section).

Tests:
- an approval is refused for a changed parameter, a changed resolved cabinet set, the requester, a premature
  decision by the wrong role, or after it lapses;
- a denial carries its reason to the requester;
- escalation reaches an Admin, and the escalation test cannot pass by an Admin deciding early;
- a withdrawn ability blocks a later step of a running action.

## 2. Actions (support tasks built from the agent's operations; no scripts)

Built so far: 2.1, building and signing actions (D173); 2.2, running an action on one cabinet (D174). Still to build in 2.2:
running an action on a site, client or the fleet through the batch engine (section 3).

### 2.1 The Admin › Actions area

**Building one:**
- An Admin builds a named action from the agent's fixed operations: services (start, stop, restart, start type),
  network, DNS, firewall, time, power, packages, restart, reads and checks.
- The steps run in order, each answered and checked before the next.

**Parameters** are typed, with no free-text commands:
- a dropdown;
- a number with a range;
- a service picked from the cabinet's own list;
- an adapter picked from the cabinet;
- a package from the library.

**Risk is derived, not declared.** Each step's operation and its bound arguments give it a minimum risk level and a
confirmation requirement; the action's risk is the highest of its steps. An author cannot label a write as a read —
a test builds an action labelled read whose steps write, and the server refuses to run it without approval. A
destructive step (a restart, a disable, a package that can restart a service) also declares whether it may run
fleet-wide.

**Approval:** a second Admin signs new actions and changes to existing ones, with an authenticator code.

**Something the agent cannot do yet** becomes a new agent operation in a signed agent update. Nothing unvetted ever
runs.

### 2.2 Running an action

- Run from the cabinet, site or client view.
- **On one cabinet:** the person picks it, fills in the parameters, and it runs at once or goes for approval (1.2).
- **On a site, client or the fleet:** it runs on the batch engine (3).
- **Before anything is dispatched, every target is checked for the operations the action needs** (section 3). An
  action whose later step a target cannot perform is refused at start, not after its first write.
- The result shows step by step.
- Every write follows the existing rules: the write pause, read-only cabinets, paused clients and the hourly write
  limit.

Tests:
- a parameter outside its type is refused on the server and again on the agent;
- a retired action cannot run;
- a high-risk action without approval is refused;
- a write-bearing action labelled read is refused without approval;
- an action with a step the target's agent cannot perform is refused before the first write.

## 3. One batch engine for actions, packages and agent upgrades

Built so far (D172): several canaries that must all succeed, an offline canary waited for, sync cabinets first for agent upgrades and
packages, one change per sync group between rollouts, and the scoped rollout list in SQL. Applicability by Windows version is built for
packages (D177): a package declares the Windows versions it is for, and a cabinet on another Windows is left out as not applicable, never
failed. Still to build here: the maintenance window and the "kept services running" check (section 5).

**Target and batches:**
- The target is a cabinet, chosen cabinets, a site, a client or the fleet. **Only agent upgrades, library packages,
  Windows updates and read-only actions may target the fleet** (decision 1). Change actions, SQL of either kind,
  handovers, role changes and exceptions stop at a client. Every new entry point requires an explicit target.
- **Applicability:** a package states the Windows versions (10, 11) it supports, and a release states its architecture
  (32-bit, 64-bit); the Windows-version declaration is on packages only, since an agent release runs on both Windows 10
  and 11 of its architecture (D177, owner's choice 2026-12-03). A target that cannot run it, by those or by its capability
  report (item 0), is listed as not applicable and never counted as a failure, so it never pauses a job. A cabinet that has
  not reported its Windows, or reports `windowsServer` or `other`, is still offered a package (default, open in
  09-open-decisions.md).
- Batch 1 is the canary the person names — **one or several** (D166). A canary must be in the target.
- Later batches are a cabinet count or a share.
- A batch needs its success rate before the next starts, and failures above the limit pause the job. The success
  and failure rules name exactly which terminal states count (a refusal, an unsupported operation, a skipped target
  and an unanswered command are not successes), and equality behaves as specified.
- **A skipped canary does not release the job.** Today the engine advances a batch when its cabinets are all skipped
  offline (`server/test/package-rollouts.test.ts:167` proves it). For a job whose canary is mandatory, later batches
  wait until an eligible canary actually succeeds. The offline skip stays only for cabinets that are not the canary.

**Order within each site:**
- The sync cabinet goes first; satellites start only after their sync cabinet has finished and is back, with its
  kept services running.
- **A site may have several sync cabinets**, each with its own satellites (`server/migrations/0011_sync_cabinets.sql`).
  Ordering and handover are keyed by the sync cabinet ID and move only its linked satellites.
- **The order change is scoped.** This applies to restarts and updates. The existing fleet-job operations keep the
  verified sync-last rule and their test (`server/src/services/fleet-jobs.ts:115`, `server/test/fleet-jobs-sync-last.test.ts`)
  until the owner decides which job kinds migrate. `system.restart` is already outside the fleet-job operation set.
- **A canary may not be blocked by its own sync dependency.** A satellite canary whose sync cabinet sits in a later
  batch, or outside the target, cannot satisfy both gates: the plan is refused at creation, with a message naming
  the cabinet.
- It respects the site's maintenance window for anything that can restart a cabinet — **bound to the command and
  checked again on the agent at the disruptive step**, because delivery is leased and a command issued at 16:55 can
  arrive after closing. A test delays delivery past the window.
- Pause, resume and stop. The change watch (8) can pause it on its own.
- **One of each kind may be active at once, but disruptive work is serialized per affected sync group.** Two jobs of
  different kinds can otherwise change the same sync cabinet or race its readiness. A test runs an overlapping
  package rollout and an ordered restart.

Tests:
- satellites wait behind a sync cabinet that has not come back;
- a one-cabinet job completes alone;
- a paused job sends nothing;
- the success and failure thresholds are asserted directly, including that no later batch dispatches after an
  automatic pause;
- an overlapping job of another kind cannot disturb a sync group.

## 4. Cabinet, site and client views (compact, technical, desktop only)

**The command bar** on each view:
- run action;
- send library package;
- sync time;
- point satellites to the sync cabinet;
- ordered restart (sync first);
- Windows updates;
- configure;
- SQL (on a sync cabinet or site).

**Layout:**
- dense tables with sortable columns;
- state shown as text and colour;
- no card-scrolling layouts;
- minimum width 1280 px, no mobile layout.

**Site view:**
- each sync cabinet and its satellites as a tree (a site can have more than one sync cabinet);
- each satellite's link state and sync address;
- a time drift column;
- the kept-service state;
- pending updates.

**Client view:** its sites, exceptions in force, rollouts, approvals and updates.

Every command honours the abilities (1.1) and approvals (1.2).

## 5. Configure (the Configure tab on the cabinet and site views, laid out like Diagnostics)

### 5.1 Layout

- Setting groups on the left: role, services, power, network, IPv6, time, firewall, updates.
- **Each row shows:**
  - the expected value and the current value;
  - where the expectation comes from — **fleet, role, model, client, site, exception or cabinet** (model is already
    an origin level in `server/src/services/setting-origins.ts` and must not be dropped from the resolver's
    contract, or the console will name the wrong source and Revert will remove the wrong level);
  - its state (matches, differs, unknown);
  - Apply and Revert.
- Applying writes through fixed operations and reads the value back to check it.

### 5.2 Role settings

- The sync and satellite baselines define each role's settings.
- Changing a cabinet's role applies the new role's settings.
- More sync and satellite differences are added later, as baseline items, without code.

### 5.3 Services

- Picked from the cabinet's own services list, so no names need typing.
- Each can be kept running or kept disabled, per role, client, site or cabinet.
- Start, stop and restart sit on the same row.
- Example: the SQL Server services are kept running on sync cabinets and kept disabled on satellites.

### 5.4 Kept settings

- The agent itself puts a kept service back within seconds, even offline from the server (the broker already has
  its own recovery timer). The server records each correction. Only a put-back that fails (Windows refuses it, or
  it still reads back wrong) raises an alert, naming the standard and the cabinet; it closes when the standard holds
  again (owner's decision, 2026-12-07).
- **What is new is that enforcement becomes role-dependent, and a role can change.** The agent holds a
  signed policy record with the role and the revision it came from, and acknowledges the revision it has
  applied. The record is not enforced for *changes* after a stated age; put-backs continue, because a stopped
  service is a clinical problem. During a handover both agents acknowledge a durable hold before role-sensitive
  changes start, and a server transaction alone never stands in for an offline agent's acknowledgement.

> **Status and two decisions (2026-12-05; decision-log D184, `docs/spec/09-open-decisions.md` "Enforcement engine (§5.4)").**
> The owner confirmed **genuine automatic agent-side put-back** for the enforceable standards (kept-running/kept-disabled services,
> firewall policy, USB selective-suspend-off), reversing the earlier "the platform never applies it on its own" default. Each
> standard carries a per-scope **mode**, `hold` (put back) or `observe` (alert only), defaulting to hold. **Network stays
> observe-only — no network standard is ever enforced.** The policy is **Admin-signed, not server-signed** (reusing the approved-list
> pattern, so no signing key ever lives on the server; a server-held key would let a server compromise mint privileged auto-actions on
> clinical cabinets). Built in two PRs: **PR 4 (done)** is the server-side desired-state foundation — the resolver, the per-scope
> mode surface, the content-hash revision, the Standards read view, tests and docs, with no agent change; **PR 5 (done)** adds the
> agent half the owner tests on a real Windows machine — the server assembling and batch-signing each cabinet's Admin-signed policy
> and delivering it in the heartbeat (version-gated to agents from 0.4.0), the broker verifying it against the compiled-in
> list-signing keys and putting back the kept-disabled services, the firewall policy and USB selective-suspend-off (keeping services
> running stays the existing service watcher's job), enforcing from the last signed document even while the server is unreachable,
> acknowledging the held revision in the heartbeat, and the server recording each correction and raising an alert only when a
> put-back fails. **The handover hold is deferred to a follow-up (PR 5b):** the old/new-agent durable-hold mechanics are still underspecified,
> so PR 5 ships the testable core without it.

Safeguards:
- never disable a service on a cabinet the server or the agent records as a sync cabinet;
- never act during a handover;
- stopping a kept service on a sync cabinet needs a reason and an authenticator code, and approval for Tier 1;
- the agent's refused list (its own services and remote-access services) stays, and shows greyed out.

### 5.5 Fleet defaults, with client and site exceptions

- **USB power:** selective suspend off, and "allow the computer to turn off this device" off per device.
- **IPv6:** off by default. Microsoft advises against turning it off completely, so this is recorded, needs a
  restart, and runs sync first.
- **Firewall policy** by role.
- **Exceptions** for a client or site:
  - require a reason and can have an end date;
  - are audited;
  - are shown on every view they affect.

### 5.6 Tests

- A satellite with SQL enabled is put back by the agent.
- A sync cabinet is never disabled.
- An exception overrides the default for its site only.
- A setting that needs a restart waits for the window, including when delivery is delayed past it.
- Conflicting inherited values name the right origin and Revert removes the right level.

## 6. SQL (owner-approved; replaces the "never touch the cabinet application's database" rule for this section only)

### 6.1 Queries

- An Admin writes a named query: parameterised SQL with typed parameters, a description, a kind (read or change)
  and the ability needed.
- A second Admin **signs** it with a code. Any change is signed again. The signed revision is immutable and is what
  the audit records and what an approval binds to.
- Support staff pick a query and fill in its parameters; they never type SQL.
- Parameter values are always bound as parameters, never pasted into the SQL text.

### 6.2 Where it runs

- On the cabinet, against its own local SQL Server, through the agent's network process (not administrator).
- **The read boundary is the database, not the query text.** Reads execute under a database-enforced read-only
  execution context — a principal granted only the approved read views, or an equivalent that makes a write fail at
  the server whatever the statement says — so that a second statement, a `SELECT ... INTO`, or a procedure that
  writes is refused by SQL Server itself. Keyword filtering and `ApplicationIntent=ReadOnly` are not the boundary.
- Changes execute through separately authorized, narrowly granted procedures, or under a principal that can only
  reach the approved change surface.
- The agent signs in to the database as itself (Windows sign-in), with no stored password. **The principal's
  lifecycle is named work**: who provisions it (the vendor or the database owner), how its effective permissions are
  verified after install, how drift and cabinet replacement are handled, and how it is revoked at retirement. SQL
  fails closed until the cabinet proves the intended grants. This is a prerequisite for field enablement, not a
  detail.
- The server never connects to any cabinet database.
- Reads have a row limit and a **database-enforced** time limit.
- Changes run in one transaction with a time limit, all or nothing, reporting the rows affected. **A timeout has a
  defined outcome**: execution is cancelled at the database, a transaction that had not committed is rolled back and
  the rollback is verified, and an outcome where commit status is unknown is reported as unknown and never
  retried automatically. Tested with a delayed statement, a blocked statement and a lost connection.

### 6.3 Who

- Tier 1 runs read queries.
- Change queries from Tier 1 go to approval (1.2), unless the person is granted "run SQL changes without approval".
- Fleet, client or site runs go through the batch engine (3).
- **A SQL run is scoped like everything else**: the grant names the clients and approved queries it covers,
  and that scope is rechecked against every resolved cabinet and again before rows are returned. Cross-client
  refusal is tested.
- One decision table decides execution, bypass and mandatory approval (1.2), and it is the same table the tests
  exercise.

### 6.4 Data

Data protection applies in full (see that section): results are shown and not stored, parameters are not copied
into the audit as values, failures are redacted, browsers keep nothing, nothing is stored for a case, and no test
fixture or screenshot contains real data.

### 6.5 First PR

Updates every document whose text section 6 falsifies, in the same PR: **`CLAUDE.md`, `docs/spec/00-README.md`,
`docs/spec/01-architecture.md`, `docs/spec/02-security-model.md`, `docs/spec/04-agent-spec.md`,
`docs/spec/05-server-spec.md`, `docs/spec/09-open-decisions.md`, `docs/spec/11-security-review-brief.md`,
`docs/platform/data-classification.md` and `docs/platform/threat-model.md`** — the last four carry the categorical
claims ("never reads the cabinet application's database", "holds no patient data", "not patient data", "no
healthcare compliance review is needed") that must be rewritten rather than left standing beside the code.

### 6.6 Tests

- A parameter cannot change the statement.
- A read query cannot write: a read-kind template whose second statement mutates leaves the database unchanged,
  and a read principal's write attempt is refused by the database.
- A change without approval is refused.
- Rows are not kept or logged: absent from `commands.result`, absent from the agent's outbox after a disconnect and
  a retry, absent from logs, and never in a screenshot.
- Identifier parameters are absent from the audit and the command history.
- The time and row limits hold, and a timed-out change is rolled back and reports its commit status.
- **The feature has an off switch**: dispatch and execution can be blocked and the local login revoked, and a test
  proves that with the switch off a SQL request neither runs nor reaches a cabinet.

## 7. Sync handover, ordered restarts, time and updates

### 7.1 Sync handover ("Make this the sync cabinet")

One confirmed command for one sync cabinet and its own satellites, which runs in order and stops at the first
failure:
1. Check the new cabinet is online, on the site and writable.
2. Apply the sync role's settings, start the kept services, and confirm SQL answers.
3. Wait for a person to confirm the data has moved (the vendor's step).
4. Switch the roles in one transaction, relinking that sync cabinet's satellites to the new address.
5. Apply the satellite settings to the old cabinet, stopping and disabling its SQL services.

**A server transaction is not a distributed cutover.** Offline or disconnected satellites cannot be relinked by a
commit. So: step 4 records a durable "in progress" state that blocks conflicting work; the old cabinet's services
stay available until the vendor cutover is confirmed and every relinked satellite has reconnected or has been
accounted for; step 5 is retryable and verified before the handover is declared complete; and a partial failure
leaves a checkpoint an operator can resume, rather than a half-switched site.

It has a status page and is audited. It needs its own ability, plus approval for Tier 1.

### 7.2 Ordered restarts and updates

- The sync cabinet first, then the satellites only once it is back and its services are running.
- If it does not return, satellites are left alone and an alert is raised.
- This replaces the fleet-job rule of sync last **for restarts and updates only** (section 3).

### 7.3 Site time

- Satellites take time from their sync cabinet, and the sync cabinet from the client's time server or a public one.
- A new agent operation sets the time source with Windows' time tool, run by full path with fixed arguments
  (`w32tm.exe` is already in the agent's allowlist; the new operation still needs its own argument tests).
- "Sync time" is on the command bars. The existing clock alert watches it.

### 7.4 Windows updates

- Approved updates per client, installed by the agent through Windows Update.
- In rings per site, sync first, in the window.
- Downloads are staggered across the 8,000 cabinets.
- Results feed update compliance and the change watch.

### 7.5 Tests

- A handover stops before disabling anything when SQL does not answer on the new cabinet.
- A handover that fails at the last step is resumable and blocks conflicting work while in progress.
- A satellite is never restarted before its sync cabinet is back.
- A handover moves only the satellites linked to the sync cabinet being handed over.

## 8. Change watch (problems caused by updates, packages, actions and setting changes)

**What is recorded:** every change a cabinet receives, with its date: an agent upgrade, a package, a Windows update,
a driver change, an action, a setting, or a role change or handover.

**How it is watched:**
- Each change is watched for 72 hours.
- Its cabinets are compared with their own 7 days before it.
- They are also compared with the target's cabinets not yet changed, over the same hours.

**Signals:** alerts by issue type, blue screens, unexpected restarts, application crashes, failing health checks,
going offline, and kept services stopped.

**A signal counts when:**
- it is new on those cabinets;
- it is on at least 2 of them;
- a one-sided Fisher exact test gives p below 0.01, divided across the signals watched;
- it stands out by the existing D22 margin.

**A one-cabinet canary gets its own stop rule.** The two-cabinet rule above cannot fire on a single canary, and
batch 1 may be one cabinet. So a canary's own history (its 7 days before) is compared with its own behaviour after
the change, with a stop rule that needs no cohort: a new alert, a blue screen, an unexpected restart or a kept
service stopped on the canary alone pauses the job. The fleet significance test still governs the wider
comparison, and jobs whose canary count would be one still require two for watched features wherever the change
is a package, an update or an agent release.

**A canary's success is not the end of the watch.** The engine advances on the success threshold immediately, while
the watch needs up to 72 hours to see a delayed signal. So the next batch waits for a stated minimum observation
period before it dispatches, and a signal that arrives inside that period stops the job before it widens. Tested
with a delayed failure.

**Then:**
- The job pauses and a fleet issue opens: "After <change>: <signal>", **naming the cabinet or cabinets**.
- The report lists the cabinets, the time from install to the first sign, the comparison counts, the attributes
  they share and case notes.
- A change made outside the platform is reported but has nothing to pause.

Tests:
- a seeded batch that starts blue-screening pauses the job, with its report;
- the same signal on the comparison cabinets does not pause it;
- a single-canary job stops on its own new signal, and on a signal that arrives after the success threshold but
  inside the observation period.

## 9. Software library

**Package types:**
- drivers and MSI installers (as now);
- standalone Windows updates (.msu), signed by Microsoft, installed with wusa.exe by full path with fixed
  arguments (already allowed by the agent's program allowlist);
- file packages: files to a cabinet, site or client, **restricted by content and destination class**.

**File packages:**
- **Content and destination rules are the control, not the signature alone.** A file package may carry data files
  only — an explicit, short list of extensions, with executables, scripts, libraries, installers and configuration
  that a running service loads refused at signing time. Each destination is a class that cannot be executed or
  loaded as code and is not used by a running application, and replacing a binary or a file a running service holds
  open is refused.
- They go only into destinations from a list signed with the offline library key. **That list is itself versioned:
  bound to its scope, with a monotonic revision, the accepted revision kept in protected agent state and stale or
  wrong-scope lists refused, including after a reboot** — the approved-list design already records this residual
  risk, and it applies here.
- A second Admin signs each file package with the offline key.
- **Nothing publishes without a scan.** Unpacked content is scanned fail-closed before signing, and the scan's
  verdict is bound to the exact published digest, so a failed or missing verdict cannot publish.
- The cabinet checks the hash and signature and never runs the files.
- **Containment is checked against the object actually opened**, in a protected directory, not against the string:
  `..`, absolute paths, UNC paths, `\\?\` prefixes, reparse points (symlinks and junctions), 8.3 aliases and a
  destination that changes between validation and write are all refused, and the hostile-path and
  concurrent-replacement tests run on Windows.
- It keeps the previous copy so the change can be undone.

**Sending:** from the cabinet, site and client command bars, or as a batch job (3).

Tests:
- an unsigned package, a ".." or absolute path, a UNC or reparse path, an 8.3 alias, a file type outside the list,
  or an unlisted destination is refused;
- a stale or wrong-scope destination list is refused after a reboot;
- a package whose scan verdict is missing or failed cannot publish;
- each package type rolls out on the engine.

## 10. Remaining fleet work

- **Update compliance:** which cabinets are behind, which lack a named update.
- **Site readiness:** the per-site checklist and verdict; unknown is never ready.
- **Incident correlation leftovers:** the drivers and updates affected cabinets share, and the errors that come
  with them.
- **Process task results**, once the agent reports them.
- **Emergency offline access** (`docs/spec/14-emergency-access.md`): deferred until after the field rollout
  (decision 9). LogMeIn Resolve covers hands-on access in an outage, and kept services run without the server.
- **No email.** The platform sends no email of any kind (decision 6); reports stay in the console.
- **Open issues:**
  - #297 load shed hides the heartbeat;
  - #291 guided demo unreliable in the gate;
  - #289 `replacesCabinetId` in the CLI approval;
  - #288 test the enrollment chain check;
  - #56 re-approval after reactivation;
  - #41 retire cabinet-to-cabinet ping;
  - #39 re-read first.
- **Agent restart** by an operator.
- **The production issuing CA**, and its loader. Field cabinets wait for this.
- **Reporting:** the daily health snapshot, exception reports, and the vanished-device alert.
- **Flaky tests to fix:**
  - demo drift wait;
  - agent connectivity timing;
  - same-error-elsewhere database transition;
  - scale lock floor;
  - sign-in contention;
  - console-alerts claim test;
  - the approved-programs browser test's teardown race (fixed with D168: a response read after the page closed was an unhandled rejection);
  - the console welcome tour's `#welcome-title` wait (intermittent on the 2-core host).

## 11. Interface and cleanup

**Interface:**
- A desktop-only, technical redesign of every page: one dense layout system and command bars, consistent tables and
  filters, no mobile code, and effects only by the rule above.
- Click-through browser tests for every flow, with screenshot comparison against approved images, **against
  synthetic fixtures only**. `@playwright/test` is added as a test-only dependency for its screenshot comparison.

**Cleanup:**
- **Comments go as a standing rule plus per-area cleanup, not one sweep.** New code adds none, and a test stops
  them coming back. The existing text is a lexical 12,479 comment lines across 722 tracked files, and a safety
  reason must be moved into the spec or decision log before its comment is deleted. So each area's comments are
  cleaned when that area is next worked on, and the security-sensitive source (for example the broker's directory
  and link handling) keeps the comment that states its invariant.
- **Stop committing generated files**, as a separate, boring PR after an explicit generation step runs before every
  consumer in CI and the committed-file check is replaced — today CI checks the tracked
  `contracts/generated/ts/contracts.d.ts` after `npm ci --ignore-scripts`, so deleting it first breaks clean
  checkouts.
- Remove dead exports and stale or historical text in docs. Split the largest files. **Unused columns go last**,
  per table, once every supported version has stopped depending on them, and reviewed apart from feature work.
- Every growing table gets a pruning rule, with a test: events, command results, change records, approvals, closed
  incidents, finished jobs. **And a size budget**, against the ceiling stated in section 13.

## 12. Agent work

**For the features above:**
- kept services, enforced locally **and role-aware**, with the role and its revision known to the agent (5.4);
- per-device USB power read and set; IPv6 set; time source set;
- Windows update install through the Windows Update Agent;
- .msu and file packages, checked and written only into the signed destinations, with the containment rules of
  section 9;
- the operations Actions need;
- SQL query execution on the local SQL Server, under the agent's own Windows sign-in, with the database-enforced
  read-only context, limits and redaction of section 6;
- **capability reporting**: the agent states which operations and formats it supports, so the server can refuse a
  job before dispatching it (sections 2, 3, 9).

**Also:**
- TPM-held agent keys: in TPM 2.0 where the cabinet has a usable one; otherwise a machine-scoped DPAPI key, shown in
  the console as "software key"; a TPM or motherboard replacement re-enrolls with Admin approval, as a cabinet
  replacement does (decision 8). The agent already reads TPM presence and version; holding keys is the new part;
- remove SMART from the agent — the server already refuses new `disk.smart` and `storage.health` commands while
  keeping catalog support for queued work, so only the agent side and the catalog entry remain;
- process signer and parent;
- boot configuration and the recovery environment;
- Windows Error Reporting crash mining;
- SFC and DISM repair;
- connectivity checks in place of packet capture (decision 7): name lookup, TCP connection and TLS handshake, latency
  and loss over a few minutes, path MTU, the default gateway, each satellite's reach to its sync cabinet's SQL
  port, and the route to the platform, built on the agent's existing network tests. No packet content is captured;
- AMT detection;
- on-demand ETW tracing: named providers only, at most 5 minutes and 20 MB, encrypted at rest, deleted after 7 days,
  Admin only with step-up, every download audited (decision 7).

Each is built and tested on Windows CI, then proven on a real cabinet. Removals and renames are deferred a release
so the server never offers an operation the fleet's minimum version rejects.

## 13. Into the field (8,000 cabinets already deployed)

**Before rollout:**
- the production CA ceremony, and the offline key ceremonies for releases, the approved list, the destination list
  and the library;
- a silent agent installer with the site token, pushed through LogMeIn Resolve;
- bulk enrollment approval by site import;
- **the capacity check at 10,000 cabinets re-run with the new features, against stated thresholds**: steady load,
  restart recovery and concurrent rollout traffic, with the load generator on a separate machine, since the last
  measured run ended with as few as 9,885 online and 60–170 s p95 command delivery across link types, and its
  restart result (median 22 s, p95 136 s) is recorded as unconfirmed. **Data headroom is part of this**: the
  database runs on SQL Server Express with a 10 GB ceiling and the recorded first-year figure is about 9.2 GB at
  10,000 cabinets, so every new table's growth is budgeted at the point it is introduced and the threshold at which
  the documented mitigation triggers is stated.
- **a restore drill and an incident-response rehearsal, recorded**, not just a first backup run — the security
  brief's beta gate asks for a tested restore.
- **the write-safety proof**: a paused fleet refuses a write at delivery, proven on hardware.

**Proof:**
1. On a real sync and satellite pair: handover (including the partial-failure resumption), kept services, ordered
   restart, time, updates, a package, an action, a SQL read and an approved SQL change.
2. One canary site.
3. Rings across clients, with the change watch on.

**Host work:** install the nightly backup on the host and run one. Work through the security review brief and
record the findings.

## Order

Capability reporting and the version/capability preflight (item 0, built) come **first** — sections 2, 3, 5, 6, 9 and 12 all need
them, and section 3's test for unsupported targets has no subject without them. Then:

1, 3, 2, 5, 4, 7, 6, 8, 9, 10, 11, then 13. Section 12 runs alongside from the start of 5.

Within that: the data-protection rules (classification, redaction, no-store, synthetic fixtures) land **with**
section 6, never after it. Section 11's mechanical parts (the comment rule, the generated-file move) are separate
small PRs done when the repository is quiet, and its redesign follows section 4 rather than leading it. Each step
starts when the one it depends on has merged.

## Decided by the owner (2026-11-30)

1. **Fleet-wide targets:** agent upgrades, library packages, Windows updates and read-only actions only. Change
   actions, SQL, handovers, role changes and exceptions stop at a client.
2. **Canaries:** several per job (D166), taken from draft PR #360.
3. **Order:** anything that restarts a cabinet or takes it offline (restarts, Windows updates, agent upgrades,
   packages that can restart a service) runs sync first. Configuration that could cut a satellite's link to its sync
   cabinet (network, DNS, firewall and time-zone fleet jobs) keeps sync last.
4. **Cases:** the platform stores nothing about cases; they live in Salesforce. "Copy case notes" stays.
5. **File packages:** data files only, to destinations that cannot run code, plus one deliberate class, the managed
   configuration file: each file named and approved on its own, contents from a template the vendor approved,
   installed only through a flow that stops and restarts the service using it, with a backup, a check afterwards
   and automatic rollback.
6. **Email:** none. The platform sends no email.
7. **Packets:** the goal is proving clients can connect, so connectivity checks replace packet capture. ETW keeps a
   tight profile.
8. **TPM keys:** TPM 2.0 where usable, a software key otherwise, re-enrollment with Admin approval on replacement.
9. **Emergency offline access:** deferred until after the field rollout.
10. **Windows 10 and 11, 32-bit and 64-bit:** releases and packages state what they support; a cabinet that cannot run
    one is not applicable, never a failure. The agent is built and tested for both architectures on Windows CI;
    Windows 10 and 11 desktop editions are proven on the owner's hardware in section 13.
11. **Testing and code:** automated tests live in the repository: Playwright click-through and screenshot tests for
    every console flow, the server, contract and console suites, and the agent's xUnit tests on Windows CI. Shared
    building blocks over repetition: one batch engine, one decision table, one set of console tables and command
    bars, one data loader.

**Still needed from the owner:** a real sync and satellite pair, and a canary site, for section 13.

## Carried from the previous plan

Kept from the plan this one replaced (git history has it whole). Items it listed elsewhere are in the sections above.

**A green repository:** ten consecutive green runs on `main` (old item 1.4); the flaky tests are in section 10.

### Development branch only

| # | Work |
|---|---|
| 5.1 | A development publish path: the real four projects with the SSH transport, signed with the publisher CA, packaged by `new-agent-release.py`, put in the store. `CAB0003` stays as it is |
| 5.2 | Keep the branch level with `main` after each run of merges |

### Not started without the owner

| Item | Why |
|---|---|
| BIOS and firmware flashing | skipped by the owner: detect, alert, hand to a human |
| Motherboard re-imaging | needs its own spec first |
| An independent penetration test | reopened only if a client requires one (D143) |

**Dropped by the owner on 2026-11-25** (D150), so not built:
- background sampling of the path to the sync cabinet (the on-demand network diagnosis stays);
- reading file details on a cabinet: the file-facts read, and F11 file staleness;
- more driver work: rollback and repair, per-model scanner profiles, publishers per vendor (were 4.9, 4.12, F19, F5). The built
  package library stays, and scanner troubleshooting is service control and the USB watch. Rolling packages out, driver files among
  them, came back on 2026-11-26 as 2.11 to 2.14 (D160);
- SMART beyond free space: NVMe counters, and crashes linked to degrading drives (were 4.10 and 2.4).

### Findings outside the owner's order (not scheduled)

The owner's brief of 2026-11-07 set findings F1 to F23. On 2026-11-15 the owner reordered the work by what the fleet needs, and the
sections above follow that order. These open parts of the brief are outside it. Each waits for the owner to order it; none is
dropped. Done parts are in the decision log (D31 to D60).

| Finding | Open part | Note |
|---|---|---|
| F7, F9 | Expected drivers; scheduled-task results | process and task expectations are 2.2 (D142); F9 is agent work |
| F10, F12 | The workload's progress signal, declared ports (F12.R3 is done) | mostly agent-side samplers |
| F13 | Process history: trends, leak and wedge, tree, holder | |
| F14 | R1 dependencies in stored configuration, R2 the blocking dependency named | read only (D144); R2 is an agent build |
| F15 | The chain under the workload: database, its error log, the monitoring agent | never the cabinet application's database |
| F16 | Scheduled, change-gated sampling for the remaining reads, inside the capacity budget | |
| F18 | R3 the watchdog | agent |
| F20 | The update source (an agent operation) | the smoke test per build family is 6.3 |
| F21 | R2 boundary validation and idempotent writers | R4 is 2.1; R5 is closed (D141) |

The ordering rules from the brief still hold:
- Nothing that changes a cabinet ships before F1 and F2.
- Templates (F7) come before anything that needs a declared expectation.
- No new sampler ships before its rows per cabinet per day, retention and rollup are counted against the capacity budget.

## Revision notes (2026-11-30)

The revision folds in two independent adversarial review passes, each checked against the repository at `main`
(`ebfb8f4e`), and each reviewed by the other. The substantive changes:

**Security**
1. A new data-protection section: classification of query text, parameters and results; results absent from
   `commands.result` and the agent's disk outbox; no identifier parameters in the audit; `no-store` and no browser
   persistence; redacted SQL failures; case storage off until the owner decides; synthetic fixtures and screenshots
   only, with a test that a SQL result area is never captured.
2. Section 6's read boundary is now the database (a read-only execution context, changes through narrowly granted
   procedures), not a query label — and `ApplicationIntent=ReadOnly` and keyword filtering are explicitly not the
   boundary.
3. The principal's lifecycle (provision, verify, revoke, replacement) is named work and a field prerequisite; SQL
   fails closed until the cabinet proves its grants.
4. A timeout has a defined outcome (cancel at the database, verified rollback, unknown commit never retried).
5. Section 6 now updates **ten** documents, including the four that carry categorical "no patient data" claims, in
   the same PR.
6. SQL runs are scoped by client, approved query and case, rechecked against every resolved cabinet and before rows
   are returned; one server-side decision table decides ability, bypass and approval.
7. Approvals carry a fresh step-up, never substitute for transaction-bound step-up, are idempotent under a race or
   a crash, and their hash covers the resolved cabinet set, revisions, roles, batch policy and expiry.
8. The approval stream carries opaque IDs only, to eligible recipients; the queue authorizes details by scope.
9. File packages: content and destination classes are the control (no executables, scripts or loadable config, no
   replacing files a running service holds), a fail-closed scan bound to the published digest, and the destination
   list is versioned, scoped and replay-proof.
10. Path containment is checked against the object actually opened (UNC, `\\?\`, reparse points, 8.3 aliases,
    validation-to-write races).
11. Packet capture and ETW carry the limits already specified elsewhere (filters, byte limits, step-up,
    encryption, retention, access auditing) instead of "Admin, 60 s".
12. Report email is flagged as an unresolved disclosure path against a standing prohibition.
13. A new security-review gate per PR, not "before field rollout".

**Correctness**
14. Batch 1 may name several canaries (D166); a skipped canary no longer releases the job; the success/failure
    rules name which terminal states count; the batch engine's central gate gets a real test.
15. A canary whose sync cabinet sits later, or outside the target, is refused at creation.
16. The sync-first change is scoped to restarts and updates; the fleet-job operations keep their verified sync-last
    rule and test until the owner decides.
17. A site may have several sync cabinets: ordering, the site tree and handover are keyed by sync cabinet ID.
18. Handover is treated as a distributed cutover with a durable in-progress state, a resumable last step and no
    half-switched site.
19. The maintenance window is bound to the command and rechecked on the agent at the disruptive step.
20. Disruptive work is serialized per sync group across job kinds.
21. The change watch gets a single-canary stop rule and a minimum observation period before the next batch.
22. The agent's kept-service enforcement becomes role-aware and revision-acknowledged, with a hold during handover.
23. Everything new is gated on agent capability reporting at start and dispatch, with explicit handling of
    unsupported targets.
24. Order: capability reporting and the preflight first; Actions after the batch engine; section 11's mechanical
    parts as separate quiet-time PRs; unused columns last.
25. Capacity: stated thresholds, an isolated generator, and a data budget per new table against the Express 10 GB
    ceiling; a recorded restore drill and incident rehearsal as beta gates.

**Refuted and dropped** (claims the review made that the code does not support): the allowlist needs the new
programs added (both `w32tm.exe` and `wusa.exe` are already allowed); SMART's removal has no version-skew story
(the server already refuses new SMART commands in stages); the 25-second poll is a promise (it is a configurable
default, 15–110 s, and TPM presence/version is already read by the agent).

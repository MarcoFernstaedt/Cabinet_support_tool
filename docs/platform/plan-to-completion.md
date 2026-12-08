# Mashura Cabinet Fleet Management Platform: plan to completion

First approved by the owner on 2026-11-30 (decision-log D167), after an adversarial review (two independent passes, each checking the
other's findings against the repository; the refuted claims are recorded at the end). Re-planned on 2026-12-07 after five more
adversarial passes over the code, the running demo and the plan itself, and approved by the owner the same day (D186). The current
order is under "Order"; sections 0 to 13 keep the detail for each area.

Status on 2026-12-07: built since D167 are capability reporting, grants, approvals, the batch engine, actions on one cabinet, Windows
applicability, USB power, kept-disabled services and the enforcement engine on both sides (D184, D185; #386 merged as `f50addc8`),
along with fixes and the owner's asks (code split, faster tests, PC name, drawer IP, no-IP alert, driver install, scope fixes).
97 PRs remain, one feature each.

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

Delivered by the user experience workstream (section U of the order, PRs 26 to 38), which replaces the redesign planned here.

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
  database runs on SQL Server 2025 Express with a 50 GB ceiling (D203) and the recorded first-year figure is about
  9.2 GB at 10,000 cabinets, with the audit log adding about 1.7 GB a year, so every new table's growth is budgeted at the point it is introduced and the threshold at which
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

## Order (approved 2026-12-07, D186)

Each line is one PR, built in this order. The owner's asks, the hardening, alert notifications and the test-reliability fixes come
first. Documentation follows, so the system is described as it stands and kept current from then on. Scale comes next, so features
are built on a measured base, with the operations guide written from the measured baseline. The pilot track (P) then lets a canary site
run while the rest is built. The user experience workstream (U) delivers section 4 and closes with the console guide, so its prose is
written once. The sections then follow the owner's order (1, 3, 2, 5, 7, 6, 8, 9, 10, 11, 13), with agent work (12) alongside from
section 5. The detail for each area stays in sections 0 to 13 above; where a line here differs, this list is current.

**Rules for every PR.** One feature each; green CI before review; at most two open at once; the next starts when the one it depends on
has merged; each commit reads as one deliberate change. Every server change keeps working with the agent version already in the
field, because agents update in stages and both run side by side for weeks. Agent changes reach cabinets only through a signed release
and the staged rollout with canaries, at a release point after section S (the drawer snapshot, the per-loop backoff, the retired read
path) and after each section that changes the agent (5, 7, 9 and 12). A release is built with `new-agent-release.py` and approved by
the owner; it is not a PR. The data-protection rules land **with** section 6, never after it.

**Count.** 97 PRs remain after #386: this revision (PR 0) and 96 numbered PRs. The D167 estimate of about 70 was low, because
breaking each section into one-feature PRs shows more of them, and the documentation, scale, pilot, user experience and notification
work below was added on 2026-12-07.

### 0. The plan (1)
0. **This plan** into `docs/platform/plan-to-completion.md`, keeping the D167 sections, marking what is built, listing what remains in
   this order and recording the owner's decisions.

### A. The owner's asks, hardening and a reliable pipeline (9)
1. **Low disk alert on every drive.** Server only, no new agent operation, no new sampled rows. It alerts on the free space every
   drive already reports: warn below 10% *and* below 10 GB, major below 5% *or* below 2 GB. Thresholds are set for the fleet with
   client, site and cabinet exceptions. One alert line per drive, so C: and D: no longer overwrite each other. It observes and links
   the "Low disk space" runbook; it never cleans anything up on its own.
2. **Drawer link lost.** A major alert, "Drawer link lost", when no connected Ethernet adapter holds one of the fleet's drawer
   addresses (172.23.0.1/24 by default, from the drawer address list). It reads the network snapshot the agent already sends, so the
   rule is plain address comparison on the server. The agent also takes that snapshot when Windows reports a network change, after a
   60-second settle, so a pulled cable alerts in about a minute instead of up to 15, and a brief flap alerts not at all. The alert
   names the adapter and when the address was last seen, links the "Drawer not responding" runbook, closes on its own when the address
   returns, and stays quiet while the cabinet is offline (the offline alert covers that). No new agent operation and no new
   permission. Extra snapshots are capped at one per five minutes per cabinet, so a site-wide network blip cannot turn into a burst of
   uploads. It works with the agents in the field today at their 15-minute snapshot; the one-minute path arrives with the next agent
   release.
3. **Replacement inherits the old name.** A replacement approval pre-fills the old cabinet's name, offers the new PC's name in one
   click, and accepts any name. The CLI approval carries `replacesCabinetId` the same way (closes #289).
4. **Transactions fail fast.** The transaction wrapper refuses a second query while one is running, at once and with a named error, so
   the #386 class of bug fails a test in seconds instead of hanging CI for 40 minutes. The audit found no other instance today.
5. **Retire the unused storage-health read path.** The server already refuses the two storage-health read operations. This PR removes
   the agent code, the catalog entries, the contracts, the unused `drive_samples` table, the demo scenario that used it and the
   matching documentation, as ordinary dead-code removal. Also closes #375, which #380 fixed.
6. **No silent server failures.** Two failures today are written only to a log nobody reads. The off-box backup copy (`BACKUP_TARGET`)
   can fail while the local backup succeeds, and System health shows only the local one. A stopped scheduled job (the minute job that
   raises offline alerts, expires commands and runs retention) shows nowhere at all. Each job records its last success, and the backup
   records its off-box copy. A job late by three intervals, a missing off-box copy, or a backup target never set on a production
   install becomes a System health alert, with the step that failed.
7. **Alert notifications.** Today an alert is seen only by someone who has the console open; nothing reaches a phone or a channel. It
   follows PR 6 at once, so the server's own failures reach someone from then on; routes live on the existing Admin settings page
   until the settings table (PRs 29 to 30) takes them over. A signed webhook (an HMAC over the body, so the receiver can check it came
   from the platform) to Microsoft Teams (a Workflows webhook; Teams' older connector webhooks are being retired), Slack or any
   endpoint, with routing by client and severity, one message per new major alert, one when it closes, and a daily digest of the rest.
   A burst is grouped: a site going dark sends one message naming the site and its cabinets, not one per cabinet. System health alerts
   (backup, jobs, database size, certificates) go to the operators' route. Deliveries retry with backoff, and a failing route raises
   its own System health alert, so the notifier is never the silent failure. Webhook addresses carry their own access token, so they
   are stored encrypted, shown only as their host after saving, and never written to a log. Messages carry cabinet, site and alert
   facts only. Uses Node's built-in `fetch` and `crypto`; no new dependency.
8. **Test reliability 1**, moved to the front because every later PR pays for a flake in reruns and review time: #291 (guided demo)
   and the demo drift wait, agent connectivity timing, sign-in contention.
9. **Test reliability 2:** the database-transition, scale-lock, alerts-claim and welcome-tour flakes. The goal is ten green runs in a
   row on `main`.

### D. Documentation (5)
Written from the code, not from the existing docs. Structured the way mature projects do it: the Diátaxis split (explanation, how-to,
reference, tutorial), C4 architecture diagrams and arc42's deployment and quality views. Diagrams are Mermaid, which GitHub renders
and which diffs as text, so no new dependency. From here on, every PR updates the docs it affects.
10. **Restructure and consolidate.** A new top-level README: what the platform is, an architecture diagram, how to run it, where each
    kind of document lives. Retire the superseded milestone and roadmap specs (08, 12, 13, 17; git history keeps them). Fold "built
    designs" (18) into the architecture docs. Cut 09-open-decisions to what is still open and add an index to the decision log. Remove
    PostgreSQL-era text. A link check covering docs and code comments ships in the same PR.
11. **Architecture and flows.** C4 context, container and component diagrams; the deployment view (one server, the pools, the worker
    processes, SQL Server, Caddy, the cabinets); the trust boundaries (network process, broker, signing keys, console); sequence
    diagrams of the main flows: enrollment and replacement, heartbeat and command long poll, a privileged write through the broker,
    checking a package on the cabinet, a staged rollout with canaries, approval, enforcement signing and the offline hold.
12. **Reference generated from the code.** The operation catalog, the contracts, the server's configuration (every variable, its
    default and range) and the console's permissions table, generated by scripts. CI fails if they drift from the code.
13. **A realistic demo fleet.** The demo is what people judge the product by, and the screenshots come from it, so it must look like a
    real Monday morning, not a disaster. See "The demo fleet" below for the target. Every date is relative to the demo's clock (no
    fixed "2026-10" update), the update names follow the current month, agents report the version actually built, with three cabinets
    one version behind mid-rollout, and the overnight crash is not the resting state. A test holds the fleet to its alert budget, so a
    later scenario cannot turn it back into a wall of red. (Owner, 2026-12-08, D201: no stories at all. The demo is the ordinary day,
    and the guided demo becomes a walkthrough of the console on it.)
14. **Testing guide:** each suite, what it proves, how to run it, the CI matrix, the scale runs, and the coverage map of console
    workflows to their end-to-end tests (CI fails when a workflow has none). (D202: a workflow is held as a console page or cabinet
    tab, read from the console's code, and CI checks each was opened by a browser test.)

### S. Scale and operations (8)
15. **SQL Server 2025** (the owner's decision): the image, CI, the compatibility level, a migration check, and the size guard reading
    the new limit. It starts by confirming the 50 GB limit on Microsoft's own page; if that fails, the platform stays on 2022 and the
    retention budget (PR 82) is held to 10 GB instead. (Confirmed on 2026-12-08: 50 GB on Microsoft's page, so the platform moves, D203.)
16. **Resumable downloads with server download slots**, so a fleet rollout never starves the heartbeats. A cabinet refused a slot is
    told when to come back, and the rollout view shows it as waiting, not failed. (D204: 16 slots per agent API process by default,
    `AGENT_DOWNLOAD_SLOTS`; a package install refused one reports the new failure code `busy` and is sent again after the wait.)
17. **A shed request backs off only its own loop** on the agent, so load shedding never stops the heartbeat (#297). (Built: the poll's
    `reconnectAfterMs` holds the poll only, and the load simulator matches the agent, D205.)
18. **First contact is cheap.** A cabinet's first heartbeat no longer opens a batch of alerts. Fixes the measured tail latency and the
    shedding that continued after the ramp.
19. **Metrics endpoint** for external monitoring: heartbeat rate, shed rate, queue depth, database size and growth, backup age and
    off-box copy, job lateness. Behind authentication.
20. **The scale baseline.** Every load scenario (steady, restart, no-ramp, regional outage with a 3-day backlog, failover during
    commands, event storm) at 8,000 and 10,000 cabinets, on the documented small-server profile, with the report published and the
    thresholds enforced. Anything that fails is fixed in this PR or reported to the owner before section 1 starts.
21. **Recovery point:** the FULL recovery model and log backups, after the scale baseline so the interval is set by measurement:
    every 15 minutes if the baseline's steady and restart scenarios, run again with log backups on, show no measurable effect on
    heartbeat and command latency at 10,000 cabinets, and a longer interval if they do. Each log backup is copied off the server like
    the nightly one. A restore script is exercised in CI.
22. **Operations and capacity.** Sizing for 1,000 to 10,000 cabinets, the targets the load runs enforce, charts drawn from the load
    reports, the data budget by table, backup and restore, the system health page, and runbooks for an outage, a restore and a
    certificate or key compromise. Written after the scale baseline, so it carries measured numbers rather than estimates; refreshed
    after the final capacity run.

### P. Pilot track (3)
Moved up at the owner's approval (2026-12-07): the three PRs a real cabinet needs, so a canary site runs months before the end.
23. **The production issuing CA loader**, so real cabinets can enroll against the production CA.
24. **Key ceremony tooling and the runbook**, before the first real cabinet trusts anything: production CA, release, approved-list,
    destination-list and library keys.
25. **Silent installer** with the site token, for LogMeIn Resolve. With these three and the release after section S, a canary site can
    go live on the owner's sync and satellite pair while the rest is built; what it shows feeds the later sections.

### U. User experience (13)
Built before the features that need it, so sections 1 to 13 use it rather than being redone later. The console guide closes it.
26. **Design system and copy standard:** the layout grid, tables, command bar, forms, drawers, status chips, empty and error states,
    the relative-time format and a lint on interface strings. Documented in the console guide.
27. **Navigation and page frame:** five areas, the notification tray in place of banners, a compact demo marker, Admin grouped.
28. **Failure and notification states.** One lifecycle for everything the console starts: queued, sent, running, done, and the four
    ways it can end badly (failed with the cabinet's reason, timed out, cabinet offline and waiting, refused by policy or permission),
    each with its own wording and next step. A batch ends as "done on 47 of 50" with the three listed and **Retry the failed** on the
    failures only. Work that finishes after the user leaves the page lands in the notification tray; a toast is kept for a new major
    alert. A Playwright matrix drives every state on the demo (timeout, refusal, offline, partial batch, server restart mid-batch), so
    no flow can end in a spinner or a silent nothing.
29. **One settings table, read side,** at fleet, client, site and cabinet: value here, effective value, source, status.
30. **One settings table, write side:** inline edits, Review changes with the diff, the affected cabinets and one authenticator code;
    Apply and Revert through fixed operations, with a read-back to check.
31. **Pickers** for services, USB devices and time zones, populated from what the fleet reports.
32. **Command bar with preview** on site, client and selected cabinets: set the time zone, apply the firewall policy, send a package.
    Today a bulk change covers one site (`one_site_only` in `fleet-jobs.ts`); this PR moves the bar's changes onto the batch engine's
    rollout targets, which already take a site, a client or chosen cabinets, so a client is one choice. A change still stops at one
    client (decision 1 of 2026-11-30); a package can still go to the fleet. Per-cabinet progress. Run an action (PR 44) and Sync time
    (PR 55) join the bar when they land.
33. **Fleet and site tables:** multi-select, saved filters, a free-space column with a "low disk" filter (built once, on the new
    table, rather than on the old one first), and the site tree (each sync cabinet and its satellites: link state, drawer link, sync
    address, time drift, kept services, pending updates).
34. **The client view:** its sites, exceptions in force, rollouts, approvals and updates.
35. **Cabinet identity and overview:** rename with Edit, Save and Cancel and the PC-name suggestion; no false name warning; the
    overview reduced to health, identity, drift and load; tests moved to Troubleshoot and notes to a side panel; the menu grouped and
    searchable.
36. **Alerts area:** alerts, incidents and issues as one area with tabs; acknowledge, assign and resolve from the list.
37. **Keyboard and command search:** the jump box runs commands; shortcuts and focus order checked by the accessibility tests.
38. **Console guide with screenshots.** A Playwright script drives the demo, on synthetic data only, through each main workflow
    (triage, cabinet diagnosis, a lost drawer link, an approval, a rollout, an action run, enrollment and replacement, enforcement
    signing) and writes the screenshots into the guide. One command regenerates them. Written once, after the user experience work, so
    the prose is not rewritten for every console PR; from then on each console PR regenerates its screenshots.

### 1. Permissions and approvals (2)
39. One server-side decision table: ability, bypass grant, risk and scope give exactly one outcome (allow, needs approval, refuse).
    Approvals are wired to actions above read level.
40. Withdrawing a grant reaches work already running: it is rechecked before every undispatched step, and queued writes that are no
    longer allowed are withdrawn.

### 3. Batch engine (3)
41. The maintenance window is bound to the command and checked again on the agent at the disruptive step.
42. Disruptive work is serialized per sync group across job kinds, and a skipped canary no longer releases the job.
43. A satellite waits for its sync cabinet to be back **with its kept services running**.

### 2. Actions (1)
44. Run an action on a site, client or the fleet as a new kind on the batch engine, whose rollout targets already take a client and
    the fleet, and from the command bar. Change actions stop at a client; the fleet runs read actions only.

### 5. Configure (7)
45. **Role change without a gap (PR 5b of the enforcement track).** Every signing batch signs each cabinet's policy for both roles, so the agent already holds
    the sync and the satellite configuration. A role change, or a handover, switches the agent to the other signed one at once, with
    no extra step for anyone. Two safeguards: the agent still never disables SQL on a cabinet it knows is acting as a sync cabinet,
    and the switch waits for both agents to acknowledge the handover. A replacement cabinet inherits its predecessor's configuration
    (as it does today) and is included in the next signing batch.
46. **Capture-on-deploy (PR 8 of the enforcement track).** When enforcement first reaches a cabinet already in service, its network,
    DNS and IP setup is captured as that cabinet's baseline, and a later change raises an alert that offers to revert it, edit the
    configuration, or leave it for the client's team. Network stays observe-only: nothing is ever changed automatically.
47. Role settings from the sync and satellite baselines. The firewall stays **off fleet-wide** (the owner's decision); a client or
    site turns it on as an exception. Wherever it is on, the sync cabinet gets its SQL-port allow rule from the site's subnet
    automatically, so turning the firewall on can never cut the satellites off.
48. Services picked from the cabinet's own list, kept running or kept disabled per scope, with start, stop and restart on the row.
49. Exceptions with a reason, an optional end date and an audit entry, shown on every view they affect.
50. IPv6 off (new agent operation plus server): recorded, needs a restart, sync cabinet first.
51. Per-device USB "allow the computer to turn off this device" (new agent operation plus server).

### 7. Handover, restarts, time, updates (6)
52. Sync handover on the server: a durable in-progress state, a resumable last step, no half-switched site.
53. The handover's status page and console flow.
54. Ordered restarts: sync cabinet first, satellites only once it is back.
55. Site time: a time-source agent operation (`w32tm` by full path, fixed arguments) and "Sync time" on the command bars.
56. Windows Update install through the Windows Update Agent (agent operation).
57. Windows updates on the server: approved per client, rings per site, sync first, in the window, downloads staggered.

### 6. SQL (6)
58. The documents first: the ten files whose wording SQL changes, and the data-protection rules (classification, no-store, redaction,
    synthetic fixtures).
59. Named, typed, parameterised queries, signed by a second Admin.
60. Agent execution under a database-enforced read-only principal, with row and time limits, and results never stored.
61. The principal's lifecycle: provision, verify the grants after install (fails closed until verified), replace, revoke.
62. The run flow: scope rechecked per cabinet and before rows return, the decision table, and the off switch.
63. SQL runs on a site or client through the batch engine.

### 8. Change watch (3)
64. Every change a cabinet receives is recorded with its date.
65. The significance test and the "After <change>: <signal>" fleet issue, which pauses the job.
66. The single-canary stop rule and the minimum observation window before the next batch.

### 9. Software library (4)
67. Standalone Windows updates (.msu, `wusa.exe` by full path).
68. The destination list: signed with the offline key, versioned, scoped and replay-proof.
69. File packages on the agent, with containment checked against the object actually opened (UNC, `\\?\`, reparse points, 8.3 names,
    races). The hostile-path tests run on Windows CI.
70. File package signing rules: data files only, a fail-closed scan bound to the published digest.

### 10. Remaining fleet work (8)
71. Update compliance.
72. Site readiness (unknown is never ready).
73. Incident correlation: the shared drivers and updates.
74. Reporting: the daily health snapshot, exception reports, the vanished-device alert.
75. Restart the agent on request.
76. #288: test the enrollment chain check.
77. #56: read grants need re-approval after reactivation.
78. #41: retire cabinet-to-cabinet ping. The one-off firewall page becomes a read-only view of each cabinet's profiles; every firewall
    change, a client's or site's "on" exception included, goes through the settings table and the signed policy.

### 11. Cleanup (5)
79. The comment rule, with a test that stops new ones; safety reasons move into the spec first.
80. Stop committing generated files, behind a generation step in CI.
81. Remove dead exports and stale doc text, and split the largest files.
82. **Retention and size budget for every growing table.** Command rows are pruned after 365 days (a setting); the audit log keeps the
    record. The pass found `commands` rows, `sign_ins`, `security_alerts`, `rollouts`, `case_notes`, `enrollment_requests` and the
    replacement re-apply tables growing with no pruning rule (see question 4).
83. Unused columns, last, table by table.

### 12. Agent work (9)
84. TPM-held agent keys (TPM 2.0, software key otherwise).
85. Re-enrollment with Admin approval on replacement, for a cabinet whose key is held in its TPM.
86. Process signer and parent.
87. Boot configuration and the recovery environment.
88. Windows Error Reporting crash mining.
89. SFC and DISM repair.
90. Connectivity checks (lookup, TCP, TLS, latency and loss, path MTU, gateway, each satellite's reach to its sync cabinet's SQL
    port).
91. AMT detection.
92. On-demand ETW: named providers, 5 minutes, 20 MB, encrypted, deleted after 7 days, Admin with step-up, every download audited.

### 13. Into the field (3)
93. Bulk enrollment approval by site import.
94. The capacity re-run at 10,000 cabinets, with the new features and the load generator on a separate machine, against stated
    thresholds and the data budget for SQL Server 2025 Express (50 GB).
95. Recorded restore drill, incident rehearsal and the hardware write-safety proof. Needs the owner's sync and satellite pair and a
    canary site.

### Dev branch, remote access (1, plus upkeep)
96. The development publish path (plan 5.1): the real four projects with the SSH transport, signed with the publisher CA, packaged by
    `new-agent-release.py`, put in the store, with an automated end-to-end test of the tunnel lifecycle.

    Keeping the branch level with `main` (plan 5.2) is one merge after each run of merges, not a PR. The branch is never merged to main.

## Decided by the owner (2026-12-07)

1. **Enforced settings** (firewall, USB power, kept-disabled services) are put back by the agent. Only a failure to hold one raises an
   alert; a setting the agent keeps putting back is the hold working, and read-only cabinets stay silent (D185).
2. **Role change:** each signing batch signs a cabinet's policy for both roles, so a role change or handover switches at once, with
   no extra step (PR 45). A replacement cabinet inherits its predecessor's name and configuration (PR 3).
3. **Disk:** threshold alerts only, no per-drive trend (PR 1). The unused storage-health read path is retired (PR 5).
4. **Retention:** command rows are pruned after 365 days; the audit log keeps the record (PR 82).
5. **Database:** move to SQL Server 2025 Express (PR 15). Its 50 GB limit was confirmed on Microsoft's own page on 2026-12-08 (D203).
6. **Recovery point:** the FULL recovery model with log backups every 15 minutes, provided the baseline's steady and restart
   scenarios, run again at 10,000 cabinets with log backups on, show no measurable effect on heartbeat and command latency; a longer
   interval otherwise (PR 21, after the baseline in PR 20).
7. **Screenshots** are generated by script from synthetic demo data and committed. Every test is automated and explained in the
   testing guide, not in code comments (PRs 14 and 38).
8. **Firewall:** off fleet-wide by default. A client or site turns it on as an exception, and wherever it is on, the sync cabinet's
   SQL-port allow rule from the site's subnet is added automatically (PR 47).
9. **Console:** every flow (configuring firewalls, renaming a cabinet, applying time across a site) is built as a professional
   technical management console with minimal copy (section U).
10. **Demo data** is current and realistic: a normal day, not a disaster at rest, including a drawer that has lost its link (PR 13).
11. **Pilot track:** the production CA loader, key ceremony tooling and the silent installer move up to right after section S
    (PRs 23 to 25), so a canary site runs early.

Alert notifications (PR 7) are webhooks to Teams, Slack or any endpoint. They do not change decision 6 of 2026-11-30: the platform
still sends no email.

**Still needed from the owner:** a real sync and satellite pair, and a canary site, for the pilot track and section 13.

## Review behind the 2026-12-07 order

The order above came out of five adversarial passes over the code, the running demo and the plan itself. What each found, and where
it is fixed:

| Finding | Where |
|---|---|
| The steady run at 10,000 cabinets in October (performance.md, "SQL Server, Protocol 1.1") missed its own thresholds: command delivery p95 of 60 to 90 s on fiber, 80 to 120 s on DSL and 90 to 170 s on 4G, against 3 s on fiber and DSL and 10 s on 4G, and shedding that continued after the ramp. The other scenarios ran at 10,000 too, but on a shared 4-core machine with the load generator on it, not on the small-server profile. Failover passed there; the other four missed their latency targets (performance.md, "10,000-cabinet scenario suite"). | PRs 18 and 20 |
| SQL Server 2022 Express caps a database at 10 GB, against a recorded first-year estimate of 9.2 GB at 10,000 cabinets. (Resolved by PR 15: 2025 Express holds 50 GB, D203.) | PRs 15 and 82 |
| Package and agent downloads have no resume and no limit on how many run at once, so a fleet rollout can starve heartbeats. | PR 16 |
| A shed request pauses every loop on the agent, the heartbeat included (#297). | PR 17 |
| One nightly backup in the SIMPLE recovery model allows up to a day of lost data. | PR 21 |
| The server's health is visible only on its own System health page. | PR 19 |
| A failed off-server backup copy and a stopped scheduled job are written only to logs. | PR 6 |
| Alerts reach no one outside the console. | PR 7 |
| A lost drawer link raises no alert. | PR 2 |
| A transaction that runs two queries at once hangs instead of failing (the #386 CI hang). | PR 4 |
| Flaky tests (the welcome tour among them) turn unrelated PRs red. | PRs 8 and 9 |
| Several tables grow with no retention rule (`commands`, `sign_ins`, `security_alerts`, `rollouts`, `case_notes`, `enrollment_requests`, the replacement re-apply tables). | PR 82 |
| The documentation mixes current fact with history, has no diagrams or screenshots, and code comments cite it hundreds of times. | PRs 10 to 12, 14, 22 and 38 |
| The demo is a disaster at rest: 78 open major alerts, blue screens on 62 of 121 cabinets, dates and versions fixed in the past. | PR 13 |
| Console work can end without a clear answer, a batch has no retry for the failed cabinets, and work that finishes off-page is lost from view. | PR 28 |
| The console: site and client pages are twelve stacked forms; free text where a pick list belongs; about 200 px of banners on every page; ten overlapping menu items and a flat Admin grid of 19 links; no site-wide action or multi-select; a bare rename box with a false name warning; a 2,400 px cabinet overview; internal names in the interface. | Section U |

Already sound when checked: no shell or composed-command launch in the agent; SQL assembled from fragments uses internal constants
only; `__Host-`, HttpOnly, Secure and SameSite=Strict cookies; a CSP and body limits on both APIs; throttled sign-in; batched and
audited retention; npm audit and package signatures for all three Node projects and a NuGet vulnerability scan on every CI run;
Dependabot weekly on every ecosystem; backups checksummed, verified and encrypted before they leave the container.

### Console principles (section U)

- Dense tables, not cards; state shown as text and colour; one primary action per view.
- Every change is previewed before it runs, with its scope: which cabinets change, and how.
- Inheritance (fleet, client, site, cabinet) is shown in one settings table, never explained in prose.
- At most one helper line per control; no internal names; relative times with the exact time on hover.
- Every flow has a Playwright test that drives it end to end on synthetic data and checks accessibility (WCAG 2.1 AA with axe).
- Desktop first: 1280 px minimum, no mobile layout.

### The demo fleet at rest (PR 13)

121 cabinets on a normal day. PR 13 holds the demo to at most 15% of cabinets with an open alert, at most 5% major and no fleet-wide
alert at rest. The crash incident is not part of the demo (owner, 2026-12-08, D201): tests set it on the cabinets they check. Corrections enforcement made show in the cabinets' history as "put back", not as alerts.

| Condition | Cabinets | Severity |
|---|---|---|
| Drawer link lost (adapter "Ethernet 2", 172.23.0.1 last seen 07:42) | 1 | Major |
| Offline (one since last night, one moved and not yet back on the network) | 2 | Major |
| Kept service will not start (the scanner service) | 1 | Major |
| A standard could not be held (a clinic group policy turns the firewall back on) | 1 | Major |
| Low disk space | 2 | Warning, major |
| Blue screen in the last 7 days | 1 | Minor |
| Fingerprint scanner dropping off since a driver update | 1 | Minor |
| Windows update failed | 1 | Minor |
| Wrong time zone, and a clock 7 minutes off | 2 | Minor |
| Site DNS drift (one site, three cabinets, one bulk fix) | 3 | Minor |
| Errors waiting to be mapped to an issue | 1 | Info |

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

## Carried from the previous plan

Kept from the plan this one replaced (git history has it whole). Items it listed elsewhere are in the sections above.

**A green repository:** ten consecutive green runs on `main` (old item 1.4); the flaky tests are PRs 8 and 9.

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
25. Capacity: stated thresholds, an isolated generator, and a data budget per new table against the Express 50 GB
    ceiling (SQL Server 2025, D203); a recorded restore drill and incident rehearsal as beta gates.

**Refuted and dropped** (claims the review made that the code does not support): the allowlist needs the new
programs added (both `w32tm.exe` and `wusa.exe` are already allowed); SMART's removal has no version-skew story
(the server already refuses new SMART commands in stages); the 25-second poll is a promise (it is a configurable
default, 15–110 s, and TPM presence/version is already read by the agent).

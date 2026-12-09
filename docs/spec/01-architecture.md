# Architecture

## Purpose

An internal support tool that lets Mashura support staff diagnose CUBEX and Zimbis cabinets from a web console instead of remoting into each machine. It reads event logs, devices, drivers, services, processes, updates, crashes, time, network and firewall settings, and makes a fixed set of approved changes: network and DNS settings, firewall settings, services, time and power settings, restarts, and installing signed drivers and installers from an approved library. It does not provide remote control or screen sharing; that stays with LogMeIn Resolve.

## Components

- Console: a React web app support staff sign into. Shows clients, sites, cabinets, alerts and diagnostics, and lets authorized staff trigger operations.
- Server: a Node service that authenticates staff, relays their requests to agents, stores results, raises alerts and keeps the audit log. It originates no command without a person's approval: every command traces back to a person clicking something, or to a change an Admin approved with an authenticator code that names what follows from it (a replaced cabinet's settings put back on its replacement, issued in that Admin's name; 05-server-spec.md "Replacing a cabinet").
- Agent: a C# Windows service on each cabinet, split into a low-privilege network process and a privileged broker that never touches the network. It connects outward to the server, polls for commands, runs only operations in its fixed catalog, and reports results. It also watches the cabinet in the background and reports errors and changes.

The containers, deployment, trust boundaries and the main flows are drawn in
[architecture and flows](../platform/architecture.md).

## Request flow

1. A support member clicks an action in the console.
2. The console sends the request to the server.
3. The server checks the user's role, and for write operations the step-up verification, then records the command and the audit entry.
4. The agent picks up the command on its next poll.
5. The agent validates the command against its catalog and the replay rules, runs it, and posts the result.
6. The server stores the result and pushes it to the console.

## Background flow

The agent also sends data the server never asked for: heartbeats (with free disk space), detected errors, firewall and system changes, crash dumps, and service and enforcement events. This is agent-originated reporting, not a command, so it does not conflict with the rule that the server originates nothing.

## Module ownership of tables

Every table has one owning module, named in `server/src/db/table-owners.ts` (F21.R2, decision-log D56). The other source files that write a table today are listed with it as debt, except a few accepted for a stated reason (`accepted`, with the reason in `ACCEPTED_WRITERS`; decision-log D108): the demo simulator, which seeds its own simulated cabinets' rows, and `usb-sql.ts`, which keeps the USB statements as data so they can be checked without a database. Accepted writers are not counted as debt.

A setting column on a client, site or cabinet can be owned by the feature module it belongs to instead (`columns`, decision-log D118):
for example `sites.time_zone` belongs to `time.ts` and `sites.firewall_policy` to `firewall-policy.ts`. A file is not debt for a table
when its every write of it is a plain `UPDATE` that sets only columns it owns there. Creating, removing or renaming a row, any column no
feature owns, and any write the reader cannot split into columns stay with the table's owner.

`table-ownership.test.ts` reads the source and fails on:
- a write by an unlisted file, however the statement is spelled: through an alias, or with a row limit (`DELETE TOP (n) FROM`);
- a listed writer that no longer writes the table, so the list only shrinks;
- an accepted writer without a reason, a reason no table accepts, or a file listed as both debt and accepted;
- a declared column the migrations do not create, a column owner that never sets its column, a column declared for the table's owner or
  an accepted writer, or a debt entry its file's own columns already cover;
- a write whose table name is built at run time, unless its file declares the tables it can write (`RUNTIME_TABLE_WRITES`);
- a table without an owner.

A new table names its owner before anything writes it.

Paying the debt down moves a listed write behind a function of the owning module (F21.R2). That function checks what it is given before
it writes, and can be called again safely: a repeat finds the work done and writes nothing. The first is `fleet_patterns` (decision-log
D65).

## Per-client databases: the path

The fleet has one database, by the owner's decision (decision-log D141): no client gets a database of its own, and nothing looks one
up per client. If that is ever reversed (a client requires it, or one client's share outgrows the database), the data moves along a
line that is written down and tested now (F21.R5, decision-log D62). `server/src/db/client-data.ts`
places every table:
- **Platform:** one database for the whole platform. People and sign-in, the audit trail, issue types and symptom rules, releases
  and packages, settings and baselines at every scope, enrollment and certificates, and the work that spans clients (fleet jobs,
  rollouts, fleet patterns, security alerts).
- **Directory:** `clients`, `sites` and `cabinets`. The platform database holds every row and is where a cabinet's certificate, a site
  token or a client ID is resolved to its client. Each client database holds a copy of its own client's rows, so the foreign keys
  inside it still hold.
- **Client:** what a client's cabinets produce and the work done on them: events, alerts, commands, readings, configuration,
  diagnoses, incidents, the daily trend counts, and the per-cabinet rows of fleet jobs and rollouts.

`client-data.test.ts` checks the placement against the foreign keys the migrations create. It fails when:
- a table has no placement;
- a platform or directory table has a foreign key to a client table, which would make the platform database depend on a client's;
- a client table has no way back to its client;
- a foreign key from a client table to a platform table is not listed in `CROSS_REFERENCES`. A foreign key cannot span two databases,
  so each listed one becomes a reference that the code checks when it writes the row.

The split itself is the next step and not built: the connection resolved per client, migrations run on each client database, and
fleet-wide views reading each client database in turn. Those views read summary tables (`drive_status`, `error_daily`, the alerts),
so each would make one query per client database and merge the results.

## Cabinet roles

- Sync: the cabinet that synchronizes the site
- Satellite: a cabinet that depends on a sync cabinet
- Standalone: the only cabinet at its site

The role is set by an admin when approving the cabinet and can be changed later by an admin. The console shows it everywhere a cabinet appears, because it changes which diagnostics apply.

## Organization of the fleet

Clients contain sites, and sites contain cabinets. About 8,000 cabinets are in the field.

## Scope

In scope:

- Read diagnostics, a fixed set of write operations, alerts, error telemetry, audit, user administration, signed agent upgrades
- The platform's own database, on the server: support team and admin accounts, cabinet records, alerts, and the log of everything each support member did on each cabinet

Out of scope:

- Windows 7 cabinets. The agent is not deployed to them.
- Remote control or screen sharing. LogMeIn Resolve covers this.
- The cabinet application's database. Each cabinet runs a database that stores the CUBEX application's own data for the client. This platform never reads, queries or changes it.
- Data from the CUBEX, Tester or Pixie applications, including their logs and any drawer, lock or sensor data. The platform reads only what Windows itself reports.
- General file transfer, EXE installers and scripts. Files reach a cabinet only as signed packages from the approved software library.
- The Windows Security event log.
- Bulk changes other than the fixed set in [02-security-model.md](02-security-model.md#control-10-limits-on-damage).
- SMS and email. Alerts leave the platform only as signed webhooks to the notification routes an Admin adds ([notifications.md](../platform/notifications.md)).

## Repository layout

- `agent`: the C# solution: the network service, the broker, the operation catalog, the Windows operations, the updater, the
  local test harness, the installer scripts (`agent/install`) and their tests
- `server`: the Node and TypeScript service: both APIs, the background jobs, the migrations and the tests
- `console`: the React app
- `contracts`: JSON Schema files for every operation's parameters and output and every message envelope, the operation catalog,
  the diagnostic modules and the pinned trust files
- `deploy`: the container image and the compose kit
- `scripts`: repository checks, such as the link check
- `docs/spec`: these specifications; `docs/platform`: the decision log, the plan to completion and the operating documents

## Testing to keep throughout

- Every operation tested against malformed, oversized and hostile parameters
- Replay and expiry tests for commands
- Role tests: every console API route tried by every role
- Audit chain tests that alter an entry and expect detection
- Package tests: unsigned, tampered, wrong publisher, wrong type, oversized
- Broker tests: requests from anything other than the network process are refused
- Rule tests: a rule can never freeze the server, and suppressions expire
- Load test of the agent API with 8,000 simulated agents polling before going wide

## Design principle

Assume the server will be compromised someday, and limit what an attacker can do from there. The fixed operation catalog, the agent's privilege separation, the approved software library, the signed upgrade channel and the audit log all follow from this.

## The second Windows architecture (32-bit)

**One source tree, two builds.** Windows cannot run a 64-bit program on 32-bit Windows, and a .NET self-contained build carries
the architecture it was published for. A 32-bit cabinet therefore needs a 32-bit archive of the same agent: same version,
same operations, same signing flow. The code needs no change; all four programs publish for `win-x86` as they are.

- **Two archives per version.** `Publish-CabinetAgent.ps1` and `New-AgentRelease.ps1` take `-Architecture`. The release script
  reads each program's PE machine and refuses a build that is not that architecture; it does not trust the folder name. A
  release is complete only when both archives exist for the same version.
- **On the wire.** `architecture` is `windows-x64` or `windows-x86`, nothing else. It is on the heartbeat and on the enrolment
  request, both optional, because an older agent sends neither. It means the architecture of the agent programs installed
  on that cabinet, the one an update has to match. It is never guessed from the OS name or the machine model.
- **An update never crosses architectures.**
  - The architecture is **not** on the signed manifest. The manifest schema is closed, and an older agent validates it with
    the copy it was built with, so a new field would make every older cabinet refuse every update.
  - It is on the **release record**. The server derives it from the archive's own programs at upload and refuses a package
    that is mixed, unreadable, built for another machine, or not a release layout (`package-architecture.ts`).
  - `startRollout` and `offerFor` skip cabinets of the other architecture and count them. A cabinet that never reported one
    counts as 64-bit, the only build that has ever shipped.
  - The cabinet checks for itself: the updater reads the PE machine of the downloaded programs and refuses a mismatch as a
    failed update. The server's match is convenience; the cabinet's check is the protection.
- **Two artifacts, not interchangeable.** The installer bundle (`CabinetAgent/{install,out}`) and a release package (one folder
  per program at the zip root, what `AgentLayout.ReleasePrograms` looks up) are different trees. The store refuses an
  installer bundle at upload (`package_not_a_release`).
- **Setup.** An architecture picker beside the PowerShell engine picker; the default is 64-bit. The help asks the machine, not
  the shell: `$env:PROCESSOR_ARCHITECTURE` answers `x86` from a 32-bit PowerShell on 64-bit Windows.
- **Registry.** The installer and the updater read `HKLM\SOFTWARE` in the 64-bit view, so both PowerShells find the same install.
- **Not done.** ARM64 is refused politely, nothing more. The acceptance on a real 32-bit cabinet is a hardware gate
  (the plan to completion kept in the project vault).

## The diagnostic engine foundation

**Decisions (2026-10-25).**
1. Orchestration runs on the agent: a signed, versioned module of catalog reads plus deterministic rules, held in the bounded
   outbox. The server keeps the rules, the policy and every approval. Repairs always need the server: no offline repair.
2. A per-incident approval is a server record naming the endpoint, the operation, the target and an expiry. Executing it
   still needs that operation's own confirmation level.
3. Device restart and disable/enable, DISM, SFC and scheduled-task changes may join the catalog: Tier 2 with a code, each with
   its own schema, tests and console button in its own phase.
4. Windows Update keeps "never automatic uninstall".
5. Tenant isolation stays as it is: one organization, one console, everything visible to the support roles. A client filter
   is a convenience, not a boundary. One client's data never travels inside another client's evidence package.
6. Encryption at rest is disk encryption at the host, plus passphrase-encrypted export bundles.
7. The login-free TDS pre-login is allowed against a target an Admin configured. No credential is stored or used, and it is
   never a connection to the cabinet application's database.

**Why a foundation at all.** Agent monitors are compiled in, so a new check needs an agent release; `diagnose/*` findings were
code, so a rule change was a server deployment; and "fixed" meant two things (alert resolved, fleet operation verified).
Module data and one incident record answer all three.

**The foundation, item by item.**
1. **Module contract** (`contracts/schemas/diagnostics/module.schema.json`, `server/src/diagnose/module.ts`): applicability
   (roles, hardware, Windows versions as ranges; not clients, see 10-decided-questions.md "Diagnostic modules and clients"),
   signals, procedure (ordered checks, each a catalog read or a pure rule), evidence and retention, hypotheses with
   confidence, remediation (catalog operations only, with preconditions), verification, limits and escalation.
2. **The incident record** (migration `0017_incidents.sql`, `server/src/services/incidents.ts`): one row joining symptom,
   evidence, hypothesis, proposed repair, approval, execution and verification, linked to its alerts, findings, commands and
   case notes, one audit entry per step. A diagnosis that finds a problem opens one (D16).
3. **The capability registry, as data** (`contracts/schemas/diagnostics/registry.schema.json`, `contracts/diagnostics/registry.json`,
   `server/src/diagnose/registry.ts`): capability (detect, diagnose, repair, verify), version, dependencies, workflow chain and
   phase. Supported hardware is the module's own applicability, not a second copy.
4. **The existing findings as modules, behaviour unchanged**: nine cabinet modules (`contracts/diagnostics/modules/cabinet-*.json`,
   run through `CABINET_RULES`) and the network diagnosis (`network-diagnosis.json`, `server/src/diagnose/network-module.ts`).
   The proof is the same reads giving the same findings, with the old tests unchanged.
5. **Tests alongside**: schema validation with malformed and hostile input, and the contract's refusals (an unknown read, a
   missing signal, a module claiming a repair it cannot verify).
6. **Console**: incidents where a person already looks. The cabinet's History tab, Triage's open incidents, and the crash
   incident page (D21). Read only, Tier 1 and up.

**Engine phases.** The registry's `phase` field is the engine phase that builds a capability: 1 foundation (module contract,
incident record, capability registry, findings as modules), 2 drivers and services, 3 network and application, 4 controlled
remediation, 5 extended, 6 intelligence.

## Network targets, and no background sampling

**Decided 2026-11-25 (D150): no periodic sampling.** A server half was built for a satellite to sample loss to its sync cabinet
and the platform on a schedule. The owner removed it: with the cabinet firewalls off, a sync failure is not worth a standing
probe. The network diagnosis stays on demand (docs/spec/16-network-troubleshooting.md). A person runs it when something is wrong.

What stays from the design, because the on-demand tests rely on it:
- **Never a scanner.**
  - Only the four existing target kinds.
  - The server fills the sync address and ports from the site setting, never the browser.
  - No arbitrary hosts or ports, and no privileged capture.
  - Two holes this closed: `network.trace` took a browser-supplied LAN target where `network.test` refilled it on the
    server; and a fallback sync or platform *name* resolved through the system resolver without the resolved address being
    checked again.
- **Reading a test.**
  - ICMP silence with TCP succeeding is inconclusive (filtering), never "loss".
  - A TCP connect failure ratio is not IP packet loss.
  - No replies means jitter and RTT are null, not zero.
- **Peers** are suggested by the server only, from topology it already holds. The agent does no discovery scanning.

## USB device watch

**Policy contract.**
- **Delivery.** The server returns typed policy data only. The agent validates it locally, rejects an invalid or oversized
  set, and keeps the last valid policy while the server is unreachable.
- **Resolution.** Global, then site, then cabinet, then an exact pinned unit or slot. `enabled`, `severity`, `scope`,
  schedule and time zone, `version` and the effective time are explicit, never inferred from an absent field.
- **Caps.** 64 watched units, 16 rules per unit, 64 KiB; anything beyond fails validation. These are product choices for
  the pilot, not Microsoft guidance.

| Rule | Default | Bounds |
|---|---|---|
| `absentFor` | 5 min, major, for a pinned critical scanner; off for unpinned unknown devices | 1 to 1440 min. Counts only for a device or slot that was known; persists first-absent time and boot epoch; recovery needs 2 healthy samples 30 s apart |
| `reconnectCount` | 3 completed present-absent-present cycles in 60 min, minor | N 2 to 20, window 5 to 1440 min; per device (strong serial only) or per port. First enumeration, function-child duplicates and boot or resume replay are not counted |
| `quietHours` | none | Site zone, start and end minutes, weekdays. Defers delivery only; never resets a timer or a count |
| `severity` | minor reconnect, major sustained critical absence, informational move | informational, minor, major, critical (critical only through an approved business-impact mapping) |
| settle and debounce | 15 s after a hint, 30 s after resume, 2 snapshots 10 s apart, at most 120 s | debounce 2 to 60 s, resume 15 to 300 s, parent-storm grouping 5 to 120 s |

States: `unknown`, `present`, `suspectAbsent`, `absent`, `recovering`; `problem` is separate (present, but failing). Durations
compare monotonic time within a boot and UTC across restarts; an implausible clock jump is clamped and marked uncertain. A
suppression has an expiry and a reason, and never erases evidence.

**Against flapping and storms at 8,000 cabinets.**
- **Agent.**
  - Notifications go to a bounded channel and hints are coalesced over 2 to 15 s, giving one topology walk per burst.
  - A full sweep runs every 5 minutes with per-cabinet jitter, and at once after resume or restart.
  - A hub or dock outage is one parent incident with a bounded list of affected children.
  - On overflow or timeout the agent reports `monitorDegraded` and rescans. Missing telemetry is never read as healthy.
- **Server.**
  - The incident key is (cabinet, rule, physical or port key, parent cause), and retries deduplicate on immutable IDs.
  - One open and one recovery per incident, with rate-limited updates and a capped child list (20 examples plus the exact
    count).
  - Many cabinets on the same dock, firmware or rollout correlate at the site without hiding each cabinet's state.
  - Rollups go up at heartbeat; an alert goes up on its threshold.

## The server's side of a control request

A control request (`service.control`, `process.end`) names an approved-list **entry key**, never a raw process ID or service
name. Step-up is bound to that exact entry, and every request writes one audit row with its outcome
(`server/src/console-api/control-routes.ts`). This takes the platform from "the cabinet would refuse" to "the platform can ask".

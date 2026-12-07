# Decided Questions

Questions first raised in [09-open-decisions.md](09-open-decisions.md) that the owner has answered, kept as they were
written. Code and specs cite them by heading. Newer decisions are in the [decision log](../platform/decision-log.md).

## Signing key location (needed by milestone 7, decide early)

Cloud KMS with hardware backing, or an offline key. Default: cloud KMS. Also decides where the agent certificate issuing key lives, needed by milestone 2.

**Decided 2026-11-23: offline keys, no cloud KMS** (the owner: avoid purchases where possible; decision-log D143). The release key stays
an offline key held by the operator outside the repository, used only on the machine that cuts releases. The agent certificate issuing
key becomes a production issuing CA made from an offline root, its key in a file on the server outside the repository, readable only
by the server's account. Not built yet: the server knows only the development issuing key (`server/src/runtime.ts:11`), which is why
the live agent API presents the development CA.

Milestone 7 built the signing for both cloud options without choosing between them: `agent/install/New-AgentRelease.ps1` signs with AWS KMS (`-AwsKmsKeyId`) or Azure Key Vault / Managed HSM (`-AzureKeyId`), through their own command-line tools, sending only the manifest's hash. **Still needed before the first real release:**
- which provider, and the P-256 signing key created in it, with only the build pipeline's identity allowed to sign;
- the key's public half committed to `contracts/trust/upgrade/upgrade-keys.json` (`agent/install/New-UpgradeTrust.ps1 -AwsKmsKeyId …` or `-PublicKeyFile …` writes it).

The provider question is still open, but the file is no longer empty: it holds one entry, "Release key (operator, October 2026)" — an
ECDSA P-256 public key (`contracts/trust/upgrade/upgrade-keys.json`). So agents built from the repository do accept an upgrade signed by
that key. What remains undecided is where its private half lives and that only the build pipeline may use it.

## Agent code-signing certificate (needed before the first real release)

**Decided (2026-11-07): our own publisher root, no bought certificate** (docs/spec/07-upgrade-channel.md "What the repository pins"). The installer pins the root and puts it in the machine's Root and TrustedPublisher stores; release 0.3.1 was signed this way. Kept below as it was asked:

Every agent binary must be Authenticode-signed, and the agent checks its own files and every release against one pinned publisher. Needed: the organization's code-signing certificate (from a public CA, or an internal CA whose root is installed on cabinets), and its exact subject common name and organization. They go into `contracts/trust/upgrade` with the CA's root (`New-UpgradeTrust.ps1 -PublisherRootFile … -PublisherCommonName … -PublisherOrganization …`). Until then, agent builds skip the self-check and say so in their log, and refuse every release at the Authenticode check.

## Fingerprint scanner hardware IDs (needed by milestone 1)

The USB hardware IDs of each fingerprint scanner model in the fleet. Find them in Device Manager on a cabinet, under the scanner's properties, Details tab, Hardware Ids. Default: start with the model on the test cabinet and add others as they turn up.

**No longer blocks anything:** they are set in the console, for the whole fleet, one client, one site or one cabinet. Until they are set, each cabinet finds its scanner automatically (the Biometric device). The scanner page lists the likely devices with a button to adopt one for the client. See "Device settings that follow the client" below.

## Sync connection ports (needed by milestone 1)

The ports cabinets use to reach the sync cabinet, so network.test can check them. Default: confirm with the dev team; until then, test only ping and DNS.

**No longer blocks anything:** they are set in the console, for the whole fleet, one client, or one site, with the site's address. See "Device settings that follow the client" below.

## Decided

- The diagnostic data is not patient data. No healthcare compliance review is needed for it; it is still handled as confidential client data.
- The authenticator code is asked at login whenever two-factor is on for the account.
- **Alerts (decided by the product owner after Milestone 6):**
  - **What is captured:** every event-log error that could cause problems on a cabinet, including the ones that commonly come before a drive failure.
  - **Severity decides where an alert shows.** Major alerts show on the home page and in the Alerts tab. Minor alerts show only when someone opens the cabinet. This replaces "minor alerts appear in the list" in 06-console-spec.md.
  - **Severity can be set per symptom.** Each mapping chooses its issue type and its own severity, so one issue (Drive failing) can be minor for an early sign and major for a real failure.
  - **Errors nobody planned for** stay in the Unrecognized list. There anyone can map them to an existing issue type, and an Admin can create a new issue type on the spot.

## Agent self-check (resolved)

04-agent-spec.md says the binaries are Authenticode-signed and that the agent checks the signature on its own files at startup, reporting any mismatch as a security event. (An earlier note here wrongly said the spec did not define it.) The product owner confirmed it is built with Milestone 7, alongside the signed updater.

## Load test (done; repeat before going wide)

The build plan asks for a load test of the agent API with 8,000 simulated agents polling before going wide. `server/test/load/agents.ts` does it with real certificates, held long polls, heartbeats, events and command round trips.

On one 4-core development machine shared by the server, the database and the load generator, 8,000 agents ran for 10 minutes with no failures: heartbeat p95 18 ms, command delivery p95 13 ms (details in server/README.md). CI repeats a 1,000-agent version on every push.

**Still to do (a rollout gate):** run it against the production hosting and database, with the load generator on a separate machine, once hosting is decided. The thresholds are in the tool (THRESHOLDS); confirm or change them.

## Milestones 8 to 12 (decided, October 2026)

Asked of and answered by the product owner; specified in 12-milestones-8-to-12.md.

- **Firewall default.** Each client has a firewall policy, all three profiles off by default, because that fixes most satellite-to-sync connection problems. Drift is shown and raises a minor alert; a person applies the policy with one click. The platform never applies it on its own (the product owner chose this over automatic enforcement).
- **Who may change the firewall.** Tier 1 and Tier 2, including no time limit. Allow-all inbound rules are no longer Admin only, since the same people may turn the firewall off.
- **Confirmation.** The product owner asked that single-cabinet fixes not slow staff down, and that bulk changes need a second confirmation such as the password. Adopted, with one addition recommended to and accepted by the owner: rare changes that can strand or alter a cabinet (static IP and DNS servers, packages, driver removal, firewall restore) keep the authenticator code. Every account needs an authenticator at sign-in.
- **Watched services.** Tier 2 and Admin choose them; the broker restarts them; 3 failed restarts in a row raise a major alert. The broker never starts a disabled service, never changes a start type, and never starts remote-access services.
- **Health checks.** Collected by the agent itself once a day (a `health` event) rather than by commands the server issues at night, so no command is ever issued without a person behind it.
- **Network lookups.** network.resolve accepts any host name but queries only the DNS servers configured on the cabinet; traceroute keeps the four fixed target kinds, so the platform still cannot be used to map a client's network.

## Before milestone 11 (decided, October 2026)

Asked of and answered by the product owner; specified in 12-milestones-8-to-12.md under "Milestone 11 additions" and "Console redesign".

- **Installing Windows updates.** Tier 1, Tier 2 and Admin, with one click; the confirmation says updates can take a long time. Security and quality updates only: never Windows version upgrades, and never drivers from Windows Update (drivers come from the software library). Updates come from Microsoft or the client's WSUS through the Windows Update Agent, never from the platform.
- **Restart after updates.** Never automatic. The cabinet shows "restart pending" and a person restarts it now or schedules it.
- **Restarting a cabinet.** Every role, Tier 1 included (the owner, 2026-11-04: "everyone can restart since it's a common fix"; D28); a shutdown stays Admin only. Confirmed with an authenticator code bound to the parameters, as the operations catalog and the table under "Support actions" below say. (The 2026-10-10 answer read "all tiers, one click"; the code was kept, D28.) Now or after a delay of up to an hour, one cabinet at a time. Most cabinets already restart on a routine; the platform shows the pending-reboot state alongside.
- **Bulk updates.** Allowed for a client or a site, confirmed with the password like the bulk firewall policy, up to 200 cabinets.
- **No bulk restarts** (the owner's decision, 2026-10-29, replacing the earlier "bulk updates and restarts" answer): "Restarts shouldn't have bulk restarts for security." A restart is sent to one cabinet at a time from its own page, never as a fleet job or a client/site bulk action. `system.restart` stays out of the fleet job operations; `server/test/fleet-jobs-no-restart.test.ts` keeps it out. **Narrowed by the owner on 2026-11-15:** "Narrow for schedualed reboots." The prohibition is unchanged for *ad-hoc* restarts and for job operations — nobody restarts a site from a button, and the guard test stays green and keeps its meaning. What the owner added is a **schedule**: a restart window set per site, with the sync cabinet commanded first and its satellites held until it has reported back, a cap on how many restart at once, a confirmation bound to the parameters, and an audit trail naming who set it. The schedule is a facility of its own, not an entry in the job operations; its exact bounds (window, cap, ordering, what happens when a cabinet does not come back) are the schedule's spec. **Bounds chosen 2026-11-23** (decision-log D144): a window per site set by an Admin (days, a start in the site's time zone, 30 to 240 minutes); each sync cabinet first, its satellites only once it reports a new boot time, at most 5 satellites at once (1 to 10); step-up bound to the window's parameters; every restart and outcome audited; a cabinet not back within 15 minutes stops the rest at that site and raises a major alert; paused, read-only and offline cabinets are passed over.
- **Cable or switch-port faults.** No packet capture. The diagnosis shows a physical-layer finding when the evidence supports it (no link, a gigabit port linking at 100 Mbps or less, rising receive errors, link up/down events), each paired with what to do. Every finding comes with its fix.
- **Accounts.** Admin can do everything Tier 2 can, plus enrolment and user management (already so). A new account and an Admin password reset both force a new password at the next sign-in (already so; kept under test).
- **Console redesign.** The product owner's brand: Midnight Navy and Electric Cyan, a dark interface, with status colours green, amber, red and blue, always with a text label. Tokens are centralised; existing workflows and security controls are kept.

## Emergency offline access (milestone 14)

Design: [14-emergency-access.md](14-emergency-access.md). To decide before it is built:

1. **How the credential reaches the customer.** A signed credential is about 125 characters (about 25 groups of 5), too long to read aloud comfortably. Options: the technician texts or emails it and the customer types or pastes it (proposed), read aloud in checked groups, or a file on a USB stick. A shorter code would need a shared secret instead of a signature, which the requirement rules out.
2. **Who may grant each level.** Proposed: Level 1 and 2 by Tier 1 and up, Level 3 by Tier 2 and up; each with an authenticator code.
3. **Time limits.** Proposed: a challenge lasts 30 minutes; a session up to 60 minutes (Level 1 and 2) or 30 (Level 3).
4. **When a cabinet counts as offline.** Proposed: no contact with the server for 5 minutes.
5. **Reconnection.** Proposed: reconnecting ends the emergency session; support carries on from the central console.
6. **The signing key.** A dedicated key on the server: held in a cloud key service (proposed) or in a file on the VPS outside the repository.
7. **New operations for Level 3.** Renewing a DHCP lease is now in the catalog (`network.renewLease`); restarting an approved application is not, and adding it needs a signed agent upgrade. Approve or leave out.
8. **Notifications.** Today Admins see security alerts in the console. Email or text notifications are not built; say whether they are needed.

## Rolling back Windows

- Added `updates.uninstall` (roll back one installed update by KB number, never restarts). It does not roll back a whole Windows version (the "Go back to the previous version" feature) or use System Restore points: those are larger, harder to undo and need a decision on which cabinets may use them. Open: do you want either, and who may run them?
- `wusa.exe` is now on the list of programs the broker may start (`pnputil`, `msiexec`, `netsh`, `tzutil`, `w32tm`, `wusa`).

## Agent communication cadence (October 2026)

The owner asked for the cheapest communication that still delivers commands within seconds and detects offline cabinets within about 5 minutes. Protocol 1.1 (03-protocol.md) keeps the 25-second long poll as presence and NAT keepalive, moves the heartbeat to every 5 minutes by default (server-directed), and adds leased delivery, durable results, admission control and paced catch-up. Still open:

- **Outbound proxies.** Some clinics may require one. Proposal: an explicit proxy setting in the agent's configuration (HTTP CONNECT only, no automatic discovery), with mutual TLS end to end through the tunnel. Not built until a clinic needs it.
- **A cabinet clock that is far off** (a dead CMOS battery) fails certificate validation, so the agent can never report it. Proposal: tolerate a not-yet-valid or expired server certificate only to send a time report, never commands. A security decision; not built.
- **Certificates of cabinets switched off for over 60 days** expire and need a new bootstrap token. The server now raises an alert a week before an unrenewed certificate expires.
- **The poll's `ack` query string has no contract schema yet.** The server checks it strictly in code (only `ack`, at most 50 GUIDs, comma-separated, anything else 400). Proposal: add `envelopes/commands-request.schema.json` to the contracts so the agent and server share it.
- **Pacing is set in the settings table only** (`agents.heartbeatSeconds` 60–900, default 300; `agents.pollSeconds` 15–110, default 25; `agents.eventsPaceMs` 0–60000, default 2000). The console's settings contract has no fields for them yet. Under load the server raises the events pace (×4, at least 10 s).
- **A re-offered command answered "replayed"** by an agent without a stored result is taken as the acknowledgement, not the outcome; the command then expires as unanswered unless the real result arrives.
- **A command acknowledged but not yet stored** is lost if the agent process crashes in between (it is not offered again because it was acknowledged); it expires on the server and the console shows it as expired. Proposal if this matters in practice: acknowledge only once the command is in the agent's durable queue.

## Operations telemetry and alerts (October 2026)

Decided by the owner: no email features of any kind. The platform counts its own health (docs/platform/operations.md) and raises operations alerts through the security alert mechanism; nothing is sent out. Choices made where the spec was silent:

- **The database account cannot see `sys.master_files`, msdb or volume statistics by default**, so the size guard reads `sys.database_files`, and free disk and backup age show "unknown" (and raise nothing) until the host admin grants `VIEW SERVER PERFORMANCE STATE` (2022) and `SELECT ON msdb.dbo.backupset` to the application's login. *Owner to decide whether the compose kit should grant them.*
- **Thresholds**: database 70% and 85% of the Express limit (no alert on editions without one); free disk below 10% or 5 GB; no backup within 36 hours (or none recorded when msdb is readable); certificate authority within 60 days of expiry; 5xx spike = 20 or more server errors and 2% of requests over 5 minutes; shedding = more than 5% of requests turned away in each of 10 minutes (minutes with under 20 requests do not count). All are constants in `ops-health.ts` and `ops-meter.ts`.
- **Size, disk, backup and CA alerts close themselves** when the condition is gone (audited as `security_alert.auto_resolve`); error and shed alerts stay open until an Admin closes them.
- **Agent faults are reported as codes** in `agent_status` events (`check` and `code` fields, e.g. `loop_restart` / `heartbeat`, `renewal_failed` / `http_503`), at most once an hour per code. Update failures were already reported by the upgrade status; event-queue losses already existed.
- **Pacing settings** (heartbeat, poll length, event pace) are editable in Admin -> Settings; values read from the table outside the ranges are clamped, no longer replaced by the defaults.

## Approved applications: who approves, and what an empty list means (October 2026)

The control half of milestone 10 (`docs/spec/13-roadmap.md`: `process.end` and `app.restart` "with a per-client allowlist") needs a list of exact programs per scope. `contracts/schemas/console/approved-apps.schema.json`, migration `0006_approved_apps.sql` and `server/src/services/approved-apps.ts` build it as a scope setting beside the watched services: one JSON column per level, the fleet default as one settings row, the most specific level with a list winning whole.

- **Server administrators only**, not Tier 2 and up, although the spec's milestone 10 wording is "an admin". Everywhere else, changing a client's, site's or cabinet's own list is a Tier 2 action with a confirmation click; the fleet default is Admin only. A program the platform may start, stop or restart is an owner's decision, and the list is the thing a lost Tier 2 session would most want to widen. Say if a Tier 2 account should be able to propose a list that an Admin approves.
- **An empty list is a level of its own**: it approves nothing at that level and still wins over the level above. `entries null` instead removes the level's list, so the level above applies. The spec does not distinguish the two, and the console's editor needs to show them differently.
- **A request will name the entry's key** (`app:<name>`), never a raw PID, a service name alone or a command line. A PID may point at the thing (to read its image path) but cannot be the stored identity, because Windows reuses PID numbers.
- **Enforced end to end:** the list is stored, resolved and audited; it reaches the cabinet on the heartbeat and the cabinet refuses before Windows is asked (`agent/src/Cabinet.Agent.Core/Services/ApprovedApps.cs`, the section below), and the console page that edits it is built (`server/src/console-api/service-routes.ts`).

### The cabinet's own copy is now the gate, and what about it is deliberate (October 2026)

The list reaches the cabinet on the heartbeat and the cabinet now refuses before Windows is asked: `agent/src/Cabinet.Agent.Core/Services/ApprovedApps.cs` re-validates every entry it is sent, `ServiceRules` re-reads the service's registered program on each request, and `ApprovedProcessEnd` reads the program running under a process ID inside the broker — the process that holds the administrator rights. It arrives through the settings file the network service already writes, which the broker re-reads when its length or write time changes, so a console change takes effect without restarting the broker and no new pipe carries it.

- **The watcher acts on the watched list only for approved services (changed 2026-10-25, owner: setup must be secure).** `ServiceWatcher` now asks the same approved-list check as service.control before it starts a watched service. A watched service that is not approved (or whose registered program no longer matches its entry) is reported with the existing `refused` watch state and is never started; watching a service is no longer a way round the list. No new contract value was added: the console shows it as "Never touched by the agent". Say if it should get its own state and alert (a contract change).
- **service.setStartType asks the list when the change would let a service start (2026-10-25).** Automatic, automatic (delayed), and lifting Disabled to Manual need the service on the approved list, the same check as a start; lowering a start type (to Manual or Disabled) starts nothing and needs no entry.
- **An application is pinned by its path, not by its publisher.** The entry has no field for a signing certificate, so a program whose file is replaced at the same path still matches. An optional publisher thumbprint, checked with `X509Certificate.CreateFromSignedFile`, is the next step if that gap matters; it also has to answer for the in-house programs nobody signed.
- **A settings file that is missing, oversized, corrupt or contract-invalid approves NOTHING (changed 2026-10-25).** The broker used to keep the last good list; it now fails closed, because a list it cannot read now is not one it can vouch for. The file's size is checked before it is read (256 KB cap). A cabinet whose file is damaged stops starting, stopping and ending approved programs until the next heartbeat answer rewrites it.


## Installing the agent: one installer per cabinet (October 2026)

The Setup page makes `Install-CabinetAgent.cmd` for one cabinet. It carries the server address, the platform CA, both package hashes and a one-time token, picks the 32-bit or 64-bit package by asking Windows, and runs on the built-in Windows PowerShell 5.1. The pasted command block, `token.txt` and `platform-ca.pem` are gone from the page.

- **Unsigned builds are the build's statement, not a default.** The installer passes `-AllowUnsigned` only when the package folder holds the `UNSIGNED-DEVELOPMENT-BUILD` marker the Docker build writes, and never when `NODE_ENV=production`. A signing pipeline leaves the marker out.
- **Accepted residual risk.** The installer is double-clicked from a folder the operator's own account can write (Downloads, a USB stick). Code running as that same account, without elevation, could change the file between the double-click and the moment the elevated part reads it. UAC is not a boundary against same-user code, and no file run from a user-writable folder can close that. What the installer does close: once elevated it works only in a new folder that only SYSTEM and Administrators can change, and it hashes the copy it unpacks, so a package swapped after the check is never the one installed.
- **The token in the file.** Like the `token.txt` it replaces, it works once, expires in 7 days, and the cabinet still waits for an Admin's approval. The installer deletes itself after a successful install.
- **Uninstall** is left on the cabinet at `C:\Program Files\Mashura\Uninstall-CabinetAgent.ps1`, outside the program folder an upgrade replaces.

## Approved programs: what counts as control, and what the server enforces (October 2026)

Decided with the owner: only programs on the approved list are watched or restarted. Changes made after an adversarial review:

- **Starting, stopping and starting at boot are all control.** `service.control`, `service.setStartType` and `process.end` need an approved target and an authenticator code bound to the parameters, whatever the catalog says. Lowering a start type is control too, since it stops the service at the next boot. That makes `service.setStartType` a code action for an approved service only. Runbooks can no longer offer it as a one-click fix, and existing runbook steps that use it are refused when run.
- **Watched services are filtered on the server.** A service on a watched list that the approved list does not name is never sent to the cabinet. Agents built before the watcher checked the list start whatever they are told to watch.
- **A damaged list is shown as damaged.** The heartbeat and the control check read the stored lists the same way: a damaged level denies everything and is never read as "not set". The console says so and lets an Admin replace it.
- **The console edits every level, the cabinet's own list included (owner, 2026-10-31).** Admin > Approved programs sets the fleet, a client, a site or one cabinet. A cabinet usually has its own list only because a replacement took over the old cabinet's, and that list wins over every level above, so without an editor a damaged one could not be fixed. A refused control says which case it is (no list anywhere, damaged, empty, or not on it) and names this page.
- **Process paths are compared without regard to case**, as Windows and the cabinet do.
- **The cabinet repairs its list file.** If the file is missing or damaged, the next heartbeat answer rewrites it, even when the server's list did not change.
- **Known and accepted:**
  - A service entry also allows ending its program's process. `svchost` and the platform's own processes stay protected by the agent's refused list.
  - An unquoted service image path with spaces is matched as written. Planting `C:\Program.exe` needs administrator rights.
  - The USB policy writes are now Admin-only and need a code, but no route calls them yet.
- **Signing the list:** decided on 2026-10-26; see "Signing the approved list" below.

## Small fixes from the audit of 2026-10-26 (October 2026)

- **Missing database objects (findings S7 and F2).** Migration `0010_missing_objects.sql` adds what the code already used:
  - The `audit_head` procedure. The audit check can now see when the newest entries were deleted.
  - The `filefacts_paths` column on clients, sites and cabinets, with the same 32-entry check as the approved programs (dropped by 0039, D150).
  - The issue types `app_version`, `usb_flap` and `usb_dependency`, so those alerts can open.
- **Error messages (finding F3).**
  - "Someone else claimed this alert" no longer reads "Cabinet already set up".
  - Messages for actions only an Admin can take now send people to an Admin, not Tier 2: resuming writes, approving another Admin's package or baseline, and resetting an authenticator.
- **The stale agent test (finding F4)** now looks for the agent's current log line.
- **Development builds are marked.**
  - An agent built to accept agent upgrades whose programs are not code-signed (`AllowUnsignedDevelopmentUpgrades` with no publisher compiled in) says so in its heartbeat (`unsignedUpgrades: true`).
  - The console shows "Test build" in the fleet list, plus a warning on the cabinet's page.
  - Production builds never send the field.
- **Accepted limits** (from the review of #94):
  - **The test-build mark is advisory.** It shows what an agent says about itself. An agent that leaves the field out, including one an attacker controls, shows nothing. The protection is that production builds cannot install unsigned programs at all; the mark only helps spot a development build left in the field.
  - **No anchor is not a failure.** A database with no `audit_chain_head` row reads as "no anchor" rather than as a failed check. Every migrated database has the row (0001 seeds it), and the audit check records `anchored: false` in its own entry when it is missing.
  - **The column checks only count entries.** The `entries[32]` check on `approved_apps` (and `filefacts_paths` until 0039) passes a value whose `entries` is not a list at all. The contract and the services reject that; the column check is a size cap, not a shape check.

## Fingerprint scanner per client (2026-10-27)

The owner's decisions (05-server-spec.md "Fingerprint scanner per client"):
- **Switching the scanner on does not bypass the signature.** The scanner's service is added to the client's approved list as a change waiting for the Admin's offline signature (when signing is on); the scanner shows "Waiting for the approved-list signature" until then.
- **Existing clients start on**, keeping today's behaviour; a new client chooses at its first approval.

Choices made in building it (confirm or change):
- Switching the scanner off takes its service off the client's watched list but leaves it on the approved list, because removing it would need a signature and an approved service that nobody watches does nothing.
- USB device policies (usb-policy.ts) are separate, explicit per-device settings and are not changed by the scanner switch.
- The agent's own off switch needs agent 0.3.1. Until a cabinet runs it, the cabinet keeps looking for a scanner, and the server stores its scanner events without opening alerts.

## Baselines at enrollment (2026-10-27)

The owner's requirement: approval requires a baseline decision, and a cabinet shows "Baseline required" until a baseline is in force (15-baselines-and-config.md "Baselines at enrollment").

Choices made in building it (confirm or change):
- **Attaching skips a second review.** Attaching copies an already approved version to the site as approved, decided by the approver with the approval's authenticator code. The content went through the two-person rule once, in its own scope. A captured draft always goes through the two-person rule. The command line's `approve --baseline <versionId>` attaches with no authenticator code: it runs on the server with the operator's own access, the same trust that lets it approve at all.
- **"Use the baseline in force" ignores model baselines** at approval time, because the cabinet has not reported its model yet. The approval says when model baselines exist.
- **Existing cabinets are not migrated.** They show "Baseline required" by the same rule as new ones whenever no approved baseline applies; they have no enrollment decision on record.
- **The server's own callers may leave the decision out** (tests and tools call the service directly); the console route and the command line cannot.
- **A capture over 5,000 items** is marked failed instead of retried on every upload, and the cabinet says to capture one by hand.

Settled for the next enrollment step: see "Site policies at first approval" below.

## Site policies at first approval (2026-10-27)

The owner's decisions (05-server-spec.md "Site policies"):
- **Firewall and time zone are inherited fleet → client → site.** The firewall policy gained a site level; the time zone gained client and fleet defaults. The network standard stays per site, because gateways and DNS servers differ at every site.
- **The approval pre-fills, the approver confirms.** Nothing blocks an approval for a missing policy.

Choices made in building it (confirm or change):
- **Keeping the pre-filled value stores nothing on the site**, so a later change to the client's or fleet's value still reaches it. Only a value the approver changes becomes the site's own.
- **Who sets what:** a site's firewall policy is an Admin's with an authenticator code, like the client's; a client's default zone is Tier 2's, like a site's zone (no code); the fleet default zone is an Admin's.
- **Site standards** ("Use this cabinet's settings") now set the site's own firewall policy, not the client's, so adopting one cabinet's settings no longer changes every site of the client.
- **The network standard is not part of the approval**: a pending cabinet has reported no network, so there is nothing to pre-fill it from. The site page offers it from the first report.
- The issue type's name "Firewall differs from client policy" is unchanged (Admins may have edited it); its resolution now reads "The firewall matches its policy again."

## Sync cabinets in bulk jobs (2026-10-28)

The owner's decision (13-roadmap.md "Fleet operations", "Sync cabinets last"): sync cabinets go last, after every satellite in the job checked out; if a satellite failed, the sync cabinets are skipped with the reason.

Choices made in building it (confirm or change):
- **Every job operation**, not only network and firewall ones: the rule is simple to state and costs only order (a time-zone job runs its sync cabinets last too).
- **Only satellites hold sync cabinets back.** A standalone cabinet that fails does not.
- **A satellite that was skipped** (offline, read-only, already right) does not hold them back: it was not changed, so it says nothing about the change.

## Sync cabinets: bulk firewall apply and the change warning (2026-10-28)

The owner's decisions (module 37):
- **The client/site bulk firewall apply stays as it is:** a firewall change applies to all cabinets, sync cabinets included, together. Only fleet jobs order sync cabinets last (13-roadmap.md "Sync cabinets last").
- **The extra confirmation is a warning, not another step:** every change confirmed on a sync cabinet's page names its satellites (the first ten by name, then "and N more"). Built in the two confirmation dialogs, so every change on that page carries it.

Noted (the owner's words): when cabinets are off, the client must turn the sync cabinet on first, so the satellites can connect. Closed on 2026-10-29: restarts never become job operations ("No bulk restarts" above), so there is no restart order for the platform to keep; a person restarting cabinets one at a time keeps this order.


## Diagnostic modules and clients (2026-10-29)

The execution plan (docs/spec/18-built-designs.md §2, item 1) listed clients among a module's applicability fields. The module contract as built (`contracts/schemas/diagnostics/module.schema.json`) leaves them out: modules live in the repository, where client IDs do not belong, and decision 5 there (one organization, no per-client split) points the same way. Applicability narrows by role, architecture, Windows build, manufacturer and whether a scanner is required.

Answered by the owner (2026-10-29): no. Every module applies to every client's cabinets, narrowed only by the module's own applicability. Nothing per client is built.


## What opens an incident (2026-11-03)

The spec and the execution plan define the incident record but not what creates one. Answered by the owner (2026-11-03): a diagnosis
that finds a problem opens it; later runs add to it and a clean run closes it. Built; details and limits in docs/platform/decision-log.md, D16.


## Drive risk classes: what is configurable (2026-11-03)

**Removed 2026-11-25 (D152).** The owner keeps free space only: the platform no longer reads drive health (SMART), keeps no drive history, raises no drive-risk alert and has no drive thresholds. The free-space forecast stayed and ran from the daily job until 2026-12-07, when a threshold alert on every drive replaced it ("Low disk space on every drive" below, D187). An agent before D152 still sends its SMART report and `smart_warning`; both are accepted and ignored until the agent drops them (plan item 4.16). What follows is the record of what was built.

The roadmap asks for Healthy, Attention, High risk, Critical and Unknown "from configurable rules" without saying what is configurable. Answered by the owner (2026-11-03): an Admin sets the thresholds, with defaults that follow the common drive-maker and field-study metrics. Built; details in docs/platform/decision-log.md, D18.

## How short is a short uptime (2026-11-04)

The roadmap's agent monitors raise an event on a "short uptime" without saying how short. Set to under 20 minutes, worked out from the existing reboot-loop rule (3 starts within 60 minutes), not measured; a constant the owner can change. Built; details in docs/platform/decision-log.md, D20.

## What opens and closes a crash incident (2026-11-04)

Engine part 5b needs crashes to open incidents, which the spec does not define. Answered by the owner (2026-11-04): a blue-screen or reboot-loop alert opens one incident per cabinet, later crash alerts join it, and it closes when all its crash alerts are resolved; the same alert is shown once with how many times it occurred, never once per occurrence. Built; details in docs/platform/decision-log.md, D21.

## Fleet-wide patterns (2026-11-04)

The spec flags the same issue at one site within an hour; it does not say when a problem across many sites becomes one alert. Answered by the owner (2026-11-04): the same problem at 5 or more sites within 24 hours raises one fleet alert, with a report of the clients, sites and cabinets affected and what they have in common; it must cover reboot loops across many sites; both numbers are Admin settings. Built; details in docs/platform/decision-log.md, D22.

## How people hear about a fleet-wide problem (2026-11-04)

Answered by the owner (2026-11-04): console only. Every signed-in console gets a red banner, a sound and a desktop notification within seconds of a fleet pattern opening; nothing is sent outside the platform, keeping the October no-email decision. Built; details in docs/platform/decision-log.md, D23.

## Which fleet problems ring the alarm (2026-11-04)

D23 made every fleet pattern ring every open console, which also rang for minor warnings. Answered by the owner (2026-11-04): major problems ring as soon as they open; a minor one is listed quietly and rings only once it reaches a number of sites an Admin sets (20 by default). Each report also says what to do: the runbook for a known issue, or how to name an unknown error. Built; details in docs/platform/decision-log.md, D25.

## Who may restart a cabinet (2026-11-04)

Answered by the owner (2026-11-04): everyone may restart a cabinet, since it is a common fix; services should be restartable (they already are, Tier 2 for approved services). Built: `system.restart` is open to Tier 1, keeping the authenticator code; shutdown stays Admin only; no bulk restarts. Device-level restart (one hardware device) is not built: the answer was about the machine. Details in docs/platform/decision-log.md, D28.

## Should the agent send an application crash's faulting module and exception code (2026-11-07, decided)

Application crashes are now grouped by program (D29). The agent sends only the first line of an event's message, and for an Application Error 1000 the faulting module and exception code are on later lines, so they never reach the server. Two crashes of the same program for different reasons (say, a bad driver and an out-of-memory) therefore share one alert. **Recommendation:** the agent sends those two values as event fields for Application Error 1000 only, as it already does for Kernel-Power 41 (D19), with each value bounded and checked against the event schema; the server then adds them to the signature and the title. It needs an agent release and a test on a real cabinet. **Answered by the owner (2026-11-07):** go with the recommendation, with the reasons recorded. Decided as D30 in docs/platform/decision-log.md. The agent side reaches cabinets with the first signed release after F1.

## Automatic closes not yet on the audit chain (F4, November 2026, done)

The closes found in review of #174 are all on the chain now, through `closeAutomatically` (docs/spec/05-server-spec.md "Alerts"):
the alert fold's resolve, a cabinet heard from again, a healed reboot loop, a clock that came right, a firewall matching its policy, file
versions matching the baseline, a network diagnosis clearing it, a regrouped alert, and a USB incident whose condition is gone. A security
alert clearing itself (`ops-health.ts`) was already audited, as `security_alert.auto_resolve`. `server/test/audit-sweep.test.ts` keeps it so.

## What a cabinet's role expects (F7, 2026-11-07, decided)

Asked whether a role template is keyed by the three cabinet roles (sync, satellite, standalone) or is a named template an Admin creates
and assigns, the owner chose the three roles. Built: a `role` baseline scope between the fleet's and a model's (docs/spec/15-baselines-and-config.md
"Baselines"), counted at enrollment. Details and reasons in docs/platform/decision-log.md, D33.

Still to build in F7, each its own piece: expectations for processes (built 2026-11-26 in the server and contracts, decision-log D155: category `processes`, `present` with optional CPU and memory limits or `absent`, judged against the latest stored `processes.list` answer; the console adds and shows them, D156) and for scheduled tasks (a healthy last run, which
needs F9's task fields from the agent; their shape decided 2026-11-23, decision-log D142: items of the role baseline, judged against
the cabinet's latest stored `processes.list` and `startup.list` answers, shown in the Differences view, never an alert; a task's existence and state can already be expected through the `tasks` category); the fleet comparison "which cabinets of this client differ from their role" (F7.R3, built: the Differences view narrows by role and by the level a difference comes from); and reading
watch lists, expected processes and drivers only from the template (F7.R4: watched services built, from the role baseline's required
services, decision-log D34; expected processes and drivers come with the process and driver expectations).

## How a site installer is bounded (F6.R1, 2026-11-07, decided)

Asked how one installer for several cabinets of a site should be bounded, the owner chose the recommendation: the Admin sets how many
cabinets it is for (1 to 100, default 10) and for how long (1 to 30 days, default 7); it stops at either limit, can be revoked early, and
each use is audited. Built as described in 02-security-model.md "Control 4". Details and reasons in docs/platform/decision-log.md, D35.

Still to build in F6, each its own piece: approving a batch of pending cabinets in one action (R2, built: decision-log D36), "apply this site's standards" as a
saved action (R3, built: decision-log D37), bulk create and import of clients, sites and cabinets (R4, built for clients and sites: decision-log D39; cabinets arrive through R1 and R2), and the console showing where each inherited setting came
from (R5, built: decision-log D38; no question for the owner, since inheritance at read time was already the rule). The installer's unattended switch and its machine-readable result, and re-running it on an enrolled cabinet, are agent-side
work and wait for the agent build.

## Per-client databases (F21.R5, 2026-11-09, decided 2026-11-23)

Every client's data is in one database. The line it would split along is written down and tested (docs/spec/01-architecture.md
"Per-client databases: the path", decision-log D62). Asked whether any client needs a database of its own, the owner chose one
database for the fleet (decision-log D141). The second half of F21.R5, the connection resolved per client, is not built: with one
database it would change nothing. The path stays documented and tested, so a later reversal starts from it.

## Who owns the setting columns of clients, sites and cabinets (F21.R2, 2026-11-18, decided)

Asked how to handle the last 32 entries on the ownership debt list, which are mostly feature modules setting their own column on a
client, site or cabinet, the owner chose the recommendation: column owners. Each setting column names the module that owns it
(`sites.time_zone` belongs to `time.ts`), and the ownership test checks that every `UPDATE` sets only columns its file owns. Creating,
removing and renaming a row stay with the table's owner (`admin.ts` for clients and sites, `cabinets.ts` for cabinets), so those
writes still move behind them. The alternatives were moving every write into `admin.ts` and `cabinets.ts`, which would make them hold every
feature's rules, or accepting the writers as exceptions, which would stop anything checking which module sets which column
(decision-log D118).

## Which attributes a fleet incident compares (roadmap module 11, plan item 2.3, 2026-11-26, decided)

Taken on the owner's standing instruction: the recommended choice, recorded in docs/platform/decision-log.md, D157.

- **Compared:** the model (manufacturer and model), the Windows build (from each cabinet's latest stored `system.info` answer), the
  BIOS version and the agent version.
- **Where:** the fleet crash incident and a fleet pattern's report. Each value is counted among the affected cabinets and among the
  others, and stands out under the rule the change comparison already uses (D22).
- **Stored:** the BIOS version is kept on the cabinet beside its model (migration 0041), from the reports that already set the model.
- **Not yet:** the installed drivers and updates the cabinets share, which are read from packed configuration versions, are the next
  piece.

## How rollouts are targeted, batched and permitted (the owner, 2026-11-26, decided)

Asked by the owner, not left open: the software library deploys packages, driver files among them, to chosen cabinets by client
and site in batched rollouts, even to a single cabinet. Agent upgrades work the same way, so both get proper canary rollouts. And it
is "an ability that can be given permission to execute": a Tier 1 person can run one if an Admin grants it.

Recorded in docs/platform/decision-log.md, D160, and planned as items 2.11 to 2.14 of docs/platform/plan-to-completion.md.
- **One engine** for agent releases and library packages.
- **The target and batches:** the target is one cabinet, chosen cabinets, a site or a whole client. Batch 1 is a canary the person
  names; later batches are a size or a share.
- **Unchanged:** the success gate, the automatic pause on failures, the step-up on every action, and the cabinet's own checks of what
  it installs.
- **Who:** Admins, and anyone an Admin grants "can run rollouts".

## The change watch, the library beyond drivers, and the prune pass (the owner, 2026-11-26, decided)

Asked by the owner and taken on their standing instruction: the recommended choices, recorded in docs/platform/decision-log.md, D165,
and planned as items 2.15 to 2.17 and 4.17 of docs/platform/plan-to-completion.md.
- **Change watch:**
  - **Watched:** every change a cabinet receives, for 72 hours.
  - **Compared:** with the same cabinets' 7 days before it, and with the target's cabinets not yet changed.
  - **Judged:** by a one-sided Fisher exact test and D22's margin.
  - **On a signal that stands out:** the rollout pauses and a fleet pattern with a report opens.
- **The library:** adds `.msu` updates and file packages for named destinations, signed with an offline platform key and never run.
  There is still no general file transfer, EXE installer or script. Spec 00, 02, 04 and 05 change when it is built.
- **The prune pass:**
  - generated files are no longer committed;
  - dead code and stale docs are removed;
  - every growing table has its pruning;
  - the new paths get a security review.

## The approved plan and capability reporting (the owner, 2026-11-30, decided)

The owner approved the revised plan to completion with eleven decisions, recorded in docs/platform/decision-log.md,
D167, and in docs/platform/plan-to-completion.md, which replaces the earlier numbering: item numbers such as 2.15 or
4.17 above refer to the plan before it.
- **Capability reporting (item 0):** each agent reports what it can run and where. The server refuses work a report
  does not cover, and an agent that sends no report is held to what agents had before reports began.
- **Cases:** nothing is stored about them; they live in Salesforce.
- **Email:** none.
- **Packets:** connectivity checks replace packet capture.

## Abilities an Admin grants (plan item 1.1, 2026-11-30, decided)

Taken on the owner's approval of the plan, and recorded in docs/platform/decision-log.md, D168. An Admin grants a person
of any role an ability for every client or for named clients. The server checks it for every client the work reaches,
before it starts and again before each batch. A withdrawn ability pauses running work. Run rollouts is the first one
enforced; the others are enforced by the plan items that build the work they allow.

## Which work waits for an approval (plan item 1.2, 2026-11-30, decided)

Taken on the owner's standing instruction: the recommended choice, recorded in docs/platform/decision-log.md, D169.
- **Covered:** only the work the plan adds: rollouts, library packages, actions and SQL. Today's single cabinet
  commands do not wait.
- **When it waits:** a Tier 1 without the skip-approval ability for its risk waits for a Tier 2. Anyone below Admin
  who targets a whole client or the fleet waits too.
- **An Admin's own work does not wait:** a one-Admin deployment would otherwise deadlock, and it already takes a
  code, a canary and the automatic pause.

## The batch engine's first part (plan section 3, 2026-12-01, decided)

Taken on the owner's standing instruction: the recommended choice, recorded in docs/platform/decision-log.md, D172.
- **A satellite canary whose sync cabinet is outside the rollout** is allowed. The plan refused it, but that would make a one-cabinet
  job on a satellite impossible, and a sync cabinet outside the rollout is not being changed.
- **"Back" after a sync cabinet's change** means in contact again, until plan section 5 reports which services must be running.
- **A batch that ends below its rate** with a new failure pauses, and a resume accepts it, instead of waiting for good.
- **Sync first** applies to agent upgrades and library packages; fleet jobs keep sync last until the owner moves them.

## Building and signing actions (plan section 2.1, 2026-12-01, decided)

Taken on the owner's standing instruction: the recommended choice, recorded in docs/platform/decision-log.md, D173.
- **Risk follows the single-cabinet confirmation:** high where a code is asked, a change where a click is asked. A step's bound
  arguments can only raise it; none of today's operations needs more than that.
- **Fleet-wide means read only.** The plan has each destructive step declare whether it may run fleet-wide, but the owner's
  decision 1 already stops every change at one client, so no per-step declaration is kept.
- **Not offered in an action yet:** a fixed IP address, ending a process, a structured firewall rule, firewall restore, and
  uninstalling an update or a driver. Each needs a value one cabinet has or a structure the builder does not edit; they stay
  on the cabinet's own pages.
- **Only Admins build and see actions** until running them (plan section 2.2) adds the runners' view.

## Running an action (plan section 2.2, 2026-12-02, decided)

Taken on the owner's standing instruction: the recommended choice, recorded in docs/platform/decision-log.md, D174.
- **One cabinet first.** Running an action on a site, client or the fleet goes through the batch engine (section 3) and is the
  next slice; this PR runs an action on one cabinet, which the cabinet and site views both need first.
- **Risk picks the ability and the approval.** Running needs Run read / change / high-risk actions by the action's risk. A Tier 1
  running a change or high-risk action waits for a Tier 2 unless they hold the skip ability for that risk; a Tier 2 (the approver)
  and an Admin run it directly, exactly as a rollout decides (D169). A read action never waits, and runs even while writes are paused.
- **The approved-programs list still guards service control**, exactly as a single command.
- **Steps run one at a time**, the next sent when the last answers (by the recorded result, and a minute sweep as a safety net);
  a step that fails, is refused or times out stops the run there.

## Low disk space on every drive (plan PR 1, 2026-12-07, decided)

The approved plan said every drive already reports its free space. It did not: the agent sent only the system drive's free percent,
in its load samples. Asked, the owner chose (2026-12-07) to have the agent report its drives.

- **The agent sends each fixed drive's size and free bytes** in the heartbeat's `health.volumes`, about once an hour: up to 8 drives,
  each a letter and two whole numbers. It is a plain Windows read that needs no rights and is not an operation; nothing new runs on
  the cabinet's behalf.
- **The server keeps the latest reading per drive** (`cabinet_volumes`), replaced whole by each report in the heartbeat's own
  transaction, with no history. A report naming one drive twice is refused before anything is written.
- **Thresholds:** a warning below 10% *and* below 10 GB, major below 5% *or* below 2 GB. An Admin sets them for the fleet (Admin, Device defaults),
  with client, site and cabinet exceptions (through the API until the settings table, plan PRs 29 and 30), in whole numbers; a major
  threshold above its warning one is refused.
- **One alert per drive**, checked hourly; a warning that turns major is raised again as major, and the alert closes on its own only when a
  fresh reading lists the drive clear; a drive no longer reported keeps its alert. A reading older than 3 hours is not judged (the offline alert covers a silent cabinet). Demo cabinets are not
  judged. The alert observes and links the "Low disk space" runbook; nothing is cleaned up on a cabinet.
- **A cabinet with no fresh drive reading** (an agent from before this change, or one whose drive read stopped) is judged by the
  percent thresholds alone on its system drive, from its latest load sample, until it sends drives.
- **The free-space forecast is gone** (owner's decision with the plan: threshold alerts only, no trend), and the first check closes its
  open alerts.

Built; details in docs/platform/decision-log.md, D187.

## Drawer link lost (plan PR 2, 2026-12-07, decided)

Built as the plan says, with these points the plan left open, each taken as the safer reading and recorded in decision-log D189:

- **What counts as the link.** A connected adapter other than Wi-Fi with an address on a drawer network, as the console's drawer check
  finds its adapter. An address on the drawer network that is not the listed one is still the link: it is misconfigured, which the
  drawer check shows, not lost.
- **Only a loss alerts.** The alert needs an earlier kept network report (the last 20 versions) that had the link, so a cabinet that
  has never reported a drawer link raises nothing.
- **"Last seen" is "last reported".** The agent sends the network only when it changes (and once a day), so the server knows when the
  address was last reported, not the last moment it was there. The title says "last reported".
- **The runbook.** No "Drawer not responding" runbook existed; this PR adds it as a built-in runbook for the new issue.

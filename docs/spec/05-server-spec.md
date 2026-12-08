# Server Specification

## Runtime

- Node.js 22 LTS, TypeScript in strict mode, Fastify
- Two separate listeners, either in one service or as two services sharing the same data store
- Console API listener: HTTPS behind a reverse proxy, cookie sessions, reachable only from the operator's internal network or VPN
- Agent API listener: its own port and hostname, the only part of the platform reachable from the internet, with mutual TLS terminated by Node itself so the client certificate is verified directly, never passed along in a header
- **The parts run together or apart** (F21.R3, decision-log D60): `SERVER_ROLES` names what a process runs, as a comma-separated list of `agent` (the agent API), `console` (the console API) and `jobs` (the background jobs). It defaults to all three, so a single process behaves as before. The cabinets' ingest can run in its own process, on its own port and host, from the same build as the console. Either can be stopped, restarted or scaled while the other keeps serving. The processes share nothing in memory: commands, results and alerts travel through the database and its notifications table, and every job takes its lease first. An unknown or empty role stops the server at start. So does `console` named without the console's settings. With `AGENT_API_WORKERS` above 1, only a process with the `agent` role forks workers, and they serve agents only. A primary left with no part of its own (`agent` alone, several workers) opens no database connection: it only starts the workers and replaces any that stop.
- **One writer per background job across server instances** (F21.R1, decision-log D49). Inside one host the primary process runs the background jobs and the workers serve agents. With more than one instance (two hosts), each job runs only while that instance holds the job's lease in `job_leases`: the minute loop (`jobs.minute`, 150 s), the replacement re-apply (`jobs.reapply`, 45 s), resuming fleet jobs at start (`jobs.resume-fleet-jobs`), the daily chain check and retention (`jobs.daily`), the hourly notification prune (`jobs.hourly`), the operations checks (`jobs.ops-checks`), the error trends (`jobs.error-trends`) and the demo simulator (`jobs.demo`). A lease outlasts its job's interval, so the holder keeps it from run to run; another instance takes it over only once the holder has stopped renewing and the lease has run out. Taking and renewing is one statement, so two instances asking at once cannot both get it, and a lease that cannot be read counts as not held: the job is skipped, never run twice.
- **Fleet job lifetime ownership.** Every route-started or resumed fleet job acquires its own `fleet.job.<job ID>` lease (30 s), with a fresh owner token per attempt. Each runner statement or transaction renews an unexpired lease under a row lock held until commit; an expired or replaced owner cannot continue verification writes, issuance or completion. Recovery takes the ten-minute startup lease once, then looks for unfinished jobs every 10 s for as long as the process runs, so a job started after boot is found too: jobs still reading `running`, and cancelled jobs whose `finished_at` is null. A runner that ends on a failed statement leaves its progress in the database and the next scan resumes the job, following up targets in `issued` and in `succeeded` alike, so a restart between a command succeeding and its verification does not strand it. Cancellation is consulted only once a job has no outstanding work left: its outstanding commands are followed up, and then it ends without issuing anything new.

## Console API areas

- Auth: login, logout, current user, authenticator-app enrollment, step-up verification
- Fleet: list clients, sites in a client, cabinets in a site, cabinet detail, search by client, site or cabinet name
- Operations: issue a command to a cabinet, get a command's status and result
- Alerts: list with filters, claim, resolve, the unrecognized-error list, and the offline filter with its drill-down counts
- Issues: issue types, symptom rules, rule proposals, approvals, previews and history
- Software library: list, upload, approve, retire packages
- Live updates: one Server-Sent Events stream per signed-in user for new major alerts, claims and command results
- Admin: users, clients and sites, pending queue, cabinet role changes, settings, fleet safety controls, security alerts, audit log, online users, upgrade rollouts

## Issuing a command

1. Validate the request body against the operation schema.
2. Check the user's role allows the operation.
3. For write operations, check the fleet write pause and the user's write limit, then consume the one-time step-up token for this exact action.
4. For package.install, check the package is approved and not retired, and put its ID and hash into the command.
5. Write the command record and the audit entry together.
6. Hand the command to the waiting long poll for that cabinet, if one is open.
7. When the result arrives, store it, write the audit entry and push it to the user's live stream.
8. A command that can no longer run is marked expired by the minute job: one still queued past its expiry, one handed to a poll that never confirmed it whose expiry has passed, and one delivered with no result after 35 minutes. Each expiry writes an audit entry (`command.expire`, actor `system`, with why: `never_delivered`, `unconfirmed` or `unanswered`) in the same transaction as the change. The long poll never hands over a command past its expiry; it does not mark it expired itself, so until the next minute job such a command still reads as queued or delivered. A result that arrives after expiry is kept.

## Enrollment and certificates

- Validate and consume the bootstrap token (a site installer's token counts one use per request, up to its limit), store the request and fingerprints, place it in the pending queue. A request from a site installer lists its intended client, site and role, which the approval form starts from and the approval is held to.
- **Batch approval** (F6.R2, decision-log D36): `POST /api/admin/enrollments/approve-batch` approves up to 50 pending cabinets at one client and site with one role and one baseline decision (`inherited`, or `attach`, which attaches with the first cabinet approved and the rest inherit it), confirmed with one code bound to the whole body (`enrollment.approve_batch`). Each cabinet is approved on its own, with its own audit entry, so one refusal (another site's installer, a taken name) leaves the others approved and itself pending; the answer says what became of each, and the batch is audited once with the counts. A request listed twice, or two cabinets with one name, refuse the whole batch before anything runs. A capture is one site draft from one cabinet's report, so it stays a single approval.
- On admin approval with step-up, the admin assigns the client, site, cabinet name and role. The server then has the CSR signed by the production issuing key (02-security-model.md) and returns the certificate on the agent's next enrollment poll.
- On rejection, the request is closed and the token stays consumed.
- **Fleet install script** (decision-log D57): `POST /api/admin/installer` with `format: "fleet-script"` and a `site` returns `Install-CabinetAgent-Fleet.ps1` instead of the launcher. A fleet script without a site is refused (`site_required`). `GET /api/install/package?architecture=windows-x64|windows-x86`, with no session, serves that architecture's package to `Authorization: Bearer <site installer token>` while the token can still enroll a cabinet. Otherwise it returns 401 (`install_token_refused`), or 404 for an architecture the server does not have. The query is validated against `install-package-query`, which admits only the architecture.
- Every agent connection is checked against the cabinet record: unknown or revoked certificate serials are refused.

## Sync cabinets and satellites

- **A site may have several sync cabinets.** Each sync cabinet holds the address its satellites reach (`cabinets.sync_address`); each satellite names the sync cabinet it reaches (`cabinets.sync_cabinet_id`). The ports stay per site: the site's own, else the client's, else the fleet default.
- **A satellite's link counts only while it points at an active sync cabinet at the same site.** Otherwise the satellite's enrollment is incomplete: the console marks it, and its sync tests and diagnosis have no target. Removing, demoting or moving a cabinet therefore never leaves a satellite aimed at the wrong place.
- **Approval.**
  - A satellite may name its sync cabinet; the server checks it is an active sync cabinet at the same site (`invalid_sync_cabinet` otherwise).
  - Left out: at a site with one sync cabinet the satellite is linked to it; at a site with none it is approved as incomplete; at a site with several the approval is refused (`choose_sync_cabinet`).
  - Only a satellite names one (`sync_not_allowed` for a sync or standalone cabinet).
  - Everything happens in the approving transaction: a refused or failed approval leaves no cabinet and no link.
- **Linking without asking.** When a site has exactly one active sync cabinet (one is approved, removed, or a role changes), every active satellite there without a live link is linked to it, and each link is audited as the system's.
- **The address.** Taken from the sync cabinet's own reported network settings (config snapshots and `network.config` results): the single private IPv4 address on its connected adapters, written exactly as a dotted quad. It is followed when it changes. A report with none, or several, keeps the last address. An Admin may set the address with an authenticator code (`cabinet.sync_address`); a report never replaces it, and clearing it goes back to the reported address. Every change is audited: the system's for a report, the Admin's for a setting.
- **Assigning.** An Admin assigns a satellite to a sync cabinet at its own site, or unassigns it, with an authenticator code (`cabinet.sync_cabinet`).
- **Role changes.** A cabinet that stops being a satellite drops its link; one that stops being a sync cabinet drops its address. A cabinet that becomes a sync cabinet starts from the address it last reported.

## Fingerprint scanner per client

- **A client either uses a fingerprint scanner or does not** (`clients.fingerprint_scanner`). Existing clients start on; a new client chooses with the approval that creates it. An approval for an existing client may not carry the choice (`scanner_for_existing_client`): its setting is changed on the client's page.
- **Switching it on** (Admin, authenticator code bound to the exact choice) takes the scanner's Windows service as an approved-list entry (key name and exact program path) and, optionally, the client's scanner hardware IDs. In one transaction:
  - the service joins the client's approved list. With signing on it is a change waiting for the Admin's offline signature, and the list in force is untouched until then. The change starts from the client's pending change, else its own list, else the fleet's, because a client list replaces the fleet's whole. A list in force that already approves the service is left alone;
  - the service joins the client's watched services (at most 16);
  - the broker keeps the service running only once the signed list approves it, so watching starts with the signature.
- **Switching it off:** the client's cabinets get no scanner IDs; an agent from 0.3.1 is told not to look for a scanner (`heartbeat-response scanner.watch: false`, sent only to agents that know the field); scanner events from an older agent are stored and open no alert; open scanner alerts are resolved, each audited; the cabinet diagnosis does not read the scanner and reports it as not used; the scanner's service comes off the client's watched list. The approved list is left alone: removing an entry needs the same signature as adding one, and an approved service that nobody watches does nothing by itself.
- **The client's page** shows whether the scanner is used, its service, and where that service stands: approved and watched, waiting for the signature, or not on the approved list.

## Site policies

The owner's decision (10-decided-questions.md "Site policies at first approval"): the firewall policy and the time zone are inherited fleet → client → site; the network standard stays per site.

- **Firewall policy** (`sites.firewall_policy`, migration 0014): the site's own, else the client's, else the fleet default (all off unless an Admin changes it). The drift alert, the one-click and bulk apply, the fleet operation and the network diagnosis all read the one that applies. A site's own is set or removed by an Admin with an authenticator code bound to the exact policy (`PUT /api/sites/:id/firewall-policy`, step-up action `site.firewall_policy`); its cabinets are compared again at once.
- **Time zone** (`clients.time_zone`, and the fleet default in the settings row `time.zone`): the site's own, else the client's, else the fleet's; with none, no zone is checked. The wrong-zone alert, the cabinet's time facts, the fleet operation that sets zones and the cabinet diagnosis all use one SQL expression for it (`SITE_ZONE_SQL` in time.ts). A client's default is set by Tier 2 and up, like a site's (`PUT /api/clients/:id/time-zone`); the fleet default by an Admin (`PUT /api/settings/time-zone`). Every change is audited and re-checks the cabinets it reaches.
- **Clock tolerance** (`sites.clock_tolerance_seconds`, `clients.clock_tolerance_seconds`, migration 0034, and the fleet default in the settings row `time.clockTolerance`; decision-log D109): how far a cabinet's clock may be from the server's before it gets the minor "Clock is off" alert. The site's own, else the client's, else the fleet's, else 120 seconds. Each level may set 10 to 120 seconds, never more: the agent refuses a command issued more than two minutes ahead of its own clock (03-protocol.md), so a looser tolerance would hide a clock that already breaks commands. The clock alert, the heartbeat's decision to check the time, the cabinet's time facts, a fleet sync's verification and the cabinet diagnosis all use one SQL expression for it (`SITE_CLOCK_TOLERANCE_SQL` in cabinet-conditions.ts); a fleet value outside the range (edited outside the platform) is ignored. A site's own and a client's default are set by Tier 2 and up (`PUT /api/sites/:id/clock-tolerance`, `PUT /api/clients/:id/clock-tolerance`), the fleet default by an Admin (`PUT /api/settings/clock-tolerance`); each body is `{seconds}`, an integer or null to inherit (contract `clock-tolerance`). Each write is audited with what it replaced (`site.clock_tolerance`, `client.clock_tolerance`, `fleet.clock_tolerance`, details `{before, seconds}`), judges the cabinets it reaches again in the same transaction, so their alerts open or close at once, and answers with what applies, read back. Anything that fails rolls the whole change back; undoing a change is setting the `before` its audit entry names.
- **At a site's first approval** the approval may carry `sitePolicies` (firewall policy and time zone). The console pre-fills them from what the site would inherit (`GET /api/admin/enrollments/:id/site-policies`); keeping the inherited value sends null, so the site goes on following its client and the fleet; only a value the approver sets becomes the site's own. Each is written and audited as its own change in the approval's transaction. An approval for an existing site may not carry them (`site_policies_for_existing_site`): its policies are changed on its page.
- **The network standard** is set on the site page, from what its cabinets report ("Standards for <site>"), once they have reported their network; a pending cabinet has reported none.
- **Where a cabinet's settings come from** (F6.R5, decision-log D38). Every setting with a parent scope is resolved when it is read, so a cabinet approved after its site, client or the fleet has a setting follows it at once; approval copies nothing onto a new cabinet (a replacement keeps the old cabinet's own settings, below). `GET /api/cabinets/:id/setting-origins` (Tier 1 and up) answers, for each such setting in a fixed order (firewall policy, network baseline, time zone, clock tolerance, sync ports, scanner use, scanner IDs, watched services, approved programs, USB watch, configuration baseline), the level that applies (`source`: cabinet, site, client, model, role, fleet, or `default`, `automatic`, `none`), every level that sets it in the order it is resolved (`setAt`), the levels whose stored value was refused when read (`rejected`; such a level allows nothing rather than passing to the level above), and for a list how many entries apply. It uses the resolver each setting is enforced with. The cabinet's Standards tab shows it: a line per setting with the level it comes from, and in its window the other levels that set it and any refused one. A test fails when a column is added to clients or sites that this read does not cover.
- **Low disk space on every drive** (plan PR 1, decision-log D187, `services/disk-space.ts`). The heartbeat's `health.volumes` replaces the cabinet's rows in `cabinet_volumes` (latest reading per drive, no history) inside the heartbeat's own transaction (`services/cabinets.ts`); a report naming one drive twice is refused 400 before anything is written. An hourly check on the hourly lease raises one "Low disk space" alert per drive (signature `disk_low|<cabinet>|<drive>`): minor below the warning percent *and* the warning size, major below the major percent *or* the major size (defaults 10%, 10 GB, 5%, 2 GB), and closes it only when a fresh reading lists the drive clear (a drive no longer reported keeps its alert). A cabinet with no fresh drive reading is judged on its system drive by the percent thresholds alone (signature `disk_low|<cabinet>|system`). Readings older than 3 hours and demo cabinets are not judged. Thresholds resolve cabinet, site, client, fleet, default from settings keys `disk.thresholds[.<level>.<id>]`. `GET /api/cabinets/:id/disk-thresholds` (Tier 1 and up) answers the thresholds and their source, and `GET /api/admin/disk-thresholds` the fleet's own or the default (edited on Admin, Device defaults); `PUT /api/{clients,sites,cabinets}/:id/disk-thresholds` and `PUT /api/admin/disk-thresholds` (body `{thresholds}`, null removes the level's own) are Admin only and audited `disk.thresholds.set`.
- **Drawer link lost** (plan PR 2, decision-log D189, `services/drawer-link.ts`). After a stored configuration batch changes a cabinet's network, the server reads the network in force: when no connected adapter other than Wi-Fi has an address on one of the fleet's drawer networks (`drawer.addresses`, plain subnet comparison), and one of the cabinet's earlier kept network versions had one, it raises a major "Drawer link lost" alert (signature `drawer_link|<cabinet>`) naming the adapter, the address and when that version was last reported. When the address is back the alert closes, audited as `alert.resolve` by `drawer-link`. A cabinet that has never reported a drawer link raises nothing. The alert links the built-in "Drawer not responding" runbook.
- **Enforcement engine, server-side foundation** (fleet-management plan §5.4, decision-log D184, `services/enforcement.ts`). The server resolves, per cabinet, the enforceable standards — kept-running services, kept-disabled services, the firewall policy, and USB selective-suspend-off — each with its desired value, where that value comes from, and a **mode**: `hold` (the agent is to put a drifted setting back) or `observe` (watch and alert only). It re-uses the existing resolvers (`watched-services.ts`, `disabled-services.ts`, `firewall-policy.ts`, `power-policy.ts`), never re-deriving a value. The mode defaults to `hold` and is overridden per category at the fleet, a client, a site or a cabinet, most specific winning, in settings keys `enforcement.mode.<category>[.<level>.<id>]` (no migration). A sha-256 content hash over everything the signed document carries — the held standards (category, mode, desired value), the cabinet role, the sync-cabinet flag and the conflicts — is the policy **revision**, so two policies the agent should treat differently never share one. **Network is never a category** — no network standard is ever enforced — enforced by the `enforcement-mode` body schema's `category` enum, which has no network value. The kept-disabled safeguards ride along for the agent (PR 5) to honour: a kept-disabled list is never applied on a sync cabinet (`syncCabinet`), and a service both kept running and kept disabled is a conflict enforced neither way (`conflicts`, case-insensitive). `GET /api/cabinets/:id/enforcement` (Tier 1 and up) answers the resolved policy. `PUT /api/{clients,sites,cabinets}/:id/enforcement/mode` and `PUT /api/admin/enforcement/mode` set one category's mode (body `{category, mode}`, `mode` null removes the override); Admin only, audited `enforcement.mode.set` with `{category, mode, level}`. This is the foundation only: the agent does not act on it yet, and the heartbeat delivery of the Admin-signed policy is in the agent PR (PR 5), where the server→agent contract ships atomically with the agent that parses it.

## Replacing a cabinet

The owner's decision (09-open-decisions.md "Replacing a cabinet"): when a cabinet's drive fails, the agent is installed again on the new drive and enrolls as a new request. Its approval may say which cabinet it replaces (`replacesCabinetId`, migration 0015 `cabinets.replaces_cabinet_id`), from the console or from the command line (`platform-admin approve <requestId> ... --replaces <cabinetId>`, where `--cabinet` defaults to the old cabinet's name; decision-log D191).

- **What may be replaced:** an active cabinet at the approval's site with the same role. Otherwise the approval is refused before anything is written: `not_replaceable` (not active: removed, pending, or replaced already), `replacement_elsewhere` (another site), `replacement_role_differs`. The old cabinet is read under lock, so two approvals cannot both replace it; a cabinet is replaced at most once.
- **The new cabinet takes its place**, in the approval's transaction:
  - a satellite keeps the sync cabinet the old one reached, unless the approval names another; a sync cabinet takes the old one's satellites and, when an Admin had set it, its address (a reported address is not copied: the new cabinet reports its own);
  - the old cabinet's own settings are copied: scanner hardware IDs, watched services, the in-office flag, its approved-programs list (with signing on, a change waiting for the Admin's signature, like any other), its USB watch policy and its approved cabinet baseline (as a new approved version whose origin names the one copied). Settings it inherited from its site, client or fleet are not copied: the new cabinet inherits them the same way;
  - when the new cabinet takes the old one's name, the old record is renamed "<name> (replaced YYYY-MM-DD)".
- **The old cabinet is retired, its history kept:** status removed, its certificates revoked (its agent is cut off at once), its open alerts resolved as "Replaced by <name>.", each audited. Its page stays reachable and links to the new cabinet; the new cabinet's page links back. Audit: `cabinet.replace` on the new cabinet (what was moved and copied) and `cabinet.revoke` on the old one.
- **Re-applying on the machine** (migration 0016, `replacement-reapply.ts`). The approval queues it; it starts once the new cabinet has reported (it says whether it is read-only), checked every 15 seconds, and carries on after a server restart. The server reads the new cabinet's network, then plans, in this order:
  - **firewall**: the policy that applies to the new cabinet (`firewall.applyPolicy`);
  - **time zone**: the zone that applies to its site, else the zone the old cabinet reported (`time.setZone`);
  - **drawer**: the standard drawer address, 172.20.1.0/32, when the old cabinet had a drawer (any 172.20.1.x address), on the new cabinet's drawer adapter: the one wired adapter already on 172.20.1.x, else the one on an unidentified network (`network.setIp`, no gateway);
  - **DNS**, then **address**: only when the old cabinet had them fixed, the same servers, and the same address, prefix and gateway, on the new cabinet's one connected adapter with a gateway (`network.setDns`, `network.setIp`). The address goes last: it is the change most likely to cut the cabinet off, and the agent's safety net undoes it then.
  A step already in place, or one the server cannot place safely (no single adapter to aim at, nothing reported), is skipped with the reason; nothing is guessed. Every value is checked against the operation's schema before it is sent.
- **Issued in the approving Admin's name**, one step at a time: each is answered, then verified from what the cabinet reports or reads back, before the next. The Admin's code at approval is the confirmation (`viaReplacement` in the audit entry, which names the replaced cabinet); the steps count once against the Admin's hourly limit, and every pause, the read-only flag and the Admin's own status still apply. A step that fails stops the steps after it. Nothing is sent to a read-only cabinet, or in the name of an Admin who can no longer make changes. Audit: `replacement.reapply.plan` (the steps and why any were skipped), a `command.write` per step, `replacement.reapply.finish`. The new cabinet's page shows each step, the value sent and its result.

## Issue types and symptom rules

This is how errors become meaningful alerts, and how the team teaches the system new symptoms of known problems.

- Issue type: a named problem with a severity of major or minor and a short description. Starting set: Fingerprint scanner problem, Drive failing, Driver failure, Network connectivity, Unexpected firewall change, Windows update failure, Agent problem. Admins can add more.
- Symptom rule: links a pattern of events to one issue type. It matches on structured fields only: log, source, event ID and level, plus optionally a device hardware ID and a plain phrase that must appear in the message. No regular expressions are allowed, so a badly written rule cannot freeze the server.
- Built-in rules: the agent's fingerprint scanner events map to Fingerprint scanner problem, and unexplained firewall changes to Unexpected firewall change.
- Unrecognized errors: an event that matches no rule is stored as a minor unrecognized alert, listed on its cabinet and in a fleet-wide Unrecognized list.

Mapping an error to an existing issue:

1. From any event or unrecognized alert, a Tier 2 or Admin user chooses Map to issue and picks an issue type.
2. The server pre-fills a rule from that event: log, source, event ID, and the device hardware ID if there is one. The user can narrow or widen it.
3. Before saving, the server shows how many events across the fleet in the last 30 days the rule would have matched, and on how many cabinets.
4. The user chooses whether matching open alerts should be regrouped under the issue now.
5. A Tier 2 user's rule is saved as a proposal and goes live once an Admin approves it. An Admin's rule goes live directly. Both require step-up.
6. Once live, every new matching event raises that issue, so the next time the error appears the team is told it is, for example, a fingerprint scanner problem.

Protecting the rules:

- Rules decide what people get alerted about, so a careless or malicious rule could hide a real problem.
- Every rule keeps its full version history, with who proposed, approved, changed or disabled it, and can be rolled back.
- Suppression rules, which mark a known harmless event as ignore, are Admin only, require a written reason, and expire after 90 days unless renewed. All active suppressions are listed on one admin screen.
- Every rule change is in the audit log.

## Alerts engine

- Each incoming event is checked against the live symptom rules. A match raises or updates an alert for that issue type with the issue's severity.
- Correlation: repeats of the same issue on the same cabinet fold into one open alert with an occurrence count and first-seen and last-seen times. The same issue on several cabinets at one site within an hour is flagged as a site-wide pattern.
- Major alerts go out on every support and admin live stream immediately.
- Claiming is atomic: the first claim wins, and later claims get told who owns it. Claim and resolve are both audited.
- An alert the platform closes by itself is audited too: `alert.resolve` with actor `system` (naming the check that closed it) and `automatic: true`, in the same transaction as the closure (finding F4). Every automatic close goes through `closeAutomatically` (`server/src/services/automatic-close.ts`) or audits on its own (a security alert clearing itself). The low disk space check closes a drive's alert through `closeSignatureAlert` in `alerts.ts` (decision-log D98, D187). The site-outage close goes through `closeSiteOutageAlerts` in `alerts.ts`, which checks again in the same statement that an active cabinet at the alert's site has been heard from within the offline window (decision-log D99).
- **A close that verifies a fix names it** (F18.R1, decision-log D47). When a cabinet's own reading closes an alert whose issue a platform write fixes (time zone: `time.setZone`; clock: `time.sync`; firewall policy: `firewall.applyPolicy`, `firewall.setProfile`; service failing or watch: `service.control`, `service.setStartType`; network baseline: `network.setIp`, `network.setDns`, `network.renewLease`; no IP address: `network.setIp`, `network.renewLease`), the audit entry carries `verifiedFix`: the newest such write that succeeded on that cabinet since the alert opened, with its command, who issued it, when, and the before and after the cabinet reported in its result (`before`/`after`; for `time.sync` the last successful syncs, for `network.renewLease` the address). `verifiedFix` is null when nothing the platform did since the alert opened explains the close (the cabinet put itself right, or someone changed it on the cabinet). At most 100 closes in one call look the fix up.
- **Every state change and every delete is audited (F4).** A statement that changes a row's state or status, or deletes rows, writes an audit row in the same transaction, or is a named exception that is not a transition of its own: a delivery lease, one step's progress inside a run whose start and end are audited, derived or cached rows recomputed from others, and telemetry retention whose nightly run is audited with its counts. `server/test/audit-sweep.test.ts` reads the server's source and fails on any new statement that is neither audited nor on that list with its reason. A fleet job's automatic end is audited as `fleet.job.finish`.
- Alert states: open, claimed, resolved.
- **Fleet patterns** (decision-log D22, D23, D25): the same problem at the threshold number of sites within the look-back window is one fleet pattern. It opens only while at least one of its alerts is still unresolved, counts up while open, and resolves itself once none is; the resolved alerts of a closed pattern never open it again.
- **Kinds of blue screen** (decision-log D26, D61): the console's list groups the blue screens in the window by crash signature, each crash logged under both sources counted once, on active cabinets of the scope; demo cabinets' kinds are their own rows. It reads only the BugCheck 1001 entries the blue-screen alerts hold (from BugCheck and WER), so a blue screen that an approved rule hides, or files under another issue, is not on it. A kind's report compares its cabinets with the other active cabinets of the same kind, real or demo.
- **New kinds of blue screen** (F17, decision-log D52): every blue screen on a cabinet is one alert whatever its kind, so the blue-screen pattern above holds every kind at once. Once an hour, the crashes the platform alerted on in the last 90 days, from BugCheck and WER as on the kinds list, are grouped by crash signature (D26), each crash logged under both sources counted once. A kind whose first crash in the fleet is at most 7 days old and that has reached 2 or more active, non-demo cabinets opens one major fleet pattern, keyed `crash:<signature>` and titled "New kind of blue screen: <signature title>", while at least one of those cabinets has a blue-screen alert open. The same pass counts it up and resolves it once none of them has; the minute sweep leaves these keys alone, since no alert carries a kind. Its report lists the cabinets that had that kind. At most 20 open in one pass. Opening and resolving are audited (`fleet_pattern.open` with the signature and its first crash).

## Firewall change attribution

- A firewall_changed event carrying the ID of a platform command is recorded as an approved change on that cabinet's firewall history.
- Any other firewall change raises Unexpected firewall change.

## Approved software library

The approved delivery path for released platform operations. The [dev-only SSH transport](02-security-model.md#development-ssh-transport) follows the cabinet’s SSH policy.

- An Admin uploads a driver package (a zip containing the INF, its signed catalog and its binaries) or an MSI installer, with its name, version, vendor and the hardware it is for, such as the fingerprint scanner's hardware IDs.
- On upload, the server computes the SHA-256 hash and checks the signature itself: the catalog signature for drivers, the Authenticode signature for MSI files, and that the signer is on the trusted publisher list. Anything unsigned, tampered with, or from an unlisted signer is refused.
- A second Admin must approve the package before it can be used. The uploader cannot approve their own package.
- Approved packages are stored read-only. Changing a package means uploading a new version, which needs its own approval. Retiring a package blocks any further installs.
- The agent repeats every check itself before installing, so the server's checks are a first gate, not the only one.
- Size limit per package: 500 MB by default.

## Actions

An action is a named support task an Admin builds from the agent's fixed operations (decision-log D173). It never holds a command,
a script or free text to run.

- **Steps:** up to ten, in order. Each is one catalog operation: every read, and these changes: service start, stop and restart,
  service start type, DNS, lease renewal, DNS flush, firewall profile, the firewall policy, time zone, time sync, power settings,
  a library package, and restart. Changes that need a value only one cabinet can have (a fixed IP address, a process ID) or a
  structured rule are not offered.
- **Parameters:** up to eight, filled in when it runs: a choice from a fixed list, a whole number in a range, or a service, a network
  adapter or a library package picked from the cabinet or the library. A step's value is fixed or taken from one parameter of the
  matching kind. An adapter is always a parameter, since its index differs from cabinet to cabinet.
- **Checked when it is built:** every step is checked against its operation's own schema with every possible value of each
  parameter (each choice, a number's minimum and maximum). A refusal says which parameter or step is at fault.
- **Risk is derived, never declared:** a step is high risk where the single-cabinet path asks for an authenticator code, a change
  where it asks for a click, and read only otherwise. The action's risk is its highest step's. Only a read-only action may target
  the whole fleet (the owner's decision 1).
- **Signing:** a second Admin signs or rejects it, with a reason and an authenticator code bound to that decision; nobody decides
  their own. A change is a new version, and the signed version stays in force until the new one is signed. Names are unique
  among signed actions, whatever the letter case. A retired action cannot run until a new version is signed.

**Running an action** (plan section 2.2, decision-log D174), on one cabinet so far:
- The values fill the action's parameters (a choice, a whole number in range, or a service, adapter or library package).
- Running needs the ability for the action's risk (Run read / change / high-risk actions), scoped to the cabinet's client.
  A Tier 1 running a change or high-risk action waits for a Tier 2 approval unless they hold the matching skip-approval ability; a
  Tier 2 (the approver) and an Admin run it directly (section 1.2, the same table as a rollout).
- Before the first step is sent, every step is checked against the cabinet's report; a step it cannot run is refused here, not
  after the first write. `service.control` and `service.setStartType` still aim only at the cabinet's approved programs.
- The steps run in order: each is sent, answered and checked before the next. A failure, refusal or timeout stops the run there,
  naming the step. The run counts as one write against the hourly limit, and the write pause, read-only and paused-client rules apply.

## Client firewall policy

Most satellite-to-sync connection problems are solved by turning the Windows firewall off on the cabinets, so that is the default.

- Each client has a firewall policy: for each of domain, private and public, either `off` or `on`. The default for every client is all three `off`. An Admin can change a client's policy (with a code), for example for a client whose IT requires the firewall on.
- The heartbeat carries each profile's on/off state (`firewallProfiles`). The server compares it with the client's policy. When a cabinet differs, the cabinet page shows it, and a **minor** alert "Firewall differs from client policy" opens for that cabinet. The alert closes on its own once the cabinet matches again. Read-only cabinets are compared but never changed.
- **Apply policy** (Tier 1 and up, click level) issues `firewall.applyPolicy` to that one cabinet. The browser never sends the profile values: the server fills them from the client's policy, as it does for the sync cabinet's address. The change goes through the usual firewall snapshot and safety net. Profiles set off by the policy have no timer: the policy *is* the intended state.
- **Bulk apply** (Tier 1 and up, password level): from a site or a client, apply the policy to every online, writable cabinet that differs from it. At most 200 cabinets at a time. The write pause is respected, and each cabinet's own write limit still applies. The bulk counts as **one** write toward the person's hourly limit. It is audited as one `bulk.firewall_policy` entry listing every command, plus each command's own entry. The console shows each cabinet's result as it arrives.
- The policy is never applied automatically. The platform shows drift and a person applies the policy, so every change has a person behind it.

## Watched services

Some cabinet software runs as a Windows service: the fingerprint scanner's driver host, and possibly the cabinet application's own services. Those services must always be running.

- **The watch list**: names of services that must be running. It can be set for the fleet, a client, a site or a cabinet, and the most specific level wins, like scanner IDs. Tier 2 and Admin set it, at click level, and every change is audited. Up to 16 services per level. It reaches the agent in the heartbeat response, like scanner IDs.
- **The role's watch list** (F7.R4, decision-log D34): below the fleet's sits the cabinet's role. When a role baseline is approved ([15-baselines-and-config.md](15-baselines-and-config.md)), the services it requires running (required `services` items that are present, or matched without asking for them to be stopped or disabled; at most 16, names the contract accepts) become that role's watch list, in the same transaction, audited as `services.watched.role`. Nobody types it: it changes only with the role baseline. As with every level, a narrower level with its own list replaces it, so a site turns one off with a list that leaves it out (or an empty list) and adds one with a list that includes it; the console starts that list from the one it replaces. The client and site editors name the role lists their cabinets fall back to, role by role, and a list started there begins from all of them, since it replaces them for every cabinet there. A watched service reaches a cabinet only when it is on that cabinet's approved programs.
- **The broker keeps them running** ([04-agent-spec.md](04-agent-spec.md#background-monitors)). Every 30 seconds it checks each watched service.
  - **When a service is stopped**, the broker starts it. Start type and remote-access refusals apply here too: a disabled or refused service is reported, never started.
  - **A failed restart** is a start that fails, or a service that stops again within 2 minutes of being started.
  - **After 3 failed restarts in a row**, the broker stops trying for 15 minutes, then tries again. It keeps a count, which a successful start of 10 minutes resets.
  - **The broker's state** survives restarts. It is kept in the broker's own folder.
- **Reporting**: the network service reads the watcher's state from the broker each minute and sends `service` events.
  - `service_restarted`: an automatic restart worked. It shows in the cabinet's history and opens a **minor** alert "Service restarted automatically", so repeat offenders are visible.
  - `service_failing`: 3 restarts in a row failed. It opens a **major** alert "Service will not stay running", naming the service and its last Windows error code.
  - `service_recovered`: the service is running again. It resolves the major alert.
  - `service_missing` or `service_disabled`: the watched service does not exist, or is disabled. It opens a **minor** alert, because the watch list probably names the wrong service.
- **Restart-the-computer recovery** (F14.R3, decision-log D43): a `services.list` reading in which a service's recovery actions (first, second or later failure) restart the computer opens one **minor** alert, "Set to restart the computer if it fails: …", naming up to five services and how many more; the title follows each reading. The next reading with none closes it automatically, audited as `alert.resolve` by `service-recovery`. The Services tab shows such a service with a "Restarts the computer if it fails" badge. A reading is taken when someone opens the Services tab or a diagnosis reads the services; recovery actions are not part of the stored services configuration.
- **Watch status** for each watched service is shown with `services.list` on the cabinet page: running, restarted N times today, failing, missing or disabled.

## Time zone and clock

- **Operations.** `time.status` (read, Tier 1): the cabinet's zone, local time, Windows Time's state, source, last successful sync, and whether Group Policy sets it. `time.setZone` (write, Tier 1, a click): only the seven United States zones compiled into the agent, run by the broker as `tzutil.exe /s <zone>`. `time.sync` (write, Tier 1, a click): `w32tm.exe /resync`, never changing the source. Both programs are started by full path with argument arrays.
- **Heartbeat.** Every heartbeat carries the cabinet's zone and its clock offset.
- **Sites.** Each site may set the zone its cabinets should use (Tier 2). A cabinet in another zone gets a minor "Wrong time zone" alert; a clock more than two minutes off gets "Clock is off" (two minutes unless the site, its client or the fleet sets a tighter tolerance, 10 to 120 seconds; decision-log D109). Both close on their own.
- **Console.** A Time section on every cabinet, with the findings and the fixes; the zone setting on the site page.

## Crashes, restarts and incidents

- **The change watcher** on the agent records system changes as they happen, as `change` events: updates installed, drivers and services installed, software installed or removed, Windows starting and shutting down, and restart requests with who asked. The list of (log, source, event ID) is fixed in the agent; the first look goes back 14 days. So the platform knows what changed before a crash, even when the cabinet cannot boot afterwards.
- **Boots** are recorded from the heartbeat (the uptime went back) and from Windows' own start record, counted once.
- **Reboot loops**: 3 starts within an hour, or 2 starts and then silence within 15 minutes of the last start, raise a major "Restarting repeatedly" alert. A cabinet that simply went offline does not. Two hours of running ends it.
- **Stop codes** are read from BugCheck 1001 messages without patterns, named, and given a hint ("a driver, very often a recently installed one").
- **Crashes and restarts**, on each cabinet: blue screens, unexpected restarts, stop codes, what changed in the 72 hours before the first crash, and the timeline.
- **Incidents**, for the fleet: who crashed, when it began (by hour), still down and restarting, stop codes, where, and what the crashed cabinets have in common compared with the ones that did not crash. A change stands out when it is on half or more of the crashed cabinets and 40 points more often than on the others. So does an attribute the cabinets have (D157): the model, the Windows build (from the latest stored `system.info` answer), the BIOS version and the agent version, in the incident and in a fleet pattern's report. A value nobody reported never counts. The Incidents page shows each value on both sides and marks the ones that stand out; a pattern's report and the case notes list those (D158). Case notes can be copied.

## Fleet operations

- **Choosing cabinets.** The Fleet operations page lists active cabinets by client, site and problem (wrong time zone, clock off, firewall differs from policy); people tick cabinets one by one or all shown. The selection is kept while moving around the console in the same tab.
- **Operations.** A fixed set of six (`JOB_OPERATIONS` in `server/src/services/fleet-jobs.ts`): set each cabinet to its site's time zone (`time.setZone`), sync its clock (`time.sync`), apply the client's firewall policy (`firewall.applyPolicy`), and the three network fixes a cabinet's network diagnosis from the last 30 minutes proposes against its site baseline: set the DNS servers (`network.setDns`), switch to DHCP or keep the cabinet's current address with the site baseline's prefix length and gateway (`network.setIp`), and renew the DHCP lease (`network.renewLease`). The server fills in each cabinet's parameters, and the server skips a cabinet with a reason if it has no network diagnosis from the last 30 minutes or its latest diagnosis has no finding for that operation; nothing else can be sent. Restarts are never a job operation (the owner's decision, 2026-10-29; [10-decided-questions.md](10-decided-questions.md), "No bulk restarts").
- **Preview.** What each cabinet would get, and which are skipped and why: offline, read-only, client paused, already right, site has no zone.
- **Confirmation.** The password again; the token is bound to the job's ID and to {operation, cabinets, batch size, preview digest}. At most 200 cabinets. The fleet and client pauses, the person's own pause and limit apply; one job counts as one write.
- **Jobs.** The target list is fixed when the job starts. Commands go out in batches (1 to 50 at a time); the next batch starts when this one has answered. Each cabinet's result is recorded: skipped, failed (with the agent's reason, or "took the command but did not answer"), offline (out of contact for the whole job: it never took the command, so nothing was changed on it; F18.R2, decision-log D46), verified from the cabinet's next report, "not verified" when its report did not show the change in time, or cancelled. The list of jobs counts failed, not verified and offline as problems. A pause during a job skips the cabinets not yet reached. Jobs survive a server restart. The person who started a job, or an Admin, can cancel the rest. A cancelled job still finishes and verifies the batch it had already sent; until it has ended, its page says "Cancelling: finishing the N cabinets already sent" and keeps refreshing, and it says "Cancelled" once the job has its finish time (decision-log D83).
- **Sync cabinets last** (the owner's decision, October 2026; fleet jobs only). A sync cabinet serves every satellite at its site, so a change that breaks it cuts them all off. In every fleet job, sync cabinets go after all the other cabinets, in batches of their own, and only once every satellite in the job has checked out. If a satellite being changed in the job was not verified (it failed, went unverified, or was left waiting for verification by a server restart), each sync cabinet in it is left unchanged and marked skipped with the satellites named. A standalone cabinet's failure does not hold them back; a job of sync cabinets alone runs as usual. The preview lists them last with "Sync cabinet: last" and says why.
- **Sync cabinet warning** (module 37, the owner's decision, October 2026). Every change confirmed on a sync cabinet's page (the authenticator-code and the one-click confirmations alike) names the satellites that depend on it: "This is the sync cabinet for 2 satellites (EXAM 1, EXAM 2). If this change takes it offline, they lose sync until it is back." The confirmation level is the operation's own; the warning adds no step. The client/site bulk firewall apply keeps applying to every cabinet, sync cabinets included, as the owner decided.
- **Scale, measured against the simulator** (`fleet-jobs.test`): 10 cabinets in about 0.4 s, 60 in about 0.7 s, 98 in about 1.1 s, every reachable cabinet verified. Real cabinets answer within their poll interval and verify on their next heartbeat (up to a minute).

## Evidence

- **Evidence packages.** On a cabinet's Crashes and restarts section, "Download evidence package": its events, boots, alerts, the commands sent to it and their results, the timeline and the crash analysis for the period, with where each part came from and SHA-256 hashes per section and for the whole; every export is audited with its hash. See [data-classification.md](../platform/data-classification.md).
- **First look.** A newly installed agent reads 30 days back for crash, storage and hardware evidence (24 hours for other errors, 14 days for changes).
- **Ingest quota.** 3,000 events per cabinet per hour; over it the agent keeps them and sends later.

Minidump upload and packet capture are not built ([09-open-decisions.md](09-open-decisions.md)).

## Cabinet alerts

An issue type can have the scope "cabinet": its alerts show on that cabinet's page (and its logs) but not in the fleet alert list, the badge count or the client and site counts. The first is "Expected USB device not detected" (a minor alert: the cabinet has USB ports, a fingerprint scanner is expected on one, and nothing is detected on any). The agent's scanner monitor reports a scanner that disconnected, with its port; an agent monitor that reports "nothing is detected on any USB port although a device is expected" is not written, so only the demo raises this alert today.

## The troubleshooting workflow

On top of the symptom workbench, the network diagnosis ([16-network-troubleshooting.md](16-network-troubleshooting.md)), known fixes and the crash pages:

- **Diagnose this cabinet** (Tier 1). One click on the cabinet's Troubleshoot tab. The server issues a fixed list of reads as the person who clicked (each checked and audited like any read): `system.info`, `system.performance`, `peripheral.status`, `usb.ports`, `devices.list` (problems only), `services.list`, `updates.status`, `time.status`, and `eventlog.query` for System and Application (errors and critical, last 24 hours), together with the network diagnosis. Fixed checks (`server/src/diagnose/cabinet-findings.ts`, pure, no regular expressions) turn the answers into findings. Each finding has a severity (problem, warning, note), how sure it is (confirmed, probable, possible, could not check), its evidence, the suggested fix, a stable key and a priority; findings are ranked by severity, then certainty, then priority, and one explained by another (an update that failed on a full drive) goes after its cause. A read that did not answer is "could not check", never healthy. Findings link to the built-in issue type they are an instance of, to the runbook and known fixes that apply and to "usually fixed by", and carry a fix button only where a safe catalog operation exists (sync the clock, set the site's time zone, start or enable an essential service, or the network fixes). The run is stored with the diagnoses (30 days). An offline cabinet is refused at once.
- **Runbooks.** Step lists for an issue type or a finding key; a step may carry a read-only check and a one-click fix. The server accepts only catalog reads and writes confirmed by a click (never a code-level change, never anything outside the catalog); parameters must fit the operation's own schema; at most 12 steps, 5 `https` links and 4,000 characters in all. Tier 2 proposes, an Admin approves with an authenticator code (`runbook.approve`), approving retires the previous one, and retiring brings the platform's own (`runbooks-builtin.ts`) back. A runbook gives no authority: checks and fixes use the normal command path, with the person's role, the write pause, read-only cabinets and the confirmation level. Shown on alerts, on findings and on the Issues page.
- **Resolution notes and case notes.** Resolving an alert records the cause (500 characters) and the fix (an approved known fix of the issue type, or typed; a typed fix can be kept for every cabinet through the known-fix approval). They are kept on the alert, written as a case note on the cabinet (who fixed what, how), and counted: "usually fixed by" shows the three fixes that most often resolved the issue type's alerts in the last year, with the last five resolutions. Case notes (Tier 1 and up) are append-only: the database refuses an edit; an Admin can remove the text of one with a reason. The text is never copied into the audit log.
- **Triage queue.** It ranks the fleet's active alerts by issue type with a fixed score and the reasons for it (severity, cabinets, unclaimed, new or rising, same-site pattern, waiting time), says when most of a group sits at one site (look at the site first), and lists the unrecognized errors by log, source and event ID with a sample message. Reached from Alerts, "Triage and trends". An **Open incidents** view lists every incident not yet closed across the fleet (optionally one client), most recently changed first, with its cabinet, area, state and last step; each opens on its cabinet's History tab (decision-log D16).
- **Error trends.** Two small tables filled once a night (twenty minutes after retention) from the events of each finished UTC day; a missed night is made up. Marked new (first seen on the last day, with at least three days of history) or rising (the last 7 days more than double the 7 before, and at least 5 events). Per client or fleet-wide, 7, 14 or 30 days. An Admin can update them now (once in ten minutes). The "cabinets" of a window are those of its busiest day.
- **A rising unrecognised error is an alert** (F17, decision-log D50): after each nightly trend run, every unrecognised error (log, source, event ID) marked rising, fleet-wide, opens one minor fleet pattern, "Rising: <source> event <id> (<log>), N events in the last 7 days, M the 7 before", while any active cabinet still has its alert open, even at a single site. Its key is the alerts' own signature, so the minute sweep counts it up as it spreads and resolves it once none of those alerts is open, like any fleet pattern. An Application Error 1000 or Application Hang 1002 group, whose alerts carry the program in their signature (D29), opens one pattern per program with an alert open, keyed by that alert's signature and titled "Rising: <program> (<source> event <id>, <log>), the group N events in the last 7 days, M the 7 before": the week counts are the whole group's, since the trends do not split a group by program. One already open for the same key, rising or spread, is left as it is; at most 50 open in one night. The opening is audited (`fleet_pattern.open` with the two week counts and the program, or null).
- **The limit on screen** (F17, decision-log D51): a trends answer lists at most 100 issue types and 200 errors, most important first, and says so: `limits.issues` and `limits.errors` give how many are shown and how many matched, and `limits.daysAtGroupLimit` names the days that kept only the busiest 40,000 error groups. The Error trends view shows a note whenever a list was cut or a day was capped, and how to see the rest (choose a client or a mark).

## Fleet safety controls

- Write pause: an Admin can pause all write operations fleet-wide, or for one client, at once. Reads keep working. Meant for incidents or anything that looks wrong.
- Per-user write limit: by default at most 20 writes per hour per user. A fleet job or bulk change counts as one. Going over, on any write path, pauses that user's writes and raises a security alert to Admins. An Admin's resume restarts the count.
- One cabinet per write command, always. There is no way to send a change to many cabinets at once, except signed agent upgrades through staged rollout.
- A command a fleet job or a bulk firewall change queues is checked where it is stored, as a single command is (decision-log D102): a catalog write operation, parameters that match that operation's schema, and an expiry after its issue time. One that fails is not queued, and the batch it belongs to stops with that error.

## Security alerts

Raised to Admins as major alerts:

- Unusual write volume from one user
- Repeated failed logins or step-ups on one account
- Sign-in from a network location the account has not used before
- An audit chain break
- An agent reporting a failed self-check, a refused package, or a signature failure
- A cabinet connecting with a revoked or unknown certificate

Repeats of one alert fold into one open alert with a count. An Admin resolves an alert with a note. Alerts raised by one event at a time
(write volume, failed sign-ins or step-ups, a new location or device, a failed self-check, a refused package, a signature failure, a
revoked or unknown certificate) also close on their own after 14 days with no recurrence, with an audit entry, so the list stays current
(owner's decision 2026-11-02). A recurrence after that opens a new alert. An audit chain break never closes on its own; the platform's
operations alerts close when their condition clears. Every raise, a failed database migration's included, goes through
`services/security.ts`: it folds into the open alert, is audited (`security.alert`) and wakes the Admins' live streams (decision-log D110).

## Offline handling

- A cabinet with no heartbeat for 5 minutes is offline. This is a status, not an alert.
- The offline filter returns counts by client, then by site, then the cabinets themselves.
- An admin setting, default 5 days, turns a cabinet offline longer than the threshold into a real alert in the Alerts tab. The alert resolves itself when the cabinet returns.

## Audit log

- Written in the same transaction as the action it records.
- Each entry: sequence number, UTC timestamp, user, action, target cabinet or user, outcome, request details with secrets removed, previous entry hash, own hash.
- Cabinet views are logged when a cabinet view opens, so admins can see who looked at what and when. Opening an event log entry is logged too.
- Daily chain verification. A break raises a security alert.

## Presence

Online users are those with an active session and activity in the last 5 minutes. Admins see each user's name, role, last activity time and current cabinet if any.

## Accounts

- Two-factor authentication is a per-account setting. When it is on, login requires the password and then the authenticator code.
- Tier 2 and Admin accounts cannot be used until two-factor is set up, and a user cannot be promoted to Tier 2 or Admin without it.
- Tier 1 accounts may turn two-factor on for themselves. An admin setting, off by default, requires it for every account.
- Only an Admin can reset or remove a user's authenticator.
- Resetting a password, resetting an authenticator or disabling an account ends all of that user's sessions at once.
- The last remaining Admin account cannot be deleted or demoted.
- A deleted account keeps its row, so its username is not free. Creating it again answers `username_deleted`, and the console offers to reactivate that account. Reactivation is Admin only, confirmed with an authenticator code bound to a written reason (3 to 500 characters), which goes into the audit log (`user.reactivate`) with the username and role. The account comes back active with a new temporary password, no authenticator (set up afresh at first sign-in) and no sessions.
- The audit log names the actor by username.

## Platform database

The server has its own database. It stores the support team and admin accounts, the fleet's client, site and cabinet records, alerts, and the log of everything each support member did on each cabinet: which cabinets they opened, which operations they ran, the results, and when. It has no connection to the cabinet application's database on each cabinet, which stays out of scope.

Records it holds:

- User: ID, name, username, role, password hash, two-factor on or off, authenticator secret encrypted, status, write limit, created and last login times
- Session: ID, user, created, last activity, expiry, address
- Client: ID, name, write pause flag
- Site: ID, client, name
- Cabinet: ID, site, name, role, status of pending, active or removed, hostname, serial number, read-only mode, certificate serial and expiry, agent version, last heartbeat time
- Enrollment request: ID, fingerprints, token used, status, decided by, decided at
- Command: ID, cabinet, operation, parameters, issued by, issued at, expires at, status, result
- Event: ID, cabinet, kind, source, detail, occurred at, received at, matched rule
- Issue type: ID, name, severity, description, created by
- Symptom rule: ID, issue type, match fields, kind of map or suppress, state of proposed, live, disabled or expired, version, proposed by, approved by, reason, expires at
- Alert: ID, cabinet, issue type, severity, signature, state, occurrence count, first seen, last seen, claimed by, resolved by
- Package: ID, name, version, vendor, type of driver or MSI, target hardware IDs, SHA-256 hash, signer, size, state of uploaded, approved or retired, uploaded by, approved by
- Firewall change: ID, cabinet, command ID if any, before, after, occurred at
- Setting: key, value, changed by, changed at
- Audit entry: as above
- Rollout: ID, version, batches, state, started by

Database engine: Microsoft SQL Server 2022 (decided by the owner in October 2026; see [sqlserver-port.md](../platform/sqlserver-port.md)). The application's database role has no right to write the audit tables: entries are appended only through a stored procedure that chains their hashes, and an `INSTEAD OF` trigger refuses to change or delete an entry even for the owner. Schema changes go through versioned migration files checked into the repository, never manual edits.

A transaction (`transaction()` in `server/src/db/db.ts`) is one connection and runs one statement at a time. A statement sent while another is still running on the same transaction is refused at once with `TransactionBusy`, before it reaches the database, and the transaction rolls back once the running one ends. Work that returns while a statement it did not wait for is still running is refused the same way and is not committed (plan PR 4, decision-log D192).

## Retention

Events and command results kept 90 days by default (the bulky detail of events without an alert is cleared after 30 days; see docs/platform/performance.md), alerts and firewall history 1 year, the audit log indefinitely. Network diagnoses, boot records and fleet jobs have their own settings beside these. Values are settings.

## Operations

- Health endpoint for monitoring
- Structured JSON logs without secrets
- Configuration from environment variables and a secret store
- Dependencies pinned, audited on every build
- Daily encrypted database backups, with restores tested before the client beta

## Development SSH transport

The [security model](02-security-model.md#development-ssh-transport) defines the development
build and configuration gates. A cabinet-scoped operator obtains step-up for action
`ssh.transport` and the cabinet ID, then sends `{ "stepUpToken": "…" }` to
`POST /api/cabinets/:id/ssh-transport` with the usual console session and origin headers. The
response includes `transportId` and `endpoint` with the assigned loopback host and port. Run
`ssh -p <assigned-port> <cabinet-user>@127.0.0.1` on the platform host, verifying the cabinet’s
host key. The endpoint accepts one client. The operator can close it with
`DELETE /api/cabinets/:id/ssh-transport/:transportId`. Disconnect, lease expiry, the 30-minute
session limit, and graceful server shutdown also close the transport.

`scripts/remote/cabinet-ssh.mjs` does all of this in one command on the platform host: it signs in, asks for the two
authenticator codes (or computes them from `CABINET_TOTP_SECRET` for an unattended account), opens the transport, runs
`ssh` with a per-cabinet host key alias, and closes the transport and the console session when `ssh` ends. With a command
after `--` it prints that command's output and exits with its status, which is how an automated operator runs one command.

The off-network acceptance extends `scripts/acceptance/session-shell-cabinet.mjs`. Use its
existing off-network enrollment setup with `SHELL_OFF_NETWORK=1`, `SHELL_PLATFORM_HOST`,
`SHELL_PLATFORM_PORT=8443`, and the test SQL database. Set `SHELL_SSH_USER` to the same cabinet
account used by `SHELL_CABINET_SSH` and `SHELL_SSH_IDENTITY` to a usable key authorized for that
account. The Linux acceptance container uses host networking so the host’s SSH client can dial
the platform’s assigned loopback port. The harness reads the cabinet’s ED25519 host key before
Tailscale goes down, waits for a fresh authenticated public connection using the existing
enrollment checks, then runs one command through SSH. After recovery it copies the evidence file
via the original cabinet connection and verifies the authenticated account, the stopped tailnet,
the agent’s two outbound destinations, and the absence of an agent listener. The database keeps
the audit evidence. The harness also checks that the local endpoint refuses new connections after
closure.

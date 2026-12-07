# Open Decisions

Each item has a recommended default, written into the other specs, so coding can start now. Change any of them before the milestone that needs it.

The development tunnel uses the existing Windows OpenSSH service at `127.0.0.1:22`. The [development SSH transport](02-security-model.md#development-ssh-transport) records the resolved design.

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

## Hosting (needed by milestone 2)

On the operator's own servers or in a cloud. Default: whichever your infrastructure team already runs and patches, since the server is the most valuable target in the system.

## Database hosting (needed by milestone 2)

The platform database (05-server-spec.md) runs Microsoft SQL Server 2022 (decided by the owner in October 2026, replacing PostgreSQL; nothing had been deployed on it, so the schema is one consolidated T-SQL baseline). Still to decide: the edition (Express is free and fits a small deployment; Standard or Enterprise for more) and a managed database service or one your team runs. Default: managed, with daily encrypted backups and a restore test before the client beta.

## Fingerprint scanner hardware IDs (needed by milestone 1)

The USB hardware IDs of each fingerprint scanner model in the fleet. Find them in Device Manager on a cabinet, under the scanner's properties, Details tab, Hardware Ids. Default: start with the model on the test cabinet and add others as they turn up.

**No longer blocks anything:** they are set in the console, for the whole fleet, one client, one site or one cabinet. Until they are set, each cabinet finds its scanner automatically (the Biometric device). The scanner page lists the likely devices with a button to adopt one for the client. See "Device settings that follow the client" below.

## Trusted publisher list (needed by milestone 5, waiting on vendor details)

The signers the agent will accept for drivers and MSI installers. Default: Microsoft and the fingerprint scanner vendor only, adding others one at a time with a reason. Shorter is safer.

## Sync connection ports (needed by milestone 1)

The ports cabinets use to reach the sync cabinet, so network.test can check them. Default: confirm with the dev team; until then, test only ping and DNS.

**No longer blocks anything:** they are set in the console, for the whole fleet, one client, or one site, with the site's address. See "Device settings that follow the client" below.

## Event log channels turned off by default (needed by milestone 1)

Some hardware and network log channels are off in Windows by default. Turning them on gives more detail but is a change to the cabinet. Default: read what is on; decide per channel after seeing a real cabinet.

## Two-factor for Tier 1 accounts (needed by milestone 3)

Tier 2 and Admin accounts always have two-factor, because their actions need a code. For Tier 1, which is read-only, it is optional unless the admin setting requires it for everyone. Default: setting off. Turning it on means a stolen Tier 1 password alone cannot browse client cabinets.

## Console network access (needed by milestone 3)

Default: the console is reachable only from the operator's internal network or VPN. Overnight staff working remotely connect through the VPN.

## Session timeouts (needed by milestone 3)

Overnight teams work long shifts. Default: 30 minutes idle, 12 hours absolute.

## C drive browsing depth (needed by milestone 1)

Listing only, or also downloading file contents. Default: listing only. Downloading is a data-exposure decision for a Tier 1 feature.

## Write limits (needed by milestone 5)

Default: 20 write commands per user per hour on the server, 20 write operations per cabinet per hour on the agent. Admins can raise a user's limit.

## Read-only clients (needed before the client beta)

Which clients, if any, want the agent installed in read-only mode. Default: ask each client during onboarding.

## Escalated offline alert severity (needed by milestone 4)

Whether a cabinet past the offline threshold raises a major alert or a minor one. Default: minor, configurable.

## Independent security test (needed before the client beta)

Who performs it: an internal security team or an outside firm. Default: an outside firm, testing the agent, server and console together.

## Decided

- The diagnostic data is not patient data. No healthcare compliance review is needed for it; it is still handled as confidential client data.
- The authenticator code is asked at login whenever two-factor is on for the account.
- **Alerts (decided by the product owner after Milestone 6):**
  - **What is captured:** every event-log error that could cause problems on a cabinet, including the ones that commonly come before a drive failure.
  - **Severity decides where an alert shows.** Major alerts show on the home page and in the Alerts tab. Minor alerts show only when someone opens the cabinet. This replaces "minor alerts appear in the list" in 06-console-spec.md.
  - **Severity can be set per symptom.** Each mapping chooses its issue type and its own severity, so one issue (Drive failing) can be minor for an early sign and major for a real failure.
  - **Errors nobody planned for** stay in the Unrecognized list. There anyone can map them to an existing issue type, and an Admin can create a new issue type on the spot.

## Contract details chosen in Milestone 0 (confirm or change)

The spec did not pin these down. Each has a working default in contracts/schemas so later milestones can proceed; change the schema (and its examples) if you decide otherwise.

- **Failure codes.** Besides the eleven rejection codes, a command that started but did not succeed reports one of: execution_failed, timeout, not_found, unavailable, safety_net_rollback.
- **eventlog.query paging.** pageSize 1–500, default 100, with a beforeRecordId cursor for the next page. The spec says "100 per page, capped at 500 per call"; this reads it as a default page of 100 and a hard cap of 500.
- **network.test DNS lookups.** The schema chooses one of the four target kinds and, for dns_server, which configured server (index 0–3). Proposed: the lookup always resolves the platform server's own hostname, so no free-form name can be supplied. TCP ports must also appear in the agent's local allowed-port list.
- **firewall.setRule fields.** Addresses are IPv4 or IPv4 CIDR only (no keywords such as LocalSubnet, no IPv6); ports are lists of ranges, at most 16 entries each; programPath must be an absolute local .exe path. Rules created by the platform must be named with the reserved platform prefix followed by a separator and suffix. Existing rules can be updated under their current name.
- **firewall.setProfile with no limit.** Expressed as noTimeLimit: true instead of a duration. The schema allows it; the server must still refuse it for non-Admins.
- **Server time on responses.** Every agent API response body carries serverTime (server-ack, commands-response, enroll and renew responses), rather than relying on an HTTP header.
- **Heartbeat clock skew.** An optional clockSkewSeconds field so the agent can report drift.
- **Size limits.** Single-line text 256 characters; event messages 32 KB; raw event XML 64 KB; up to 128 event data fields and 64 event detail fields; at most 50 commands per long poll; list caps of 5,000 devices or drivers and 10,000 firewall rules, with a truncated flag where relevant.
- **files.list paths.** C: only, absolute, with no "..", no alternate data streams, wildcards, UNC or device paths. Listing is paged up to 500 entries.
- **Event severityHint.** major or minor, matching the alert severities.
- **Enrollment request.** Fingerprints also include osVersion and agentVersion. The bootstrap token is 32–128 URL-safe characters; the CSR is PEM, at most 8 KB.
- **IPv6.** Reported read-only by network.config; the write operations stay IPv4 as specified.
- **Expiry windows.** 5 minutes for reads and 2 minutes for writes are recorded in the catalog. Comparing issuedAt and expiresAt is the job of the server and agent, since JSON Schema cannot compare two fields.

## Choices made in Milestone 1 (confirm or change)

Still waiting on the client:

- **Fingerprint scanner hardware IDs and driver details.** Not yet known. The agent finds the scanner by the hardware IDs in its local configuration (scanner.hardwareIds). Until they are set, peripheral.status reports "not configured" and lists **candidates**: Biometric-class devices and devices named fingerprint or biometric, with their hardware IDs, so support can read the right ID off a real cabinet. The spec's handoff asks for these before Milestone 1 is finished.
- **Sync cabinet address and ports.** Not yet known. syncCabinet.address is empty, so tests to the sync cabinet report unavailable. Ping and DNS tests work to the gateway, the DNS servers and the platform server; TCP tests are refused until a port is in allowedTcpPorts.

Decided here, open to change:

- **Readable event logs widened from 13 to 41 channels.** The client asked for "every log that could be important, from hardware to program logs". The list (contracts/schemas/common.schema.json allowedLog) covers hardware errors, devices and drivers, USB and biometrics, storage, network, time, updates, Defender, task scheduler, group policy and print administration. Channels that record sign-ins, credentials, remote sessions, typed commands or printed document names are excluded and a test fails if one is added: Security, PowerShell, Sysmon, Winlogon, User Profile, TerminalServices, NTLM, Kerberos, CAPI2, AAD, WMI-Activity and PrintService/Operational. Channels missing on a Windows build are reported as available: false. Channel names still need confirming on a real cabinet.
- **Scanner troubleshooting checklist.** peripheral.status now also returns eight automated checks, each pass, warn, fail or unknown with a plain-language next step: device present, no Windows device error, driver installed, driver signed, USB selective suspend, reconnects in the last 24 hours (Kernel-PnP event 410; more than 3 warns), USB controller or hub errors, and the Windows Biometric Service. It also returns the USB port location, which changes when the scanner moves to a different port.
- **Malformed commands.** A command whose ID cannot be read (not JSON, too large, too deep, duplicate property names) gets no result: there is nothing to address it to. It is logged and dropped. A readable command with a malformed envelope is rejected as invalid_params.
- **Clock skew.** 2 minutes. A command is expired when it expires before it was issued, lives longer than the catalog allows, was issued more than 2 minutes in the future, or is more than 2 minutes past its expiry. Command IDs are remembered until expiry plus 2 minutes, on disk.
- **Replay versus later checks.** A command ID is recorded once it passes step 4, so resending a command that failed a later check is still a replay.
- **TCP port allow list.** Checked at step 5 and rejected as invalid_params, so nothing runs.
- **Read and network-test limits** are checked at step 6 alongside the write limit. Only the write log survives a restart.
- **Write operations** return failed / unavailable until the milestones that build them.
- **Package verification codes** (hash_mismatch, signature_invalid, publisher_not_trusted, verification_failed) are produced only by package.install, built in a later milestone, so Milestone 1 cannot test them yet.
- **Broker scope.** The broker runs eventlog.channels, eventlog.query, eventlog.get, updates.status, disk.smart and files.list. updates.status moved there after the installed-service test showed Windows Update refuses the network service's restricted account. Everything else runs in the network process without administrator rights. files.list refuses a path that goes through a junction or symbolic link.
- **Local harness inbox.** Off by default. When localHarness is on, the network service also runs command files that an administrator drops into an admin-only folder, through the full checks and the real broker pipe. This exists for testing on a cabinet without a server.

## Choices made in Milestone 2 (confirm or change)

- **Approval before the console exists.** Approving cabinets, creating bootstrap tokens and issuing read commands is done with the `platform-admin` command line, run by a named person (`--as`). Every action is audited, and approval needs an Admin. Milestone 3 moves these to the console with sign-in and step-up. Since Milestone 5 the CLI can also issue a write, but only with `--write`, by a named Tier 2 or Admin, under the same role, Admin-only and approved-package rules as the console (one shared code path), audited as "via cli". Step-up is not asked there: the CLI runs only on the server host, by someone who already holds its database credentials. **Superseded by F3 (decision-log D31):** every CLI change now needs the named person's authenticator code, checked like a step-up (02-security-model.md "Control 8").
- **Users table now.** The audit log and commands need a person's ID, so a minimal users table (username, name, role, status) exists from this milestone. Milestone 3 adds passwords, two-factor and sessions.
- **Audit log account.** The spec asks for audit entries in the same transaction as the action, and for a database account that can only insert into the audit table. Both hold this way:
  - The server's account cannot touch the audit table directly: `cabinet_app` is granted SELECT on `audit_log` and explicitly refused INSERT, UPDATE and DELETE (`server/migrations/0001_baseline.sql:1101`, `:1141`), and refused `audit_chain_head` entirely (`:1142`). It appends through `audit_append()` and `audit_append_many()` (`CREATE PROCEDURE` at `:969` and `:989`), which it may only execute (`:1135`-`:1136`).
  - The procedure writes as its owner, so an entry lands without the caller ever holding insert rights. There is no separate `cabinet_audit_writer` role: one application role with an explicit refusal is what enforces this.
  - Triggers refuse UPDATE, DELETE and TRUNCATE on the table, even from its owner.
- **Certificate issuing without a library.** Node's built-in crypto plus a small DER encoder issues the certificates. This avoids about ten extra packages, and the signing step is the single function `signTbs`, which matches a KMS sign call. openssl verifies the output in the tests.
- **Agent certificates.** They are ECDSA P-256 and valid for 90 days:
  - The subject and SAN URI carry the cabinet ID, and the certificate is usable for TLS client authentication only.
  - The agent renews in the last 30 days, and the server refuses renewal earlier, so a stolen certificate cannot extend itself.
  - The key stays the same across renewals.
- **Agent key storage.** The installer generates the key on the cabinet, as an administrator, in the Windows machine key store (software key storage provider), non-exportable.
  - Its access list admits only SYSTEM, administrators and the network service.
  - The network service only opens the key and never creates one. Windows refuses machine-key creation to the restricted service account, which the installed-service test showed.
  - TPM-backed storage could follow if every cabinet has a TPM.
- **Server trust on the agent.** The agent trusts only the platform CA file the installer copies, not the Windows root store. In development, the same development CA signs the agent API's own TLS certificate.
- **Command delivery.** A command is handed to the agent once. If that response is lost, the command simply expires. Re-delivering it would be refused by the agent as a replay anyway.
- **Bootstrap tokens.** Tokens are single-use and expire after 7 days, and only a hash is stored. The agent deletes its token file once the server has accepted it. If a token is consumed but the response is lost, the cabinet needs a new token.
- **Events** are stored as they arrive, with duplicates ignored. Turning them into alerts is Milestone 4.
- **Proactive drive replacement (from the client).** The goal includes warning early enough to send a client a new hard drive before a crash. Milestone 4's drive monitor should therefore raise "Drive failing" on worsening SMART counters (new reallocated or pending sectors, uncorrectable errors, high wear), not only on Windows' own failure prediction. It should show the trend per drive.

## Choices made in Milestone 3 (confirm or change)

- **Scanner hardware IDs from the console (client request).**
  - An Admin sets a fleet default, and Tier 2 or Admin can set a per-cabinet override. Each change needs step-up and is audited.
  - The server puts the IDs into every `peripheral.status` command. The cabinet's local configuration remains the fallback.
  - The scanner check lists likely scanners with a one-click "Use as this cabinet's scanner".
- **Sync cabinet from the console (client request, "guarded console setting").**
  - An Admin sets each site's sync address (private IPv4 only) and up to 4 TCP ports, with step-up and an audit entry.
  - The server puts them into sync-cabinet network tests, replacing anything the browser sent.
  - Each cabinet still refuses an address that is not a private address on one of its own connected networks (/16 or narrower). So a compromised server can test only hosts on the cabinet's own LAN, on at most 4 ports, within the existing 10-tests-per-minute limit.
  - This relaxes the spec's "TCP ports only from local configuration" rule for the sync cabinet alone; the client chose it.
- **Creating accounts.** Users are created with the `platform-admin` CLI until the Users admin screen arrives in Milestone 6. The CLI prints a temporary password, which must be changed at first sign-in.
- **Authenticator setup** shows the key as text (grouped in fours) and an `otpauth://` link, not a QR code, to avoid adding a QR library. A QR code can be added if wanted.
- **Approval moved into the console.** Pending cabinets, install tokens and revoking cabinets now use the console with step-up. The CLI still works.
- **Audit action names.** The log records `cabinet.view` when a cabinet is opened, `eventlog.browse` when a log is read, and `eventlog.entry.open` when an entry is opened in full. Sign-in steps are `auth.*`, and settings changes are `settings.scanner`, `cabinet.scanner` and `site.sync`.
- **The live stream** carries command results. Major alerts and claims joined it in Milestone 4.
- **Getting-started tour** (client request). It opens at first sign-in and can be re-run from the Account page.
- **Not yet in the cabinet view:** the Alerts and Software sections, and the issue mapping and fleet counts in event detail, arrive with Milestones 4 and 5.

## Choices made in Milestone 4 (confirm or change)

- **Scanner events have their own kind.** The fingerprint scanner watcher sends `kind: "scanner"` events carrying the device and its state (`disconnected`, `device_error`, `driver_missing`, `recovered`) instead of a Windows log record. The built-in rule maps them to Fingerprint scanner problem, and a `recovered` event resolves that cabinet's open scanner alert on its own.
- **Monitor settings come with the heartbeat.** The server's heartbeat answer is now a `heartbeat-response` carrying the scanner hardware IDs set in the console (the cabinet's own, else the fleet default). It is data only and cannot start an operation. The agent keeps the last answer on disk, so the watcher keeps working while the server is unreachable. The cabinet's local configuration file is the fallback until the console has sent IDs.
- **What the monitors watch, and how often.**
  - Event logs: Error and Critical entries in every allowed log that is turned on, every 2 minutes, through the broker. The first look at a log goes back 24 hours, so problems from just before the install are seen. At most 500 new entries per log per look are taken.
  - Fingerprint scanner: Device Manager every 60 seconds. It raises an event when a problem starts or changes (a new error code counts as a change), and again on recovery. It stays quiet while no hardware IDs are set.
  - Drive health: once a day, starting 10 minutes after the service starts. The drive is reported on its own failure prediction, a Windows health warning, any reallocated, pending or uncorrectable sectors, wear of 80% or more, or 60 °C or hotter. After that it is reported again only when it gets worse (a new reason, a rising counter, or 5 more points of wear). This is the early-warning for sending a client a new drive before a crash. Failure prediction, failing health, pending sectors and uncorrectable errors are marked major; early wear is marked minor. Thresholds can change.
  - Firewall: the full configuration is fingerprinted every 5 minutes, and at once when the firewall log records a rule or setting change. The first look is a baseline. Changes report how many rules were added, removed and changed, with their names.
- **The event queue** holds up to 5,000 events on disk, drops the oldest first, and sends oldest first in batches of 100. An event-log entry's event ID is derived from its log and record, so a resend can never be counted twice.
- **Unrecognized errors** are grouped by log, source (ignoring case) and event ID. Other unmatched kinds (agent status, security) are grouped by kind.
- **Rules people write must name something specific:** a source, event ID, hardware ID or message phrase. A rule on only a log or a level is refused, because it would swallow every unrecognized error in that log. The phrase is a plain, case-insensitive substring of at least 3 characters. When several rules match, the most specific wins, and on a tie the oldest.
- **Who can resolve an alert.** The person who claimed it, or any Admin. An open alert must be claimed before a Tier 1 or Tier 2 user resolves it. A note on what fixed it is optional.
- **Rollback** restores an earlier version's issue and match, live, as a new version, so history is never rewritten. Only rules an Admin approved can be rolled back. Disabling or rolling back is Admin only, with step-up.
- **Regrouping** moves matching open unrecognized alerts (and their events) under the issue's alert on each cabinet when the rule goes live, and closes them as "Regrouped under …".
- **Offline threshold alert.** A built-in issue type, Cabinet offline (minor, per the default above), raised by a job that runs every minute when a cabinet has been silent longer than `alerts.offlineDays` (default 5). It resolves itself on the next heartbeat. The setting has no console screen until Milestone 6's Settings.
- **Live stream.** New major alerts go to every signed-in console, and every claim and resolution goes to everyone, so each console shows who has what. New minor alerts are not pushed; they appear when a list is opened.
- **Left for Milestone 6, as the build plan places them there:** creating and editing issue types, the suppressions screen (the engine already honours a live suppression rule), and the offline-threshold setting screen.
- **Firewall change attribution.** A change that carries a platform command's ID is not an alert. Milestone 5 records it in the firewall history.

## Choices made in Milestone 5 (confirm or change)

- **Trusted publisher list: Microsoft only for now** (`contracts/trust/trusted-publishers.json`), still waiting on the scanner vendor's details (see "Trusted publisher list" above). The entries:
  - "Microsoft Windows Hardware Compatibility Publisher" and "Microsoft Windows", for drivers. Both are pinned to the Microsoft Root Certificate Authority 2010.
  - "Microsoft Corporation", for MSI installers, pinned to the Microsoft Root Certificate Authority 2011.

  A publisher matches only on its exact name and organization *and* a chain to its pinned root. Adding the scanner vendor is one entry plus its root certificate file.
- **Only SHA-256 or stronger signatures are accepted.** SHA-1 is accepted only as the per-file hash inside a driver catalog, because Windows still writes those.
- **The server ignores certificate validity dates when it checks an upload.** Signed packages outlive their signing certificates. On the cabinet, Windows' own WinVerifyTrust check runs after the agent's checks and handles timestamps. It does not check revocation (cabinets may be offline), and it fetches nothing from the internet.
- **MSI extended signatures.** The server checks an MSI's Authenticode signature over its contents. It does not check the separate `MsiDigitalSignatureEx` pre-hash; WinVerifyTrust checks it on the cabinet.
- **The safety net** is 2 minutes for every network and firewall write.
  - The broker records each change before making it, and keeps it only when the network service confirms it delivered the result to the server.
  - Otherwise the broker puts the old settings back, newest change first. This still happens after a restart or reboot, because the record is on disk and checked at startup.
  - The command then reports `safety_net_rollback`, and a security event is raised.

  Package installs and driver uninstalls have no safety net, because they cannot be rolled back safely.
- **Firewall snapshots.** The cabinet keeps the last 20 snapshots, taken with `netsh advfirewall export` before every firewall write. A restore saves the current firewall first, so it can be undone too.
- **Profile timers.** Turning a profile off needs a duration (1 minute to 8 hours, 60 minutes by default in the console). Only an Admin may choose no limit. The timer is kept on disk by the broker and survives a restart or reboot. The broker checks it every 5 seconds and at startup.
- **Firewall rules the platform creates** must be named with the reserved platform prefix and placed in the platform’s firewall rule group. Editing or deleting any rule needs its exact name, and is refused if two rules share that name.
- **The write pause and limits.**
  - Writes can be paused fleet-wide or per client. A paused cabinet still accepts diagnostics.
  - A user who goes over their hourly limit (20 by default) has their writes paused until an Admin resumes them.
  - This holds on every write path: a single command, a fleet job and a bulk firewall change (owner's decision, 2026-10-31). A fleet job or bulk change counts as one write however many cabinets it covers, so working across many cabinets does not reach the limit sooner. Resuming restarts the count. A person who needs more can be given a higher limit on the Users screen.
  - The pause and resume controls are on the command line (`platform-admin writes pause|resume`, `user resume-writes`) until Milestone 6's Fleet safety screen.
  - The console shows the pause banner now.
- **Command-line writes skip step-up.** `platform-admin issue … --write` needs a Tier 2 or Admin account, is audited with `via: "cli"`, and still obeys every pause, limit and read-only check. It exists for operators on the server itself and for CI. **Superseded by F3 (decision-log D31):** it now needs that person's authenticator code too.
- **Open (F3): recovering when no Admin can produce a code.** If every Admin has lost their authenticator, or is locked, no command line change can be made, and the CLI offers no way around that on purpose. The recommendation is to keep at least two Admins with authenticators (approving a package already needs two). A break-glass path, if one is wanted, would go through the database owner's credentials, which the application never holds, and needs its own decision.
- **Package downloads.** A cabinet can download a package only while it has a delivered `package.install` command for it that is under 30 minutes old. Each download is audited. Packages are stored read-only, named by their SHA-256.
- **The Windows CI shows these on real Windows:**
  - A reboot is shown by stopping and restarting the broker service.
  - The "bad change" rollback is shown with a firewall rule and a DNS change sent through the local harness, which no server confirms.


## Agent self-check (resolved)

04-agent-spec.md says the binaries are Authenticode-signed and that the agent checks the signature on its own files at startup, reporting any mismatch as a security event. (An earlier note here wrongly said the spec did not define it.) The product owner confirmed it is built with Milestone 7, alongside the signed updater.

## Choices made in Milestone 6 (confirm or change)

- **Security alerts are their own list, for Admins only.** Most of them concern people, not cabinets, so they are not cabinet alerts.
  - Repeats fold into one open alert with a count, so a flood stays one line.
  - Admins see a count on the Admin link, and new ones appear at once on their consoles.
  - Closing one needs a note on what was found, and the authenticator code.
- **When each trigger fires:**
  - **Unusual write volume:** going over the person's hourly limit, which also pauses their writes.
  - **Repeated failed sign-ins or step-ups:** the 5th failure, the one that locks the account for 15 minutes.
  - **Sign-in from a new network:** a correct password from an IPv4 /24 or IPv6 /64 the account has not used before. The account's first sign-in sets the baseline. Addresses come from the reverse proxy.
  - **Audit chain break:** found by the daily check or an Admin's "Verify the chain".
  - **Agent problems:**
    - A failed self-check (see the question above).
    - A refused package: hash mismatch, unlisted publisher or a failed check.
    - A signature failure.

    These come from the agent's security events and from its package.install results. A safety-net rollback is reported as an event but is not on the spec's list, so it raises no security alert.
  - **Certificates:** a connection with a revoked, expired, removed, mismatched or unknown certificate.
    - Folded per reason.
    - Counted at most once an hour per certificate and every 10 seconds per reason, so certificates tried from the internet cannot flood the database.
    - A caller with no certificate at all is only logged.
- **Accounts.**
  - Deleting an account keeps its history; it can never sign in again.
  - A role change also ends the person's sessions. The spec names password and authenticator resets and disabling; a new role taking effect at once is the safer reading.
  - Nobody changes their own role, disables or deletes themselves.
  - Changes to accounts run one at a time, so two Admins demoting each other at once still leave one Admin.
  - Promotion to Tier 2 or Admin needs an authenticator already set up. A new Tier 2 or Admin account sets one up at first sign-in.
- **Background requests no longer count as activity.**
  - Before this milestone, the live stream's re-check and the console's badge polls refreshed the session, so an unattended console never timed out and everyone looked online. Now they check the session without refreshing it.
  - "Online now" means a person did something in the last 5 minutes.
- **Settings in the console:**
  - offline alert threshold, 1 to 90 days;
  - idle timeout, 5 to 240 minutes, and absolute timeout, 1 to 24 hours;
  - require two-factor for every account. Turning it on signs out everyone without an authenticator; they set one up at their next sign-in.
  - retention: events and command results 7 to 3,650 days; resolved alerts and firewall history 30 to 3,650 days.
- **Retention runs daily.**
  - It deletes old events, resolved alerts and firewall history.
  - It clears old command results; the command itself (who ran what, when) stays.
  - It removes expired sessions and step-up tokens.
  - The audit log is never pruned. The chain check reads it in batches, so its size does not matter.
- **Clients and sites** are removed only when no active or pending cabinet is left. They are kept, marked removed, with their history, and their names can be used again.
- **Suppressions** are created on the Issue types and suppressions screen: match fields plus a written reason of at least 10 characters. A job checks every minute and marks expired ones, with history.
- **"Who opened this cabinet"** is a link on the cabinet page for Admins. It opens the audit log filtered to that cabinet's views. The audit search also takes a family of actions such as `user.`.
- **Cabinet role** (sync, satellite, standalone) is changed by an Admin on the cabinet's overview.
  - The role is chosen when the request is approved, together with what that role needs to work, so a cabinet is not approved into a state it cannot use and then fixed afterwards.
  - **Superseded on 2026-10-27 by several sync cabinets per site** (05-server-spec.md "Sync cabinets and satellites"). The owner's decisions:
    - A satellite can be enrolled before any sync cabinet; it shows "Enrollment incomplete" until it is linked to one.
    - A site may have several sync cabinets; the approver chooses the one a satellite reaches.
    - A sync cabinet's address comes from its own report, unless an Admin sets one, which a report never replaces.
    - Existing sites were linked by migration 0011: where a site had exactly one sync cabinet, the typed site address became that sync cabinet's Admin-set address and its satellites were linked to it. Satellites at a site with no sync cabinet, or several, were left for an Admin to assign.
  - The old refusals `satellite_needs_sync` and `sync_exists` are gone. `sync_not_allowed` now refuses a sync cabinet named for a sync or standalone cabinet.

## Choices made for the alert changes (confirm or change)

- **Warnings are collected from the logs where hardware trouble shows first:** System, HardwareEvents, WHEA, Storport, ClassPnP, Storage Spaces, NTFS and thermal.
  - Every other allowed log gives Critical and Error only, as before.
  - A warning that matches no rule is stored on its cabinet, where it can be mapped, but raises no alert; otherwise every chatty driver would fill the Unrecognized list. An unmatched error still becomes an unrecognized alert.
- **A starting catalog of built-in rules, seeded with the schema itself: 23 issue types and 38 symptom rules, every one `built_in` and live (`server/migrations/0001_baseline.sql:854`-`:918`):**
  - Drive failing: disk 7, 11, 52, 154 major; disk 15, 51, 153 minor; NTFS 55, 98 major and 140 minor; storahci, stornvme, iaStorA and iaStorAVC controller resets (129) minor.
  - Hardware error (new, major): WHEA 18 major; 17, 19, 47 minor.
  - System crash (new, major): bug check 1001.
  - Unexpected shutdown or power loss (new, minor): Kernel-Power 41, EventLog 6008.
  - Windows service failure (new, minor): Service Control Manager 7000, 7009, 7011, 7023, 7031, 7034.
  - Network connectivity: Tcpip 4199 address conflict (major), DNS Client 1014 (minor).
  - Driver failure: Kernel-PnP 219. Windows update failure: WindowsUpdateClient 20.

  The catalog moved into the consolidated baseline when the migrations were squashed; in the earlier numbering it was `0006_alert_catalog.sql`.

These are a starting point from common Windows knowledge. Check them against real cabinets; any can be disabled, and Map to issue adds more.
- **An alert's severity only goes up.** When a more serious symptom of the same issue arrives on a cabinet, the alert becomes major and is announced to every console like a new major alert. It does not drop back to minor on its own.
- **Home page and client pages** count major alerts only. The site page and the cabinet sidebar still count every open alert, since they are about single cabinets.
- **Creating a new issue type from Map to issue** is for Admins only (issue types are Admin-only in the spec). It uses one authenticator code for both the type and the rule. Tier 2 maps to the closest issue type or asks an Admin.


## Choices made in Milestone 7 (confirm or change)

- **Release files.**
  - The manifest is JSON: product, version, minimum version, SHA-256 and size of the zip, release time, optional notes.
  - The signature is ECDSA P-256 over the SHA-256 of the manifest's exact bytes, DER-encoded. Both AWS KMS and Azure Key Vault offer this key type.
  - The signature file names its key by the SHA-256 of the public key. That lets an agent hold the current key and one future key (at most two), as the spec asks.
- **Downloads.** The spec's `GET /agent/v1/updates/{version}` returns the manifest (base64, so it arrives byte for byte) and its signature. The zip is `GET /agent/v1/updates/{version}/package`. Both are served only to a cabinet the rollout has offered that version to, and each zip download is audited.
- **Order of the agent's checks:**
  1. the manifest's signature against the compiled-in key;
  2. the zip's hash and size against the manifest;
  3. the version (newer than the running one, and the running one at least the release's minimum);
  4. Authenticode and the pinned publisher on every file Windows could load as code.
  The release must also contain the broker, network service and updater programs. A refusal names its check, and is also sent as a security event, so Admins see it among the security alerts.
- **The updater.**
  - It is the installed version's own updater, copied into the broker's folder before it runs, so it can replace the program folder.
  - The broker starts it as SYSTEM with one fixed word (`run` or `resume`) and no paths.
  - The previous version is kept as `Program Files\Mashura\CabinetAgent.previous` until the next upgrade.
  - "Checked in" means the new network service reached the server with a heartbeat after the install.
  - Every step is written to a journal first. If the cabinet restarts mid-upgrade, the broker finishes or undoes it at start-up.
- **Batches.** Batch 1 is one cabinet the Admin picks. Batch 2 is the cabinets an Admin has marked "in office" (a flag on the Upgrades screen). Batch 3 is 5% of the remaining cabinets, rounded up and picked at random. Batch 4 is the rest. Empty batches are skipped. Cabinets already on that version or newer are left out.
- **Thresholds** are chosen per rollout. The defaults are 95% success and a 5% failure limit; the success rate cannot be set below 50% or the failure limit above 50%.
  - Cabinets that are offline do not count against a batch's success rate. After 24 hours they are skipped, and they are still offered the version if they come back while the rollout runs.
  - A batch whose cabinets were all skipped that way has no rate to measure: it moves on to the next batch, or the rollout completes, rather than staying open for good (an open rollout refuses every other one; decision-log D82).
  - An offered cabinet that reports nothing within 30 minutes counts as failed.
  - A rollout completes only once every offer in every batch it reached has an outcome (or has timed out). At completion, every cabinet still waiting, in any batch, is closed as skipped: "offline" when it was out of contact, otherwise "the rollout completed before this cabinet took the version". Nothing is left pending, and a completed rollout offers nothing more (decision-log D80).
  - Resuming after an automatic pause accepts the failures so far. Only new failures count toward the limit again.
- **One rollout at a time.** "Roll back" in the console is **Stop**: no more cabinets are offered the version. Going back means publishing the older code as a new release with a higher version and rolling that out, as the spec says. The server refuses any release whose version is not higher than every earlier one.
- **The self-check** runs in the network service at start-up and daily, over every binary in the program folder. It reports changed, unsigned or wrongly signed files, and missing service programs, as a security event (`self_check`).
- **The server's update store** keeps each manifest in the database and the zip read-only under `data/releases` (`RELEASE_DIR`). Uploads are checked against the keys in `contracts/trust/upgrade`. `UPGRADE_KEYS_DIR` points elsewhere for tests and refuses to run in production. An upload with a bad signature raises a security alert. Only the Admin who added a release may upload its package.
- **Release tooling** is PowerShell, so it runs where the Windows build signs the binaries. It uses .NET's own cryptography and the cloud providers' command-line tools, and adds no dependencies. The `-DevKeyFile` key and `-p:UpgradeTrustDir` exist for test builds only.

## Device settings that follow the client (requested after Milestone 7; confirm or change)

The product owner asked that the scanner's hardware IDs and the sync ports be set per client and stay dynamic, so changing a client's scanner keeps working.

- **Scanner hardware IDs.**
  - They can be set for the fleet, a client, a site or a cabinet. The most specific one applies: cabinet, then site, then client, then fleet.
  - Cabinets get the IDs in every heartbeat answer and in each scanner check, so a change applies within a minute, with nothing installed.
  - Tier 2 and Admin may change a client's, a site's or a cabinet's IDs. These change only which device the checks watch. The fleet default stays Admin only. Every change needs step-up and is audited.
- **Vendor IDs.**
  - An ID may be a vendor prefix such as `USB\VID_1234`, which matches every model from that vendor. A prefix matches only up to an "&" boundary, so `USB\VID_12` does not match `USB\VID_1234`.
  - A client that changes to another model from the same vendor needs no change. Listing both models works while a client changes over.
- **Automatic when nothing is set.**
  - With no IDs set anywhere, the agent treats the Biometric-class device as the scanner. A connected one wins over one Windows only remembers, so a swapped scanner is followed.
  - It stays quiet until Windows has seen a Biometric device, so a cabinet without a scanner raises nothing.
  - Setting IDs in the console pins the scanner and turns this off. The scanner page shows "Found automatically" and lists the devices, with "Use this model" or "Any model from this vendor" for the cabinet, its site or its whole client.
- **Sync ports.**
  - They can be set for the fleet, a client, or a site (with the site's address). The site's own ports apply, then the client's, then the fleet's.
  - The address stays per site, since it is a site's own machine. Changes are Admin only, with step-up and an audit entry.
  - Cabinets still accept only a private address on their own network, and only the ports these settings list for the sync cabinet.
- **Not made dynamic:** the platform server's address and port, and the TCP ports allowed for tests to other targets. They stay in the cabinet's local configuration. The first is how a cabinet finds the server at all. The second is the spec's guard against using tests to scan a client's network; only the sync cabinet's ports were relaxed, by the earlier client decision.

## USB power policy (built; follow-ups to confirm)

A USB power policy is built on `main` (decision-log D179). It records whether Windows' **USB selective suspend** must be kept off,
set at the fleet, a client or a site, the most specific level winning, with a built-in fleet default of "keep off" when nothing is set
anywhere. It reuses the already-approved `power.status` (reads the setting) and `power.set` (turns it off, `powercfg.exe`); no new agent
operation was added. The cabinet view's Power panel shows the policy beside the live reading and the existing one-click turn-off applies
it. Still to confirm:

1. **Enforcement model.** Today the policy is the expected value shown beside the live reading, applied by hand with the existing
   one-click turn-off (the section 5.1 "expected vs current, with Apply" model). Whether the agent should also correct a cabinet
   automatically — issue `power.set` on its own when a cabinet reports USB selective suspend on under a keep-off policy — is left open.
   That would be a new broker/monitor loop; the owner chose hand-applied for firewall policy drift (section 12), so hand-applied is the
   default here too until the owner says otherwise.
2. **Per-device "allow the computer to turn off this device" toggle.** Section 5.5 also lists the per-device power-management checkbox
   (Device Manager → device → Power Management). The agent reads it per device today but has no operation to change it, so turning it off
   per device is a follow-up agent build (a new fixed operation, schema and Windows-CI test), not part of this policy.
3. **Fleet default.** The built-in default is "keep off" fleet-wide (USB selective suspend is a recurring cause of scanner and
   peripheral drops). Confirm that default, or set it to "allowed" with keep-off only where a client or site asks for it.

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

## Demo and the module list (decided, October 2026)

- **Demo.**
  - The platform runs on the owner's VPS (deploy/).
  - Demo mode is a switch an Admin turns on or off on Admin → Set up and demo. It adds simulated clients, sites and cabinets next to the real ones, marked Demo everywhere, and deletes them when turned off.
  - The owner's real laptop is enrolled from the same page.
  - Simulated cabinets answer through the real server paths and contracts, so they never show something a real cabinet could not (docs/platform/demo.md).
- **Scripts.**
  - Kept out, as recommended: every capability is a fixed operation.
  - The owner would accept signed scripts only if they can be made safe. That stays open: it changes the security model (Admin-approved, code-signed, two-person approval, verified on the cabinet, run by the broker with typed parameters) and needs its own design before any work.
  - Configuration files reach cabinets only as signed library packages.
- **Crash dumps and packet captures.**
  - The owner chose all three: crash metadata, minidump upload, and short packet captures.
  - The proposed safeguards for uploads and captures, to confirm when phase 2 is specified: Admin only, an authenticator code, encrypted in transit and at rest, kept 30 days, every access audited.
  - Captures are limited to 60 seconds, one host or port, and a size cap.
  - The Security log stays unreadable.
- **Order.** Blue screens and storage first; then network, updates, restarts and time; then fleet operations and the support call workflow (docs/spec/13-roadmap.md).
- **Excluded by the owner:** Wake-on-LAN, and every database diagnostic or repair.
- **Fingerprint scanners.** The owner confirmed two DigitalPersona models in the field: "DigitalPersona" and "DigitalPersona 36". Lumidigm is named in the module list but not confirmed as deployed.
- **Still to confirm:** each scanner model's USB hardware IDs and the vendor service it needs. Until then the platform finds scanners automatically (the Biometric device class) and a technician can pick the model on the cabinet's Fingerprint scanner page.

## From the October 2026 security review

See docs/platform/security-review.md and docs/platform/threat-model.md.

- **Tenant isolation.** Every signed-in person sees every client, because the operator's support team supports them all. If clients or partners ever get accounts, each account needs a client scope enforced in every query, with tests. Open until that need exists.
- **Firewall rules Tier 2 may change.** Tier 2 can change or delete any Windows firewall rule by its exact name, including Windows' own. Should built-in rules be read-only? Open for the product owner.
- **Driver trust.** Drivers signed by Microsoft's hardware publisher are accepted when their class is allowed and a second Admin approves them. An allow-list of approved driver catalogs would be stricter; open.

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

## Network troubleshooting (October 2026)

Built as described in [16-network-troubleshooting.md](16-network-troubleshooting.md). To confirm:

1. **Confirmation for network fixes.** Changing a DNS server or an address keeps the authenticator code for one cabinet (a mistake can cut a cabinet off; the safety net rolls it back). The same change on several cabinets uses the password, as other bulk changes do. If you want a single click for DNS fixes, say so: the safety net is what makes that reasonable.
2. **Fixed-address sites.** A site whose cabinets have fixed addresses can have its gateway corrected remotely, but a wrong address cannot: the platform does not know which address each cabinet should have. An address list per site would allow that.
3. **How often the baseline is compared.** Today a cabinet is compared when someone runs the diagnosis (and the demo seeds the alert a regular check would raise). A scheduled nightly check of every cabinet against its baseline is not built.
4. **DHCP lease renewal.** Decided: a separate `network.renewLease` operation (Tier 1, a click, no setting changes, no safety net) is built; it needs the agent upgrade that carries it. Switching to DHCP with `network.setIp` stays for a fixed address that should not be fixed.

### Full network read, site standards and known fixes (October 2026)

All of this is built on `main`; the design is in [16-network-troubleshooting.md](16-network-troubleshooting.md). Still to confirm:

5. **`network.trace`.** A new read-only operation (Tier 1, 12 a minute per cabinet) that sends ICMP probes with a rising time-to-live from the unprivileged network service, with no external program. Some firewalls drop those probes, so silent hops are shown as silent, not as failures. Keep it or leave it out.
6. **Bigger network reads.** `network.config` now returns each card's DHCP server, lease times, MTU and counters, plus up to 128 routes and 64 ARP entries. `network.test` takes a ping `count` (1 to 10) and returns loss and jitter. Cabinets need the 0.2.0 agent for these. These readers **have** run on a real Windows desktop: the agent was onboarded on Marco's HP (`deviceb`) as cabinet `DEVICEB-Lab` and the read sweep and the write tests were exercised there on 2026-11-02 and again on 2026-11-13 (`cabinet-audit/lab64/03-sweep-reads.py`, `04-write-tests.hp.py`). One caveat to re-check before each release, not a claim about the code: a later sweep log shows several central reads (`system.hardware`, `power.status`, `network.hosts`, `system.identity`) returning "no row", which is what an older agent version does with a newer read — so date the log and check the agent version before reading anything into it.
7. **Migration numbers.** `main` has 0019 to 0022. The `baseline-recovery` branch has its own 0019, so one side gets renumbered when they meet.
8. **Agent version.** The agent projects are 0.2.0. Release with `New-AgentRelease.ps1 -Version 0.2.0 -MinimumVersion 0.1.0`. Cabinets still on 0.1.x answer the new reads with an error, and the diagnosis says "not traced".
9. **Known fixes.** Decided: a member submits, an Admin or a granted Tier 2 approves, and an approver's own fix needs no second approver (a confirmation dialog, then it is logged). Fixes never expire. A fix applies to every cabinet in the fleet. A fix saved from an alert is written into the alert's resolution.
10. **Demo fleet.** Four clients with one to seven sites each, single-cabinet sites, and large sites of 20 (Harbor is four sites of 20). The guided demo is one story and ends by onboarding a real agent.
11. **Live test.** "Test <cabinet>" runs eleven read-only checks on one cabinet and can copy a plain report ([live-test.md](../platform/live-test.md)). It also shows on simulated cabinets, marked as simulated.

## Troubleshooting reads (handbook round)

- Raised the `network.test` ping count limit from 10 to 20 so packet loss has more samples. Say if you want a different ceiling; the rate limit for network tests is unchanged.
- Did not add the network connection category (Public/Private/Domain) to `network.config`. Open: do you want it as its own field, or is the firewall profile in the firewall read enough?
- `system.performance` is a single WMI snapshot, not an average over time. Open: do you want a short sampling window (for example three samples a second apart) on the agent?

## Rolling back Windows

- Added `updates.uninstall` (roll back one installed update by KB number, never restarts). It does not roll back a whole Windows version (the "Go back to the previous version" feature) or use System Restore points: those are larger, harder to undo and need a decision on which cabinets may use them. Open: do you want either, and who may run them?
- `wusa.exe` is now on the list of programs the broker may start (`pnputil`, `msiexec`, `netsh`, `tzutil`, `w32tm`, `wusa`).

## Reviews of the case-notes, watch, compare and port-check round

Two independent reviews (server and console; agent) found no critical or high defects. Fixed: the port check no longer says "nothing is listening" or "blocked" when the listener or rule list was cut short, and treats rules limited to a program or address as "limited" rather than allowed; a watch sample the cabinet refused or did not answer no longer counts as packet loss; compare pairs adapters by name, keeps duplicate rule names and shows when its list is cut at 200; the activity report reads only the error code of each command; listener counts are not silently capped at 5,000; control characters in SSIDs and profile names are replaced; a 20-ping series uses 2-second timeouts so a dead target reports 100% loss instead of timing out.

TCP series are limited to 10 attempts (ping stays at 20): answered by the team, enforced in the network.test contract and so by the agent.

### Drawer check

Built as a panel on the Network tab from existing reads (`network.config` twice, `firewall.state`) and the existing `firewall.setProfile`. The drawer network is `172.20.1.0/24` (the team first wrote 176.20.1.0 and confirmed 172). The check matches the whole /24. Open: should the range be an Admin platform setting instead of a constant in `console/src/lib/drawer.ts` and `server/src/diagnose/network-findings.ts`? Left as a constant.

### Service start types (answered)

Owner: Tier 1 and Tier 2 can change a service's start type. Built as `service.setStartType` (Tier 1 and up, one click, the same refused list as service.control, drivers never). Registry and scheduled-task changes: not answered, not built. Driver and whole-Windows rollback: not for now. DigitalPersona hardware IDs: to follow.

### Services kept disabled (built; §5.4 enforcement and role level to confirm)

The "off" side of keep-services-on/off is built on `main` (decision-log D180): a kept-disabled services policy set at the fleet,
a client, a site or a cabinet (most specific wins), stored in the settings table (no migration), shown on the cabinet's Services tab
beside each service's live start type and applied by hand with the existing `service.control` (stop) and `service.setStartType`
(disabled) operations. Tier 2 confirmation click, Admin for the fleet default, audited. The resolved read flags a sync cabinet (never
applied there) and any service that is also watched-running (a contradiction). Still to confirm:

1. **Automatic agent enforcement (§5.4).** Today a kept-disabled service is applied by hand (the §5.1 expected-vs-current model, as
   the owner chose for firewall drift). §5.4 describes the agent itself re-disabling a kept service within seconds, even offline, the
   way the watcher already puts a kept-running service back. Building that needs: the broker stopping and setting the start type to
   disabled on a schedule; a **server-signed role policy record** with the role and the revision it came from, which the agent
   acknowledges; enforcement that is not applied for *changes* after a stated age (undefined — needs a value); and a **handover**
   where both agents acknowledge a durable hold before role-sensitive changes start. These are underspecified and risky (disabling the
   wrong service strands a cabinet), so they are deferred for a careful, Windows-CI-tested build. Confirm the design before it starts.
2. **Role level.** §5.3 lists "per role" alongside client/site/cabinet; the flagship is SQL kept disabled on satellites. Watched
   services derive a role list from the role's approved baseline at approval time (`services.watched.role.<role>`). The kept-disabled
   policy leaves role level out for now: the SQL-on-satellites case can be set per client, site or cabinet, or expressed as a
   configuration-baseline service item (`mode: match`, `expect: { startType: "disabled" }`). Confirm whether a dedicated role-level
   kept-disabled list is wanted; it ties into the §5.4 enforcement above and the baseline-approval write path.
3. **The Standards tab.** Kept-disabled is shown on the Services tab with its source, but is not yet one of the settings the Standards
   tab lists (firewall policy, watched services, …). Adding it there is a small follow-up once the resolver is wired into
   `setting-origins.ts`; left out of this change to keep it focused.

### Enforcement engine (§5.4): the owner's decision and the confirmed design (2026-12-05)

**The decision.** The owner (2026-12-05) chose **genuine automatic agent-side enforcement** for the enforceable standards — the agent
puts a drifted setting back by itself, the way the watcher already restarts a kept-running service. This **reverses** the earlier
product-owner choice recorded above and at "Firewall default" ("the platform never applies it on its own") and at the USB-power item
("hand-applied is the default … until the owner says otherwise"): the owner has now said otherwise, for the enforceable standards
only. Network stays observe-only (no network standard is ever enforced; PR 2's no-IP alert is the only network action, and it only
alerts). This is the build §5.4 deferred as "underspecified and risky"; the design below is what the spec asked be confirmed first.

**Signing (decided by the builder, as the owner asked — "look into which is best").** The enforcement policy is **Admin-signed, not
server-signed**, reusing the approved-list pattern (`approved-list-signing.ts`, `agent/install/Sign-ApprovedList.ps1`): the server
assembles the policy document, an Admin signs those exact bytes on their own computer, and the broker checks the signature against the
public keys compiled into the agent before it obeys. No signing key ever lives on the server. §5.4's words were "server-signed", but a
server-held key would let a server compromise mint privileged auto-actions (stopping or disabling services, closing firewall profiles)
on clinical cabinets — the exact power the agent's two-process split and the signed approved list exist to deny it. Admin-signing keeps
that guarantee. The cost is that a policy change takes an Admin's signature, the same as the approved list; acceptable, and it keeps a
second person in the loop before a cabinet is told to enforce something new.

**The PR 4 / PR 5 split (confirmed with the owner; delivery/signing boundary refined by the builder, 2026-12-05).** PR 4 is the
**server-side desired-state foundation only**, with no change to the agent and no change to the agent-facing wire contract: the
`enforcement.ts` resolver (every enforceable standard's desired value, source and mode, with the conflict and sync-cabinet
safeguards), the per-scope `hold`/`observe` mode surface (contract, routes, console read view), the content-hash revision, and the
server tests and docs. PR 5 adds the agent half the owner will test on a real Windows machine: the broker generalising its put-back
to the enforced categories, the revision acknowledgement, the handover hold, and the server recording each correction and raising the
repeated-correction alert.

The signed policy document and its **delivery in the heartbeat** were originally grouped into PR 4. The builder moved them into PR 5
with their consumer, for two reasons that make PR 4 safer and more testable, not less complete: (1) the heartbeat answer's contract is
closed (`additionalProperties: false`), so an older agent refuses the whole answer — every setting and upgrade offer it carries — if
it sees a field it does not know; a new answer field must therefore ship **version-gated together with the agent version that parses
it** (as `approvedApps.signed` and `scanner.watch` already are), which is the PR 5 agent build. (2) A signature with no verifier is
security theatre: the Admin-signing burden only buys anything once the broker checks the signature before obeying, and that check —
and the end-to-end Windows test that proves it — is PR 5. So the server→agent contract (the heartbeat `enforcement` field and the
Admin-signed document, reusing the approved-list pattern) lands atomically with the agent that consumes it and is tested on Windows in
one piece, rather than being split across two PRs with an untested, unused half sitting in PR 4. The owner delegated the signing
specifics ("look into which is best and proceed") and asked to test the agent on Windows, so folding delivery and signing into the
Windows-tested PR 5 serves that intent. The agent's C# and the DB-backed suite cannot be built or run in the build container either,
so the agent half is isolated to the PR that is tested on Windows regardless.

**The desired-state model (PR 4).** `enforcement.ts` resolves, per cabinet, the enforceable standards from the existing standards
resolvers (`watched-services.ts`, `disabled-services.ts`, `firewall-policy.ts`, `power-policy.ts`) — kept-running services,
kept-disabled services, the firewall policy, and USB selective-suspend-off — each with
its desired value, the level it comes from, and a **mode**. The mode is **`hold` by default** (enforce: put the setting back) and can
be set to **`observe`** (show drift and alert, do not put back) per category at the fleet, a client, a site or a cabinet, most specific
winning (`enforcement.mode.<category>` in the settings table, no migration). Network is not in the model at all. A content hash over
everything the signed document carries — the resolved items, the role, the sync-cabinet flag and the conflicts — is the policy
**revision** the document carries and the agent will acknowledge (PR 5), so two documents the agent should treat differently never
share a revision. The kept-disabled
safeguards already resolved (never on a sync cabinet; a service that is both kept-running and kept-disabled is a conflict) ride along
for the broker to honour in PR 5.

**Open parameters — confirmed with the owner (2026-12-05), PR 5's agent build proceeds on these.**
1. **No change-age cutoff.** The agent always enforces the current desired state, however old the change; there is no staleness
   window. The owner's words: a standing standard (e.g. the fleet firewall-off default, or a client whose firewall must be *on*)
   "could always be like that unless we change it and [the] agent should enforce it". The put-back/change distinction is therefore
   not built: the broker holds whatever the current signed policy says. **The agent enforces even when it cannot reach the server**
   (§5.4's "even offline"): it holds from the last signed policy document it stored, with no server round trip, so a cabinet that
   loses contact keeps its standards. This is why the policy is a *signed, self-contained document* the broker can trust on its own.
2. **Yes, a role-level kept-disabled list.** PR 5 adds `services.disabled.role.<role>` mirroring `services.watched.role.<role>`, so
   "SQL disabled on satellites" is one fleet-level standard, editable per client/site/cabinet where a cabinet needs it running
   instead (the conflict and sync-cabinet safeguards still apply). The owner wants the fleet default set in one place and narrowed
   as needed: some cabinets keep a service running, others disabled.
3. **Rollout mode: Hold immediately.** When enforcement first reaches a cabinet already in service, each enforceable standard starts
   in **Hold** (the recorded default), not an Observe-first rollout — the fleet is 8,000+ cabinets and cannot be promoted by hand.
   Observe stays available per scope (fleet/client/site/cabinet) for anything the owner wants to watch rather than hold.
4. **Handover hold — deferred to a follow-up PR (PR 5b).** The old/new-agent durable-hold mechanics are still underspecified; PR 5
   ships the testable core (broker put-back for the four categories, revision acknowledgement, signature verification, offline
   enforcement, and the server-side correction recording + an alert when a put-back fails) and the handover hold follows once designed.
5. **Capture-on-deploy stays PR 8 (next).** The owner also wants, when enforcement first reaches an *existing* cabinet, its current
   network/DNS/IP setup captured as the baseline with an alert on later change (to revert, edit config, or work with the client's
   team). Network stays observe-only — never auto-changed — so this is the PR 8 "capture-on-deploy baseline + drift/change alert"
   build, sequenced immediately after PR 5, not folded into it.

**Open question raised during the PR 5 server build (2026-12-05): what unit does the Admin sign?** The approved-list pattern we are
reusing signs a small number of **per-level** documents (one each for the fleet, a client, a site, a cabinet that overrides) and the
heartbeat hands each cabinet whichever level is *in force* for it — one signature covers thousands of cabinets. But the enforcement
policy modelled in `enforcement.ts` is **per-cabinet**: it resolves four standards (watched, disabled, firewall, USB), each possibly
in force at a different level, plus the per-cabinet mode (hold/observe), role and sync-cabinet flag, into one document. Signed as
modelled, that is **one Admin signature per cabinet — 8,000+ signatures, re-triggered whenever any governing default moves** (a single
fleet firewall-default flip re-signs the whole fleet). That collides with the owner's "can't manually do each" and must be settled
before the server assembly and the C# broker are built on it, since the choice decides the signed document's shape and how much
resolution logic lives on the agent:
  - **(A) Per-cabinet document, signed in one automated batch.** Faithful to the model already built (the committed
    `enforcement-policy` schema is per-cabinet). The server resolves every cabinet's exact policy; the Admin signs the batch in a
    single offline ceremony on their own computer (P-256 signing is microseconds each; the human approves the run once, not each
    cabinet). All trusted resolution (conflict/sync-cabinet gating, most-specific-wins) stays on the server, and the broker only
    verifies and applies — the smallest, most auditable agent. Cost: a fleet-wide change needs a re-sign run before it reaches any
    cabinet (the old signed policy stays in force until then, exactly as the approved list behaves today — arguably a feature, since
    it keeps a second person in the loop). **Builder's recommendation**, as it keeps the agent minimal and matches the owner's
    delegation ("look into which is best and proceed") while setting the fleet default in one place.
  - **(B) Per-level standard documents, broker resolves.** Sign each level's standard lists (a handful of documents, exactly like the
    approved list); the cabinet receives the signed level-documents that apply to it and the **broker** combines them and applies the
    conflict/sync-cabinet gating. Fewest signatures and no re-sign on scale. Cost: moves trusted resolution logic into the C# broker,
    and the per-cabinet mode (hold/observe) overrides still need their own signed per-level documents — more agent logic and a larger
    Windows-tested surface.
  - **(C)** Something else the owner prefers.
This is logged per the "stop and ask rather than guessing" rule; the committed schema assumed (A) and would be revised for (B).

**Decided (2026-12-05): (A) per-cabinet document, signed in one automated batch.** The owner confirmed the builder's recommendation.
The server resolves and writes each cabinet's exact policy bytes; an Admin signs the batch in a single offline ceremony on their own
computer (the signing tool iterates — P-256 signing is microseconds each — and the human approves the run once). All trusted
resolution stays on the server and the broker only verifies the signature against its compiled-in keys and applies, keeping the agent
minimal. A fleet-wide change re-emits the affected cabinets' documents for the next signing run; until the Admin signs, each cabinet
holds its last signed policy (same behaviour as the approved list, and it keeps a second person in the loop before a new standard is
enforced). The committed per-cabinet `enforcement-policy` schema stands; PR 5 builds the server assembly and the batch signing tool
(`agent/install/Sign-EnforcementPolicy.ps1`, mirroring `Sign-ApprovedList.ps1`) on it.

**Built (PR 5, 2026-12-06).** The server half (PR 4 before it) and now the agent half are in:
- *Contracts:* `agent/enforcement-policy` and `agent/enforcement-policy-signature` schemas; the heartbeat answer carries the signed
  policy and the heartbeat carries the revision acknowledgement (both version-gated — the answer field reaches only agents from 0.4.0,
  since the heartbeat-answer contract is closed); the event schema gains the `enforcement` kind (fields `category`, `revision`).
- *Server:* the per-cabinet document assembly, the pending→live batch-signing flow (assemble, download to-sign, upload signature,
  verify, promote), version-gated heartbeat delivery, and the correction recording with the enforcement-failed alert (a put-back
  Windows refused or that still reads back wrong; it closes when the category is next corrected). Owner's decision, 2026-12-07: a
  setting the agent keeps putting back is the hold working and raises no alert; only a failure does. The repeated-correction alert
  0054 added was replaced by this in 0055.
- *Agent (C#, 0.4.0):* `EnforcementPolicyTrust` (verify the signature against the compiled-in list-signing keys, same keys as the
  approved list), `EnforcementPolicyFile` (read and resolve the held policy from the persisted heartbeat answer — the offline hold —
  with the Hold-only, sync-cabinet and conflict safeguards), `EnforcementWatcher` (the broker's 30-second put-back of kept-disabled
  services, firewall policy and USB selective-suspend-off; keeping services running stays the service watcher's job), and
  `EnforcementJournal` (the held revision and the corrections, broker-written and network-read — the same one-way channel as the
  firewall journal). The agent build compiles the whole solution and runs its Core and Contracts tests; the firewall and USB runtime
  behaviour is proven on windows-latest CI and the owner's Windows testing.

**Still deferred:** the handover hold (PR 5b) and capture-on-deploy (PR 8), as scoped above. In the order approved on 2026-12-07 (docs/platform/plan-to-completion.md) they are PRs 45 and 46.

**PR 5 review (2026-12-06, owner).** Four refinements from the owner's review of the PR, confirmed and built:
- **Read-only cabinets are never put back, and the broker records nothing there.** On a cabinet the client runs read-only, `EnforcementWatcher` returns before it compares anything: no put-back, no journalled correction and so no repeated-correction alert. It still acknowledges the held revision, and the hold resumes the moment read-only is turned off. What the console shows for such a cabinet is the state the cabinet already reports of itself (its firewall profiles, and the services and power reads). A read-only cabinet does not *report* drift either: decided by the owner on 2026-12-07, since an enforced standard alerts only when enforcement fails (corrected 2026-12-07 after the owner's review: an earlier wording said it recorded drift, which it never did).
- **Kept-running services have no hold/observe mode.** They are kept running by the service watcher, never a broker put-back, so `services.watched` carries no settable mode: the server refuses to set one, the console shows it as the service watcher's rather than a Hold/Observe choice. The other three standards keep the mode.
- **A role change does not lift the policy already held: the cabinet keeps enforcing it until an Admin re-signs at the new role (deliberate in PR 5).** The signed document carries the role it was signed for (it is in the revision hash). When a cabinet's role changes, the server stops serving the old document, and the console sees the mismatch because the current revision moves away from the signed one and the cabinet shows as waiting for a signature. But the broker keeps its stored hold: only a newer signed document replaces it, and an answer that carries none never lifts it (an unsigned "drop the hold" would let anyone who controls the server switch enforcement off). So until the Admin re-signs, the cabinet keeps enforcing the policy of its old role — on a satellite promoted to sync, that includes the satellite's kept-disabled list. The fix is the handover hold (PR 5b): a policy for the new role is stamped and signed **before** the role switch takes effect, so the cabinet never runs a role it holds no policy for. Until then, re-sign at the new role as part of any role change (corrected 2026-12-07 after the owner's review: an earlier wording implied the broker drops a wrong-role policy, which it does not).
- **The firewall-vs-network split.** Firewall on/off is enforced; networking (static/DHCP, DNS) stays observe-only and is never changed — its drift and last working value are shown so the client's team can set a cabinet up. That capture is the PR 8 build above; pointing satellites at the sync cabinet is a later step.

### Which standards need an authenticator code (decided)

The cabinet's **Standards** tab lists every setting a cabinet is held to (firewall policy, network baseline, time zone, sync cabinet, scanner IDs, watched services, configuration baseline, and since F6.R5 approved programs and USB watch) with the standard, the level it comes from, and what the cabinet reports; a line opens a window with every level and the editors.

A code on an edit helps only against one threat: someone using a signed-in browser session that is not theirs (a stolen cookie, an unlocked workstation). It does not help against a compromised server, which can write the database and issue commands without any console code; what limits that is on the agent: the fixed operation catalog, schema checks on every input, private-address-only sync targets, signed packages and upgrades, and the safety net that undoes a change that cuts a cabinet off. So a code is kept only where a hijacked session could do harm that reaches cabinets or traffic, and dropped where the setting changes no cabinet and any later change to a cabinet has its own confirmation:

| Setting | Code? | Why |
|---|---|---|
| Client and fleet firewall policy | Yes (Admin) | It decides how every cabinet of the client is told to set its firewall; a hijacked session could weaken them all. |
| Sync cabinet address (per sync cabinet), a satellite's sync cabinet, and sync ports (site, client, fleet) | Yes (Admin) | They decide where every satellite's connection test and the checks after it are pointed. |
| Network baseline | No (Tier 2 and up, one click) | It changes no cabinet. The diagnosis only proposes fixes, and each fix that changes an address or DNS asks for its own code with the exact values. |
| Scanner hardware IDs (fleet, client, site, cabinet) | No (Tier 2 and up, one click) | It changes only which device the scanner checks look at. Installing a driver is a separate step with its own code. |
| Site time zone, watched services | No (already one click) | Time zone changes no cabinet; the watch list only restarts services, never changes a start type, and refuses remote-access services. |

Every edit is role-limited and audited with who, what and the before and after. A one-time token sent to the scanner or baseline endpoints is still accepted and used up, so older clients keep working.

### Decisions, October 2026 (owner)

- **Tier 2 may change or delete any Windows firewall rule by exact name** (C8): yes. It stays audited and bounded by the safety net.
- **No second approvals** for policy changes unless clearly better; the authenticator code on firewall policy and sync-cabinet changes stands as decided above.
- **No printer features** (queue, spooler clearing, printer reads).
- **No email, chat or Salesforce integration.** Case notes stay copy and paste.
- **New device sign-ins are shown.** The server remembers each browser by a random device cookie (only its hash is stored). A sign-in from a device or network the account had not used before is marked in the person's own sign-in list, announced to them right after sign-in, listed for Admins, and raises a security alert. An account's first device is not "new".
- **Cookies** carry the `__Host-` prefix (C6): Secure, HttpOnly, SameSite=Strict, Path=/, no Domain. Everyone is signed out once when this is deployed.

### Support actions and Windows reads, October 2026 (built, and since run on a real cabinet)

Nine new read-only checks (`system.security`, `software.list`, `startup.list`, `sessions.list`, `shares.list`, `reliability.list`, `disk.folders`, `dns.cache`, `power.status`) and four actions, all in the fixed catalog, served by the broker:

| Operation | Who | Confirmation | What it runs |
|---|---|---|---|
| `system.restart` | Every role (shutdown: Admin only; D28) | authenticator code, bound to the parameters | `shutdown.exe` by full path, argument array, message as one element; delay 0 to 3600 s; `cancel` runs `shutdown /a`. |
| `process.end` | Tier 2 | authenticator code | Ends one process named by ID **and** name together. Windows' own processes, the security software, remote-access tools and the agent are refused (compiled-in list). |
| `system.checkHealth` | Tier 1 (read) | none | `dism.exe /Online /Cleanup-Image /CheckHealth`: looks only. The answer is read by exact English phrases; anything else is "not clear". |
| `power.set` | Tier 1 | one click | USB selective suspend through `powercfg.exe` (both power sources, then re-applies the plan); Fast Startup by writing the single registry value `HiberbootEnabled`. |

- **Registry write (decision to confirm):** Fast Startup has no `powercfg` switch other than turning hibernation off, so the broker writes the one fixed value `HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Power\HiberbootEnabled`. No other registry value can be written; there is no generic registry operation.
- **Shutdown is Admin-only** because a shut-down cabinet stays off until someone switches it on. The server checks this; the agent has no notion of roles.
- `network.setIp` accepts a static address **without a gateway** (a link with no router, such as the drawer's). With no gateway the agent clears any gateway left from before; Windows may refuse the empty list on some builds, in which case the address is still set.
- `network.renewLease` accepts `release: true`: give the lease back, then ask for a new one.
- The drawer check offers **Set the drawer address** when the drawer link's address, addressing or gateway is wrong: the standard drawer address `172.20.1.0` with the mask 255.255.255.255 (/32), static, no gateway; nothing is typed.
- Scheduled-task last and next run times and logon times are empty in this version (Windows needs per-task calls for them).

**Open question for the owner:** whether Fast Startup should be changeable at Tier 1 as built, or Tier 2 like the other settings that survive a restart.

### Fleet search, trends and last-known state, October 2026 (built)

- **Fleet search reads stored answers only.** It never sends a command. It matches the latest successful answer of one read per cabinet (installed programs and updates, startup items and tasks, shares, signed-in users, the DNS cache, and fixed keywords for security and power state), as a plain-text part of a name: no patterns, and `%` or `_` mean themselves. The answer says how many cabinets in scope have ever been read, so "none found" is never mistaken for "none have it". Searches are audited. Stored answers are kept as long as command results are (platform retention setting). A name search reads each answer's searchable names, stored beside it in lower case when it arrives, not the whole stored answer (F21.R4, decision-log D63); an answer stored before November 2026 has none and is read whole, as before.
- **Load samples ride on the heartbeat** as an optional `health` object (processor use since the last heartbeat, memory in use, free space on the system drive, whole percents). The server stores at most one per cabinet every 15 minutes and keeps 14 days (under 1,400 rows a cabinet, about 150 MB for 1,000 cabinets and 1.2 GB for 8,000), enough for a week's trend. They come from plain Windows calls that need no rights. Older agents send none and the chart says so.
- **Last known state:** every reading on a cabinet's Windows tab shows the latest stored answer with when it was read, whether or not the cabinet is online; Run reads it again.
- **Peripherals by type of device** are placed in a class by plain words in the device's name (fingerprint scanner, network adapter, keyboard and mouse, touch screen, card reader, barcode scanner, storage, audio, camera, hub, other). Printers are not a class.

### Drive failure prediction, October 2026 (built, thresholds to tune on real drives)

**Removed 2026-11-25 (D152).** The owner keeps free space only: the platform no longer reads drive health (SMART), keeps no drive history, raises no drive-risk alert and has no drive thresholds. The free-space forecast stayed and ran from the daily job until 2026-12-07, when a threshold alert on every drive replaced it ("Low disk space on every drive" below, D187). An agent before D152 still sends its SMART report and `smart_warning`; both are accepted and ignored until the agent drops them (plan item 4.16). What follows is the record of what was built.

The agent already checked each drive's own health report once a day (`disk.smart`: Windows' verdict, the drive's failure prediction, reallocated and pending sectors, uncorrectable errors, wear, heat) and raised an event for a drive in trouble. What was missing was **history**: a drive whose reallocated sectors go 0, 3, 11, 26 over a month looks the same, one day at a time, as one that has had 26 for years.

- **The agent sends each daily drive report once** with the next heartbeat (`health.drives`, up to 32 drives, the same fields as `disk.smart`). Nothing new runs on the cabinet and nothing needs administrator rights beyond what the daily check already used.
- **The server keeps one sample per drive every 12 hours for 400 days** and judges the history (`server/src/services/trends.ts`, plain arithmetic, tested with plain numbers). Levels: *ok*, *watch* (look at it), *act* (plan a replacement), *urgent* (back up and replace now).

| What the history shows | Level |
|---|---|
| The drive predicts failure, or Windows says it is failing | urgent |
| Uncorrectable errors or pending sectors above zero | act; urgent when the number grew in the last 30 days |
| Reallocated sectors above zero and steady | watch |
| Reallocated sectors that grew in the last 7 days | act |
| 8 or more new reallocated sectors in 30 days | urgent |
| Wear 80%, 90%, 95% or more | watch, act, urgent |
| Wear rising so that 100% is reached within 180 days, or 60 days (needs 4 reports over at least 14 days) | act, urgent |
| 60 °C, 70 °C or more; or 10 °C hotter than 30 days ago | watch, act, watch |
| Windows health "warning" | watch |

- **Alerts:** a drive reaching *act* raises a minor "Drive failing" alert, *urgent* a major one, once and only when its level rises. *Watch* raises nothing; it shows on the cabinet's drive page and in the Fleet page's "Drives to look at" list, which appears only when a drive is a concern.
- **Free space is forecast too:** the system drive's free percentage over the last 14 days (at least 48 samples over 5 days) is projected forward; a drive that would be full within 30 days raises a "Low disk space" alert (major within 7 days).
- **The thresholds are first estimates.** SMART attributes differ by maker and by interface (NVMe reports wear and spare capacity; SATA reports reallocated sectors), and Windows exposes only some of them. They should be reviewed against real cabinets' drives after a few weeks of data; every rule is a constant in one file.

## Database engine changed to SQL Server (October 2026)

Decided by the owner: the platform database is Microsoft SQL Server 2022, because the owner's teams already run SQL Server and its management tools. The first milestones had used PostgreSQL; nothing was ever deployed on it, so there is no data to migrate and the schema is one consolidated baseline (`server/migrations/0001_baseline.sql`). How the code talks to it, and what differs on purpose, is in `docs/platform/sqlserver-port.md`.

Open: the edition (Express is free to 10 GB and fits a small deployment; Standard or Enterprise for more or for high availability), and backups for a managed deployment (the compose kit documents a BACKUP DATABASE routine; a production install should use the owner's existing backup tooling).

## Agent communication cadence (October 2026)

The owner asked for the cheapest communication that still delivers commands within seconds and detects offline cabinets within about 5 minutes. Protocol 1.1 (03-protocol.md) keeps the 25-second long poll as presence and NAT keepalive, moves the heartbeat to every 5 minutes by default (server-directed), and adds leased delivery, durable results, admission control and paced catch-up. Still open:

- **Outbound proxies.** Some clinics may require one. Proposal: an explicit proxy setting in the agent's configuration (HTTP CONNECT only, no automatic discovery), with mutual TLS end to end through the tunnel. Not built until a clinic needs it.
- **A cabinet clock that is far off** (a dead CMOS battery) fails certificate validation, so the agent can never report it. Proposal: tolerate a not-yet-valid or expired server certificate only to send a time report, never commands. A security decision; not built.
- **Certificates of cabinets switched off for over 60 days** expire and need a new bootstrap token. The server now raises an alert a week before an unrenewed certificate expires.
- **The poll's `ack` query string has no contract schema yet.** The server checks it strictly in code (only `ack`, at most 50 GUIDs, comma-separated, anything else 400). Proposal: add `envelopes/commands-request.schema.json` to the contracts so the agent and server share it.
- **Pacing is set in the settings table only** (`agents.heartbeatSeconds` 60–900, default 300; `agents.pollSeconds` 15–110, default 25; `agents.eventsPaceMs` 0–60000, default 2000). The console's settings contract has no fields for them yet. Under load the server raises the events pace (×4, at least 10 s).
- **A re-offered command answered "replayed"** by an agent without a stored result is taken as the acknowledgement, not the outcome; the command then expires as unanswered unless the real result arrives.
- **A command acknowledged but not yet stored** is lost if the agent process crashes in between (it is not offered again because it was acknowledged); it expires on the server and the console shows it as expired. Proposal if this matters in practice: acknowledge only once the command is in the agent's durable queue.

## Database at 10,000 cabinets on SQL Server Express (October 2026)

Built to fit one 4 vCPU / 8 GB machine with SQL Server Express (1.4 GB buffer pool, 10 GB per database); sizes in [performance](../platform/performance.md) "Database size". Differences from the spec, and questions for the owner:

- **Events are kept 90 days (the owner's decision, October 2026), with the bulky JSON cleared after 30 days for events that have no alert.** Whole, 90 days of events would be about 7.7 GB of the 10 GB an Express database may hold; with the clearing it is 4.8 GB and the database about 9.2 GB in the first year at 10,000 cabinets (docs/platform/performance.md "Events: 90 days within 10 GB"). That fits Express only barely and not in year two. *Open for the owner: command answers 30 days instead of 90 (-1.4 GB), clearing after 14 days instead of 30 (-0.5 GB), or SQL Server Standard.* The cleared events keep their kind, times, cabinet and device; detail and source are gone, so an old unalerted event cannot show its message. Alerted, security and crash events stay whole.
- **Load samples older than 48 hours are kept as one row per hour** (minimum, average, maximum) for the rest of the 14 days; the trend chart shows hourly points before that.
- **Offline and site-outage alerts wait after the server or its database was away** (or when fleet-wide contact falls by more than half, or no heartbeat arrives for 3 minutes) until the offline window plus the agents' 5-minute backoff has passed. The fleet-wide signals count only with at least 20 cabinets reporting, so small installations behave as before. A real regional outage of more than half the fleet is therefore reported up to an hour late (until the remembered "usual contact" ages out). *Owner to confirm.*
- **The audit log is never pruned**, and grows by about 1.7 GB a year at the assumed support activity: it reaches Express's 10 GB in roughly three years. *Open: archive older years to signed files (the chain checkpoint makes that verifiable), or move to SQL Server Standard.*
- **Command results** are the largest table after events and are not compressed by SQL Server (page compression skips varchar(max) values). Keeping them 30 days instead of 90 would save about 1.4 GB at the assumed volume. *Open.*

## Operations telemetry and alerts (October 2026)

Decided by the owner: no email features of any kind. The platform counts its own health (docs/platform/operations.md) and raises operations alerts through the security alert mechanism; nothing is sent out. Choices made where the spec was silent:

- **The database account cannot see `sys.master_files`, msdb or volume statistics by default**, so the size guard reads `sys.database_files`, and free disk and backup age show "unknown" (and raise nothing) until the host admin grants `VIEW SERVER PERFORMANCE STATE` (2022) and `SELECT ON msdb.dbo.backupset` to the application's login. *Owner to decide whether the compose kit should grant them.*
- **Thresholds**: database 70% and 85% of the Express limit (no alert on editions without one); free disk below 10% or 5 GB; no backup within 36 hours (or none recorded when msdb is readable); certificate authority within 60 days of expiry; 5xx spike = 20 or more server errors and 2% of requests over 5 minutes; shedding = more than 5% of requests turned away in each of 10 minutes (minutes with under 20 requests do not count). All are constants in `ops-health.ts` and `ops-meter.ts`.
- **Size, disk, backup and CA alerts close themselves** when the condition is gone (audited as `security_alert.auto_resolve`); error and shed alerts stay open until an Admin closes them.
- **Agent faults are reported as codes** in `agent_status` events (`check` and `code` fields, e.g. `loop_restart` / `heartbeat`, `renewal_failed` / `http_503`), at most once an hour per code. Update failures were already reported by the upgrade status; event-queue losses already existed.
- **Pacing settings** (heartbeat, poll length, event pace) are editable in Admin -> Settings; values read from the table outside the ranges are clamped, no longer replaced by the defaults.

## Troubleshooting workflow (October 2026)

Decided while building it, for the owner to confirm:

- **Runbook approval needs an authenticator code, as rules do.** A runbook cannot run anything by itself, but it tells a Tier 1 person which button to press, so an Admin decides. An Admin who writes one still approves it in a second step.
- **Only changes confirmed by a click can be a runbook fix.** Changes that need an authenticator code (network addresses, restarts, package installs) stay on the cabinet's own pages. The firewall policy is filled in by the server, so a runbook sends it no parameters.
- **Error trends count days as the UTC date the platform received the events**, and "cabinets" as the busiest day's count, because distinct cabinets over several days would need a scan of the events table at request time or a nightly scan of 30 days. Today's partial day is not shown. The nightly job reads one finished day through the `events_received_at` index. If exact seven-day distinct counts matter, a second nightly pass over seven days is the way.
- **Case notes keep their text out of the audit log** (free text can hold anything); the audit log records that a note was added, its length and what it hangs on. Redaction by an Admin needs a reason and keeps the note.
- **Diagnose this cabinet refuses an offline cabinet** instead of waiting for the reads to expire. The network diagnosis alone still waits.
- **Open question:** should the triage queue also include the latest cabinet diagnoses' findings (for example "wrong gateway on 5 cabinets") as groups? Today its groups are alerts by issue type and unrecognized errors; the batch network diagnosis already groups fixes by cause.
- **Answered:** the connection profile read, per-server DNS resolution and a per-hop traceroute are all built, all Windows code. `network.config` returns each adapter's Windows network profile (name and public/private/domain category) and the machine WinHTTP proxy (`agent/src/Cabinet.Agent.Windows/NetworkExtras.cs:65-70`, `:109-124`); the hosts file is the read `network.hosts`; per-server DNS resolution is one `network.test` per DNS server the connected adapters use (`server/src/diagnose/network.ts:73`); the path is the read `network.trace` (`contracts/schemas/operations/network.trace.schema.json`).

## Windows coverage (October 2026)

- **Built, and since run on a real cabinet:** `system.hardware`, `system.identity` and `network.hosts`, read-only Tier 1 reads (see 04-agent-spec.md); the read sweep ran every catalogue read on Marco's HP (`deviceb`) on 2026-11-02 and again on 2026-11-13. `docs/platform/windows-coverage-review.md` keeps the remaining ideas (update source and service health, volume integrity).
- **To confirm on a real cabinet:** the registry values that hold the last Group Policy time (`...\Group Policy\State\Machine\Extension-List\{00000000-0000-0000-0000-000000000000}`, `EndTimeLo` and `EndTimeHi`; the reading is null when they are absent), the display list from `root\wmi` `WmiMonitorID` in the services session, and TPM `enabled` from `Win32_Tpm` (needs the broker's rights). `system.identity` runs in the network process (no administrator rights needed; the domain controller lookup is a network call, which the broker never makes) and reads only the automatic sign-in flag and user name, never the password.
- **Decision:** fleet search reaches the three new readings by plain text (model, manufacturer, BIOS version, processor; domain, workgroup or local administrator name; hosts name or address) and, for identity, by the keywords `workgroup`, `auto_logon` and `no_domain_controller`. No new alert rules: a hosts line or a workgroup cabinet is shown, not raised.

- **Scanner IDs need no authenticator code (kept, reviewed).** A review pointed out that setting the fingerprint scanner IDs at fleet, client, site or cabinet level takes an optional step-up token. This is deliberate: it changes only which device the scanner checks look at, nothing on a cabinet; it is role-limited (Admin for the fleet, Tier 2 below) and audited. A token that is supplied is still verified. Say if the fleet-wide setting should require a code.

## Baselines and configuration snapshots (October 2026)

Built as phases 1 and 2 of the earlier design (see 15-baselines-and-config.md). Choices made where the spec was silent, for the owner to confirm:

- **Eleven categories**, including the `hosts`, `tasks` and `system` reads that exist since the Windows coverage work. Startup commands are reduced to the program (arguments can hold secrets). No registry value or scheduled-task action text is collected beyond these readers.
- **Who approves**: Tier 2 writes, an Admin approves with an authenticator code and a written reason; an Admin cannot approve their own proposal while another active Admin exists. *Say if a single Admin site should need a second person some other way.*
- **A baseline that is not approved is never compared with**, and a cabinet with no approved baseline is `unknown`, never `healthy`.
- **Capture leaves out per-cabinet values** (addresses, MAC addresses, interface indexes, update dates, the devices category) for scopes wider than one cabinet, and service state and link state always.
- **Retention**: change rows and health transitions follow the events retention setting; versions are kept 20 per category (plus any a healthy mark points at); healthy marks 30 days plus the newest 10.
- **Cabinet model** comes from Windows (`system.hardware`); an Admin override (a `model_override`) is **not built**. *Open question: is it needed, or is the model read from Windows always right?*
- **Quota**: 240 configuration uploads an hour per cabinet (a setting in the agent API options).
- **Windows code not run on a real cabinet**: the config collector and its registry, WMI and `pnputil` readers have mocked tests only. Run `config.snapshot` on a real cabinet and check each category before relying on it.
- **Not built (later phases)**: incidents and correlation, playbooks, restoring a difference, fleet recovery, an offline cache, registry values, scheduled-task allowlist, driver and update rollback, service start type changes.

## Serving the console under a path (October 2026)

Built so the console can sit on a shared domain at a path (for a demo front, say) instead of the root of its own origin:

- **`CONSOLE_BASE`** (a build argument of `deploy/Dockerfile`, `/` by default) is passed to Vite as `--base`, so every asset URL is built under the prefix; `console/src/lib/base.ts` applies the same prefix to the console's own addresses: routes, links, API calls, the live stream and the "we are signed out" return. The router still matches plain app paths, so no page or step has to know about the prefix. Tests: `console/test/base.test.ts`.
- **Chosen because the router compares absolute paths**: a proxy that mounts the console under `/console` cannot work while the console believes it is at `/`, and the alternative (proxying every one of the console's page paths at a domain root) breaks silently whenever a page is added.
- **The root deployment is unchanged**: with the default base the helpers are no-ops.
- **Open question:** `CONSOLE_ORIGIN` accepts exactly one origin, so a console reachable by two addresses can only be signed in from the pinned one. Say if it should accept a list.

## Open alerts of a removed cabinet (October 2026)

Removing a cabinet revokes its certificate (02-security-model.md) and takes it out of every fleet view — the client, site, offline, differences and fleet-operations queries all require `status = 'active'`. The spec says nothing about the alerts it had already raised, and they stay open. The console's alerts area therefore still lists them against a cabinet that no longer exists, and each row links to that cabinet's page, which `fleet.cabinet` serves without a status check (so a removed cabinet's page still renders).

- **Recommended, not built:** when a cabinet is removed, resolve its open alerts with a system-actor audit entry and a reason, so no fleet view can show a cabinet that is gone.
- **Also say if** a removed cabinet's alert history should stay readable somewhere (an archive or a filter that shows retired cabinets on purpose), or whether resolving them is enough.
- Found because two retired test cabinets (PetFolk / Scottsdale: `Exam Room (removed 2026-10-22)` and `Enrollment Test`) left twelve open alerts behind after their enrollment tests.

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


## Deployment: generic main, local overrides (October 2026)

Main carried one machine's deployment (a tailnet front, Tailscale Funnel, a console origin on a personal domain, the server's public IP and tailnet names, and unsigned development upgrades switched on). Decided with the owner:

- **Main is generic.** `deploy/compose.yaml` publishes the console (Caddy, 80 and 443) and the agent API (8443) on every interface, takes every machine-specific value from `deploy/.env`, and builds with `ALLOW_UNSIGNED_DEVELOPMENT_UPGRADES=false` unless `.env` says otherwise.
- **The tailnet setup is local, used when needed.** `deploy/compose.override.yaml` and `deploy/Caddyfile.local` are git-ignored; `deploy/examples/tailnet/` documents them with placeholders.
- **Console and agent API public for the test period** (cabinets on separate networks must reach the agent API). The spec's Control 3 (console on an internal network or VPN) still applies before production: set `CONSOLE_ALLOW_FROM` or keep the console behind the tailnet.
- **Open:** confirm the release private key does not live on the server host. With unsigned development upgrades on, that key alone decides what every cabinet runs.

## Sign-in limits: one person cannot lock everyone at an address out (October 2026)

Control 6 limits sign-in "per account and per address". Behind a proxy that hid the browser's address, every person shared one address, so thirty wrong passwords from anyone refused every sign-in for 15 minutes.

**The real address reaches the server.**
- Caddy sends the server exactly one address, the one it determined (`header_up X-Forwarded-For {client_ip}`).
- The tailnet example trusts `X-Forwarded-For` only from the Docker gateway Tailscale connects through. Tailscale Serve and Funnel (HTTP mode) overwrite that header with the address that connected to them, so a browser cannot plant one.
- Two assumptions follow:
  - Serve or Funnel in raw TCP mode would make the header spoofable.
  - Trusting the gateway trusts every process on the host.

**The address limit no longer locks out people it cannot tell apart.**
- **What is counted:** an IPv4 address, an IPv6 /64 (30 failures in 15 minutes), and an IPv6 /48 (120).
- **Past the limit:** only a browser that has fully signed in to the account may still try. That means past the password and the authenticator code. It is recognised by its device cookie (256 random bits, stored as a hash, marked trusted by migration 0009's `trusted_at`).
  - A password alone never makes a browser trusted.
  - Changing the password keeps only the browser that changed it.
  - An Admin ending the account's sessions (password or authenticator reset, role change, deletion) forgets them all.
  - The browser's wrong passwords still count toward the account's own lock.
- **How it answers:** a request without a trusted browser is refused before the username is looked up or a password checked, at no database cost. The browser is looked up by its device value alone, so the answer costs the same for any username.
- **After the password:** the steps that follow (authenticator code, password change, password confirmation) need a session. The account's own lock guards them, not the address limit.

**Still open:**
- **One account can still be locked by name.** Five wrong passwords lock that account for 15 minutes, whatever the address. The spec's per-account lock is unchanged. A trusted browser does not get past it.
- **People behind another site's proxy share its addresses.** That covers, for example, a rewrite on another domain. They share an address limit until each has fully signed in once from their browser. Trusting that proxy's forwarded header would need a secret only the proxy can send.

## Installing the agent: one installer per cabinet (October 2026)

The Setup page makes `Install-CabinetAgent.cmd` for one cabinet. It carries the server address, the platform CA, both package hashes and a one-time token, picks the 32-bit or 64-bit package by asking Windows, and runs on the built-in Windows PowerShell 5.1. The pasted command block, `token.txt` and `platform-ca.pem` are gone from the page.

- **Unsigned builds are the build's statement, not a default.** The installer passes `-AllowUnsigned` only when the package folder holds the `UNSIGNED-DEVELOPMENT-BUILD` marker the Docker build writes, and never when `NODE_ENV=production`. A signing pipeline leaves the marker out.
- **Accepted residual risk.** The installer is double-clicked from a folder the operator's own account can write (Downloads, a USB stick). Code running as that same account, without elevation, could change the file between the double-click and the moment the elevated part reads it. UAC is not a boundary against same-user code, and no file run from a user-writable folder can close that. What the installer does close: once elevated it works only in a new folder that only SYSTEM and Administrators can change, and it hashes the copy it unpacks, so a package swapped after the check is never the one installed.
- **The token in the file.** Like the `token.txt` it replaces, it works once, expires in 7 days, and the cabinet still waits for an Admin's approval. The installer deletes itself after a successful install.
- **Uninstall** is left on the cabinet at `C:\Program Files\Mashura\Uninstall-CabinetAgent.ps1`, outside the program folder an upgrade replaces.

## Agent API: what certificate-less traffic can spend (October 2026)

The agent API is on the public internet. Traffic without a valid cabinet certificate now has its own limits and cannot shed enrolled cabinets. The details are in 03-protocol.md.

- **Defaults:**

  | Limit | Default |
  |---|---|
  | Certificate-less requests, per source | 5 per second (burst 50) |
  | Certificate-less requests, in total | 200 per second |
  | Enrollment and its status, in total (they reach the database) | 10 per second |
  | Enrollment submissions, per source | 60 per hour |
  | Enrollment status polls, per source | 60 per minute |
  | Open connections, per source | 256 |
  | Open connections, in total | 30,000 |
  | TLS handshake | must finish within 10 seconds |

  A site's cabinets usually share one public address. Thirty of them enrolling the same day are well inside these limits, and a refused attempt keeps its token and retries.
- **Two deployment caveats, not handled in code:**
  - **Behind a load balancer without PROXY protocol, every source shares one address.** The per-source limits then become one shared limit, which still never touches the enrolled fleet's buckets.
  - **With AGENT_API_WORKERS above 1, each process keeps its own buckets.** The effective limits are multiplied by the number of workers.
- **Not covered by this change: a valid cabinet certificate that multiplexes many HTTP/2 streams.** It still draws on the shared request bucket. That is an insider or stolen-certificate case, and a per-connection request limit is the follow-up.
- **Handshake floods large enough to saturate the CPU need a network-level limit**, such as the provider's firewall or a rate limit in front of port 8443.

### Open: the approved list on the cabinet is written by the network process (2026-10-25)

The cabinet's copy of the approved list lives in `state\monitor-settings.json`, which the network service writes from the heartbeat answer because the broker never touches the network. The network service can therefore write any list it likes: a network service that has been taken over can approve a program of its choice and then ask the broker to start, stop or end it. The list is a guard rail (it keeps an honest network service, a mistaken console request and a replayed command to what the console approved), not a wall against a compromised network process. The code comments and this file used to say the network process "cannot name a program the server's list does not carry"; that was not true and has been corrected.

The fix that would make it a wall: the server signs the list (or the whole heartbeat answer's list part) with an administrator-held key, and the broker pins that key the way it pins the upgrade keys (compiled in, changed only by a signed agent upgrade), refusing any list whose signature does not verify. Questions for the owner: which key signs it (a new KMS key, or the upgrade signing key's chain), whether the console's list change then needs an offline signing step, and what a cabinet does between an agent upgrade that adds the check and the first signed list (proposal: approve nothing).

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

## Signing the approved list (October 2026)

This answers "Open: the approved list on the cabinet is written by the network process" above. The owner chose to sign the list with an Admin key kept offline, knowing every list change then needs that key.

- **The key.** A P-256 key of its own, never the release key. `New-ApprovedListTrust.ps1` refuses a key the agent already trusts for releases. It is one of:
  - a key file protected by a passphrase, kept on removable media (`-NewKey`);
  - an AWS KMS key;
  - an Azure Key Vault key.

  The private key never reaches the server.
- **Where the cabinet gets the public key.** It is compiled into the agent from `contracts/trust/approved-list`, the way the release key is, so only a signed agent upgrade can change it.
  - An earlier plan had the installer write the key into a folder only administrators can change. That was dropped because the server makes the installer files: a server that had been taken over could put its own key into every new installer.
  - At most two keys are held, the current one and the next, so the key can be changed.
- **What is signed.** One level's list, as a small JSON document the server writes once when an Admin saves the list (`agent/approved-list.schema.json`).
  - The document holds `product: "mashura-approved-list"`, the level, the scope id, the version, the time, and the entries.
  - The signature covers those exact bytes (`agent/approved-list-signature.schema.json`).
  - Nobody re-serialises the document, so the bytes the Admin signed are the bytes the cabinet checks.
- **Checking it.** The server and the agent run the same check, held to the same vectors (`contracts/vectors/approved-list-vectors.json`):
  1. The signature, against a pinned key, before anything in the document is read.
  2. Then a strict parse. The agent refuses duplicate names.
  3. Then the contract.
- **The Admin's steps.**
  1. Save the list in the console, with a code, as now.
  2. Download it as a file.
  3. Run `Sign-ApprovedList.ps1` on it. The script prints every program the list approves and asks for `SIGN` to be typed.
  4. Upload the signature file.

  The script refuses a file that is not an approved list, and an entry that holds a control or text-direction character, since that could make the screen show something other than what is signed.
- **Until the signature is uploaded,** the level's previous signed list stays in force on the server and on the cabinets.
- **On the cabinet.**
  - An agent built with a list key acts only on a list whose signature verifies. An unsigned, damaged or wrongly signed list approves nothing.
  - An agent built with no list key works as it did before signing existed. The repository ships with no key, so nothing changes until the owner makes one and releases an agent built with it.
  - Between that release and the first signed list, those cabinets approve nothing. That was the proposal above.
- **The console flow** (part 2), on Admin → Approved programs:
  - Once a key is set up, saving shows "Version N is waiting for your signature".
  - There the Admin can download the list to sign, upload the signature file, or discard the change.
  - A list that was in force before signing was set up is offered for signing as it is, at the same version. Until it is signed, cabinets that check signatures approve nothing from it.
  - The upload is refused, and the refusal audited, when the signature does not verify over the exact document offered for that level and version.
  - Uploads need no authenticator code: the signature is the Admin's confirmation. Saving still needs one.
- **Older agents.** The heartbeat answer's contract is closed, so an agent refuses an answer that holds a field it does not know. That would also cut it off from every setting and upgrade offer the answer carries.
  - The signed list is therefore sent only to agents from 0.3.0 on; this change raises the agent version to 0.3.0.
  - Older agents get the answer they always got.
- **Delivered in three pull requests, in this order:**
  1. The format, the checks on both sides, and the two scripts. Nothing uses them yet, so behaviour does not change.
  2. The server and console flow: waiting for a signature, download, upload. The heartbeat answer carries the signed document.
  3. The broker enforcing it on the cabinet.
- **The broker** (part 3) reads the list through `ApprovedAppsFile`:
  - With a list key compiled in, it uses only the signed document in the file. It checks the signature with `ApprovedListTrust`, then the contract.
  - It never reads the unsigned entries beside it, which the network service writes.
  - A list that is missing, not signed, refused for its key or signature, or failing its contract approves nothing, and the reason is logged.
  - The service watcher and `process.end` ask the same list, so they follow it too.
  - The test agent (`Cabinet.Agent.TestAgent`) checks signatures only when `TEST_APPROVED_LIST_KEYS` names a trust file. The server tests that drive it with plain lists keep working whatever key the repository holds.
- **Known limit, open.** The signature proves that an Admin approved the list for some level. It does not prove the list is the one for this cabinet.
  - A taken-over network service could hand the broker another list an Admin signed. Examples: the fleet list in place of a stricter site list, or an older version of the site's own list.
  - It can no longer approve a program no Admin approved anywhere, which is the attack this change closes.
  - Binding the list to the cabinet's own site needs the cabinet to hold its site from enrollment. That belongs with the enrollment change (site set at enrollment).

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

## Open: the confirmation level for firewall rule changes (2026-10-27)

Raised in the review of #95. The spec contradicts itself:
- `contracts/schemas/operations/catalog.json` has `firewall.setRule` at `confirm: "click"`, and the click row of the confirmation-level table in `12-milestones-8-to-12.md` lists "firewall rules".
- The code row of that same table says "every rule change" needs a fresh authenticator code.

The code follows the catalog for this operation (click): `firewall.setRule` is not one of the controlled operations, so nothing raises it
(`server/src/services/commands.ts:57`, `server/src/services/controlled-targets.ts:16`). The one deliberate override is the three operations that touch a running program — `service.control`, `service.setStartType` and `process.end` — which the server raises to a code because an agent built before the approved-applications list enforces nothing (`commands.ts:52`-`:54`). Undecided: which of the two table rows is meant for rule changes. The tour copy says only "Tier 2" for rules, which is true either way.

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

## Replacing a cabinet (2026-10-27)

The owner's decisions (05-server-spec.md "Replacing a cabinet"): a reinstalled cabinet is approved as "this replaces <cabinet>"; the old cabinet is retired with its history kept; what affects the client's experience is re-applied on the machine automatically after an Admin's approval: the firewall policy, the time zone, a fixed address and DNS when the old cabinet had them, and the drawer address on the Ethernet adapter on the unidentified network. "Cash drawer" is called "drawer" everywhere.

Built in two steps: the approval and the copy of the platform's settings first; the re-apply on the machine after the new agent first reports next.

Choices made in building it (confirm or change):
- **Same site and same role only.** Moving a cabinet to another site, or changing its role, stays a separate change.
- **Only the old cabinet's own settings are copied.** What it inherited (site, client, fleet) the new one inherits the same way. An Admin-set sync address is copied; a reported one is not.
- **The old name is freed only when the new cabinet takes it.** Given another name, the old record keeps its own.
- **Alerts are resolved, not moved.** The new cabinet starts clean; the old alerts stay on the old cabinet's page.

Answered (2026-10-28):
- **The drawer address.** The whole fleet's drawers are on 172.20.1.0, and the drawer adapters use the mask **255.255.255.255**. The drawer check now expects /32 (it warned on every /32 adapter before), and **Set the drawer address** writes /32. The re-apply puts the standard drawer address on the new cabinet (below).
- **The server originating commands.** Approved: 01-architecture.md now reads "no command without a person's approval"; the re-apply's commands are issued in the approving Admin's name.

Choices made in the re-apply (confirm or change):
- **No second confirmation.** The Admin's code at approval covers the steps; each is audited as the replacement's and counts once against the Admin's hourly limit.
- **The site's time zone wins** over the zone the old cabinet had; the old one is used only when no zone applies to the site.
- **A failed step stops the steps after it**, so the address is never changed after something before it went wrong. Nothing is retried automatically; the page shows what failed.
- **It waits for the new cabinet's first report** however long that takes; it does not expire.

Open:
- **One exact drawer-adapter address (answered 2026-10-28).** Every cabinet's drawer is on a spoofed Ethernet cable, listed under adapters as Ethernet with the static address **172.20.1.0**, mask 255.255.255.255. That is now the standard: the drawer check flags any other address in 172.20.1.x and the wrong mask; Set the drawer address sets exactly it; the replacement re-apply sets it; the demo uses it. Any 172.20.1.x address still marks an adapter as the drawer link, so a wrong one is found and fixed rather than missed.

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


## Checking the CI SQL Server Express installer (2026-11-01)

Open, not built. The owner agreed the Windows CI job should check the SQL Server Express installer before running it as administrator: a valid Authenticode signature from Microsoft, and a SHA-256 pinned in the repository. It waits on two things: the real file's hash (download.microsoft.com and community.chocolatey.org are not reachable from the build container), and a CI run to prove the changed install, which Actions can now give. Reasoning in docs/platform/decision-log.md, D2.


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

## How the faulting driver of a blue screen is found (2026-11-04, waiting on a sample)

A small dump's header holds the stop code and parameters but not the faulting driver. The loaded-driver list that follows it in the file is not published by Microsoft, and reading it from memory of its layout, untested, risks naming the wrong driver. Answered by the owner (2026-11-04): build the reader against one or two real small dumps (C:\Windows\Minidump on any machine that has blue-screened), kept as test fixtures. **Waiting on:** those sample files. Until then, crash signatures group by stop code and the exception or subtype Windows records (D26).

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

## Where the time zone, clock and firewall alerts live, and who adjusts them (F21.R2, 2026-11-17, decided in part)

Asked how the time zone, clock and firewall alerts should move into alerts.ts, the owner chose the recommendation: alerts.ts holds the
statements and a fixed set of named conditions, and the checks name the condition and the scope, never SQL (decision-log D106 for the
zone and the clock, D107 for the firewall). The owner added:

- The alerts stay on the cabinet, as minor alerts. That is how they are raised today, and the move keeps it.
- What they judge must be adjustable site by site, not only fleet-wide. The time zone already is (the site's own, else its client's,
  else the fleet's; 05-server-spec.md "Site policies"), and so is the firewall policy (the site's, else the client's, else the fleet's).
  The clock tolerance was one fleet-wide 120 seconds (`CLOCK_TOLERANCE_SECONDS`). It is now set per site, with the client's and the
  fleet's as fallbacks (decision-log D109; 05-server-spec.md "Site policies"). Taken as recommended, since the spec gave no range: each
  level may set 10 to 120 seconds. Not above 120, because the agent refuses a command issued more than two minutes ahead of its own clock,
  so a looser tolerance would hide a clock that already breaks commands; not below 10, because the offset a heartbeat reports includes
  its own round trip.

Still open: the owner said these alerts should reach a higher level "if more appropriate". Not decided: whether a site where every active
cabinet has the same condition (all clocks off, all firewalls differing) should raise one site-level alert as well as, or instead of,
the cabinets' own, and at what severity. Until the owner decides, each cabinet keeps its own minor alert and nothing is raised for the
site.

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

## Path segments ending in a dot or a space (2026-12-07, open)

Windows drops a trailing dot or space from a path segment, so `C:\Vendor\.. \Windows\System32\cmd.exe` names `C:\Windows\...`
although its text has no exact `..` step. The contract's `windowsProgramPath`, and the `disk.folders` and `files.list` path
patterns, refuse only exact `.` and `..` steps (decision-log D190), and the agent's approved-list program pattern does the same.
The console (`pathShapeOk` in `console/src/lib/approved-apps.ts`) and the server (`server/src/services/program-path.ts`) refuse a
segment ending in a dot or a space, and the agent's folder check (`FilesListing.Canonical`) does too, so an approved list and a
folder listing are covered. `firewall.setRule` is not: its program path is checked by the contract alone and goes to the firewall's
CreateRule as given, so a rule can name another program than its text reads.

Open: whether the contract (and the agent's program pattern) should refuse a segment ending in a dot or a space, as the console
and the server do. Suggested: yes, before firewall rules with a program path are used on cabinets. Found in the owner's review of #390.

## Applicability by Windows version (plan section 3, 2026-12-03, decided, one default open)

A software-library package now declares the Windows versions it is for (a non-empty subset of `windows10` and `windows11`);
a cabinet reporting Windows 10 or 11 but not a version the package lists is left out of a rollout as not applicable, never
failed (decision-log D177). The check tells those two apart and nothing else, so a cabinet reporting `windowsServer` or
`other` is offered the package the same as one that has not reported its Windows. Two choices are written into the code,
one the owner decided and one a default to override before the milestone ships:
- **Packages only, not agent releases.** The owner chose this on 2026-12-03 over putting the field on agent releases too
  (one reading of plan decision 10). An agent release is one version per architecture and runs on both Windows 10 and 11, so
  it has no per-version distinction to declare; library packages (drivers, MSIs) are what differ by Windows version. If a
  future agent release must drop a Windows version, add the same field to `agent_releases` and the release-create flow then.
- **A cabinet that has not reported its Windows, or reports `windowsServer` or `other`, is still offered the package** (no
  Windows 10 or 11 version is known for it, so nothing rules it
  out). This never strands a cabinet and mirrors how an unreported architecture is treated as `windows-x64`. The alternative
  — skip a cabinet until it has reported a supported Windows — is safer against a wrong install but can silently leave older
  cabinets behind; change `shortfall()` in `server/src/services/capabilities.ts` (the
  `product === "windows10" || product === "windows11"` condition on the product check) to switch to it.

The supported-Windows set is the uploader's declaration, not read from the package bytes: a Windows 10 and a Windows 11 build
are identical to the loader, unlike a release's architecture, which the server reads from the programs inside the zip.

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


## Alert notifications (plan PR 7, 2026-12-07, decided, two defaults open)

Built as the plan says, with these points the plan left open, each taken as the safer reading and recorded in decision-log D195:

- **"The operators' route" is any route that asks for System health alerts**, and only a route for every client may: a client's route
  receives that client's cabinets and nothing about the server.
- **"Routing by severity"** is the two choices the plan names: major alerts opened and closed, and a daily digest of minor alerts.
- **Grouping is by site within one scan** (every 30 seconds): the major alerts a site opens in the same scan are one message, at most
  20 lines with the rest counted, and the same for those that close.
- **Messages carry the alert's title**, never its detail: a title is written by the server from fixed words and names, while detail
  can hold text a cabinet sent.

Open, with the default built:

- **Private webhook addresses are refused.** Every address a route's host resolves to must be public, so a receiver inside the
  operator's own network (an on-premises chat server, a relay on 10.x) cannot be used. This keeps a route from reaching the server's
  own network or the cloud metadata address. Suggested: keep it, and if an on-premises receiver is needed, add an allowed list of
  internal hosts set at install time, not from the console.
- **The digest goes out after 07:00 UTC.** One fixed time for every route, chosen so it lands in the European morning. Suggested:
  per-route time zone when the settings table (PRs 29 to 30) takes routes over.

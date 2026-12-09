# Agent Specification

## Runtime

- C# on .NET 10 (LTS), published self-contained so cabinets need no separate .NET install
- Supported on Windows 10 and 11. Not deployed to Windows 7.
- Installs to Program Files; data, queue and logs live under ProgramData. Both folders are writable only by SYSTEM and Administrators.
- The binaries are Authenticode-signed. At startup the agent checks the signature on its own files and reports any mismatch as a security event.
- Makes outbound HTTPS connections to one hostname only. Cabinets need no inbound firewall ports opened for the agent.

## Privilege separation

The agent runs as two processes, so the code that handles data from the network never has administrator rights.

- Network process: runs under a dedicated low-privilege service account. It talks to the server, parses every message, validates every command, and runs read operations that need no special rights.
- Broker process: runs as LocalSystem, because installing drivers and changing firewall and network settings require it. It never opens a network connection. It accepts requests only from the network process, over a local named pipe whose access list admits only that one service account, and only as typed operation requests. It validates each request again itself before acting.
- Read operations that need administrator rights, such as drive health data, also go through the broker.
- Why it matters: if an attacker finds a bug in how the agent parses messages, they land in a process with almost no rights. The privileged code is small, never sees raw network data, and is easy to review line by line.

## Read-only mode

The agent can be installed in read-only mode, set in its local protected configuration. In this mode it rejects every write operation, whatever the server sends. This suits clients who allow diagnostics but not remote changes. Only reinstalling or a local administrator can change it.

## Main loops

- Command loop: long poll for commands, validate, execute, post results
- Heartbeat loop: every 60 seconds against a 1.0 server; once the server sends any Protocol 1.1 field, at the interval it names (default 300 seconds; see 03-protocol.md, Protocol 1.1)
- Monitor loop: background watchers that produce events
- Event sender: drains the on-disk event queue to the server

## Command validation, in order

1. The operation name is in the catalog
2. The cabinet ID is this cabinet's
3. The command has not expired
4. The command ID has not been seen before
5. The parameters pass the operation's schema
6. For write operations: the agent is not in read-only mode, and the local write limit is not exceeded

Any failure produces a rejected result with the matching code, and nothing runs.

## Local rate limits

Enforced by the agent itself, so even a compromised server cannot flood a cabinet:

- At most 20 write operations per hour
- At most 10 network tests per minute
- At most 60 read operations per minute

## Allowed event logs

The agent reads only these logs. The list is compiled into the agent; adding a log requires a signed agent upgrade.

- System, Application and Setup
- Device and driver: Microsoft-Windows-Kernel-PnP/Configuration, Microsoft-Windows-DriverFrameworks-UserMode/Operational
- Hardware errors: Microsoft-Windows-Kernel-WHEA/Errors
- Storage: Microsoft-Windows-Storage-Storport/Operational, Microsoft-Windows-Ntfs/Operational
- Network: Microsoft-Windows-NetworkProfile/Operational, Microsoft-Windows-Dhcp-Client/Admin, Microsoft-Windows-DNS-Client/Operational
- Firewall: Microsoft-Windows-Windows Firewall With Advanced Security/Firewall
- Updates: Microsoft-Windows-WindowsUpdateClient/Operational

Never readable: the Security log, which holds sign-in and credential activity. Some channels above are turned off by default in Windows; the agent reports which ones, and whether to turn them on is a separate decision (09-open-decisions.md). Channel names are confirmed on a real cabinet during milestone 1.

## Read operations (Tier 1 and up)

- system.info: hostname, OS version and build, uptime, agent version, read-only mode, cabinet role, serial number
- eventlog.channels: every allowed log with its entry count, size, newest entry time, and whether it is turned on
- eventlog.query: entries from one allowed log, newest first, filtered by level, time range, source and event ID, 100 per page, capped at 500 per call. Returns summary fields: record ID, time, level, source, event ID, and the first line of the message.
- eventlog.get: the full detail of one entry by log and record ID: complete message, source, event ID, level, task category, keywords, opcode, process and thread IDs, computer name, every event data field, the device instance ID when the event concerns a device, and the raw event XML
- devices.list: every Plug and Play device with class, name, status, Windows error code, hardware IDs and the driver in use. Can be filtered to devices with problems.
- usb.ports: every USB hub and device Windows has a record of (root hubs, hubs and devices; the per-interface MI_ entries are left out), each with the hub and port from its registry location text (`Port_#0002.Hub_#0003`), whether it is connected now, its status and Windows problem code. Devices that were plugged in before and are not now are included with present false, which is how a scanner that has gone from its port is still tied to the port it was last on. Read-only, from WMI and the device registry; no administrator rights.
- drivers.list: installed drivers with published name, original name, version, date, provider and signer
- peripheral.status: the fingerprint scanner, read as an ordinary USB Plug and Play device. The agent finds it by the hardware IDs in its local configuration and reports whether it is connected, its status and any Windows error code, and its driver name, version, date and signer.
- system.hardware: manufacturer and model, BIOS vendor, version and date, processor model and logical cores, memory size and modules (up to 32), TPM present, enabled and version, Secure Boot on, off or unsupported, last boot time, connected displays with their native resolution (up to 16), and serial (COM) ports with their device name and driver provider and version (up to 32). Read from WMI and fixed registry keys; every value the cabinet cannot read is null. Served by the broker.
- system.identity: domain or workgroup and its name, whether a domain controller can be found (domain-joined only), the names of the local Administrators group's members (up to 64, names only), whether automatic sign-in is on and the user name it uses, and when Group Policy last applied. The automatic sign-in password and every other secret are never read. Runs in the network process, which needs no administrator rights; the domain controller lookup is a network call, which the broker never makes.
- network.hosts: the entries of the hosts file (address and names), up to 500. Comments and blank lines are dropped. The path is fixed, `%SystemRoot%\System32\drivers\etc\hosts`, built inside the operation; it is not a general file read and takes no path. Served by the broker.
- updates.status: installed update history, pending updates, last check time and last install result
- files.list: one directory on the C drive at a time, listing names, sizes and dates, paginated. Listing only.
- network.config: every adapter with name, type such as Ethernet or Wi-Fi, connected or disconnected, link speed, MAC address, DHCP or static, IP addresses, subnet prefix, gateway, DNS servers and DNS suffix
- network.test: a ping, DNS lookup or TCP connection test to one of four target kinds only: the default gateway, a configured DNS server, the site's sync cabinet, or the platform server. TCP tests are limited to ports listed in the agent's local configuration. There are no free-form targets, so the test cannot be used to scan a client's network.
- database.connectivity: whether a SQL Server answers on the site's sync cabinet, before any login: a TCP connection, a TDS pre-login and the TLS handshake inside it, to report the server's version, whether it requires encryption, and the certificate it presents. Only the sync cabinet's address (private, on the cabinet's own network) and only ports in the agent's local configuration or the site's sync ports. No credential is ever sent, no login is made, no query runs, and it is never a connection to the cabinet application's database. Runs in the network service (it needs no rights; the broker never opens a network connection) and counts against the network test limit.
- boot.history: the cabinet's starts over 1 to 90 days (30 by default), newest first, at most 200: when Windows started, how the run before it ended (shut down, a requested restart with what asked for it, unexpected with its cause as decision-log D19, or not in the log), and how long that run lasted. Read from the System log (Kernel-General 12 and 13, User32 1074, Kernel-Power 41, EventLog 6008, BugCheck 1001) in the broker; nothing is changed.
- crash.list: the cabinet's crash dumps, metadata only. The small dumps in %SystemRoot%\Minidump (newest first, at most 50): name, time, size, and the stop code and four parameters read from each file's header (its first 4 KB; 64- and 32-bit kernel dump layouts), or why the header could not be read; and whether %SystemRoot%\MEMORY.DMP is there, with its size and time. Fixed paths only, links skipped, no parameters. No dump is copied or sent. The faulting module is not read: a small dump's header does not hold it. In the broker; nothing is changed.
- services.list: every Windows service, with name, display name, state (running, stopped, starting, stopping, paused), start type (automatic, delayed, manual, disabled), the account it runs as and its process ID, the executable path without arguments (arguments can carry secrets), the description up to 512 characters, and its recovery settings (the first three failure actions and the reset period). In the broker.
- processes.list: every running process, the Task Manager view: process ID, name, executable path (without arguments), CPU percent over a one-second sample, working-set and private memory, thread and handle counts, start time, session ID and the owning account name. Command lines are never read. In the broker (only an administrator can read other accounts' processes).
- firewall.state: each profile, meaning domain, private and public, with on or off, default inbound and outbound action, and any running timer; then every rule with all its fields; then the list of saved firewall snapshots

## Write operations

Every write is one operation on one cabinet, confirmed at its level (02-security-model.md control 8). The operation catalog
(`contracts/schemas/operations/catalog.json`) is the authority on which operations exist, the lowest role that may send each and its
confirmation level; the server enforces both. The lists in this file name the operations as first specified and are not complete:
the catalog has more.

Network:

- network.setIp: set one adapter, chosen by interface index, to DHCP or to a static IPv4 address with prefix length and gateway. All values validated strictly.
- network.setDns: set one adapter's DNS servers, up to four IPv4 addresses, or return it to automatic DNS.

Firewall:

- firewall.setProfile: turn one profile on or off and set its default inbound and outbound actions. Turning a profile off requires a duration, default 60 minutes and at most 8 hours, after which the agent turns it back on by itself. The timer is saved to disk, so it survives a reboot. Turning a profile off with no time limit is open to everyone who may change a profile, Tier 1 included.
- firewall.setRule: create, change, enable, disable or delete one rule, including rules that already existed on the cabinet. Uses structured fields only: name, direction, action, protocol, local and remote ports, local and remote addresses, program path and profiles. No free-text rule strings are accepted. Rules the platform creates get names starting with MashuraDiag so they are easy to tell apart.
- firewall.restore: put back one of the firewall snapshots the agent saved itself, chosen by snapshot ID.

Software:

- package.install: install one package from the approved software library (05-server-spec.md). This is the only way files reach a cabinet. Two package types exist, and nothing else is accepted:
- Driver package: a zip containing the driver's INF file, its signed catalog file and its binaries. The agent checks the zip's SHA-256 hash against the command, verifies the catalog signature with Windows trust verification, checks the signer against its trusted publisher list, then installs with pnputil add-driver and install.
- MSI installer: the agent checks the hash, verifies the Authenticode signature, checks the signer against its trusted publisher list, then runs msiexec with fixed silent-install arguments. The server cannot add or change installer arguments.
- driver.uninstall: remove one third-party driver by its published name, which must match the oemNN.inf pattern, using pnputil.
- updates.uninstall: roll back one installed Windows update by KB number (`^KB[0-9]{6,8}$`), using `wusa.exe /uninstall /kb:NNN /quiet /norestart`, run by full path with an argument array. It never restarts the cabinet; when Windows needs a restart it reports `rebootRequired` and waits. Tier 2 and up, confirmed with an authenticator code, no safety net (an uninstalled update is put back by installing it again).

Services and the cabinet:

- service.control (Tier 2 and up, click): `start`, `stop` or `restart` one service by its name (`^[A-Za-z0-9_.\-]{1,80}$`). The agent refuses its own services, which only a signed upgrade changes; services whose start type is Disabled, because starting one would quietly change the cabinet's configuration; and remote-access services, which stay off unless an administrator is at the cabinet. That list is compiled into the agent: TermService, UmRdpService, SessionEnv, RemoteRegistry, WinRM, RemoteAccess, sshd, TlntSvr, vncserver and the common VNC services. It never changes a start type.
- service.setStartType (Tier 1 and up, click): set one service to automatic, automatic (delayed), manual or disabled. Same refused list and exact key names as service.control; a change that lets the service start (automatic, automatic (delayed), or lifting disabled) needs the same approved-list entry as a start; boot and system services are never changed; sc.exe config by full path; the new start type is read back.
- system.restart (every role, authenticator code bound to the parameters; a shutdown is Admin only): restart, or for an Admin shut down, now or after a delay of up to an hour, with a notice on the cabinet's screen; or cancel one that is waiting. The agent runs `shutdown.exe` by full path with the delay; the waiting restart is Windows' own, not a schedule the broker keeps. Never sent in bulk ([10-decided-questions.md](10-decided-questions.md), "No bulk restarts"). Whether a restart is pending, and why, is part of `system.security` (`pendingReboot`).

Not supported, on purpose: EXE installers, scripts, and any general file transfer. A vendor EXE usually contains the driver's INF files, which can be extracted and uploaded as a driver package. Anything else the agent needs on disk arrives inside a signed agent upgrade.

## Package handling on the cabinet

- Packages download into a staging folder that only the broker can write to.
- Every check runs before anything is unpacked into place: hash, then signature, then publisher.
- The staging folder is emptied after every install, whether it succeeded or failed.
- Packages are never run from anywhere else, and never kept.

## Trusted publisher list

The list of driver and software signers the agent accepts, such as the fingerprint scanner vendor and Microsoft. It is part of the agent's protected configuration and changes only through a signed agent upgrade, so a compromised server cannot make the agent trust a new signer.

## Firewall snapshots

- Before any firewall change, the agent saves the complete firewall configuration as a snapshot. The last 20 are kept.
- Every firewall write returns the before and after state of what it changed.

## Safety net for network and firewall changes

network.setIp, network.setDns, firewall.setProfile, firewall.setRule and firewall.restore can all cut the agent off from the server. After applying any of them, the agent must reach the server within 2 minutes. If it cannot, it restores the saved settings automatically and reports the rollback once reconnected.

## Change attribution

When the agent changes the firewall itself, the resulting firewall_changed event carries the command ID. The server then records it as an approved change. Changes made outside the platform carry no command ID and are reported as unexplained.

## Running external programs and Windows interfaces

- Prefer Windows programming interfaces over parsing command output: the Windows Firewall interface for firewall work, and the Windows management interfaces for network settings and devices.
- Where a program is needed, such as pnputil or msiexec, it is called by full path from System32 with an argument array, never through a shell.
- Output is captured, size-capped and parsed.
- Every call has a timeout.

## Background monitors

- Event log watcher: subscribes to Error and Critical entries in the allowed logs and queues them as error events.
- Fingerprint scanner watcher: listens for Windows device arrival, removal and status changes. When the scanner disconnects, reports an error code, or loses its driver, it queues an error event with the device's hardware ID, and another when it recovers.
- Firewall change detector: watches the firewall log channel for rule and profile changes, plus a hash of the full configuration every 5 minutes as a backstop. Any change produces a firewall_changed event with what changed.
- Firewall timer: turns profiles back on when their timer ends.
- Drive health: removed (decision-log D152 on the server, D193 on the agent). The agent no longer reads SMART or an NVMe health log, has no `disk.smart` or `storage.health` operation and sends no drive report or smart_warning. The contracts still accept both from older agents, and a capability report that lists the two reads, so their heartbeats are not refused; the server keeps none of it. Free space per drive is reported by the hourly volume report (D187).
- Drive free space: about once an hour the network service adds each fixed drive's size and free bytes (up to 8 drives, by letter) to the heartbeat's `health.volumes`, read with the .NET drive information calls, which need no rights. A drive that is not ready is left out, and a failed read sends nothing that hour. The server judges it against the low disk space thresholds (10-decided-questions.md, "Low disk space on every drive"; decision-log D187).
- Network changes: when Windows reports a network address or availability change, the network service looks at the network category again once the network has been quiet for 60 seconds, so a link that drops and comes back within that time reports nothing. At most one such look every 5 minutes, and like the regular 15-minute look it queues the network only when it differs from what was last sent. This is how a lost drawer link reaches the server within about a minute (decision-log D189).
- New crash dumps: every 5 minutes runs crash.list and queues a crash_dump event for each small dump not seen before, with its stop code and parameters (the first look after install sends only the last day's). Decision-log D20.
- Short uptimes: every 5 minutes runs boot.history for 2 days and queues a short_uptime event for each new start that followed a run under 20 minutes, with how that run ended. Decision-log D20.
- Watched services: every 30 seconds it checks each service on the watched list held from the verified enforcement policy, not from the heartbeat (the heartbeat's list is no longer authoritative), restarts one that stopped (never a disabled, refused, or unapproved one), and stops trying for 15 minutes after 3 failed restarts in a row, keeping its state in its own folder. Each minute the network service reads that state and queues `service` events. The rules and the alerts are in [05-server-spec.md](05-server-spec.md#watched-services).
- Enforcement corrections: every 30 seconds reads the broker's enforcement journal and queues one enforcement event for each new put-back the broker made, carrying the category and the policy revision. The put-back itself is the broker's; this watcher only reports it.

## Enforcement (§5.4, from agent 0.4.0)

The broker holds the cabinet to an **Admin-signed enforcement policy** and puts back a setting that drifts, the way the service watcher already keeps a service running. The policy is for one cabinet; the server resolves it and an Admin signs the exact bytes on their own computer with the list-signing key (the same key and ceremony as the approved list — no signing key ever lives on the server). It reaches the cabinet in the heartbeat answer, which the network service persists; the broker reads it from that file, so it keeps enforcing from the last signed policy even while the server is unreachable.

- The broker **verifies the signature against the keys compiled into the agent** before it reads a byte of the policy, rejects a document whose product field is not `mashura-enforcement-policy`, and ignores a policy issued for another cabinet.
- Every 30 seconds it puts back each held standard whose mode is `hold`: **kept-disabled services** (start type set to Disabled and stopped), the **firewall policy** (each profile on or off as the policy says, keeping its default actions), and **USB selective-suspend-off**. Keeping watched services *running* stays the service watcher's job; network is never enforced.
- Trusted resolution — which level wins, and the conflict and sync-cabinet safeguards (never a kept-disabled list on a sync cabinet; a service both kept-running and kept-disabled is enforced neither way) — is done on the server and fixed in the signed document. The one guard kept on the agent is the compiled-in refused list: the agent's own services and remote-access services are never disabled, whatever a policy says.
- The broker records the revision it holds and each correction in a journal in its own folder; the network service reports the held revision in the heartbeat (the acknowledgement, so the console can see a cabinet that has not yet picked up a newly signed policy) and turns each correction into an enforcement event. Each put-back is read back: the event's outcome is corrected when it holds, failed when Windows refused it or it still reads back wrong. Each check reports one outcome per category, the worst of its standards; a state that cannot be read yet (a stop still pending, for up to 2 minutes) reports nothing rather than claim it held, and a standard found held after a failure is reported as corrected. The same outcome repeats at most once an hour per category, and a change of outcome is reported at once. The server records every one and raises an alert only for a failure, closing it when the category is next corrected, never by a correction older than the failure.
- The handover hold (holding during an old/new-agent handover) is not yet built; it follows in a later PR.

## Local storage

- Seen command IDs, kept for the expiry window plus skew tolerance
- The event queue, size-capped, oldest dropped first if full
- Firewall snapshots and running firewall timers
- Saved settings for the safety net
- The enforcement journal (the revision held and the corrections made), written by the broker and read by the network service
- Private key and certificate in the Windows machine certificate store, with the key marked non-exportable

## Logging

The agent writes its own operational log under ProgramData with size-based rotation. It never logs secrets, tokens or package contents.

## Uninstall

A clean uninstall removes both services, the certificate and key, and the agent's data. Firewall rules the platform created stay in place unless the person uninstalling chooses to remove them, since the cabinet may depend on them.

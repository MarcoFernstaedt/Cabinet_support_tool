# Architecture

## Purpose

An internal support tool that lets support staff diagnose CUBEX and Zimbis cabinets from a web console instead of remoting into each machine. It reads event logs, devices, drivers, drive health, updates, network and firewall settings, and makes a small set of approved changes: network and DNS settings, firewall settings, and installing signed drivers and installers from an approved library. LogMeIn Resolve handles remote desktop and screen sharing. The [dev-only SSH transport](02-security-model.md#development-ssh-transport) connects an ordinary SSH client to the cabinet’s existing OpenSSH service.

## Components

- Console: a React web app support staff sign into. Shows clients, sites, cabinets, alerts and diagnostics, and lets authorized staff trigger operations.
- Server: a Node service that authenticates staff, relays their requests to agents, stores results, raises alerts and keeps the audit log. It originates no command without a person's approval: every command traces back to a person clicking something, or to a change an Admin approved with an authenticator code that names what follows from it (a replaced cabinet's settings put back on its replacement, issued in that Admin's name; 05-server-spec.md "Replacing a cabinet").
- Agent: a C# Windows service on each cabinet, split into a low-privilege network process and a privileged broker that never touches the network. It connects outward to the server, polls for commands, runs only operations in its fixed catalog, and reports results. It also watches the cabinet in the background and reports errors and changes.

## Request flow

1. A support member clicks an action in the console.
2. The console sends the request to the server.
3. The server checks the user's role, and for write operations the step-up verification, then records the command and the audit entry.
4. The agent picks up the command on its next poll.
5. The agent validates the command against its catalog and the replay rules, runs it, and posts the result.
6. The server stores the result and pushes it to the console.

## Background flow

The agent also sends data the server never asked for: heartbeats, detected errors, firewall changes and drive health warnings. This is agent-originated reporting, not a command, so it does not conflict with the rule that the server originates nothing.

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
- Bulk changes across many cabinets at once, other than signed agent upgrades.
- SMS and email. Alerts leave the platform only as signed webhooks to the notification routes an Admin adds ([notifications.md](../platform/notifications.md)).

## Design principle

Assume the server will be compromised someday, and limit what an attacker can do from there. The fixed operation catalog, the agent's privilege separation, the approved software library, the signed upgrade channel and the audit log all follow from this.

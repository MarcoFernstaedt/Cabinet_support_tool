# Architecture and flows

How the platform is put together and how its main flows run, drawn from the code. The rules behind each part are in the
[architecture spec](../spec/01-architecture.md) and the [security model](../spec/02-security-model.md); this page shows the pieces and
the order things happen in. Diagrams are Mermaid, which GitHub renders.

## Context

Who and what the platform deals with.

```mermaid
flowchart LR
  support["Support team<br/>Tier 1, Tier 2"]
  admin["Admins"]
  platform["Cabinet diagnostics platform"]
  cabinets["About 8,000 cabinets<br/>(Windows 10 and 11, at client sites)"]
  rmm["Remote management tool<br/>(LogMeIn Resolve)"]
  chat["Teams, Slack or any<br/>webhook endpoint"]
  signer["Admin's own computer<br/>(offline list-signing key)"]

  support -- "diagnose, fix, resolve alerts" --> platform
  admin -- "approve, configure, sign" --> platform
  cabinets -- "outbound HTTPS, mutual TLS" --> platform
  rmm -- "runs the site installer once" --> cabinets
  platform -- "signed alert messages" --> chat
  signer -- "signatures for approved lists<br/>and enforcement policies" --> admin
```

The platform never connects to a cabinet: every connection starts on the cabinet. It never reads the cabinet application's database
or the Windows Security log.

## Containers

```mermaid
flowchart TB
  browser["Browser"]
  subgraph host["Platform host"]
    caddy["Caddy<br/>HTTPS for the console"]
    subgraph server["Node.js server (one image, SERVER_ROLES)"]
      capi["Console API<br/>sign-in, roles, step-up,<br/>writes, administration"]
      aapi["Agent API<br/>mutual TLS, long poll,<br/>heartbeats, events, results"]
      jobs["Background jobs<br/>alerts, rollouts, retention,<br/>notifications"]
      spa["Console files<br/>(React, served by the server)"]
    end
    db[("SQL Server 2022<br/>platform database")]
    files[("Volumes: PKI, packages,<br/>agent releases")]
  end
  subgraph cab["Cabinet"]
    netsvc["Network service<br/>(virtual account, no admin rights)"]
    broker["Broker<br/>(LocalSystem, no network code)"]
    updater["Updater"]
  end

  browser -- "443" --> caddy --> capi
  caddy --> spa
  netsvc -- "8443, client certificate" --> aapi
  netsvc -- "named pipe" --> broker
  broker -- "starts, after verifying a release" --> updater
  capi --> db
  aapi --> db
  jobs --> db
  server --> files
```

The agent API is never behind Caddy: agents authenticate with client certificates, which the server checks itself
([deploy/Caddyfile](../../deploy/Caddyfile)).

## Components

### Server

```mermaid
flowchart LR
  subgraph agentapi["agent-api/"]
    a1["server.ts<br/>routes, admission, quotas"]
    a2["notifier.ts<br/>wakes long polls"]
    a3["presence.ts<br/>contact, batched"]
    a4["revocations.ts"]
  end
  subgraph consoleapi["console-api/"]
    c1["routes by area"]
  end
  subgraph auth["auth/"]
    s1["sessions, step-up,<br/>canonical parameters"]
  end
  subgraph services["services/"]
    v1["commands"]
    v2["alerts, events, rules"]
    v3["rollouts, packages,<br/>releases, approvals"]
    v4["enforcement, approved lists<br/>and their signing"]
    v5["fleet jobs, actions"]
    v6["notify, job runs, ops health"]
  end
  diag["diagnose/<br/>fixed checks, no regex"]
  db["db/<br/>pools, transactions,<br/>audit, notify()"]
  contracts["contracts.ts<br/>JSON Schema validation"]

  a1 --> contracts
  c1 --> contracts
  c1 --> s1
  a1 --> v1 & v2 & v3 & v4
  c1 --> v1 & v3 & v4 & v5 & diag
  v1 & v2 & v3 & v4 & v5 & v6 --> db
  a2 --> db
```

Every request body is validated against its schema in `contracts/` before any other code reads it. Permission checks are in the
services and routes, never only in the console.

### Agent

```mermaid
flowchart LR
  subgraph network["Network service (Cabinet.Agent.Network)"]
    loop["Connection loop<br/>poll, heartbeat, events, results"]
    validate["Command validation<br/>catalog, cabinet, expiry, replay,<br/>schema, limits, read-only"]
    reads["Unprivileged reads"]
    monitors["Monitors<br/>event logs, scanner, firewall,<br/>crashes, changes, volumes"]
    outbox[("Outbox, replay store,<br/>event queue")]
  end
  subgraph brokerp["Broker (Cabinet.Agent.Broker)"]
    handler["BrokerRequestHandler<br/>validates again, own write limit,<br/>own read-only check"]
    ops["Privileged reads and every write"]
    net["Safety net"]
    watch["Service watcher,<br/>enforcement put-back"]
  end
  loop --> validate --> reads
  validate -- "named pipe,<br/>typed request" --> handler --> ops
  ops --> net
  monitors --> outbox
  loop --> outbox
```

The pipe admits only the network service's account, the broker checks each caller's token again before reading a byte, and every
request is validated against `agent/broker-request.schema.json` ([BrokerPipe.cs](../../agent/src/Cabinet.Agent.Windows/BrokerPipe.cs),
[BrokerProtocol.cs](../../agent/src/Cabinet.Agent.Core/BrokerProtocol.cs)).

## Deployment

```mermaid
flowchart TB
  subgraph vps["One Linux host, Docker Compose (deploy/compose.yaml)"]
    caddy["caddy<br/>:80, :443"]
    subgraph serverc["server container (read-only, no capabilities)"]
      primary["Node process<br/>console API + jobs"]
      workers["Agent API workers<br/>(AGENT_API_WORKERS, cluster)"]
    end
    mssql[("mssql<br/>SQL Server 2022")]
    migrate["migrate<br/>(runs once, then exits)"]
  end
  caddy -- "frontend network" --> primary
  primary -- "backend network (internal)" --> mssql
  workers --> mssql
  migrate --> mssql
  internet["Cabinets"] -- ":8443" --> workers
```

- **Roles.** One image runs the agent API, the console API and the jobs, or any of them (`SERVER_ROLES`). With
  `AGENT_API_WORKERS` above 1 the agent API runs in forked workers sharing its port ([roles.ts](../../server/src/roles.ts)).
- **Pools.** Each process opens separate database pools for the agent API (20 by default), the console (10) and the jobs (4,
  with longer statements), so neither console work nor a job can take the connections the agents need
  ([main.ts](../../server/src/main.ts)).
- **One writer per job.** Each scheduled job runs only while its process holds the job's lease, so a second server instance takes
  over when the first stops renewing.
- **Backups** are a nightly `BACKUP DATABASE` with an off-server copy ([operations](operations.md)).

## Trust boundaries

```mermaid
flowchart LR
  subgraph untrusted["Not trusted by what it talks to"]
    browser["Browser and console code"]
    netsvc["Agent network service"]
    srv["Platform server"]
  end
  subgraph trusted["Holds the line"]
    broker["Broker: validates, limits,<br/>verifies every signature"]
    keys["Offline keys: release key,<br/>list-signing key, publisher root"]
    agentbuild["Keys and catalog compiled<br/>into the agent"]
  end
  browser -- "every check repeated on the server" --> srv
  srv -- "the agent re-checks every command" --> netsvc
  netsvc -- "the broker re-checks every request" --> broker
  keys -. "signatures only, never the keys" .-> srv
  agentbuild --> broker
```

- **Console to server.** The console may hide a button; the server checks role, ability, step-up and parameters on every request.
- **Server to agent.** The server is assumed compromisable. The agent runs only compiled-in catalog operations, checks every command,
  and accepts packages, releases, approved lists and enforcement policies only when their signatures verify against keys compiled
  into it. The release key, the approved-list key and the publisher root stay off the server. The issuing key that signs cabinet
  certificates is on the server, and its root stays offline.
- **Network service to broker.** The network service is the only process with network access and has no administrator rights. The
  broker has the rights and no network code; it trusts nothing the network service says it has checked.

## Flows

### Enrollment

```mermaid
sequenceDiagram
  participant I as Site installer
  participant N as Network service
  participant A as Agent API
  participant D as Database
  participant P as Admin (console)
  participant C as Console API
  I->>N: install with the site token
  N->>A: POST /agent/v1/enroll (CSR, token, fingerprints)
  A->>D: consume one token use, store the pending request
  loop until decided
    N->>A: GET /agent/v1/enroll/{requestId}
    A-->>N: pending
  end
  P->>C: POST /api/admin/enrollments/:id/approve (client, site, name, role) with a code
  C->>C: sign the CSR with the issuing key
  C->>D: record the cabinet
  N->>A: GET /agent/v1/enroll/{requestId}
  A-->>N: certificate
  N->>A: first heartbeat over mutual TLS
```

A **replacement** is the same enrollment, whose approval names the cabinet it replaces: in the same transaction the new cabinet takes
the old one's place and settings, the old one is retired with its history kept and its certificates revoked, and once the new machine
reports, its firewall policy, time zone, drawer address and any fixed DNS and address are applied to it again, one step at a time
([05-server-spec.md](../spec/05-server-spec.md#replacing-a-cabinet)).

### Heartbeat and command long poll

```mermaid
sequenceDiagram
  participant P as Person (console)
  participant C as Console API
  participant D as Database
  participant A as Agent API
  participant N as Network service
  N->>A: GET /agent/v1/commands (held up to 25 s)
  P->>C: issue a command (role, step-up, schema checked)
  C->>D: insert the command, notify(commands)
  D-->>A: notification poller wakes the held poll
  A-->>N: the command, leased for 30 s
  N->>N: validate, run (or ask the broker)
  N->>N: write the result to the outbox
  N->>A: POST /agent/v1/results
  N->>A: next poll carries ?ack=<id>
  N->>A: POST /agent/v1/heartbeat (server-set interval)
  A-->>N: settings, watch list, signed lists and policy
```

A command offered and neither acknowledged nor answered within its lease is offered again; the agent's replay store answers a repeat
with the stored result ([03-protocol.md](../spec/03-protocol.md#protocol-11-delivery-pacing-and-bad-networks-october-2026)).

### A privileged write through the broker

```mermaid
sequenceDiagram
  participant A as Agent API
  participant N as Network service
  participant B as Broker
  A-->>N: firewall.setProfile (click-confirmed on the server)
  N->>N: catalog, cabinet, expiry, replay, schema, write limit, read-only
  N->>B: typed request over the pipe
  B->>B: caller's account, schema again, own write limit, own read-only check
  B->>B: snapshot, arm the safety net, apply the change, set its deadline
  B-->>N: output
  N->>A: POST /agent/v1/results
  alt server reached within 2 minutes
    N->>B: confirm
    B-->>N: kept
  else not reached
    B->>B: restore the snapshot
    N->>A: report the rollback once reconnected
  end
```

### A package checked on the cabinet

```mermaid
sequenceDiagram
  participant S as Server
  participant N as Network service
  participant B as Broker
  S-->>N: package.install (package ID, type, SHA-256)
  N->>S: GET /agent/v1/packages/{id} (served only while that command is open)
  N->>N: save it in the network service's own downloads folder
  N->>B: install request
  B->>B: copy it into a staging folder only the broker can write
  B->>B: hash, then signature, then publisher against the compiled-in list
  alt every check passes
    B->>B: pnputil or msiexec by full path, fixed arguments
  else any check fails
    B-->>N: hash_mismatch, signature_invalid or publisher_not_trusted
  end
  B->>B: empty the staging folder
  B-->>N: result
```

### A staged rollout with canaries

```mermaid
sequenceDiagram
  participant P as Person
  participant S as Server (rollout job)
  participant K as Canary cabinets
  participant F as Later batches
  P->>S: start (target, canaries, batches)
  S->>K: offer the release or package
  K-->>S: each verifies the signature itself and reports
  alt every canary succeeded
    S->>F: next batch, sync cabinets before their satellites
    F-->>S: results
    S->>S: batch at its success rate? next batch : pause
  else a canary failed, refused or was skipped
    S->>S: pause, naming the cabinet
  end
```

An offline canary is waited for, never skipped. One change is in flight per sync group at a time
([07-upgrade-channel.md](../spec/07-upgrade-channel.md#staged-rollout)).

### An approval request

```mermaid
sequenceDiagram
  participant R as Requester
  participant S as Server
  participant T as Tier 2 and Admins
  R->>S: start a rollout or an action run
  S->>S: one decision table: allow, require approval, or refuse
  S->>T: /api/stream: request ID, state and risk
  S->>R: /api/stream: request ID, state and risk
  T->>S: fetch the request (scope-checked)
  alt approved with a reason
    S->>S: run it as recorded, exact parameters
  else denied
    S->>S: closed with the reason
  else no decision
    S->>T: Admins see it at once and may decide from 5 minutes after it was asked, expires after 30 minutes
  end
```

An approval request is a Tier 2 decision on a request; the second-Admin code for a library package is a signature, a different flow
([plan to completion](plan-to-completion.md#12-approval-requests-built-for-rollouts-d169)).

### Enforcement: signing and the offline hold

```mermaid
sequenceDiagram
  participant S as Server
  participant AD as Admin's computer
  participant N as Network service
  participant B as Broker
  S->>S: resolve each cabinet's policy, stamp the exact bytes (pending)
  AD->>S: download the batch to sign
  AD->>AD: sign each with the list-signing key
  AD->>S: upload signatures, which the server verifies and promotes
  N->>S: heartbeat
  S-->>N: the signed policy (agents from 0.4.0)
  N->>N: persist the answer
  loop every 30 seconds
    B->>B: verify against compiled-in keys, product, cabinet, newer issuedAt
    B->>B: hold the verified policy in its own folder and put back drift
  end
  B-->>N: journal of the held revision and corrections
  N->>S: acknowledge the revision, send enforcement events
```

The broker keeps the last policy it verified in its own folder and replaces it only with a different, newer verified one, so it holds
the cabinet while the server is unreachable, across restarts, and whatever the network service writes
([EnforcementPolicyFile.cs](../../agent/src/Cabinet.Agent.Core/Services/EnforcementPolicyFile.cs)).

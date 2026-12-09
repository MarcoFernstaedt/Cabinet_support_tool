# Mashura Cabinet Diagnostics Platform

A remote diagnostics and monitoring platform for Mashura's medication cabinets (about 8,000 Windows cabinets in the field). It has two jobs:

- **Diagnose without manual searching.** A support person opens a cabinet in the browser console and runs fixed, typed diagnostics: event logs, the fingerprint scanner checklist, devices and drivers, Windows updates, network tests and the firewall. Results come back in seconds, with no remote desktop.
- **Be proactive.** Each cabinet's agent watches for errors, scanner problems and firewall changes, and reports its free disk space. It sends them to the server, which files them under issue types, raises major and minor alerts, and keeps every unrecognized error so the team can categorize it.

Changes to a cabinet are limited to a small, audited catalog of operations: network settings, firewall, approved driver and software packages, and signed agent upgrades. Each needs the right role and is confirmed at its level: a click, an authenticator code, or the password again for a change to many cabinets. Network and firewall changes are undone automatically if the cabinet loses the server.

The specification in [docs/spec](docs/spec/00-README.md) is the source of truth. Standing rules for working on the code are in [CLAUDE.md](CLAUDE.md).

- [Layout](#layout)
- [How it fits together](#how-it-fits-together)
- [Where each kind of document lives](#where-each-kind-of-document-lives)
- [Build and test](#build-and-test)
- [Run it locally](#run-it-locally)
- [Where it stands](#where-it-stands)

## Layout

| Folder | What | Stack |
|---|---|---|
| [`contracts/`](contracts/README.md) | JSON Schemas for every message and operation, valid and hostile examples, generated TypeScript types. The agent, server and console are all built against them. | JSON Schema 2020-12, Ajv |
| [`server/`](server/README.md) | Two APIs:<br>• the agent API (mutual TLS, long poll, heartbeats, events, results, packages, upgrades);<br>• the console API (sign-in, roles, step-up, alerts, writes, administration).<br>Plus the alerts engine, audit log and CLI. | Node.js 22, TypeScript, Fastify 5, SQL Server 2025 |
| [`console/`](console/README.md) | The support console, served by the server from the same origin. | React 19, TypeScript, Vite |
| [`agent/`](agent/README.md) | The Windows agent:<br>• a low-privilege network service;<br>• a LocalSystem broker with no network code;<br>• a signed updater;<br>• install and release scripts. | C# .NET 10 (LTS), self-contained |
| [`deploy/`](deploy/README.md) | Runs the whole platform on one Linux VPS with Docker Compose (SQL Server, server, console behind Caddy HTTPS), and builds the Windows agent package the console offers for download. For demos and pilots. | Docker, Caddy |
| [`docs/platform/`](docs/platform/) | Documentation beyond the spec: the [demo guide](docs/platform/demo.md), [testing a live agent](docs/platform/live-test.md), [performance](docs/platform/performance.md), the [threat model](docs/platform/threat-model.md), the [security review](docs/platform/security-review.md) and [data classification](docs/platform/data-classification.md). | |

## How it fits together

```mermaid
flowchart LR
  staff["Support staff<br/>(browser)"] -- "HTTPS, same origin" --> console["console<br/>(React SPA)"]
  console --> capi
  subgraph server["server (Node.js)"]
    capi["console API"]
    aapi["agent API<br/>(mutual TLS)"]
    jobs["alerts engine, audit log,<br/>rollouts, scheduled jobs"]
  end
  server --- db[("SQL Server 2025")]
  subgraph cabinet["each cabinet (Windows 10/11)"]
    net["network service<br/>(no admin rights)"]
    broker["broker<br/>(LocalSystem, no network)"]
    net -- "named pipe,<br/>typed requests only" --> broker
  end
  net -- "HTTPS, mutual TLS,<br/>outbound only" --> aapi
```

- A cabinet only ever connects out. Commands reach it over a long poll. The server announces new commands, so delivery takes milliseconds ([performance](docs/platform/performance.md)).
- Each command is checked by the agent itself: the operation is in its compiled-in catalog, the cabinet is its own, the command is unexpired and not replayed, the parameters pass their schema, and writes stay within limits and read-only mode. The server cannot add an operation.
- The full design is in [architecture](docs/spec/01-architecture.md) and the [security model](docs/spec/02-security-model.md); the containers, deployment, trust boundaries and the main flows are drawn in [architecture and flows](docs/platform/architecture.md).

## Where each kind of document lives

| You want | Read |
|---|---|
| How the parts fit and how the main flows run, in diagrams | [architecture and flows](docs/platform/architecture.md) |
| What the platform does, component by component | [docs/spec](docs/spec/00-README.md), starting with the [architecture](docs/spec/01-architecture.md) and the [security model](docs/spec/02-security-model.md) |
| Every operation, contract, server setting and console route, with who may use it | the [reference](docs/reference/operations.md), written from the code: [operations](docs/reference/operations.md), [contracts](docs/reference/contracts.md), [server configuration](docs/reference/server-configuration.md), [console permissions](docs/reference/console-permissions.md) |
| Why something is the way it is | the decision log, kept in the project vault, newest first, with an index at the top |
| What is left to build | the plan to completion, kept in the project vault |
| Questions waiting on the owner | [open decisions](docs/spec/09-open-decisions.md); answered ones are in [decided questions](docs/spec/10-decided-questions.md) |
| How to run, deploy and support it | [operations](docs/platform/operations.md), [public internet deployment](docs/deploy/public-internet.md), [deploy](deploy/README.md), the [platform documents](docs/platform/README.md) |
| What each test suite proves, and what CI runs | the [testing guide](docs/platform/testing.md) |
| How each part builds and tests | the README in [contracts](contracts/README.md), [server](server/README.md), [console](console/README.md) and [agent](agent/README.md) |

## Build and test

Each part builds and tests on its own. CI (`.github/workflows/platform-contracts.yml`) runs on every push and pull request. Linux runs the contracts, the server with a real agent end to end, the console in a real browser, and a 1,000-agent load check. A Windows runner installs the real services and runs the write operations, real signed packages, a signed upgrade and an automatic rollback. The local suites below are run on each change and quoted in the PR.

Run each line from the repository root:

```sh
(cd contracts && npm ci && npm test)                    # schemas, examples, generated types
(cd agent && dotnet build Cabinet.Agent.sln -c Release && dotnet test tests/Cabinet.Agent.Core.Tests -c Release && dotnet test tests/Cabinet.Agent.Contracts.Tests -c Release)
pwsh -File agent/install/tests/run-tests.ps1             # the publisher root, the upgrade trust list, the release gate
(cd console && npm ci && npm run build)
(cd server && npm ci && npm test)                        # needs SQL Server; see server/README.md
```

To run the platform on a VPS and deploy it with a real fleet, see [deploy/README.md](deploy/README.md) and the [demo guide](docs/platform/demo.md).

## Run it locally

Allow **15–30 minutes** on a clean machine with Docker already installed: the first run pulls about 1.5 GB and performs three clean `npm ci` installs. Everything runs on the laptop; no cloud account is needed. The [README local-run workflow](.github/workflows/readme-local-run.yml) machine-checks the same path.

Run the commands from the repository root. Replace the example development passwords and paths with local values, and never reuse them in a deployment.

1. **What you need.** Have approximately 6 GB of free RAM and 5 GB of free disk before starting.

   | Requirement | Bash check (macOS/Linux/Windows Git Bash) | PowerShell check (Windows) |
   | --- | --- | --- |
   | Node.js 22 (the CI version) | `node --version` | `node --version` |
   | Docker Desktop or Docker Engine | `docker version` | `docker version` |
   | OpenSSL 3 | `openssl version` | `openssl version` |
   | About 6 GB free RAM | `node -e "console.log((require('node:os').freemem()/2**30).toFixed(1)+' GB free RAM')"` | `node -e "console.log((require('node:os').freemem()/2**30).toFixed(1)+' GB free RAM')"` |
   | About 5 GB free disk | `df -h .` | `(Get-PSDrive -Name (Get-Location).Drive.Name).Free / 1GB` |
   | Git | `git --version` | `git --version` |

   Expect Node to print `v22...`, OpenSSL to print `OpenSSL 3...`, and the resource checks to show at least the amounts above. `docker version` must show both a client and a server.

   If you are using Windows PowerShell, set all environment variables now with this single block, then skip the Bash-only `export` lines in the later steps. The PowerShell values and the later Bash values are alternatives, not a sequence; replace the PKI path with an absolute path you choose.

   ```powershell
   $env:MSSQL_SA_PASSWORD = "LocalOnly-Sql-Password-1"
   $env:DATABASE_OWNER_URL = "sqlserver://sa:$env:MSSQL_SA_PASSWORD@localhost:1433/cabinet?trustServerCertificate=true"
   $env:APP_DB_PASSWORD = "LocalAppPassword0123456789"
   $env:DATABASE_URL = "sqlserver://cabinet_app_login:$env:APP_DB_PASSWORD@localhost:1433/cabinet?trustServerCertificate=true"
   $env:CONSOLE_SECRET_KEY = openssl rand -base64 32
   $env:CONSOLE_ORIGIN = "http://localhost:8080"
   $env:CONSOLE_PORT = "8080"
   $env:DEV_PKI_DIR = "C:\absolute\path\to\cabinet-dev-pki"
   $env:AGENT_API_HOSTNAMES = "localhost"
   $env:AGENT_API_PORT = "8443"
   ```

2. **Start SQL Server.** Choose a throwaway local `sa` password, then start the same digest-pinned SQL Server 2025 image as [`deploy/compose.yaml`](deploy/compose.yaml). The first pull is about 1.5 GB.

   ```bash
   export MSSQL_SA_PASSWORD='LocalOnly-Sql-Password-1'
   docker run -d --name cabinet-sql -e ACCEPT_EULA=Y -e MSSQL_PID=Developer -e MSSQL_SA_PASSWORD=LocalOnly-Sql-Password-1 -p 1433:1433 --health-cmd "/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P 'LocalOnly-Sql-Password-1' -Q 'SELECT 1' -b -o /dev/null" --health-interval 5s --health-timeout 5s --health-retries 30 --health-start-period 20s mcr.microsoft.com/mssql/server:2025-CU11-ubuntu-22.04@sha256:ee45df93117986941f5e47e1b074897b115c62d6733f2f0b24b1d51259a77723
   docker exec cabinet-sql /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P 'LocalOnly-Sql-Password-1' -Q "SELECT 1" -b
   docker inspect --format '{{.State.Health.Status}}' cabinet-sql
   ```

   Do not continue until `sqlcmd` prints a row containing `1` and exits successfully and `docker inspect` prints `healthy`; this is the same readiness test used by CI. The container must be healthy before database setup.

3. **Build and migrate.** Enter `server/`, install the contracts first because the server build consumes that local package, then install the server dependencies. The create and login scripts also load `mssql` from the server's own dependencies, so `server/npm ci` must precede them. Keep this order:

   ```bash
   cd server
   (cd ../contracts && npm ci)
   npm ci
   export DATABASE_OWNER_URL="sqlserver://sa:${MSSQL_SA_PASSWORD}@localhost:1433/cabinet?trustServerCertificate=true"
   node ../deploy/database-setup.mjs create
   npm run build
   npm run admin -- migrate
   export APP_DB_PASSWORD='LocalAppPassword0123456789'
   node ../deploy/database-setup.mjs login
   export DATABASE_URL="sqlserver://cabinet_app_login:${APP_DB_PASSWORD}@localhost:1433/cabinet?trustServerCertificate=true"
   ```

   `APP_DB_PASSWORD` must be 24–128 letters and digits, with no symbols. Expect `Database cabinet is ready.`, an `Applied ...` or `Up to date.` migration message, and `cabinet_app_login created` (or `updated`). `DATABASE_OWNER_URL` is retained for migrations; the running application uses the least-privilege `DATABASE_URL`.

4. **Set the server settings.** `DEV_PKI_DIR` must be an absolute, writable local path. The server generates the development CA and agent TLS certificate there on first start. `AGENT_API_HOSTNAMES` lists the names covered by that certificate, and `AGENT_API_PORT` selects its listener. The console origin must match the browser origin exactly.

   In macOS, Linux or Git Bash, set these variables now. PowerShell users already set the same values in step 1, so the two blocks are alternatives, not a sequence.

   ```bash
   export DATABASE_URL="sqlserver://cabinet_app_login:${APP_DB_PASSWORD}@localhost:1433/cabinet?trustServerCertificate=true"
   export CONSOLE_SECRET_KEY="$(openssl rand -base64 32)"
   export CONSOLE_ORIGIN='http://localhost:8080'
   export CONSOLE_PORT='8080'
   export DEV_PKI_DIR='/absolute/path/to/cabinet-dev-pki'
   export AGENT_API_HOSTNAMES='localhost'
   export AGENT_API_PORT='8443'
   ```

   `CONSOLE_SECRET_KEY` must be 32 random bytes encoded as base64. If it is left as an angle-bracketed placeholder or another invalid value, the server refuses to start; generate it with `openssl rand -base64 32`.

5. **Build the console and start the server.** Still in `server/`, build the third clean dependency tree, then start both the console listener and agent API:

   ```bash
   (cd ../console && npm ci && npm run build)
   npm start
   ```

   Leave this terminal running. Expect the console on `http://localhost:8080` and the agent API on port `8443`.

6. **Check it works.** Open `http://localhost:8080`. In another terminal, enter `server/`, then run these checks. The asset command reads the hashed JavaScript filename generated by Vite from the console document.

   ```bash
   cd server
   curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' http://localhost:8080/
   ASSET_PATH=$(curl --silent --show-error http://localhost:8080/ | grep -oE '/assets/[^" ]+' | head -n 1)
   curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' "http://localhost:8080${ASSET_PATH}"
   curl --silent --show-error --write-out '\n%{http_code}\n' http://localhost:8080/api/health
   curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' -H 'Origin: http://localhost:8080' -H 'Content-Type: application/json' --data '{"username":"nobody","password":"wrong password"}' http://localhost:8080/api/auth/login
   ```

   The four results must be: console document `200`; hashed asset `200`; health body `{"status":"ok"}` followed by `200`; wrong-password login `401`. That `401` proves the API is reachable and refusing invalid credentials as designed, not that the setup is broken.

7. **Create the first Admin.** From `server/`, create the bootstrap Admin:

   ```bash
   npm run admin -- user add --username you --name "Your Name" --role admin
   ```

   The command prints a one-time temporary password. Sign in at `http://localhost:8080`. The first sign-in reports stage `totp_setup`: enroll an authenticator, then change the temporary password before a complete session is issued.

8. **Reset or start over.** Stop `npm start`, then remove the named SQL container. Because this local procedure uses no database volume, removing it throws the database away. Return to the repository root and repeat steps 2–7 to rebuild from scratch.

   ```bash
   docker rm -f cabinet-sql
   ```

### Troubleshooting

| Failure | Fix |
| --- | --- |
| `port 1433 is already allocated` | Another SQL Server or container holds it. Remove the old local container with `docker rm -f cabinet-sql`, or map a different host port and change every database URL to match. |
| SQL Server is running but `sqlcmd` refuses the connection | It is still initialising. Re-run the step 2 health check; first boot can take up to a minute. |
| `APP_DB_PASSWORD` is rejected | Use 24–128 letters and digits only, with no symbols. |
| `AGENT_API_PORT` is in use | Set `AGENT_API_PORT` to a free port. The console keeps talking to the agent API through the server. |
| `CONSOLE_SECRET_KEY` is a placeholder | The process exits. Generate a real key with `openssl rand -base64 32`. |
| The console loads but every call fails | Set `CONSOLE_ORIGIN` to the browser origin exactly, including scheme, host and port. |
| Login returns `401 invalid_credentials` for every account | The database was never migrated, or `DATABASE_URL` points to a different database. Recheck step 3 and the URL. |
| First login asks for an authenticator | This is expected. The account remains in `totp_setup` until an authenticator is enrolled. |

For a Windows test cabinet, follow the build and install procedure in [agent/README.md](agent/README.md#try-it-on-a-windows-machine). The installer requires the platform CA's SHA-256 as well as the CA file and token.

Do not install the agent on a production cabinet from a developer build. Release builds come only from the build pipeline, signed ([upgrade channel](docs/spec/07-upgrade-channel.md)).

## Where it stands

Built: the agent, both APIs, the console, signed upgrades, the firewall policy, services, network diagnosis with the full read and path trace, crash investigation, time zones, fleet operations, evidence packages, known fixes with approval, and demo mode. The agent's catalog has 54 operations (`contracts/schemas/operations/catalog.json`). The Midnight Navy and Electric Cyan design system is used throughout. What is left, item by item with what proves each, is in the plan to completion kept in the project vault.

The platform is live on the VPS, and real Windows machines have run the agent ([testing a live agent](docs/platform/live-test.md) has the detail):

- **2026-10-25, read-only:** the agent self-updated to 0.2.5 and answered 19 of the 34 read operations it had then; read-only mode refused the one write tried.
- **2026-10-30, agent 0.3.1 on a 64-bit Windows 11 machine:** 34 of 34 reads and the reversible writes worked; the fixes that came out of it are in the decision log.
- **2026-11-13, read-write, a 64-bit desktop:** of the 44 checks in the write sweep, 21 passed, each checked in the machine's own state and put back (time, DNS, the DHCP lease, firewall rules and profiles, power, the cancel path of a restart, and the rights refusals). The service and process writes have not run on real hardware: they wait for an Admin to set an approved-programs list, which is the intended default. The same run found and fixed a broker that refused three of its own reads, which had stopped every install since 2026-11-03 (#239).
- **2026-11-13, the 32-bit package** ran on that 64-bit machine, installed on purpose with `-AllowArchitectureMismatch` (#241), and the platform recorded it as `windows-x86`.

Still to do before a field rollout, from the plan to completion kept in the project vault:

- The production issuing CA, from our own offline root (D143). Nothing is bought: the publisher root is ours and the installer pins it.
- The rest of the write sweep on real hardware (the service and process writes, once an approved-programs list is set), and both sweeps on a real 32-bit machine. A 32-bit process on 64-bit Windows (the `-AllowArchitectureMismatch` test install) is shown the 32-bit registry, so there `software.list` lists only 32-bit programs; an install check alone covers neither.
- The load test repeated on production hosting, the security review brief worked through by us in place of a bought test (D143), the incident-response steps and a database restore test.


The earlier C# demo that this platform replaced was removed in October 2026. It is still in git history.

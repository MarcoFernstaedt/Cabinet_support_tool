# Testing

What each test suite proves, how to run it, what CI runs, and how the console's pages are held to having a browser test. The
rules for writing tests are in [CLAUDE.md](../../CLAUDE.md): tests are written with the code, and include malformed and hostile
input.

## The suites

| Suite | Where | What it proves | Run it |
|---|---|---|---|
| Contracts | `contracts/test` | Every JSON Schema compiles in strict mode; every example validates and every hostile one is refused; the catalog follows the security model (no Security log, no generic command); the keys compiled into the agent are public; the generated TypeScript types match the schemas. | `cd contracts && npm test && npm run check-generated` |
| Console | `console/test` | The console's own logic without a browser: the welcome tour's steps, the console's base path, form checks (addresses, imports, install commands), the text it builds from readings (drift, crashes, error explanations), and the code split. | `cd console && npm test` |
| Server | `server/test/*.test.ts` | The database (migrations, the audit chain, retention, every write path), both APIs (the agent API with client certificates, the console API with sessions, roles and confirmations), the alerts engine, the diagnosis engine, the demo fleet, and the console in a real browser (below). | `cd server && npm test` |
| Browser tests | `server/test/*-e2e.test.ts` | The built console, served by the real console API on a real database, driven in Chromium: a person signs in, opens the page, does the task, and the result is read back from the screen and the database. | part of the server suite |
| A real agent | `server/test/e2e-agent.test.ts`, and `console-e2e`, `console-setup-e2e`, `console-writes-e2e` | A built agent enrolls against the server, is approved, stays online, runs commands and is refused once revoked. | needs `TEST_AGENT_DLL` (below) |
| Agent contracts | `agent/tests/Cabinet.Agent.Contracts.Tests` | The agent reads the same schemas and examples as the server and agrees with them. | `dotnet test agent/tests/Cabinet.Agent.Contracts.Tests` |
| Agent core | `agent/tests/Cabinet.Agent.Core.Tests` | Validation, replay refusal, rate limits, the broker protocol, enforcement, packages, the connection loop. Runs on Linux and Windows. | `dotnet test agent/tests/Cabinet.Agent.Core.Tests` |
| Agent on Windows | `agent/tests/Cabinet.Agent.Windows.Tests` | The broker pipe's access, every read operation, the write operations, and real signed, tampered, impostor and unsigned packages, on a real Windows. | Windows only, with `PACKAGE_FIXTURES` (CI builds them) |
| Install scripts | `agent/install/tests/run-tests.ps1` | The publisher root, the upgrade trust list and the release gate: no private key in the checkout, the pinned root is the one in the folder, a release cannot be packaged with its signature check skipped. Plain PowerShell 7. CI does not run it; run it before changing those scripts. | `pwsh -File agent/install/tests/run-tests.ps1` |
| Load | `server/test/load` | The agent API at 1,000 to 10,000 simulated agents, each with its own certificate and link, against the thresholds in [performance.md](performance.md#thresholds). | `server/test/load/run.sh` ([Running it](performance.md#running-it)) |
| Benchmarks | `server/test/*.bench.ts` | The console's fleet views, reports, crash grouping and reading search at 10,000 cabinets. | [performance.md](performance.md#console-views-at-10000-cabinets-f21r4-november-2026) |
| Links | `scripts/check-links.mjs` | Every link and named path between the repository's files resolves, and every decision in the log is in its index. | `node scripts/check-links.mjs` |
| Reference | `server/src/reference.ts`, `server/test/reference.test.ts` | The pages in [docs/reference](../reference/operations.md) are what the code writes: the operations, the contracts, every environment variable with the range the server enforces, and each console route with the role it checks. | `cd server && npm run reference -- --check` |
| On a real cabinet | the installer's `Test-CabinetAgent.ps1` | What the console shows is the machine's own data. | [live-test.md](live-test.md) |

## Running the server suite

The server tests need SQL Server. Each test file that uses SQL Server creates its own database and drops it afterwards, so files run side by side.

```
docker run -d --name sqltest -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='<a local password>' -p 1433:1433 mcr.microsoft.com/mssql/server:2025-CU11-ubuntu-22.04
cd console && npm ci && npm run build      # the browser tests serve console/dist
cd ../server && npm ci
npx playwright install chromium
TEST_DATABASE_ADMIN_URL="sqlserver://sa:<the password>@localhost:1433/master?trustServerCertificate=true" npm test
```

One file: `npm run build`, then `node --test dist/test/<name>.test.js`. The settings the tests read:

| Variable | What it does |
|---|---|
| `TEST_DATABASE_ADMIN_URL` | The SQL Server login that creates and drops each test's database. |
| `PLAYWRIGHT_CHROMIUM` | A Chromium to drive instead of Playwright's own. |
| `TEST_AGENT_DLL` | The built test agent (`agent/tests/Cabinet.Agent.TestAgent`), for the tests with a real agent. Without it they are skipped, and say so. |
| `TEST_SQLSERVER_ENDPOINT` | A SQL Server for the agent's `database.connectivity` test (agent core). |
| `CONSOLE_PAGES_FILE` | Records every address the browser tests open, for the page coverage check below. |

The whole suite takes about 20 minutes with two files at a time. A test that fails only under load is a bug in the test or the code,
never a flake to re-run: the decision log has the ones found so far ([D196](decision-log.md#d196-five-tests-that-failed-on-timing-not-on-what-they-check-now-wait-for-the-event-they-depend-on-2026-12-07),
[D197](decision-log.md#d197-the-plan-cache-tests-survive-another-tests-database-work-the-lock-test-waits-for-its-holder-the-claim-race-waits-for-the-claim-and-the-signing-test-reports-what-happened-when-one-admin-signs-two-waiting-versions-at-the-same-moment-2026-12-07)).

## What CI runs

One workflow, [platform-contracts.yml](../../.github/workflows/platform-contracts.yml), on every push and pull request:

- **contracts-server-agent** (Linux, with SQL Server in a service container): the link check; the contracts, with an audit of their
  dependencies; the agent build; the console build and tests; the reference check; the whole server suite with a real agent; the console page coverage
  check; 1,000 simulated agents for 3 minutes; the agent's NuGet vulnerability check; the software bill of materials; the agent's
  contract and core tests.
- **agent-windows** (Windows): the agent core tests; real package fixtures built on the runner; the broker and every operation on
  Windows; both services installed and checked (their accounts, that other accounts cannot open the broker pipe, every read
  operation through the installed services, replays refused); the platform server, enrollment, commands and revocation end to end;
  and a signed upgrade rolled out to a test batch, a tampered package refused, and a failed upgrade restored on its own.

A pull request is ready for review only when both jobs are green.

## Scale runs

The CI load step is a smoke test. The full runs (8,000 and 10,000 cabinets, the restart, regional outage and event storm scenarios)
are run on the small-server profile before a release goes wide, and their results are kept in [performance.md](performance.md).

## Console page coverage

Every page the console has must be opened by at least one browser test. The pages are read from the console's router
(`console/src/App.tsx`) and its cabinet tabs (`console/src/lib/sections.ts`), so a new page or tab is counted the moment it is
added. While the server suite runs, CI sets `CONSOLE_PAGES_FILE`, and every address a test's browser opens is recorded with the
test file that opened it. Then `node dist/test/console-coverage.js <the file>` prints each page with the tests that opened it, and fails,
naming them, if any page was opened by none. To see the map, read that step's log in CI, or run the suite with
`CONSOLE_PAGES_FILE` set to a fresh file for that run, then pass that same file to the script from `server`.

Which test to read for which part of the console:

| Part of the console | Browser tests |
|---|---|
| Signing in, the first sign-in and the tours | [console-sign-in-tour-e2e](../../server/test/console-sign-in-tour-e2e.test.ts), [console-welcome-tour-e2e](../../server/test/console-welcome-tour-e2e.test.ts) |
| The fleet, a client, a site | [console-compatibility-e2e](../../server/test/console-compatibility-e2e.test.ts), [console-test-build-e2e](../../server/test/console-test-build-e2e.test.ts), [console-site-paging-e2e](../../server/test/console-site-paging-e2e.test.ts), [console-site-policies-e2e](../../server/test/console-site-policies-e2e.test.ts), [console-device-settings-e2e](../../server/test/console-device-settings-e2e.test.ts) |
| Every page opens, at every width | [console-crawl-e2e](../../server/test/console-crawl-e2e.test.ts), [console-screens-e2e](../../server/test/console-screens-e2e.test.ts), [console-widths-e2e](../../server/test/console-widths-e2e.test.ts) |
| Enrolling a cabinet, pending cabinets, installers and replacements | [console-site-installer-e2e](../../server/test/console-site-installer-e2e.test.ts), [console-site-picker-e2e](../../server/test/console-site-picker-e2e.test.ts), [console-replacement-e2e](../../server/test/console-replacement-e2e.test.ts), [console-approval-baseline-e2e](../../server/test/console-approval-baseline-e2e.test.ts) |
| A cabinet's tabs: overview, Windows, software, readings | [console-cabinet-system-e2e](../../server/test/console-cabinet-system-e2e.test.ts), [console-cabinet-rename-e2e](../../server/test/console-cabinet-rename-e2e.test.ts), [console-readings-e2e](../../server/test/console-readings-e2e.test.ts) |
| Diagnosis and troubleshooting, the drawer, the network | [console-demo-e2e](../../server/test/console-demo-e2e.test.ts), [console-guided-demo-e2e](../../server/test/console-guided-demo-e2e.test.ts), [console-actions-e2e](../../server/test/console-actions-e2e.test.ts) |
| Fingerprint scanner and devices | [console-client-scanner-e2e](../../server/test/console-client-scanner-e2e.test.ts), [console-device-driver-install-e2e](../../server/test/console-device-driver-install-e2e.test.ts) |
| Standards, enforcement and where a setting comes from | [console-enforcement-e2e](../../server/test/console-enforcement-e2e.test.ts), [console-setting-origins-e2e](../../server/test/console-setting-origins-e2e.test.ts), [console-sync-warning-e2e](../../server/test/console-sync-warning-e2e.test.ts), [console-sync-cabinets-e2e](../../server/test/console-sync-cabinets-e2e.test.ts) |
| Baselines, what changed, compare, fleet differences | [console-baselines-e2e](../../server/test/console-baselines-e2e.test.ts), [console-site-baseline-offer-e2e](../../server/test/console-site-baseline-offer-e2e.test.ts) |
| Alerts, issues and triage | [console-alerts-e2e](../../server/test/console-alerts-e2e.test.ts), [console-incidents-e2e](../../server/test/console-incidents-e2e.test.ts) |
| Incidents and fleet operations | [console-incident-response-e2e](../../server/test/console-incident-response-e2e.test.ts), [console-fleet-cancel-e2e](../../server/test/console-fleet-cancel-e2e.test.ts) |
| Support actions: building one, running one | [console-action-builder-e2e](../../server/test/console-action-builder-e2e.test.ts), [console-action-run-e2e](../../server/test/console-action-run-e2e.test.ts) |
| Writes and their confirmations | [console-writes-e2e](../../server/test/console-writes-e2e.test.ts) |
| Approval requests | [console-approvals-e2e](../../server/test/console-approvals-e2e.test.ts) |
| Approved apps and the software library | [console-approved-apps-e2e](../../server/test/console-approved-apps-e2e.test.ts), [console-writes-e2e](../../server/test/console-writes-e2e.test.ts) |
| Agent upgrades and staged rollouts | [console-upgrades-e2e](../../server/test/console-upgrades-e2e.test.ts) |
| Admin: accounts, audit, online now, safety, security alerts, settings | [console-admin-e2e](../../server/test/console-admin-e2e.test.ts), [console-notifications-e2e](../../server/test/console-notifications-e2e.test.ts) |
| Admin: clients and sites, fleet import | [console-fleet-import-e2e](../../server/test/console-fleet-import-e2e.test.ts) |
| Admin: System health | [console-system-health-e2e](../../server/test/console-system-health-e2e.test.ts) |
| Granting abilities to a person | [console-grants-e2e](../../server/test/console-grants-e2e.test.ts) |
| Install to audit with a real agent | [console-e2e](../../server/test/console-e2e.test.ts), [console-setup-e2e](../../server/test/console-setup-e2e.test.ts) |
| Loading only the code a page needs | [console-code-split-e2e](../../server/test/console-code-split-e2e.test.ts) |

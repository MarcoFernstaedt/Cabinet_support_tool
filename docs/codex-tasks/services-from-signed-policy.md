# Task: services are held from the signed policy, not the unsigned heartbeat

## Branch

`feat/services-from-signed-policy`, cut from `main` at `f75e211f`. Repo root `/home/marco/cabinet-main-live`.

## What exists today (verified by reading the code, not the docs)

- The enforcement document carries four categories: `firewall.policy`, `services.disabled`, `services.watched`, `usb.suspendOff` (`server/src/services/enforcement.ts:138`).
- The agent verifies that document against a key compiled into it, persists it, acknowledges it, and enforces it every 30 s (`agent/src/Cabinet.Agent.Core/Services/EnforcementWatcher.cs:25`, `:146`).
- **Kept-disabled services are enforced from the signed document.** `EnforcementPolicyFile.Resolve` reads `services.disabled`, refuses a kept-disabled list on a sync cabinet, and subtracts `Conflicts` (`agent/src/Cabinet.Agent.Core/Services/EnforcementPolicyFile.cs:174`).
- **Kept-running services are NOT.** The same `Resolve` deliberately ignores `services.watched` (`EnforcementPolicyFile.cs:170`, comment at `:9`). The list the agent actually acts on is `WatchedServices` from the **unsigned** heartbeat answer, saved by `MonitorSettings.ApplyAnswer` (`agent/src/Cabinet.Agent.Core/Monitoring/MonitorSettings.cs:76`) and read by `ServiceWatcher` (`agent/src/Cabinet.Agent.Core/Services/ServiceWatcher.cs:74`), which starts any watched service that has stopped.

The consequence: a signed policy that says "keep these running" is not what the machine obeys, and a cabinet can be made to keep a service running by an unsigned server response. That contradicts the declared trust model — the signed document is the authority — and it breaks the conflict fence, because a name in both lists is held disabled by the signed path while the unsigned path keeps trying to start it.

## The job

1. **Hold the watched list from the signed document.** `HeldPolicy` gains the watched names resolved from `services.watched` with the same safeguards kept-disabled already applies: subtract `Conflicts`, and drop any name that is also in the kept-disabled list (a conflict is enforced neither way). Persist it with the rest of the held policy so it survives a restart and works offline, exactly as the disabled list does.
2. **The service watcher reads its list from the held signed policy**, not from `MonitorSettings.WatchedServices`. Keep its existing rules untouched: a watched service that is not on the cabinet's approved list is reported as refused and is not started (`ServiceWatcher.cs:13`), and a name that does not resolve to an exact service key is missing, not started.
3. **The unsigned path loses authority.** `MonitorSettings` may keep parsing `WatchedServices` for reporting, but nothing may start, stop or hold a service because of it. If the field becomes unused, say so in the report rather than deleting the contract field — the contract is shared with the server.
4. **No signed policy means no watched list.** A cabinet that has never received a signed policy keeps nothing running by this route; it must not fall back to the heartbeat list. Say in the report which behaviour an un-enrolled or freshly installed cabinet now has.
5. **Tests, in `agent/tests/Cabinet.Agent.Core.Tests`, proving:**
   - a signed `services.watched` list is what the watcher starts, and the unsigned heartbeat list alone starts nothing;
   - a name in both `services.watched` and `services.disabled` is neither kept running nor kept disabled;
   - a sync cabinet still refuses the kept-disabled hold while its watched list is honoured;
   - the held watched list survives a save and reload of the policy store.

## Rules this task must not break

- **No comments in new code.** Marco's standing rule is absolute for code this change adds: no `//` and no `///` on new lines. Existing comments in files you touch stay as they are.
- No new dependency, no change under `server/migrations/`, no schema change to the enforcement document (the category already exists).
- Do not change what the server resolves or sends. The server side of this task is only what is needed to keep the contract compiling; the resolution fix (role scope) is a separate task.
- Do not touch `console/` — a separate task covers it.
- Do not commit. Leave the change in the working tree and end with a report.

## Acceptance (run these and paste the exact last lines)

```bash
export PATH=/home/marco/.dotnet:$PATH DOTNET_CLI_TELEMETRY_OPTOUT=1
cd /home/marco/cabinet-main-live/agent/tests/Cabinet.Agent.Core.Tests && dotnet test --nologo -v q 2>&1 | tail -3
cd /home/marco/cabinet-main-live/agent && dotnet build Cabinet.Agent.sln -v q 2>&1 | tail -3
```

Baseline recorded by me before dispatch: `Failed: 1, Passed: 951, Skipped: 1, Total: 953` — the single failure is `SqlConnectivityTests.A_real_sql_server_answers_as_sql_server`, which fails because this box has no SQL Server reachable to it. The end state must be identical apart from your added passing tests: 951 must not drop, and `SqlConnectivityTests` must be the only failure.

## Not in this task

- Role-scoped firewall resolution.
- The console's Apply buttons.
- Correction logging.
- Anything under `server/migrations/`.
- Docs under `docs/spec/` — if the spec contradicts this change, name the file and line in the report instead of editing it.

## Report shape

End with: files changed with `path:line` for each decision, the acceptance output verbatim, what you could not run and why, and any place the spec or an existing test contradicted the job.

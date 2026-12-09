# Task: a correction records what it found, not only that it corrected

## Branch

`feat/corrections-carry-the-value`, cut from `origin/main` at `f75e211f`. Work in the worktree `/home/marco/cabinet-corr-wt`.

## What exists today (read, not assumed)

- The broker puts a drifted standard back every 30 seconds, but records at most one entry per category per hour (`agent/src/Cabinet.Agent.Core/Services/EnforcementJournal.cs`, `ReportEvery`). That throttle is deliberate — something fighting the policy would otherwise write thousands of events a day — and this task must keep it.
- An entry carries only category, revision, time and failed-or-not: `EnforcementCorrection(Seq, Category, Revision, At, Failed)` in the same file.
- The server inserts one row per reported correction (`server/src/services/enforcement-corrections.ts`, `recordEnforcementCorrection`) into `enforcement_corrections (cabinet_id, category, revision, outcome, event_id, at)`, and the console's summary counts them per category (`cabinetCorrections`).
- Verified on the live platform 2026-12-09: a real drift on the HP was put back by the agent within 30 seconds, and it produced no new row, because the previous correction for that category was 40 minutes old. The put-back happened; the record did not say what had drifted.

So the platform can say "the firewall was corrected 2 times" and cannot say "the domain profile was found On". For a standard that is held against a cabinet's will, the found value is the interesting half.

## The job

1. **Record what was found.** Extend the broker's correction entry with the observed value it put back: for the firewall, which profiles were wrong and what they were set to; for a kept-disabled service, the service name and its start type before the change; for USB selective suspend, the value found; for a kept-running service, the name and that it was stopped. Keep it small, structured and bounded — a short fixed description per category, never a free-form dump, and nothing that could carry a secret.
2. **Carry it to the server.** The enforcement event already carries `category`, `revision` and `outcome`; add the found value alongside them, and store it in `enforcement_corrections` in a new nullable column added by **one** new migration numbered after `0060_download_waits` (the file and its `checksums.json` entry in the same change). An older agent that sends no found value must still insert cleanly, and the API must return it as null rather than inventing one.
3. **Expose it.** `cabinetCorrections` returns the found value of the most recent correction per category, and the console's existing corrections summary gets it as an extra field. Do not build UI in this task; the field has to be there for the console task that follows.
4. **Tests:** the journal entry round-trips the found value through save and reload; a correction without one stores null; the hourly throttle still drops a repeat inside the hour and still records the next one after it; the new column is written and read back through `recordEnforcementCorrection` and `cabinetCorrections` in the server's own test database.

## Rules this task must not break

- **No comments in new code** — no `//` or `/* */` lines this change adds. Existing comments stay.
- The throttle stays exactly as it is. Do not turn a fighting cabinet into an event storm, and do not change `ReportEvery`.
- Nothing in the console UI, nothing in the agent's enforcement decisions: this change only records what was already true.
- The event contract gains an optional field; a payload from an agent that omits it must remain valid (the server's contract validation must not start refusing old agents).
- No new dependency.
- Do not commit. Leave the change in the working tree and end with a report.

## Acceptance (run and paste the exact last lines)

```bash
export PATH=/home/marco/.dotnet:$PATH DOTNET_CLI_TELEMETRY_OPTOUT=1
cd /home/marco/cabinet-corr-wt/agent/tests/Cabinet.Agent.Core.Tests && dotnet test --nologo -v q 2>&1 | tail -3
cd /home/marco/cabinet-corr-wt/server && npm run build 2>&1 | tail -3
SA=$(docker run --rm --network none --read-only --user 0 --mount type=bind,source=/home/marco/cabinet_support_tool/deploy/.env,target=/e,readonly --entrypoint /bin/cat alpine:3 /e | grep '^SQL_SA_PASSWORD=' | cut -d= -f2-)
docker run --rm --network cabinet_backend -e TEST_DATABASE_ADMIN_URL="sqlserver://sa:${SA}@cabinet-mssql-1:1433/master?trustServerCertificate=true" -v /home/marco/cabinet-corr-wt:/repo -w /repo/server node:22-bookworm sh -c 'node --test --test-concurrency=2 dist/test/*enforcement*.test.js dist/test/*migration*.test.js' 2>&1 | grep -E "^# (tests|pass|fail|skipped)"
```

Baseline before dispatch: Core suite `Failed: 1, Passed: 951, Skipped: 1, Total: 953`, the single failure being `SqlConnectivityTests` (no SQL Server reachable from the test host). Report your run beside it.

## Not in this task

- Any console rendering.
- Changing what the agent enforces.
- Retention, pruning, or the alert rules.

## Report shape

Files changed with `path:line`, the migration's file name and checksum handling, the exact acceptance output, what could not run here, and any contract or test that had to change with the old and new assertion quoted.

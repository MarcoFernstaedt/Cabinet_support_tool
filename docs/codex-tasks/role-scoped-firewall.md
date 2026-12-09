# Task: the firewall policy resolves at the role level, like services do

## Branch

`feat/role-scoped-firewall`, cut from `main` after the services task merges. Repo root `/home/marco/cabinet-main-live`.

## What exists today (read, not assumed)

- Kept-disabled and kept-running services resolve at five levels: cabinet → site → client → **role** → fleet (`server/src/services/disabled-services.ts:48`, `effectiveDisabled`; `server/src/services/watched-services.ts:48`).
- The firewall policy resolves at three: **site → client → fleet**, with a built-in fleet default when nothing is stored (`server/src/services/firewall-policy.ts:51`, `cabinetPolicy`). There is no cabinet level and no role level.
- The console's standards page and the enforcement document both read the resolved policy from that function (`server/src/services/enforcement.ts:141`).

The consequence: a sync or satellite cabinet cannot hold a firewall standard of its own by role — every cabinet of a role inherits the client's and the fleet's value. Services already carry that distinction, so the two standards disagree about how specific a level can be.

## The job

1. **Add a role level to the resolver.** A stored `firewall.policy.role.<role>` value applies after the client's and before the fleet's: cabinet (nothing stored there today, do not add one) → site → client → role → fleet. Mirror `effectiveDisabled`'s ordering and the `services.disabled.role.<role>` key naming in `disabled-services.ts:43`.
2. **Report the source as `role`.** `cabinetPolicy` returns `source: "site" | "client" | "role" | "fleet"`, and `settingOrigins` lists the role level in `setAt` for the firewall row (`server/src/services/setting-origins.ts:57`). The enforcement document carries that source unchanged (`enforcement.ts:141`).
3. **One write path.** An Admin route that sets or clears a role's firewall policy, in the same shape as the existing fleet policy write (step-up bound, `ok:true`, GET reads back the stored value). If a near-identical route already exists for another standard, copy its validation and error codes rather than inventing new ones. An empty body or `null` clears the role value.
4. **Tests in `server/test/`**, run against the suite's own database:
   - role wins over fleet and loses to client and site;
   - clearing the role value falls back to fleet;
   - the source reported to the console and the source stamped into the enforcement document both say `role` when the role value is the one in force;
   - the existing three-level cases in the firewall tests are unchanged and still pass.

## Rules this task must not break

- **No comments in new code** — no `//` or `/* */` lines this change adds. Existing comments in touched files stay.
- No schema change to the enforcement contract: `domain/private/public` is unchanged, only where the value comes from.
- No new npm dependency. No migration.
- Do not touch the console UI or the agent — the console work is a separate task; an agent already enforces whatever the server stamps.
- Do not change the read-only or sync-cabinet safeguards.
- Do not commit. Leave the change in the working tree and end with a report.

## Acceptance (run and paste the exact last lines)

```bash
cd /home/marco/cabinet-main-live/server && npm run build 2>&1 | tail -3
SA=$(docker run --rm --network none --read-only --user 0 --mount type=bind,source=/home/marco/cabinet_support_tool/deploy/.env,target=/e,readonly --entrypoint /bin/cat alpine:3 /e | grep '^SQL_SA_PASSWORD=' | cut -d= -f2-)
docker run --rm --network cabinet_backend -e TEST_DATABASE_ADMIN_URL="sqlserver://sa:${SA}@cabinet-mssql-1:1433/master?trustServerCertificate=true" -v /home/marco/cabinet-main-live:/repo -w /repo/server node:22-bookworm sh -c 'node --test --test-concurrency=2 dist/test/*firewall*.test.js dist/test/*setting*.test.js dist/test/*enforcement*.test.js' 2>&1 | grep -E "^# (tests|pass|fail|skipped)"
```

Baseline recorded before dispatch — paste it into the report beside your own run so the comparison is explicit. If a suite cannot start because the database is unreachable from your sandbox, say exactly that and stop; do not report a pass.

## Not in this task

- The console editor for a role's firewall policy.
- The console's Apply buttons or its standards copy.
- Correction logging.
- Anything under `server/migrations/`.

## Report shape

Files changed with `path:line` per decision, the acceptance output verbatim, anything the sandbox could not run, and any test that had to change — with the old and the new assertion quoted.

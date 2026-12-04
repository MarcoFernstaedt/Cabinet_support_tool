# Fold `origin/main` into `feat/remote-access-tunnel` (merge-conflict resolution)

Revision 1. Repo: this checkout of `feat/remote-access-tunnel` (branch tip `030f46d3`).
`origin/main` is `a6c4a828`. The merge is already started in this working tree and stopped on six
conflicted files, one hunk each. Your job is to finish that merge.

## Why the two sides differ

- This branch (HEAD) adds the remote-access work: `session.open`, `ssh.transport`, `permission.grant`,
  `permission.revoke` step-up requests, the `user_permissions` and `remote_sessions` tables, and it reads the
  `params` column back when it queues a command.
- `origin/main` adds the actions work: `action.decide`, `action.retire`, `action.run` step-up requests, the
  `actions`, `action_runs` and `action_run_targets` tables, the `definition` and `steps` JSON columns, and it
  reads `bulk_id` back when it queues a command.

Every conflict is the same shape: each side appended its own entries to a list, or extended one `SELECT`.
The correct resolution is the **union of both sides** in every file. Do not drop either side's entries and do
not reorder the existing entries.

## The job

1. `contracts/schemas/console/step-up-request.schema.json` — the step-up request kind enum: keep this branch's
   four values **and** main's three, so the enum lists `session.open`, `ssh.transport`, `permission.grant`,
   `permission.revoke`, `action.decide`, `action.retire`, `action.run` (sorted the way the existing list is
   sorted, no duplicate).
2. `contracts/generated/ts/contracts.d.ts` — **generated**: do not hand-edit it as the primary fix. Resolve the
   schema in step 1, then run the generator (`cd contracts && npm run generate`) and let it rewrite this file.
   Confirm with `npm run check-generated`.
3. `server/src/db/json-columns.ts` — the JSON column-name list: union of both lines, keeping the list sorted the
   way it is now. This branch contributes `frame`; main contributes `definition` and `steps`.
4. `server/src/db/client-data.ts` — union: keep `remote_sessions -> users` **and** add
   `action_run_targets -> action_runs`, keeping the surrounding ordering/format.
5. `server/src/db/table-owners.ts` — union: keep `user_permissions` and `remote_sessions` **and** add
   `actions`, `action_runs`, `action_run_targets` with the owners main names (`services/actions.ts`,
   `services/action-runs.ts`).
6. `server/src/services/commands.ts` — the one semantic conflict. This branch's `SELECT` reads `params`, main's
   reads `bulk_id`; the queued command needs both. Resolve to a single `SELECT` that reads `operation`, `status`,
   `params`, the `delivered` CASE and `LOWER(CONVERT(nvarchar(36), bulk_id)) AS bulk_id`, and a single row type
   carrying `operation: string; status: string; params: Record<string, unknown>; delivered: number;
   bulk_id: string | null`. Nothing downstream of that query may lose a field.

Resolve **only** these six files. Leave every other file the merge brought in exactly as merged.

## Not in this task

- No edits to `server/migrations/**` (no new migration, no change to an applied one).
- No new feature, no refactor, no dependency change (`package.json`, lockfiles untouched).
- Do not commit. Stage the six resolved files with `git add` and leave the merge in the working tree; the
  reviewer commits it.
- Do not write any log, report or scratch file inside the repo. Your final message is the report.

## Environment, verified

- `node -v` → v22.x, `npm -v` → 10.x on this host; `node_modules` are already installed in `contracts/`,
  `server/` and `console/` — do not re-install.
- `gh`, a live SQL Server and the lab service are **not** reachable from your sandbox. The server's SQL-backed
  tests need a database at `127.0.0.1:11433`, which you cannot reach: run the type/build checks below and say
  plainly that the SQL suites are unrun. The reviewer runs them.

## Acceptance — paste the exact output of this block

```
cd <repo>
git status --short | grep -c '^UU'          # expect 0: nothing left unmerged
grep -rn '^<<<<<<< \|^>>>>>>> ' contracts server console | wc -l   # expect 0: no markers left
cd contracts && npm run generate && npm run check-generated
cd ../server && npm run build
cd ../console && npm run typecheck
```

## Report

In your final message: per file, the exact resolution you wrote (quote the merged lines); the output of every
acceptance command; and anything you could not run.

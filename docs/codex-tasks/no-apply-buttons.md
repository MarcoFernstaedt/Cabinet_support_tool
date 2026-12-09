# Task: the console stops offering Apply, and shows the enforcement lifecycle

## Branch

`feat/no-apply-buttons`, cut from `origin/main` at `f75e211f`. Work in the worktree `/home/marco/cabinet-console-wt`. Only `console/` and, where a page's wording lives, nothing else.

## What exists today (read each one before changing it)

The platform now enforces from a signed policy: the server resolves each cabinet's wanted state, an Admin signs the bytes offline, and the agent holds the cabinet to them every 30 seconds. Several console surfaces still present the old model — a person pressing Apply after saving a standard — and two pages still carry text that says nothing reaches a cabinet until someone applies it.

Apply surfaces to remove, each with its call:

- `console/src/pages/cabinet/Writes.tsx:247` — cabinet Firewall "Apply policy".
- `console/src/pages/cabinet/DrawerCheck.tsx:81` — drawer diagnosis "Apply the firewall policy".
- `console/src/components/FirewallPolicy.tsx:57` — client/site "Apply the policy to N cabinets".
- `console/src/pages/FleetOperations.tsx:23` — fleet "Apply the firewall policy" job.
- `console/src/components/RunbookAdmin.tsx:27` — the `firewall.applyPolicy` operation in the runbook editor.
- `console/src/components/NetworkFix.tsx:29` — network diagnosis `apply_policy`.

Stale copy: `console/src/pages/cabinet/Services.tsx:45` and `:361` (kept-disabled needs applying by hand), `console/src/pages/cabinet/Standards.tsx:60` (editing the firewall policy changes no cabinet until applied).

The lifecycle data already reaches the console and is ignored: the cabinet Enforcement component renders desired/source/mode and not the revisions (`console/src/pages/cabinet/Enforcement.tsx:52`), while the API supplies signed, pending, current and acknowledged revisions from `server/src/services/enforcement-signing.ts:184`.

## The job

1. **Delete the six Apply surfaces above**, with their handlers, their confirmation text and any import or hook they leave orphaned. An operation that exists only to make these buttons work may lose its console caller, but do not change the server or the contracts in this task — if an endpoint becomes unreferenced, say so in the report instead of deleting anything outside `console/`.
2. **Replace the cabinet Enforcement view's status area with one dense row** carrying: desired value, reported current value, resolved source (fleet, client, site, role, cabinet), current revision, signed revision, agent-acknowledged revision, state. The state must be one of: `current`, `awaiting assembly`, `awaiting signature`, `signed — not delivered`, `delivered — not acknowledged`, `holding`, `drift corrected`, `cannot hold`, `read-only — not enforced`. Derive the state from the fields the API already returns; if a state cannot be derived from what the API supplies, say which field is missing in the report rather than inventing one client-side.
3. **Rewrite the stale copy** so it states what is true: saving a standard changes what that cabinet is held to, and the cabinet follows once the new revision is signed. No sentence may say a cabinet keeps the old value until somebody presses a button.
4. **A settings page never says "Apply".** Where the old wording told a person to apply, name the act instead: "Save", "Sign the new revision", or nothing at all.

## Rules this task must not break

- **No comments in new code** — no `//` or `{/* */}` lines this change adds. Existing comments stay as they are.
- Do not change server code, the contracts, or the agent. This is a console change.
- Do not delete a page or a route; do not change navigation structure in this task (a separate task consolidates the pages).
- Keep every remaining control keyboard-reachable and keep the existing dense table styling; no new dependency, no new design system.
- Do not commit. Leave the change in the working tree and end with a report.

## Acceptance (run and paste the exact last lines)

```bash
cd /home/marco/cabinet-console-wt/console && npm ci --no-audit --no-fund >/dev/null 2>&1; echo "CI=$?"
npm run typecheck 2>&1 | tail -3
npm test 2>&1 | tail -6
```

Record the baseline before changing anything: run `npm test` first as it stands, and put both the before and after counts in the report. If a test cannot run here, say exactly which and why.

## Not in this task

- Page consolidation, navigation, or the Configure tab.
- Role-scoped firewall editing.
- Anything that changes what the server computes.

## Report shape

For each surface removed: the file, what it called, and what is left in its place (or nothing). For the status row: which API field feeds each column. Then the acceptance output, the before/after test counts, and every place the wording disagreed with the code.

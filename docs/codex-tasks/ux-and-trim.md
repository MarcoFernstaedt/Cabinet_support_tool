# Fleet standards by default, a tidier admin area, and a decided trim list

Owner's direction, 2026-12-08 (his words, lightly punctuated):

> baseline should be fleet wide with ability for exceptions. This should be things like firewalls and things to sync a
> satellite to a cabinet sync. Later feature is the pointing of cabinets to each other — satellites to the sync.
> Have codex review the project entirely, get rid of things that are not needed — example: is the troubleshooting
> section needed if firewall policies auto-apply when config is set? Look over the entire remainder of the project, look
> at what's built, improve the user experience. Right now the admin area has things like Setup that has you create a
> support member and install an agent, but there's already a Users tab that allows user creating, and "install a
> cabinet" — which should be named "Install an agent" and that does the installer. I want this stuff working asap, as
> I'll install this on 2 cabinets tomorrow.

Slices 1 and 2 (this doc) are the "asap" work. Nothing here may break the install-and-enroll path: two cabinets are
being enrolled on a real site tomorrow, so the installer, the approval flow and the console wording must be right.

## Fix first — slice 1 does not pass its own suites yet

Verified against a real isolated database (SQL Server on `127.0.0.1:11433`), not in the worker's sandbox:

- `server/test/enforcement-standards.test.ts` writes a row into `settings` whose `changed_by` points at a user the test
  never creates, so the suite dies on the `settings_changed_by_fkey` foreign key. Create that user (use whatever the
  neighbouring suites use to seed an actor) before writing the setting. This suite is the only direct proof of the new
  `enforcement-standards` service, so it has to pass.
- `server/test/console-enforcement-e2e.test.ts` waits on `getByLabel("Scope", { exact: true })`, which never resolved in
  two runs of the suite — once for the first test, once for the second — even against a console bundle rebuilt from the
  current sources (`npm --prefix console run build`). Either the control's accessible name is not exactly `Scope`, or the
  page is gated behind a load that outlasts the locator's 30 s. Give the scope control an explicit accessible name and
  assert on that; wait on the page's own state rather than a fixed locator timeout. Two consecutive runs must both pass.
- Everything else in slice 1 verified clean: console suite 168/168 with the new page tests included, and the save path
  does auto-assemble (`PUT` then `POST /api/admin/enforcement/assemble`) with the admin signature as the only batch click.

## Slice 2A — the fleet default is the baseline, everything narrower is an exception

Slice 1 (`docs/codex-tasks/fleet-standards-page.md`) builds the page that sets the standards at any scope and assembles
automatically on save. Extend that page so the hierarchy the owner describes is what the operator sees:

- The **fleet** row is presented as the baseline; each narrower level (`role:<role>`, `client`, `site`, `cabinet`) is
  presented as an **exception** that overrides the baseline, showing the level it overrides and the inherited value it
  replaced. Mark a standard as `inherited` or `exception` explicitly, and let an exception be cleared so the standard
  falls back to the baseline (the existing null-means-inherit semantics of `disabled-services.ts`,
  `watched-services.ts` and `firewall-policy.ts`).
- The standards the owner names must be reachable here: **firewall** (all three profiles) and the **sync point** — what
  a satellite/sync cabinet needs in order to reach its sync cabinet: `sync_ports` at site/client/fleet
  (`server/src/services/device-settings.ts:58-89`, `console/src/pages/admin/Admin.tsx:141-142`). Show the resolved sync
  ports per scope and who overrides them.
- Sync link **assignment** (which satellite points at which sync cabinet) already exists — do not rebuild it. Read
  `server/src/services/sync-cabinets.ts:56-115,170-224` and show the current link per cabinet on the page, with the
  existing assignment action used where one is missing. Residently marking satellites to a chosen sync cabinet, and the
  "pointing cabinets at each other" (cabinet-to-cabinet) feature, are **later** — record that in the decision entry and
  stop there.
- Keep the safeguards visible: a kept-disabled list never applies to a sync cabinet, kept-running has no hold/observe
  mode, a service both kept-running and kept-disabled is enforced neither way, read-only cabinets get nothing put back.

## Slice 2B — the admin area says what it does

- The admin **Setup** page (`console/src/pages/admin/Setup.tsx`) currently both creates a support member and installs an
  agent. User creation belongs to the **Users** page (`console/src/pages/admin/Users.tsx`); the Setup page is the
  **installer**. Rename it **"Install an agent"** in the nav and the page heading, remove the member-creation form from
  it (link to Users instead where the flow needs it), and keep the whole installer path it already drives: the package
  download, the site/role-scoped installer, the one-launcher script, and the console's own words about what the
  operator does next.
- Where the console says "install a cabinet" **outside** the installer, say "install an agent" instead. Check
  `console/src/pages/admin/Admin.tsx` (pending cabinets), the demo tour text, and the nav labels.
- Prove the installer path end to end in a test: the page produces a launcher, the launcher is the one the console
  offered, and the approval that follows is the one pending list shows (`server/test/console-setup-e2e.test.ts` covers
  some of this; `server/test/installer-launcher.test.ts` covers the launcher). Note: that e2e has one failing test on
  main today, unrelated to this work — do not paper over it; report what you find.

## Slice 2C — a decided trim list, with evidence, for a page that is now automatic

Produce a ranked **removal list** (not a removal): every console page, route and service surface that exists to
configure or repair something that is now automatic, with `path:line` evidence, what depends on it, and the cost of
removing it. The owner's own example is the question to answer first: **is the troubleshooting/diagnose surface still
needed now that a changed standard is assembled and applied by the agent on its own?** Answer it concretely:

- Which diagnose/troubleshoot results are still consumed by something that runs (alerts, incidents, baseline capture,
  verified fixes, the role approval that writes `services.watched.role.<role>`), and which are only read by an operator
  who could just look at the cabinet's reported state?
- Which pages duplicate the cabinet's own reported state now that the Network/Services/Enforcement tabs exist?
- Which surfaces have no caller at all in the tree (routes registered but never called by the console, console pages
  nothing links to, services nothing imports)?

Do **not** remove anything in this slice except what is unambiguously dead (no caller, no test, no consumer) — the
rest is a list for the owner to decide. Where a removal would contradict a recorded commitment
(`docs/spec/05-server-spec.md:256-262`, `docs/spec/06-console-spec.md`, decision log), say so and leave it out.

## Rules for both slices

- Slices 1 and 2 are the same project, different reviews: keep your diff to what each doc asks for.
- No agent-side change (`agent/**`), no heartbeat or wire-contract change, no signing/verification change, no change to
  step-up requirements, no migration, no new table.
- Tests first for behaviour you add; run `cd server && npm run build && node --test <files>` (SQL Server at
  `localhost:1433`, see `server/README.md:198`) and `cd console && npm run typecheck && npm test`; report honestly what
  you could not run — `pwsh` and a PowerShell parser test may be unavailable.
- Leave the work in the working tree; do not commit, push or open a pull request. Never write a secret into the
  repository or the report. Match the surrounding comment voice (comments explain *why*).

# The entire remainder of the project, as PRs

This is every piece of work left to finish the platform, broken into the PRs they'll be coded as, in build order. It folds the
fleet-management 10x plan (`fleet-management-10x.md`) into the master plan (`plan-to-completion.md`) and the open issues and
flaky tests from it.

**Count: ~47 PRs across 11 workstreams.** The fleet-management work the owner asked for now is the first 8. The open-PR budget
is **5 at a time**; PRs are worked in order and merged as CI passes, so only a few are ever open at once and the budget is never
exceeded. A few workstreams (the interface redesign, agent work) could split into more PRs as they're built; the estimate is
honest, not exact.

Order follows the owner's order in `plan-to-completion.md` (§1, 3, 2, 5, 4, 7, 6, 8, 9, 10, 11, 13; §12 agent work runs
alongside from §5), with the fleet-management asks pulled to the front as the active priority.

---

## A. Fleet management (active priority) — 8 PRs

Detailed in `fleet-management-10x.md`. The spine: declare desired state once; the fleet converges and **holds** it, offline, until
the console changes it. Network is excluded — it is the client's (observe + alert only).

1. **Drawer IP standard** — console list of drawer addresses (seed `172.23.0.1/255.255.255.0` + a second, extensible); cabinet
   green when an adapter holds any listed one; replaces the hardcoded `172.20.1.0/24` constant.
2. **"Not getting an IP" alert** — DHCP failure / APIPA / no-address raises an alert, clears on a lease.
3. **Drivers tab** — cabinet-view tab: devices + driver status, one-click signed install by hardware-ID, detect-and-offer on a
   driver error.
4. **Enforcement foundation** — enforcement-tier on baseline items (default Hold) + server-signed desired-state record + revision
   in the heartbeat + console "expected / current / holding / tier". No agent behavior change.
5. **Firewall + USB-power + services HOLD** — the broker reconcile loop converges and holds the safe, approved settings (firewall
   off, USB suspend off, services on/off) with the sync safeguard, clinical put-back and the safety net. *Agent + Windows CI.*
   The firewall reversal, live.
6. **Expected devices** — declare per role/model; alert when a required device is missing or errored; feeds PR 3's install.
7. **Role profiles + the single Standards surface** — satellite/sync bundles; one console place showing every standard with its
   source and holding state, framing problems as "held/healing" vs "needs a person."
8. **Capture-on-deploy + change alert (the on-ramp for the existing fleet)** — when the agent first deploys to an existing
   cabinet it **captures the cabinet's current configuration as its known baseline** (services, start types, firewall profiles,
   power, key devices), and the platform **alerts when anything later drifts** from that captured baseline — was/now, named. This
   is the safe first step for 8,000 already-deployed cabinets: observe and notify, do **not** force a new config. A captured
   value can later be promoted to an enforced standard (workstream A4/A5), but capture-and-alert stands on its own and ships
   early because it finds issues faster with zero risk to a working cabinet.

## B. Permissions & approvals leftovers (§1) — 1 PR

§1.1 grants and §1.2 approvals are built for rollouts. Remaining:

8. **Approvals across every entry point** — wire the one decision table + approval flow into actions, SQL and packages (not just
   rollouts), with the scope recheck before every undispatched step and the withdraw-in-flight test.

## C. Actions & batch engine leftovers (§2.2, §3) — 2 PRs

9. **Run an action on a site, client or fleet** through the batch engine (§2.2) with per-target preflight.
10. **Maintenance window + kept-services-running gate** in the batch engine (§3): the window bound to the command and rechecked on
    the agent at the disruptive step; satellites wait for the sync cabinet's kept services.

## D. Configure tab (§5.1/5.2/5.6) — 1 PR

11. **The Configure tab** — per-setting expected / current / state / Apply / Revert laid out like Diagnostics, role settings
    (§5.2), and the "revert the right level" + conflicting-origin tests. (Most of §5's substance — services, USB power,
    enforcement — is in workstream A; this is the unifying tab and its tests.)

## E. Sync handover, restarts, time, updates (§7) — 4 PRs

12. **Sync handover** ("Make this the sync cabinet"): the ordered, resumable cutover with the durable in-progress state and
    partial-failure checkpoint (§7.1). *+ agent.*
13. **Ordered restarts & updates** (sync first, satellites only once it is back) (§7.2).
14. **Site time source** — a new agent op setting the time source with `w32tm` (full path, fixed args), "Sync time" on the bars
    (§7.3). *Agent + Windows CI.*
15. **Windows updates** — approved updates per client installed via the Windows Update Agent, in rings per site, staggered across
    8,000 cabinets, feeding update compliance (§7.4). *Agent + server.*

## F. SQL (§6) — 4 PRs (security-heavy)

16. **§6.5 first PR** — rewrite every doc the SQL feature falsifies (`CLAUDE.md`, the spec files, `data-classification.md`,
    `threat-model.md`) and scaffold the feature off-switch, before any SQL code.
17. **Query model** — named parameterised queries, two-Admin signature, immutable signed revision, bound into the one decision
    table (§6.1/6.3).
18. **Cabinet execution** — the database-enforced read-only context, change through narrowly granted procedures, row/time limits,
    defined timeout/rollback outcomes, under the agent's own Windows sign-in (§6.2). *Agent + Windows CI.* Includes the
    principal-lifecycle work (provision, verify, revoke, replacement) that §13 depends on.
19. **Data protection + tests** — results never stored, SQL failures redacted, no identifier parameters in the audit, synthetic
    fixtures only, and the §6.6 test set (§6.4/6.6).

## G. Change watch (§8) — 1 PR

20. **Change watch** — record every change a cabinet receives; watch 72h; compare each cohort with its own 7-days-prior and with
    not-yet-changed peers; the canary stop rule; the Fisher significance test; the fleet issue report naming the cabinets.

## H. Software library (§9) — 2 PRs

21. **.msu Windows-update packages** — standalone updates signed by Microsoft, installed with `wusa` (full path, fixed args),
    rolled out on the engine. *Agent.*
22. **File packages** — data-files-only by content/destination class, fail-closed scan bound to the digest, versioned destination
    list, the full containment checks (`..`, UNC, reparse points, 8.3 aliases, TOCTOU) and the managed-configuration-file class
    (§9, decision 5). *Agent + Windows CI (hostile-path + concurrent-replace tests).*

## I. Agent work (§12) — 6 PRs (alongside A/F, on Windows CI)

(Items already covered elsewhere: kept-services enforcement = A5; time source = D14; Windows update install = D15; SQL exec =
F18; .msu/file packages = H21/H22; capability reporting is built.)

23. **Per-device USB power set + IPv6 set** — the per-device "allow the computer to turn off this device" toggle (finishes the USB
    power story) and the IPv6 set operation.
24. **Connectivity checks** replacing packet capture (decision 7): name lookup, TCP, TLS handshake, latency/loss over minutes,
    path MTU, default gateway, each satellite's reach to its sync cabinet's SQL port, the route to the platform.
25. **TPM-held agent keys** — TPM 2.0 where usable, else a DPAPI software key shown as such; re-enroll with Admin approval on TPM
    or motherboard replacement (decision 8). *Agent + server.*
26. **Remove SMART from the agent** — drop the agent side and the catalog entry (the server already refuses new `disk.smart` /
    `storage.health`), deferred a release so the fleet's minimum version never sees it vanish.
27. **Repair & inspection ops** — WER crash mining, SFC/DISM repair, boot configuration & recovery environment, process signer &
    parent, AMT detection. (May split into two PRs.)
28. **On-demand ETW tracing** — named providers only, ≤5 min / 20 MB, encrypted at rest, deleted after 7 days, Admin + step-up,
    every download audited (decision 7).

## J. Remaining fleet work & reporting (§10) — 7 PRs

29. **Update compliance** — which cabinets are behind, which lack a named update.
30. **Site readiness** — the per-site checklist and verdict; unknown is never ready.
31. **Reporting** — the daily health snapshot, exception reports, and the vanished-device alert.
32. **Incident correlation leftovers** — the drivers/updates affected cabinets share and the errors with them; process/task
    results once the agent reports them.
33. **Agent restart by an operator** + **the production issuing CA and its loader** (field cabinets wait on the CA).
34. **Open issues** — #297 (load shed hides the heartbeat), #291 (guided demo flaky in the gate), #289 (`replacesCabinetId` in CLI
    approval), #288 (enrollment chain-check test), #56 (re-approval after reactivation), #41 (retire cabinet-to-cabinet ping),
    #39 (re-read first). (~1–2 PRs.)
35. **Flaky tests** — the eight listed in §10 (demo drift wait, agent connectivity timing, same-error-elsewhere DB transition,
    scale lock floor, sign-in contention, console-alerts claim, approved-programs teardown race, welcome-tour wait).

## K. Interface & cleanup (§11) — 5 PRs

36. **Interface redesign** — one dense desktop-only layout system, command bars, consistent tables/filters, across every page.
    (Follows §4; may be 2 PRs by area.)
37. **Screenshot/click-through tests** — `@playwright/test` as a test-only dep, against synthetic fixtures, for every flow.
38. **Stop committing generated files** — the explicit generation step before every CI consumer, replacing the committed-file
    check (a boring standalone PR).
39. **Comment rule + dead-code + large-file split** — the standing no-new-comments rule with a test, per-area comment cleanup
    (safety invariants moved to spec/decision-log first), dead exports removed, biggest files split.
40. **Pruning rules + size budgets** — a tested pruning rule and a size budget for every growing table (events, command results,
    change records, approvals, closed incidents, finished jobs), against the §13 ceiling.

## L. Into the field (§13) — 6 PRs/work items (some are ops, recorded not merged)

41. **Production CA ceremony + offline key ceremonies** (releases, approved list, destination list, library) — the CA loader is
    code; the ceremonies are recorded host work.
42. **Silent agent installer** with the site token (pushed via LogMeIn Resolve) + **bulk enrollment by site import**.
43. **Capacity re-run at 10,000 cabinets** with the new features, load generator on a separate machine, against stated
    thresholds, with the data-headroom budget check.
44. **Restore drill + incident-response rehearsal, recorded**; the **write-safety proof** on hardware (a paused fleet refuses a
    write at delivery).
45. **Real-hardware proof** — on a sync+satellite pair and a canary site: handover (incl. partial-failure resume), kept services,
    ordered restart, time, updates, a package, an action, a SQL read and an approved SQL change. *Needs the owner's hardware.*
46. **Host backup + security-review-brief findings** — install and run the nightly backup; work through the brief and record
    findings.

---

## Dependencies & sequencing

- **Now, no blockers:** A1–A4 (drawer IP, no-IP alert, drivers tab, enforcement foundation) — console/server, locally testable.
- **Then Windows-CI agent work:** A5 (the hold), A6, and the §12 ops as their features land.
- **SQL (F) is a self-contained, security-gated block**; its first PR is documentation + the off switch.
- **§13 field work (L) is last** and partly depends on the owner (a real sync/satellite pair, a canary site) and host access.
- **Carried constraints hold:** nothing that changes a cabinet ships before the permission/approval base; removals/renames of
  agent operations are deferred a release so the fleet's minimum version is never offered a missing operation; the never-bend
  rules in `CLAUDE.md` apply to every PR.

## Not in this count (owner-gated or dropped)

- BIOS/firmware flashing, motherboard re-imaging, an independent pen test — **not started without the owner**.
- Dropped by the owner (D150): background path sampling, file-detail reads, extra driver work (rollback/repair, per-model
  scanner profiles, per-vendor publishers), SMART beyond free space.
- Emergency offline access (`14-emergency-access.md`) — deferred until after the field rollout (decision 9).
- The brief's findings outside the owner's order (F7/F9/F10/F12–F16/F18/F20/F21 open parts) — each waits for the owner to
  schedule it; none dropped.

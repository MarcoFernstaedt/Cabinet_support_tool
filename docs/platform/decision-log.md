# Decision log

Every choice made while building, with why, what else was considered, what it costs, and how it was proven. Kept for the
end-of-project review, where each one is gone over again. Newest first. Figures say whether they were **measured** (with
where) or **worked out** from limits in the code; nothing here is an estimate presented as a measurement.

## Index

| | Date | Decision |
|---|---|---|
| [D205](#d205-a-poll-sent-away-for-load-waits-on-its-own-the-heartbeat-results-and-events-go-on-2026-12-08) | 2026-12-08 | A poll sent away for load waits on its own: the heartbeat, results and events go on. |
| [D204](#d204-package-and-release-downloads-take-a-slot-and-resume-where-they-stopped-a-cabinet-refused-a-slot-waits-it-does-not-fail-2026-12-08) | 2026-12-08 | Package and release downloads take a slot and resume where they stopped; a cabinet refused a slot waits, it does not fail |
| [D203](#d203-the-platform-moves-to-sql-server-2025-express-holds-50-gb-the-server-refuses-an-older-version-and-databases-run-at-compatibility-level-170-2026-12-08) | 2026-12-08 | The platform moves to SQL Server 2025: Express holds 50 GB, the server refuses an older version, and databases run at compatibility level 170 |
| [D202](#d202-a-testing-guide-and-every-console-page-must-be-opened-by-a-browser-test-which-ci-proves-from-the-addresses-the-tests-open-2026-12-08) | 2026-12-08 | A testing guide, and every console page must be opened by a browser test, which CI proves from the addresses the tests open |
| [D201](#d201-the-demo-is-an-ordinary-day-with-no-stories-and-the-guided-demo-is-a-walkthrough-of-the-console-on-it-2026-12-08) | 2026-12-08 | The demo is an ordinary day with no stories, and the guided demo is a walkthrough of the console on it |
| [D200](#d200-the-reference-is-written-from-the-code-operations-contracts-server-settings-and-console-routes-and-ci-fails-when-they-differ-2026-12-07) | 2026-12-07 | The reference is written from the code: operations, contracts, server settings and console routes, and CI fails when they differ |
| [D199](#d199-the-architecture-is-drawn-containers-deployment-trust-boundaries-and-the-main-flows-as-diagrams-kept-in-the-repository-2026-12-07) | 2026-12-07 | The architecture is drawn: containers, deployment, trust boundaries and the main flows, as diagrams kept in the repository |
| [D198](#d198-the-specs-describe-what-is-built-milestone-and-roadmap-specs-retire-and-a-link-check-holds-every-reference-2026-12-07) | 2026-12-07 | The specs describe what is built; milestone and roadmap specs retire, and a link check holds every reference |
| [D197](#d197-the-plan-cache-tests-survive-another-tests-database-work-the-lock-test-waits-for-its-holder-the-claim-race-waits-for-the-claim-and-the-signing-test-reports-what-happened-when-one-admin-signs-two-waiting-versions-at-the-same-moment-2026-12-07) | 2026-12-07 | The plan-cache tests survive another test's database work, the lock test waits for its holder, the claim race waits for the claim, and the signing test reports what happened when one Admin signs two waiting versions at the same moment |
| [D196](#d196-five-tests-that-failed-on-timing-not-on-what-they-check-now-wait-for-the-event-they-depend-on-2026-12-07) | 2026-12-07 | Five tests that failed on timing, not on what they check, now wait for the event they depend on |
| [D195](#d195-alerts-reach-teams-slack-or-any-endpoint-through-signed-webhooks-grouped-by-site-retried-and-a-failing-route-is-itself-an-alert-2026-12-07) | 2026-12-07 | Alerts reach Teams, Slack or any endpoint through signed webhooks, grouped by site, retried, and a failing route is itself an alert |
| [D194](#d194-each-scheduled-job-and-each-nightly-backup-records-how-it-ended-and-system-health-alerts-on-a-late-job-or-a-missing-off-server-copy-2026-12-07) | 2026-12-07 | Each scheduled job and each nightly backup records how it ended, and System health alerts on a late job or a missing off-server copy |
| [D193](#d193-the-storage-health-reads-leave-the-agent-and-the-contracts-older-agents-reports-are-still-accepted-2026-12-07) | 2026-12-07 | The storage-health reads leave the agent and the contracts; older agents' reports are still accepted |
| [D192](#d192-a-transaction-refuses-a-second-statement-while-one-is-running-at-once-with-a-named-error-2026-12-07) | 2026-12-07 | A transaction refuses a second statement while one is running, at once, with a named error |
| [D191](#d191-a-replacement-keeps-the-old-name-by-default-from-the-console-and-the-command-line-2026-12-07) | 2026-12-07 | A replacement keeps the old name by default, from the console and the command line |
| [D190](#d190-input-patterns-end-at-the-end-of-the-text-and-a-paths-no--or--step-check-covers-the-root-2026-12-07) | 2026-12-07 | Input patterns end at the end of the text, and a path's "no . or .. step" check covers the root |
| [D189](#d189-drawer-link-lost-a-major-alert-when-a-cabinets-drawer-address-is-gone-seen-within-about-a-minute-2026-12-07) | 2026-12-07 | Drawer link lost: a major alert when a cabinet's drawer address is gone, seen within about a minute |
| [D188](#d188-a-timed-out-input-match-is-a-refused-value-and-the-patterns-limit-is-1-s-instead-of-50-ms-2026-12-07) | 2026-12-07 | A timed-out input match is a refused value, and the patterns' limit is 1 s instead of 50 ms |
| [D187](#d187-low-disk-space-on-every-drive-the-agent-reports-its-drives-hourly-the-server-judges-them-against-thresholds-2026-12-07) | 2026-12-07 | Low disk space on every drive: the agent reports its drives hourly, the server judges them against thresholds |
| [D186](#d186-the-plan-to-completion-is-re-ordered-after-five-adversarial-passes-96-prs-with-hardening-notifications-and-a-pilot-track-first-2026-12-07) | 2026-12-07 | The plan to completion is re-ordered after five adversarial passes: 96 PRs, with hardening, notifications and a pilot track first |
| [D185](#d185-enforcement-engine-agent-put-back-the-broker-verifies-an-admin-signed-per-cabinet-policy-and-holds-it-even-offline-and-acknowledges-its-revision-2026-12-06) | 2026-12-06 | Enforcement engine, agent put-back: the broker verifies an Admin-signed per-cabinet policy and holds it, even offline, and acknowledges its revision |
| [D184](#d184-enforcement-engine-server-side-foundation-a-cabinets-enforceable-standards-resolved-to-a-desired-state-with-a-per-category-holdobserve-mode-2026-12-05) | 2026-12-05 | Enforcement engine, server-side foundation: a cabinet's enforceable standards resolved to a desired state with a per-category hold/observe mode |
| [D183](#d183-a-driver-for-a-broken-device-installs-from-the-devices-tab-reusing-the-library-install-2026-12-04) | 2026-12-04 | A driver for a broken device installs from the Devices tab, reusing the library install |
| [D182](#d182-a-cabinet-not-being-assigned-an-ip-address-raises-a-tracked-alert-on-dhcp-or-a-static-address-2026-12-04) | 2026-12-04 | A cabinet not being assigned an IP address raises a tracked alert, on DHCP or a static address |
| [D181](#d181-the-drawer-link-addresses-are-a-console-managed-fleet-list-seeded-172230124-not-a-hard-coded-constant-2026-12-04) | 2026-12-04 | The drawer-link addresses are a console-managed fleet list, seeded 172.23.0.1/24, not a hard-coded constant |
| [D180](#d180-services-can-be-kept-disabled-set-for-the-fleet-with-client-site-and-cabinet-exceptions-shown-and-applied-by-hand-never-on-a-sync-cabinet-2026-12-04) | 2026-12-04 | Services can be kept disabled, set for the fleet with client, site and cabinet exceptions; shown and applied by hand, never on a sync cabinet |
| [D179](#d179-a-usb-power-policy-keeps-windows-usb-selective-suspend-off-set-for-the-fleet-with-client-and-site-exceptions-2026-12-04) | 2026-12-04 | A USB power policy keeps Windows' USB selective suspend off, set for the fleet with client and site exceptions |
| [D178](#d178-a-cabinet-can-be-renamed-to-match-its-pcs-windows-host-name-from-the-cabinet-view-2026-12-04) | 2026-12-04 | A cabinet can be renamed to match its PC's Windows host name, from the cabinet view |
| [D177](#d177-a-software-library-package-declares-the-windows-versions-it-is-for-a-cabinet-on-another-windows-is-left-out-of-a-rollout-never-failed-2026-12-03) | 2026-12-03 | A software-library package declares the Windows versions it is for; a cabinet on another Windows is left out of a rollout, never failed |
| [D176](#d176-the-console-loads-one-landing-shell-and-every-other-page-as-its-own-route-chunk-2026-12-03) | 2026-12-03 | The console loads one landing shell, and every other page as its own route chunk |
| [D175](#d175-test-databases-are-restored-from-a-migrated-template-not-migrated-one-by-one-2026-12-03) | 2026-12-03 | Test databases are restored from a migrated template, not migrated one by one |
| [D174](#d174-running-an-action-on-one-cabinet-with-the-two-action-races-closed-2026-12-02) | 2026-12-02 | Running an action on one cabinet, with the two action races closed |
| [D173](#d173-actions-an-admin-builds-a-support-task-from-fixed-operations-and-a-second-admin-signs-it-2026-12-01) | 2026-12-01 | Actions: an Admin builds a support task from fixed operations, and a second Admin signs it |
| [D172](#d172-one-batch-engine-several-canaries-that-must-all-succeed-sync-cabinets-first-one-change-per-sync-group-2026-12-01) | 2026-12-01 | One batch engine: several canaries that must all succeed, sync cabinets first, one change per sync group |
| [D171](#d171-the-rollout-pages-show-a-person-only-the-clients-they-may-run-rollouts-for-2026-11-30) | 2026-11-30 | The rollout pages show a person only the clients they may run rollouts for |
| [D170](#d170-approvals-leave-the-top-bar-and-a-request-is-checked-against-its-targets-clients-when-it-is-asked-2026-11-30) | 2026-11-30 | Approvals leave the top bar, and a request is checked against its target's clients when it is asked |
| [D169](#d169-approval-requests-a-tier-2-decides-with-a-reason-and-a-code-before-a-tier-1s-rollout-starts-2026-11-30) | 2026-11-30 | Approval requests: a Tier 2 decides, with a reason and a code, before a Tier 1's rollout starts |
| [D168](#d168-abilities-an-admin-grants-for-every-client-or-named-ones-with-run-rollouts-as-the-first-one-checked-2026-11-30) | 2026-11-30 | Abilities an Admin grants, for every client or named ones, with Run rollouts as the first one checked |
| [D167](#d167-the-approved-plan-and-capability-reporting-as-its-first-item-2026-11-30) | 2026-11-30 | The approved plan, and capability reporting as its first item |
| [D166](#d166-batch-1-can-name-several-canary-cabinets-2026-11-30-built-2026-12-01-in-d172) |  | Batch 1 can name several canary cabinets (2026-11-30, built 2026-12-01 in D172) |
| [D165](#d165-a-change-watch-across-the-fleet-the-library-beyond-drivers-a-prune-pass-and-one-feature-per-pr-2026-11-26) | 2026-11-26 | A change watch across the fleet, the library beyond drivers, a prune pass, and one feature per PR |
| [D164](#d164-a-software-library-package-rolls-out-on-the-rollout-engine-2026-11-26) | 2026-11-26 | A software-library package rolls out on the rollout engine |
| [D163](#d163-the-cabinet-read-only-flag-defaults-to-0-2026-11-29) | 2026-11-29 | The cabinet read-only flag defaults to 0 |
| [D162](#d162-the-write-pause-applies-at-issue-and-at-lease-2026-11-29) | 2026-11-29 | The write pause applies at issue and at lease |
| [D161](#d161-an-agent-rollout-has-a-target-and-the-batches-its-starter-sets-2026-11-26) | 2026-11-26 | An agent rollout has a target and the batches its starter sets |
| [D160](#d160-rollouts-get-a-target-a-canary-and-batches-for-agent-releases-and-library-packages-as-a-grantable-permission-2026-11-26) | 2026-11-26 | Rollouts get a target, a canary and batches, for agent releases and library packages, as a grantable permission |
| [D159](#d159-the-windows-ci-run-finds-its-adapter-through-the-default-route-2026-11-26) | 2026-11-26 | The Windows CI run finds its adapter through the default route |
| [D158](#d158-the-console-shows-what-the-affected-cabinets-are-2026-11-26) | 2026-11-26 | The console shows what the affected cabinets are |
| [D157](#d157-a-fleet-incident-compares-the-attributes-its-cabinets-have-2026-11-26) | 2026-11-26 | A fleet incident compares the attributes its cabinets have |
| [D156](#d156-the-console-adds-process-items-and-shows-their-differences-in-words-2026-11-26) | 2026-11-26 | The console adds process items and shows their differences in words |
| [D155](#d155-process-expectations-how-they-are-written-judged-and-shown-2026-11-26) | 2026-11-26 | Process expectations: how they are written, judged and shown |
| [D154](#d154-the-fleet-reports-are-measured-at-10000-cabinets-each-against-its-own-data-and-need-no-change-2026-11-26) | 2026-11-26 | The fleet reports are measured at 10,000 cabinets, each against its own data, and need no change |
| [D153](#d153-the-fleet-crash-incident-reads-its-events-through-events_error_key-2026-11-25) | 2026-11-25 | The fleet crash incident reads its events through events_error_key |
| [D152](#d152-smart-and-drive-risk-are-removed-free-space-is-kept-2026-11-25) | 2026-11-25 | SMART and drive risk are removed; free space is kept |
| [D151](#d151-an-applied-migration-file-may-never-change-even-its-comments-2026-11-25) | 2026-11-25 | An applied migration file may never change, even its comments |
| [D150](#d150-the-repository-consolidated-and-pruned-2026-11-25) | 2026-11-25 | The repository consolidated and pruned |
| [D149](#d149-the-approved-programs-editor-flags-a-service-entry-no-cabinet-can-use-2026-11-25) | 2026-11-25 | The approved-programs editor flags a service entry no cabinet can use |
| [D148](#d148-the-server-readme-says-what-a-local-linux-run-of-the-suite-needs-2026-11-25) | 2026-11-25 | The server README says what a local Linux run of the suite needs |
| [D146](#d146-no-live-document-says-github-actions-is-on-hold-2026-11-23) | 2026-11-23 | No live document says GitHub Actions is on hold |
| [D147](#d147-a-network-diagnosis-counts-the-fixes-it-showed-before-it-says-it-is-done-2026-11-23) | 2026-11-23 | A network diagnosis counts the fixes it showed before it says it is done |
| [D145](#d145-the-demo-suite-answers-its-time-commands-itself-and-waits-for-the-simulator-to-stop-2026-11-23) | 2026-11-23 | The demo suite answers its time commands itself and waits for the simulator to stop |
| [D144](#d144-the-remaining-open-choices-taken-as-recommended-2026-11-23) | 2026-11-23 | The remaining open choices, taken as recommended |
| [D143](#d143-no-purchases-our-own-roots-and-offline-keys-2026-11-23) | 2026-11-23 | No purchases: our own roots and offline keys |
| [D142](#d142-process-and-task-expectations-are-baseline-items-shown-as-differences-2026-11-23) | 2026-11-23 | Process and task expectations are baseline items, shown as differences |
| [D141](#d141-one-database-for-the-fleet-2026-11-23) | 2026-11-23 | One database for the fleet |
| [D140](#d140-the-alert-list-reads-its-page-through-an-index-2026-11-20) | 2026-11-20 | The alert list reads its page through an index |
| [D139](#d139-the-services-table-can-wrap-its-start-type-and-its-buttons-2026-11-20) | 2026-11-20 | The services table can wrap its start type and its buttons |
| [D138](#d138-the-same-error-elsewhere-reads-the-matching-events-through-an-index-2026-11-20) | 2026-11-20 | "The same error elsewhere" reads the matching events through an index |
| [D137](#d137-the-heartbeats-backoff-cap-is-tested-on-a-clock-the-test-moves-2026-11-20) | 2026-11-20 | The heartbeat's backoff cap is tested on a clock the test moves |
| [D136](#d136-the-browser-tests-sign-in-waits-for-the-skipped-tour-to-be-recorded-2026-11-20) | 2026-11-20 | The browser tests' sign-in waits for the skipped tour to be recorded |
| [D131](#d131-a-fleet-jobs-withdrawal-compares-issue-times-at-their-own-precision-2026-11-20) | 2026-11-20 | A fleet job's withdrawal compares issue times at their own precision |
| [D130](#d130-the-baseline-alert-diagnosis-test-waits-for-its-own-diagnosis-2026-11-20) | 2026-11-20 | The baseline-alert diagnosis test waits for its own diagnosis |
| [D129](#d129-a-replacement-renames-re-links-and-retires-through-the-owners-2026-11-18) | 2026-11-18 | A replacement renames, re-links and retires through the owners |
| [D128](#d128-an-enrolment-approval-creates-its-cabinet-through-cabinetsts-2026-11-18) | 2026-11-18 | An enrolment approval creates its cabinet through cabinets.ts |
| [D127](#d127-a-cabinets-role-is-changed-through-cabinetsts-2026-11-18) | 2026-11-18 | A cabinet's role is changed through cabinets.ts |
| [D126](#d126-the-presence-batch-records-its-contacts-through-cabinetsts-2026-11-18) | 2026-11-18 | The presence batch records its contacts through cabinets.ts |
| [D125](#d125-an-enrolment-approval-creates-its-client-and-site-through-admints-and-sets-the-sites-zone-through-timets-2026-11-18) | 2026-11-18 | An enrolment approval creates its client and site through admin.ts, and sets the site's zone through time.ts |
| [D124](#d124-the-bulk-import-creates-its-clients-and-sites-through-admints-2026-11-18) | 2026-11-18 | The bulk import creates its clients and sites through admin.ts |
| [D123](#d123-a-file-facts-list-is-written-with-one-fixed-statement-per-level-2026-11-18) | 2026-11-18 | A file-facts list is written with one fixed statement per level |
| [D122](#d122-an-approved-programs-list-is-written-with-one-fixed-statement-per-level-2026-11-18) | 2026-11-18 | An approved-programs list is written with one fixed statement per level |
| [D121](#d121-a-clients-or-sites-scanner-hardware-ids-are-written-in-one-place-device-settingsts-2026-11-18) | 2026-11-18 | A client's or site's scanner hardware IDs are written in one place, device-settings.ts |
| [D120](#d120-a-watched-services-list-is-written-in-one-place-watched-servicests-2026-11-18) | 2026-11-18 | A watched-services list is written in one place, watched-services.ts |
| [D119](#d119-a-cabinets-make-and-model-are-written-in-one-place-config-ingestts-2026-11-18) | 2026-11-18 | A cabinet's make and model are written in one place, config-ingest.ts |
| [D118](#d118-a-setting-column-on-a-client-site-or-cabinet-is-owned-by-its-feature-module-2026-11-18) | 2026-11-18 | A setting column on a client, site or cabinet is owned by its feature module |
| [D117](#d117-settings-rows-are-removed-only-by-settingsts-through-removesetting-2026-11-17) | 2026-11-17 | Settings rows are removed only by settings.ts, through removeSetting |
| [D116](#d116-the-console-sign-ins-account-writes-go-through-usersts-the-users-owner-2026-11-17) | 2026-11-17 | The console sign-in's account writes go through users.ts, the users' owner |
| [D115](#d115-the-command-lines-account-writes-go-through-usersts-the-users-owner-2026-11-17) | 2026-11-17 | The command line's account writes go through users.ts, the users' owner |
| [D114](#d114-a-person-over-their-write-limit-is-paused-by-usersts-the-users-owner-2026-11-17) | 2026-11-17 | A person over their write limit is paused by users.ts, the users' owner |
| [D113](#d113-a-failed-sign-in-is-counted-against-the-account-by-usersts-the-users-owner-2026-11-17) | 2026-11-17 | A failed sign-in is counted against the account by users.ts, the users' owner |
| [D112](#d112-a-batchs-event-links-are-written-by-eventsts-the-events-owner-2026-11-17) | 2026-11-17 | A batch's event links are written by events.ts, the events' owner |
| [D110](#d110-a-failed-migrations-alert-is-raised-by-securityts-and-the-command-line-asks-for-it-2026-11-17) | 2026-11-17 | A failed migration's alert is raised by security.ts, and the command line asks for it |
| [D109](#d109-the-clock-tolerance-is-set-site-by-site-from-10-to-120-seconds-2026-11-17) | 2026-11-17 | The clock tolerance is set site by site, from 10 to 120 seconds |
| [D108](#d108-the-demo-simulator-and-usb-sqlts-are-accepted-writers-not-debt-2026-11-17) | 2026-11-17 | The demo simulator and usb-sql.ts are accepted writers, not debt |
| [D107](#d107-the-firewall-alert-opens-and-closes-through-alertsts-by-named-condition-2026-11-17) | 2026-11-17 | The firewall alert opens and closes through alerts.ts, by named condition |
| [D106](#d106-the-time-zone-and-clock-alerts-open-and-close-through-alertsts-by-named-condition-2026-11-17) | 2026-11-17 | The time zone and clock alerts open and close through alerts.ts, by named condition |
| [D105](#d105-an-alert-folded-into-itself-keeps-its-events-as-before-d104-2026-11-16) | 2026-11-16 | An alert folded into itself keeps its events, as before D104 |
| [D104](#d104-a-rules-regroup-moves-the-alerts-events-through-eventsts-the-events-owner-2026-11-16) | 2026-11-16 | A rule's regroup moves the alert's events through events.ts, the events' owner |
| [D103](#d103-a-fleet-job-withdraws-its-outstanding-commands-through-commandsts-the-commands-owner-2026-11-16) | 2026-11-16 | A fleet job withdraws its outstanding commands through commands.ts, the commands' owner |
| [D102](#d102-bulk-changes-queue-their-commands-through-commandsts-the-commands-owner-2026-11-16) | 2026-11-16 | Bulk changes queue their commands through commands.ts, the commands' owner |
| [D101](#d101-a-cabinet-replacement-closes-the-old-cabinets-alerts-through-alertsts-the-alerts-owner-2026-11-16) | 2026-11-16 | A cabinet replacement closes the old cabinet's alerts through alerts.ts, the alerts' owner |
| [D100](#d100-switching-a-clients-fingerprint-scanner-off-closes-its-alerts-through-alertsts-the-alerts-owner-2026-11-16) | 2026-11-16 | Switching a client's fingerprint scanner off closes its alerts through alerts.ts, the alerts' owner |
| [D99](#d99-the-site-outage-check-closes-its-alerts-through-alertsts-the-alerts-owner-2026-11-16) | 2026-11-16 | The site-outage check closes its alerts through alerts.ts, the alerts' owner |
| [D98](#d98-the-disk-filling-forecast-closes-its-alert-through-alertsts-the-alerts-owner-2026-11-16) | 2026-11-16 | The disk-filling forecast closes its alert through alerts.ts, the alerts' owner |
| [D97](#d97-the-baseline-alert-ordering-test-locks-the-alert-by-its-id-2026-11-15) | 2026-11-15 | The baseline-alert ordering test locks the alert by its id |
| [D96](#d96-the-heartbeat-closes-a-reboot-loop-alert-through-alertsts-the-alerts-owner-2026-11-15) | 2026-11-15 | The heartbeat closes a reboot-loop alert through alerts.ts, the alerts' owner |
| [D95](#d95-a-rule-going-live-closes-the-alerts-it-regroups-through-alertsts-the-alerts-owner-2026-11-15) | 2026-11-15 | A rule going live closes the alerts it regroups through alerts.ts, the alerts' owner |
| [D94](#d94-service-recovery-peer-differences-and-firmware-drift-retitle-and-close-their-alerts-through-alertsts-2026-11-15) | 2026-11-15 | Service recovery, peer differences and firmware drift retitle and close their alerts through alerts.ts |
| [D93](#d93-the-baseline-alert-ordering-test-starts-the-diagnosis-only-once-its-holder-holds-the-alert-2026-11-15) | 2026-11-15 | The baseline-alert ordering test starts the diagnosis only once its holder holds the alert |
| [D92](#d92-the-network-diagnosis-and-the-file-version-check-close-their-alerts-through-alertsts-the-alerts-owner-2026-11-15) | 2026-11-15 | The network diagnosis and the file-version check close their alerts through alerts.ts, the alerts' owner |
| [D91](#d91-a-diagnosis-that-has-finished-stays-as-it-finished-2026-11-15) | 2026-11-15 | A diagnosis that has finished stays as it finished |
| [D90](#d90-every-write-to-diagnoses-goes-through-diagnosediagnosests-the-tables-new-owner-2026-11-15) | 2026-11-15 | Every write to diagnoses goes through diagnose/diagnoses.ts, the table's new owner |
| [D89](#d89-every-place-that-checks-a-certificate-serial-uses-one-rule-the-tables-upper-case-hex-2-to-64-digits-2026-11-15) | 2026-11-15 | Every place that checks a certificate serial uses one rule, the table's: upper-case hex, 2 to 64 digits |
| [D88](#d88-the-operations-checks-resolve-their-alerts-through-securityts-the-alerts-owner-2026-11-15) | 2026-11-15 | The operations checks resolve their alerts through security.ts, the alerts' owner |
| [D87](#d87-enrollment-and-replacement-record-and-revoke-certificates-through-cabinetsts-their-owner-2026-11-15) | 2026-11-15 | Enrollment and replacement record and revoke certificates through cabinets.ts, their owner |
| [D86](#d86-the-console-routes-two-writes-to-sessions-go-through-authsessionsts-its-owner-2026-11-15) | 2026-11-15 | The console routes' two writes to sessions go through auth/sessions.ts, its owner |
| [D85](#d85-a-screen-that-picks-one-of-a-sites-cabinets-offers-every-cabinet-of-the-site-2026-11-15) | 2026-11-15 | A screen that picks one of a site's cabinets offers every cabinet of the site |
| [D84](#d84-an-agents-firewall-event-is-recorded-by-commandsts-the-firewall-historys-owner-2026-11-15) | 2026-11-15 | An agent's firewall event is recorded by commands.ts, the firewall history's owner |
| [D83](#d83-a-cancelled-fleet-jobs-page-follows-it-until-the-batch-already-sent-has-finished-2026-11-14) | 2026-11-14 | A cancelled fleet job's page follows it until the batch already sent has finished |
| [D82](#d82-a-rollout-batch-whose-every-cabinet-stays-offline-moves-on-rather-than-holding-the-rollout-open-2026-11-15) | 2026-11-15 | A rollout batch whose every cabinet stays offline moves on, rather than holding the rollout open |
| [D81](#d81-a-sites-cabinets-are-paged-by-the-server-from-the-route-to-the-site-page-2026-11-14) | 2026-11-14 | A site's cabinets are paged by the server, from the route to the site page |
| [D80](#d80-a-rollout-completes-only-with-every-offer-answered-and-closes-every-target-still-waiting-2026-11-14) | 2026-11-14 | A rollout completes only with every offer answered, and closes every target still waiting |
| [D79](#d79-the-browser-tests-sign-in-helper-returns-only-once-the-sign-in-is-complete-2026-11-10) | 2026-11-10 | The browser tests' sign-in helper returns only once the sign-in is complete |
| [D78](#d78-load-samples-are-stored-only-by-the-heartbeat-in-cabinetsts-2026-11-10) | 2026-11-10 | Load samples are stored only by the heartbeat in cabinets.ts |
| [D77](#d77-old-drive-and-load-samples-removed-by-drivests-and-cabinetsts-2026-11-10) | 2026-11-10 | Old drive and load samples removed by drives.ts and cabinets.ts |
| [D76](#d76-old-notifications-are-removed-by-dbts-their-owner-2026-11-09) | 2026-11-09 | Old notifications are removed by db.ts, their owner |
| [D75](#d75-event-and-alert-retention-run-by-eventsts-and-alertsts-2026-11-09) | 2026-11-09 | Event and alert retention run by events.ts and alerts.ts |
| [D74](#d74-five-more-retention-sweeps-run-by-their-tables-owners-2026-11-09) | 2026-11-09 | Five more retention sweeps run by their tables' owners |
| [D73](#d73-finished-fleet-jobs-and-their-results-are-retained-by-fleet-jobsts-2026-11-09) | 2026-11-09 | Finished fleet jobs and their results are retained by fleet-jobs.ts |
| [D72](#d72-old-command-results-and-firewall-history-are-retained-by-commandsts-2026-11-09) | 2026-11-09 | Old command results and firewall history are retained by commands.ts |
| [D71](#d71-retention-sweeps-move-to-the-tables-owners-starting-with-sessions-and-step-up-tokens-2026-11-09) | 2026-11-09 | Retention sweeps move to the tables' owners, starting with sessions and step-up tokens |
| [D70](#d70-sign_ins-and-user_devices-each-auth-module-stops-writing-the-others-table-2026-11-09) | 2026-11-09 | sign_ins and user_devices: each auth module stops writing the other's table |
| [D69](#d69-every-write-to-issue_types-goes-through-rulests-2026-11-09) | 2026-11-09 | Every write to issue_types goes through rules.ts |
| [D68](#d68-the-certificate-checks-write-to-notifications-goes-through-notify-2026-11-09) | 2026-11-09 | The certificate check's write to notifications goes through notify() |
| [D67](#d67-approvals-write-to-enrollment_baselines-goes-through-its-owner-2026-11-09) | 2026-11-09 | Approval's write to enrollment_baselines goes through its owner |
| [D66](#d66-the-write-to-config_changes-from-the-drift-check-goes-through-its-owner-2026-11-09) | 2026-11-09 | The write to config_changes from the drift check goes through its owner |
| [D65](#d65-the-first-cross-module-write-paid-down-every-write-to-fleet_patterns-goes-through-its-owner-2026-11-09) | 2026-11-09 | The first cross-module write paid down: every write to fleet_patterns goes through its owner |
| [D64](#d64-a-network-diagnosis-settles-its-baseline-alert-before-it-says-it-is-done-2026-11-09) | 2026-11-09 | A network diagnosis settles its baseline alert before it says it is done |
| [D63](#d63-the-readings-search-reads-each-answers-names-not-its-stored-json-2026-11-09) | 2026-11-09 | The readings search reads each answer's names, not its stored JSON |
| [D62](#d62-the-line-a-clients-own-database-would-follow-written-down-and-tested-2026-11-09) | 2026-11-09 | The line a client's own database would follow, written down and tested |
| [D61](#d61-the-kinds-of-blue-screen-are-read-through-their-alerts-not-from-every-event-2026-11-09) | 2026-11-09 | The kinds of blue screen are read through their alerts, not from every event |
| [D60](#d60-the-cabinets-ingest-and-the-console-run-apart-when-asked-to-2026-11-09) | 2026-11-09 | The cabinets' ingest and the console run apart when asked to |
| [D59](#d59-a-read-only-acceptance-check-on-the-cabinet-itself-2026-11-09) | 2026-11-09 | A read-only acceptance check on the cabinet itself |
| [D58](#d58-the-cabinet-at-a-glance-and-a-denser-console-2026-11-09) | 2026-11-09 | The cabinet at a glance, and a denser console |
| [D57](#d57-a-site-installer-as-a-script-a-remote-management-tool-runs-as-system-2026-11-09) | 2026-11-09 | A site installer as a script a remote management tool runs as SYSTEM |
| [D56](#d56-each-table-has-one-owner-written-down-todays-cross-module-writes-are-listed-debt-that-can-only-shrink-2026-11-08) | 2026-11-08 | Each table has one owner, written down; today's cross-module writes are listed debt that can only shrink |
| [D55](#d55-which-windows-the-fleet-runs-from-what-it-already-reports-what-f20-leaves-open-2026-11-08) | 2026-11-08 | Which Windows the fleet runs, from what it already reports; what F20 leaves open |
| [D54](#d54-a-change-that-leaves-a-cabinet-unlike-all-its-peers-is-an-alert-where-no-baseline-declares-the-setting-2026-11-08) | 2026-11-08 | A change that leaves a cabinet unlike all its peers is an alert, where no baseline declares the setting |
| [D53](#d53-the-site-baseline-offer-and-what-healthy-means-where-no-baseline-applies-2026-11-08) | 2026-11-08 | The site-baseline offer, and what "healthy" means where no baseline applies |
| [D52](#d52-a-new-kind-of-blue-screen-on-two-cabinets-is-its-own-fleet-pattern-2026-11-08) | 2026-11-08 | A new kind of blue screen on two cabinets is its own fleet pattern |
| [D51](#d51-the-trends-say-where-they-were-cut-2026-11-08) | 2026-11-08 | The trends say where they were cut |
| [D50](#d50-a-rising-unrecognised-error-opens-a-fleet-pattern-2026-11-08) | 2026-11-08 | A rising unrecognised error opens a fleet pattern |
| [D49](#d49-one-writer-per-background-job-across-instances-a-lease-per-job-2026-11-08) | 2026-11-08 | One writer per background job across instances: a lease per job |
| [D48](#d48-firmware-that-differs-from-its-models-expectation-is-a-named-minor-alert-2026-11-08) | 2026-11-08 | Firmware that differs from its model's expectation is a named, minor alert |
| [D47](#d47-a-close-found-by-the-cabinets-reading-names-the-fix-it-verifies-with-before-and-after-2026-11-08) | 2026-11-08 | A close found by the cabinet's reading names the fix it verifies, with before and after |
| [D46](#d46-a-fleet-jobs-cabinet-that-never-took-the-command-is-offline-not-failed-2026-11-08) | 2026-11-08 | A fleet job's cabinet that never took the command is "offline", not "failed" |
| [D45](#d45-nothing-to-compare-always-says-why-2026-11-08) | 2026-11-08 | "Nothing to compare" always says why |
| [D44](#d44-what-changed-since-it-was-healthy-is-one-route-ranked-by-closeness-to-the-problem-2026-11-08) | 2026-11-08 | "What changed since it was healthy" is one route, ranked by closeness to the problem |
| [D43](#d43-a-service-set-to-restart-the-computer-is-a-named-minor-alert-2026-11-08) | 2026-11-08 | A service set to restart the computer is a named, minor alert |
| [D42](#d42-changed-since-healthy-also-lists-what-changed-and-came-back-2026-11-08) | 2026-11-08 | "Changed since healthy" also lists what changed and came back |
| [D41](#d41-last-known-healthy-is-the-health-evaluations-everywhere-2026-11-08) | 2026-11-08 | Last known healthy is the health evaluation's, everywhere |
| [D40](#d40-the-healthy-mark-in-use-is-never-pruned-kept-by-the-prune-held-by-the-database-2026-11-08) | 2026-11-08 | The healthy mark in use is never pruned: kept by the prune, held by the database |
| [D39](#d39-bulk-import-clients-and-sites-from-a-pasted-list-cabinets-by-enrolling-2026-11-08) | 2026-11-08 | Bulk import: clients and sites from a pasted list; cabinets by enrolling |
| [D38](#d38-where-a-cabinets-settings-come-from-read-never-copied-2026-11-08) | 2026-11-08 | Where a cabinet's settings come from: read, never copied |
| [D37](#d37-applying-a-sites-standards-from-its-own-cabinets-or-copied-from-another-site-2026-11-08) | 2026-11-08 | Applying a site's standards: from its own cabinets, or copied from another site |
| [D36](#d36-approving-a-batch-one-code-each-cabinet-on-its-own-2026-11-08) | 2026-11-08 | Approving a batch: one code, each cabinet on its own |
| [D35](#d35-one-installer-per-site-bounded-by-count-and-days-held-to-its-site-at-approval-2026-11-07) | 2026-11-07 | One installer per site: bounded by count and days, held to its site at approval |
| [D34](#d34-a-role-baselines-required-services-are-that-roles-watched-services-2026-11-07) | 2026-11-07 | A role baseline's required services are that role's watched services |
| [D33](#d33-a-cabinets-role-carries-its-expected-set-as-a-baseline-level-2026-11-07) | 2026-11-07 | A cabinet's role carries its expected set, as a baseline level |
| [D32](#d32-what-f4s-audit-sweep-counts-as-a-transition-2026-11-07) | 2026-11-07 | What F4's audit sweep counts as a transition |
| [D31](#d31-the-operator-command-line-acts-only-on-the-named-persons-authenticator-code-2026-11-07) | 2026-11-07 | The operator command line acts only on the named person's authenticator code |
| [D30](#d30-the-agent-will-send-an-application-crashs-faulting-module-and-exception-code-2026-11-07) | 2026-11-07 | The agent will send an application crash's faulting module and exception code |
| [D29](#d29-application-crashes-and-hangs-are-known-by-their-program-so-different-programs-never-fold-together-2026-11-04) | 2026-11-04 | Application crashes and hangs are known by their program, so different programs never fold together |
| [D28](#d28-anyone-may-restart-a-cabinet-shutdown-stays-admin-the-authenticator-code-stays-2026-11-04) | 2026-11-04 | Anyone may restart a cabinet; shutdown stays Admin; the authenticator code stays |
| [D27](#d27-every-test-that-turns-the-demo-on-waits-the-same-90-s-the-seed-stays-one-cabinet-at-a-time-2026-11-04) | 2026-11-04 | Every test that turns the demo on waits the same 90 s; the seed stays one cabinet at a time |
| [D26](#d26-crash-signatures-the-stop-code-and-the-exception-or-subtype-that-names-the-failure-the-faulting-driver-waits-on-a-sample-dump-2026-11-04) | 2026-11-04 | Crash signatures: the stop code, and the exception or subtype that names the failure; the faulting driver waits on a sample dump |
| [D25](#d25-fleet-alarm-level-major-problems-ring-at-once-minor-ones-only-when-they-spread-each-report-says-what-to-do-2026-11-04) | 2026-11-04 | Fleet alarm level: major problems ring at once, minor ones only when they spread; each report says what to do |
| [D24](#d24-incident-response-mode-recovered-and-still-affected-counts-an-hourly-timeline-and-recovery-staged-site-by-site-2026-11-04) | 2026-11-04 | Incident response mode: recovered and still-affected counts, an hourly timeline, and recovery staged site by site |
| [D23](#d23-fleet-alarm-in-every-open-console-within-seconds-nothing-sent-outside-2026-11-04) | 2026-11-04 | Fleet alarm: in every open console within seconds; nothing sent outside |
| [D22](#d22-fleet-patterns-the-same-problem-at-5-sites-within-24-hours-is-one-fleet-alert-with-a-report-2026-11-04) | 2026-11-04 | Fleet patterns: the same problem at 5 sites within 24 hours is one fleet alert, with a report |
| [D21](#d21-crash-incidents-an-alert-opens-one-repeats-count-on-the-alert-all-resolved-closes-it-2026-11-04) | 2026-11-04 | Crash incidents: an alert opens one, repeats count on the alert, all resolved closes it |
| [D20](#d20-new-crash-dumps-and-short-uptimes-raise-agent-events-a-short-run-is-under-20-minutes-2026-11-04) | 2026-11-04 | New crash dumps and short uptimes raise agent events; a short run is under 20 minutes |
| [D19](#d19-unexpected-restarts-are-classified-blue-screen-power-button-or-power-lost--frozen-2026-11-03) | 2026-11-03 | Unexpected restarts are classified: blue screen, power button, or power lost / frozen |
| [D18](#d18-drive-risk-classes-with-thresholds-an-admin-sets-2026-11-03) | 2026-11-03 | Drive risk classes, with thresholds an Admin sets |
| [D17](#d17-the-setup-test-waits-90-s-for-turn-demo-mode-on-the-seed-stays-one-cabinet-at-a-time-2026-11-03) | 2026-11-03 | The setup test waits 90 s for "Turn demo mode on"; the seed stays one cabinet at a time |
| [D16](#d16-a-diagnosis-that-finds-a-problem-opens-the-incident-2026-11-03) | 2026-11-03 | A diagnosis that finds a problem opens the incident |
| [D15](#d15-the-sql-connectivity-ladder-runs-in-the-network-diagnosis-on-sync-port-1433-2026-11-03) | 2026-11-03 | The SQL connectivity ladder runs in the network diagnosis, on sync port 1433 |
| [D14](#d14-one-off-security-alerts-close-themselves-after-14-days-with-no-recurrence-2026-11-02) | 2026-11-02 | One-off security alerts close themselves after 14 days with no recurrence |
| [D13](#d13-the-sql-connectivity-check-how-it-is-built-2026-11-02) | 2026-11-02 | The SQL connectivity check: how it is built |
| [D12](#d12-console-e2e-tests-launch-the-browser-first-through-one-helper-with-a-30-second-limit-2026-11-02) | 2026-11-02 | Console e2e tests launch the browser first, through one helper with a 30-second limit |
| [D11](#d11-a-diagnosis-waits-up-to-two-minutes-and-never-plans-more-than-ten-network-tests-2026-11-02) | 2026-11-02 | A diagnosis waits up to two minutes and never plans more than ten network tests |
| [D10](#d10-audit-appends-run-in-their-own-transaction-2026-11-02) | 2026-11-02 | Audit appends run in their own transaction |
| [D1](#d1-tcp-test-series-5-seconds-per-connection-stop-at-a-refusal-or-at-two-misses-in-a-row-2026-11-01) | 2026-11-01 | TCP test series: 5 seconds per connection, stop at a refusal or at two misses in a row |
| [D2](#d2-check-the-sql-server-express-installer-before-running-it-on-ci-yes-built-when-actions-resumes-2026-11-01) | 2026-11-01 | Check the SQL Server Express installer before running it on CI: yes, built when Actions resumes |
| [D3](#d3-server-tests-stay-at---test-concurrency2-2026-11-01) | 2026-11-01 | Server tests stay at `--test-concurrency=2` |
| [D4](#d4-windows-ci-gets-sql-server-from-a-pinned-chocolatey-package-2026-11-01-pr-132) |  | Windows CI gets SQL Server from a pinned Chocolatey package (2026-11-01, PR #132) |
| [D5](#d5-ci-approvals-pass---baseline-capture-pr-132) |  | CI approvals pass `--baseline capture` (PR #132) |
| [D6](#d6-server-test-step-limit-40-minutes-pr-132) |  | Server test step limit: 40 minutes (PR #132) |
| [D7](#d7-windows-upgrade-step-limit-75-minutes-pr-132) |  | Windows upgrade step limit: 75 minutes (PR #132) |
| [D8](#d8-database-setup-waits-up-to-300-seconds-per-statement-pr-132) |  | Database setup waits up to 300 seconds per statement (PR #132) |
| [D9](#d9-result-outbox-each-pending-result-gets-a-strictly-later-write-time-pr-132) |  | Result outbox: each pending result gets a strictly later write time (PR #132) |
| [D10](#d10-the-code-is-what-gets-you-into-the-platform-not-a-toll-on-each-write-2026-11-13) | 2026-11-13 | The code is what gets you into the platform, not a toll on each write |

---

## D205. A poll sent away for load waits on its own: the heartbeat, results and events go on (2026-12-08)

**Decision.** Plan PR 17, from #297. The poll's own shed answer, a `200` with `reconnectAfterMs`, used to take the agent's shared
connection down for that long, so the heartbeat stopped with it; on a loaded server that is the request that keeps a cabinet
current (offline detection, the session freshness check). Now only the poll waits. The heartbeat, results and events go on, and
each meets the server's own answer: sent normally, or turned away with a `503` and a `Retry-After` that only that loop waits out
(Protocol 1.1 already worked that way for a `503` or `429`). The parser refuses a value out of range; the wait is also clamped to 1 second to 10 minutes where it is
applied. The floor matters on shutdown: the server spreads its answers over 0 to 60 s in milliseconds, so about one in sixty says 0,
and before this change that answer went through the shared backoff, so it could not make the poll spin. Only a network failure, no
answer at all, still holds every loop.
- The load simulator (`server/test/load/agent-sim.ts`) now behaves as the agent does in both cases: `reconnectAfterMs` holds the
  poll only, and a `502`, `503` or `504` is local to the loop that got it. Before, the simulator put every loop on hold on either,
  so a load run showed a shed fleet going quiet where real agents would have kept heartbeating. It also counted a poll sent away
  as contact, though the server answers it before it notes any; now only a poll that was not sent away counts, which is what a load
  run's offline figures rest on.

The issue's other two questions are answered as they stand: a heartbeat is not sheltered from the shed on the server (the shed is
what protects the database, and the heartbeat is a database write), and enrollment status already retries a `503` after its
`Retry-After` with its own backoff.

**Why.** A cabinet must not read as stale or offline because the server is busy, and the poll is the one request that can be sent
away cheaply for a while: it carries no state the server needs.

**Considered.**
- *Sheltering the heartbeat on the server.* Rejected: it is the most frequent write, and exempting it would make the shed protect
  least where the load is.
- *Sending `reconnectAfterMs` on more routes.* Not needed: every other route already answers `503` with `Retry-After`, which the agent
  honours per loop.

**Costs.** While the server sheds, heartbeats still arrive and each may be turned away on its own; the shed's `Retry-After` paces
them. On shutdown the other loops meet the server's `503` and wait it out each on their own instead of together.

**Proven.**
- A poll answered with `reconnectAfterMs` of 1,500 ms: the next poll comes at least 1.4 s later, and at least two heartbeats are sent
  in that window. On main the same scenario was asserted to send none, and passed; that test is replaced by this one.
- The poll's wait: the smallest long, -1, 0 and 999 ms give 1 second, 1,500 ms gives 1,500 ms, and 600,001 ms and the largest long
  give 10 minutes.
- A server that sends every poll away with 0: one to three polls in 2.5 s. With the floor at 0, the same test counted 29 million.
- In the simulator, against a 1.1 server that sends every poll away with 0: one to three polls in 2.5 s, and the cabinet's contacts
  are exactly its heartbeats. With the contact counted before the check, or the wait taken as sent, the test fails.
- The whole agent core suite passes (932, one skipped; the SQL Server test run with an endpoint); the load simulator's own tests pass, with a `503`
  now leaving the shared state connected and a wait sent with a network failure still capped at 10 minutes.

---

## D204. Package and release downloads take a slot and resume where they stopped; a cabinet refused a slot waits, it does not fail (2026-12-08)

**Decision.** Plan PR 16.
- *Slots.* Each agent API process streams at most `AGENT_DOWNLOAD_SLOTS` package and release downloads at once (16 by default). A
  cabinet asking past it is answered 503 with a `Retry-After` of 60 to 180 seconds, spread so the waiting cabinets do not return
  together. The slot is taken before anything else is checked and given back when the response closes, finished, cut off or refused.
  The release is tied to the response's close before anything is awaited, so a cabinet that goes away during the package lookup or
  the audit write gives its slot back too.
- *Older agents.* Only an agent from 0.5.0 on, the version this change ships in, is ever refused a slot. An older one counts a
  refusal as a failed download: a package install fails, and an upgrade is marked as tried and not tried again until the agent
  restarts. So it is served as before the slots, even when none is free, and its download still counts against them.
- *Resume.* Each download carries an `ETag`: the package's own hash, or the release file's size and time. The agent keeps the part it
  received with that tag, and asks for the rest with `Range: bytes=N-` and `If-Range`. The server honours only that one form, and only
  with the file's current tag; anything else (several ranges, a suffix, an end, junk, a stale tag) gets the whole file, and a start
  past the end gets 416. The agent accepts a 206 only if it starts where its part ends, runs to the end and stays under the cap;
  otherwise it drops the part and starts again. A cut-off is asked for again from where it stopped, up to three attempts.
- *Waiting, not failed.* The refusal records `download_wait_until` on the cabinet's offered target in a running rollout of that kind
  (migration 0060).
  - An upgrade's 30-minute outcome timeout counts from that time instead of the offer. The agent takes no new offer before it and
    reports no failure.
  - A package install refused a slot fails with a new failure code, `busy` (09, "Failure codes"). Its target goes back to pending,
    "Waiting for a download slot.", and gets a new install once the wait is over. A canary refused a slot does not pause the rollout.
  - The Upgrades screen shows such a cabinet as "Waiting for a download slot", with when it is tried again.
  - A rollout does not complete while a target sent back to wait has yet to get its new install: while its wait lasts, and after it
    while the cabinet is online. One that went offline is closed as offline at completion, as before.

**Why.** A rollout to thousands of cabinets would otherwise open a download for each at once. Streams of up to 500 MB then compete
with the heartbeats and polls for the server's bandwidth and file handles. A cabinet on a poor link lost the whole download at
each cut-off, and a cabinet turned away by load was counted as a failed install. That could pause a healthy rollout.

**Considered.**
- *Holding a cabinet's install command open while it waits for a slot.* Rejected: the network service has 29 minutes for an
  install, 20 of which belong to the broker, so a wait of more than a few minutes would fail the command anyway. A new install once
  the wait is over keeps each command short.
- *One slot count for the whole host, shared through the database.* Rejected: a counter in the database costs a write per download
  and per refusal. A count per process, like the other admission limits, costs nothing, and the host's total is the count times
  `AGENT_API_WORKERS`.
- *Keeping the wait in memory.* Rejected: the console reads the rollout from the database, and the agent API may run in several
  processes.
- *Treating an older agent's failed download as a wait when its target was just refused.* Rejected: it works for a package, which
  gets a new install command, but an older agent marks a refused upgrade as tried and takes no offer of it again until it restarts,
  so its target would only time out.
- *Resuming across an agent restart.* Not done: the broker re-creates the downloads folder when it starts, and the network service
  sweeps parts left behind, so a restart starts the download again.

**Costs.**
- A refusal writes one row. It is keyed by the cabinet's index, and a refused cabinet asks again only after its wait.
- A package target can wait through several refusals in a busy rollout; each new install is a new command and audit entry.
- The new failure code is a contract change: an agent before this one never sends it, and the server treats its other failures as
  before.
- Until the fleet runs 0.5.0, the slots hold back only the agents that know them. The rollout that brings 0.5.0 to the fleet is
  itself as unlimited as before this change.

**Proven.**
- On the agent API with one slot: a second cabinet is answered 503, `download_busy`, with a wait between 60 and 180 seconds. The slot
  comes back after a cut-off download, a finished one, a 416, and three not-found answers.
- With the one slot taken, the same cabinet reporting 0.4.0, 0.4.9, 0.4.99-rc.1 or an unreadable version is served; on 0.5.0 it is
  refused. The downloads served past the slot give theirs back.
- 25 requests cut off at a different moment each, from before the server's lookup to after its audit write, leave the slot free.
  With the release attached after the audit write, as before, the same test fails.
- A resumed download is the rest of the same file, audited with where it started. A stale tag gets the whole file, and a start at
  the end gets 416 with the size. Fourteen hostile `Range` and `If-Range` pairs, including a header injection and a 16-digit start,
  each get the whole file.
- On the agent: a download cut off part way is asked for from where it stopped and arrives whole. A file that changed in between is
  fetched whole, never spliced. A busy answer keeps the part, and the next attempt resumes it. A kept part with a broken, weak or
  injected tag is not resumed. A 206 that starts elsewhere, stops short or exceeds the cap is dropped and the file fetched again,
  without a `Range` header; its body is bytes that are not the rest of the file, so a splice would leave a wrong file. With the check
  made unable to fire, all three cases fail; with each of its three conditions removed in turn, the one case for it fails. A 416 or
  a refusal drops the part, and a file over the cap keeps nothing.
- A package install refused a slot fails as `busy` and never reaches the broker. An upgrade refused one reports nothing, takes no
  offer for the 120 seconds it was told, and asks again after them.
- In a package rollout, a canary refused a slot shows waiting with its time, not the agent rollout's. Answered `busy`, it goes back to
  pending without pausing the rollout. Nothing is sent during the wait, and a new install goes out once it is over. An upgrade
  offered 45 minutes ago that waited 20 minutes ago is still open; one that waited 31 minutes ago times out.
- A rollout at 50% whose second batch has one success and one cabinet sent back to wait stays running, sends that cabinet a new
  install once its wait is over, and completes after it succeeds. The same cabinet gone offline by the end of its wait is closed as
  offline and the rollout completes.
- The Upgrades screen's wording for a waiting cabinet, and that an outcome replaces it.
- Contracts, the agent's core and contract tests, the console's tests, and the server suites for the agent API, upgrades and
  packages, with the real agent, pass.

---

## D203. The platform moves to SQL Server 2025: Express holds 50 GB, the server refuses an older version, and databases run at compatibility level 170 (2026-12-08)

**Decision.** Plan PR 15, the owner's decision of 2026-12-07, made on the condition that Microsoft's own page confirms the 50 GB
limit. It does: "Editions and supported features of SQL Server 2025" (learn.microsoft.com, updated 2025-11-19) gives Express a
maximum relational database size of 50 GB, compute of the lesser of 1 socket or 4 cores, and 1,410 MB of buffer pool.
- *The image.* CI and the compose kit run `mssql/server:2025-CU11-ubuntu-22.04` (17.0.5065.9, built 2026-11-05), pinned by its
  digest. Same Ubuntu 22.04 base as the 2022 image it replaces.
- *The version check.* `migrate` reads the server's major version first and refuses anything below 17 with a sentence that says so,
  before it touches the database. The deploy kit's `database-setup.mjs create` makes the same check before it creates the database,
  so a new install on an old server stops with nothing created.
- *The compatibility level.* `migrate` raises a database below 170 to 170. A database restored from an older server keeps the level it
  had (160 for one created on 2022) until raised; without this, the query optimizer of 2022 would keep running on the new engine and the plans measured in CI would not be
  the ones in production.
- *The size guard.* `editionLimitBytes` reads the major version with the edition: Express is 50 GB from version 17 and 10 GB before
  it; a version it cannot read keeps the smaller limit. The System health alert at 70% and 85% therefore fires at about 35 and 42.5 GB (the percentage is rounded to one decimal
  before it is compared).
- *The Windows CI job.* Its server steps run on a SQL Server 2025 Express it installs from Microsoft's own download (the Express link
  on Microsoft's SQL Server downloads page), in place of the Chocolatey package of 2022 Express. Each file it runs (the bootstrapper,
  the media package and its setup) is run only if Windows accepts its Authenticode signature and the signer is Microsoft
  Corporation exactly (the subject's one organization, not a substring), and its SHA-256 is printed; paths are quoted, Setup's
  3010 (restart wanted) counts as installed, and the script then refuses an instance older than 17. That is the signature half of
  D2; pinning the hashes is what remains (09, "Checking the CI SQL Server Express installer").
- *The upgrade.* operations.md "Upgrading SQL Server to 2025" gives the steps and the way back (the 2022 revision and the backup taken
  before, on a fresh volume, the upgraded one kept aside, and the restored database's user pointed at the new login), and the
  update step in deploy/README.md warns before it. The restore steps there keep the restore's exit status through the clean-up, so
  a failed restore leaves the server stopped.
- Docs that named SQL Server 2022 or the 10 GB limit as current now say 2025 and 50 GB; measurements taken on 2022 keep saying so.

**Why.** At 10,000 cabinets the first year was estimated at about 9.2 GB against Express's old 10 GB, which made a paid edition or
aggressive retention the next step. 50 GB removes that pressure for years at no licence cost.

**Considered.**
- *Keep accepting SQL Server 2022.* Rejected: the size guard, the compatibility level and CI would each have two cases, and
  nothing runs 2022 in production yet.
- *The `2025-latest` tag.* Rejected: it moves, and today it is the Ubuntu 24.04 image, a base change the CU pin does not make.
- *Setting the compatibility level in the deploy kit's database setup.* Not done: a database restored or brought over another way
  would skip it; `migrate` runs on every install and upgrade.

**Costs.** An install on SQL Server 2022 must upgrade SQL Server before it can update the platform. In the compose kit that is the
new image starting on the old volume, which upgrades the databases in place; a 2022 server cannot open them afterwards, so the backup
before it is the way back. The retention budget (PR 82) is sized against 50 GB.

**Proven.**
- The limits quoted above, read from Microsoft's page on 2026-12-08.
- On SQL Server 2025 CU11: the database tests (db, operations, migration immutability and the sync-cabinets migration, 37) pass; a
  test database comes out of the migrations at level 170, and one set back to 160 is raised to 170 by `migrate` with nothing else
  applied.
- `serverVersionProblem` accepts 17 and 18 and refuses 16, 15, 0, a negative, a fraction, an unreadable (null) and a NaN version,
  naming the version it read.
- The size guard: Express at 17 and 18 is 50 GB, at 16 or an unreadable version 10 GB; Enterprise Developer and Standard have none.
- On SQL Server 2022, `migrate` refuses with the upgrade's name and creates no table; `database-setup.mjs create` refuses with
  "Nothing was created" and no database appears, and on 2025 it creates the database.
- `migrate` against a connection that reports version 16 rejects after one statement, the version query. With the check taken out
  of the built `migrate`, that test fails.
- The way back, on SQL Server 2022: a platform database and its login made by the previous revision, backed up; the database and
  login dropped and made again, as on an empty volume; the backup restored. The app login then cannot open the database ("Login
  failed"); after `ALTER USER [cabinet_app_login] WITH LOGIN = [cabinet_app_login]` it signs in. The compose walk-through itself
  was not run.
- The organization check reads "O=Microsoft Corporation Services" as that, which fails the exact comparison, and "O=Microsoft
  Corporation" as itself. The hosted Windows job installed 2025 Express from the download and `migrate` accepted the instance.
- The supply-chain test requires a versioned CU tag before the digest: `2025-latest@sha256:...` and `2022-latest@sha256:...` fail it,
  the pinned `2025-CU11-ubuntu-22.04@sha256:...` passes.
- The whole server suite on SQL Server 2025 CU11: 1,333 tests, none failing, the ten that need the agent run against the real agent
  build.

---

## D202. A testing guide, and every console page must be opened by a browser test, which CI proves from the addresses the tests open (2026-12-08)

**Decision.** Plan PR 14. A new `docs/platform/testing.md` says, for each suite, what it proves and how to run it, the settings the
tests read, what each CI job runs, where the scale runs live, and which browser tests to read for each part of the console.

"Every console workflow has an end-to-end test" is held at the level of the console's pages: every page its router serves and every
cabinet tab. `launchChromium` records each address a test's browser opens when `CONSOLE_PAGES_FILE` is set, with the test file
that opened it. CI sets it for the server suite, and the step after it, `node dist/test/console-coverage.js`, reads the pages from
`console/src/App.tsx` and `console/src/lib/sections.ts`, prints each with the tests that opened it, and fails, naming them, if a
page was opened by none. The first run found two: System health and the list of approval requests. A new browser test opens
System health from Admin, and the approvals test now opens the list from the account page and the request from the list.

**Why.** The plan asked for a coverage map that fails CI when a workflow has none. A page is something the console can name from
its own code, so a new page is counted the moment it is added; a list of workflows written by hand would only be as complete as
whoever kept it.

**Considered.**
- *Searching the test files for each page's address.* Rejected: tests reach most pages by clicking, so the text is not there;
  the first try found 10 pages "missing" that the tests do open.
- *A hand-kept map in the guide, checked against the tests.* Not done: the guide names which tests to read for each part, and the
  check reads what the tests actually do.
- *Workflows finer than pages (each form, each button).* Not done: the console has no list of them in code to check against.
  Opening a page is the floor; what each test does on it is in its title.

**Costs.** A new page needs a browser test that opens it before CI passes. The check runs only where the whole server suite runs
with a built console and a real agent (CI), since a page reached only by `console-e2e` needs `TEST_AGENT_DLL`.

**Proven.**
- With every end-to-end test file run and recorded (three browser test files skip without `TEST_AGENT_DLL`:
  `console-e2e.test.ts`, `console-setup-e2e.test.ts` and `console-writes-e2e.test.ts`), the check named the two pages above.
  With the two tests added it reports all 64 pages (41 router pages, the fleet home and 22 cabinet tabs)
  opened, each with its tests.
- The check's own tests: the router's order is kept (`/admin/baselines/versions/:id` before `/admin/baselines/:id`); an address
  that is not a console page (an API path, `about:blank`, `javascript:`, a malformed id, an unknown tab, an undecodable segment)
  counts for nothing; recorded lines that are not the recorder's JSON, or name a test with a path or 200 characters, are counted and
  skipped; the side menu's groups are not read as tabs; and a router that no longer has the tab pattern stops the check.
- A test holds CI to setting `CONSOLE_PAGES_FILE` on the server suite's step and running the check as the next step.
- The new and changed browser tests pass; the link check passes with the guide's links.
## D201. The demo is an ordinary day with no stories, and the guided demo is a walkthrough of the console on it (2026-12-08)

**Decision.** Plan PR 13, with the owner's change of 2026-12-08: demo data is no longer a story to show features; it is a normal
demo, and the guided demo becomes a walkthrough that teaches the console. Turned on, the demo's 121 cabinets show an ordinary Monday
morning: 15 have something open, 6 of them major, and nothing is fleet-wide (the plan's budget is 15% and 5%). The conditions are the
plan's list: a lost drawer link, an offline cabinet, the kept scanner service that will not start, a firewall policy a clinic group
policy keeps undoing, two low drives (a warning and a major), a blue screen, the scanner dropping since a driver update, a failing
Windows update, a wrong time zone and a clock 7 minutes off, one site's DNS drift on three cabinets, and errors waiting to be mapped.
- *No stories.* The Midtown story, the overnight crash, the problem showcase and the scenario library are gone from the product, with
  the "story ready" check and the reset it forced before the guided demo. The demo-mode contract and the console are as they were
  before: on, off and reset, which rebuilds the ordinary day.
- *The walkthrough.* About twenty steps, one area of the console at a time: Fleet, Alerts, a site and its diagnosis (Dallas Uptown's
  DNS drift), one cabinet's diagnosis, the drawer check, the scanner, services, standards and enforcement, time, a low drive,
  unrecognized errors, event logs, known fixes, Incidents, Fleet operations, then enrolling a real cabinet and reading its network.
  `GET /api/demo/walkthrough` (it replaces `/api/demo/scenarios`) resolves each stop to the ordinary-day cabinet that has something to
  show there. Nothing has to be done to go on, so nothing tried on the way can spoil a later step, and there is nothing to reset.
- *Tests.* A test that checks a condition the ordinary day does not have names the cabinets that show it (`enableDemo`'s
  conditions, kept in `test/demo-conditions.ts`). The console and the API never pass them. The browser test of the old guided demo now
  opens the same pages directly and still checks every fix and screen it did; a new one walks the walkthrough from a fresh install.
- *The clock.* Event dates were already relative; now the Windows update is named for the current month, the operation examples' dates
  are moved by whole days from the day they were written (timestamps, install dates and update months), and software install dates are
  counted back from today.
- *The agent version.* Every simulated cabinet reports the version the agent projects build (0.4.0, held equal to the project file by
  a test) instead of a made-up 1.4.2; three Hartford cabinets report the release before it, as if a rollout had not reached them yet.
- *Two new conditions* go through the real paths: the drawer link is lost by a second configuration report without the drawer address
  (so the drawer check raises it), and the failed firewall policy is the broker's own enforcement event. The low drives are raised by
  the demo, since the disk check leaves simulated cabinets out on purpose.
- Turning demo mode off now also deletes the simulated cabinets' enforcement records, which blocked it once one existed, and the
  per-cabinet settings the console left on them. It removes only what the demo made: a network check of only simulated cabinets goes,
  one that also covered real cabinets keeps them and their results, and a rule for a demo error source is switched off only if it was
  made while the demo was on (the sources are real Windows and app names, so a rule made before is someone's own).
- The walkthrough reads its stops again at every step, so a cabinet enrolled partway through is its last stop without a restart.

**Why.** The demo is what people judge the platform by. At rest it showed 78 open major alerts and blue screens on 62 of 121
cabinets, with dates and versions fixed in October: a disaster, not a support desk's Monday. The owner then asked for no stories at
all: a story teaches one path through a staged fault, while a support person needs to learn the console they will use every day.

**Considered.**
- *Stories staged on top of the ordinary day* (the first version of this PR). Replaced by the owner's decision above.
- *Deleting the crash and the network-fault scenarios from the simulator.* Rejected: tests of incidents and the network diagnosis use
  them, and kept out of the product they cost nothing.
- *Two offline alerts, as the plan's list has.* Not done: the platform raises an offline alert after 5 days by default, so Harbor's
  cabinet quiet since last night shows as offline with no alert, as it would for a real cabinet. Denver's Step-down, moved six days
  ago, has the major alert.
- *Shifting every example date to "now".* Rejected: whole days keep each example's time of day and the gaps between its dates.

**Costs.** The walkthrough no longer performs the fixes itself (the firewall repair, mapping an error, approving a fix): the browser
test performs them, and a presenter tries them on the pages the walkthrough opens. The resting fleet has a budget a later condition can
break; the test below fails when it does.

**Proven.**
- At rest, 15 of 121 cabinets have an open alert and 6 a major one, a fleet-pattern sweep opens nothing, and each listed condition is
  there on the cabinet the fleet names, with the titles a support person would read.
- Every simulated cabinet reports the built version except the three behind; every update in the events is this month's; the oldest
  event is under 8 days old.
- The example dates move by whole days and months; malformed dates (month 13, day 99, a date with a prefix) are left as they are, and
  every operation's output examples pass through without error.
- The walkthrough's stops resolve to the cabinets that show each part (the drawer on Portland East's Cabinet 08, the scanner on
  Procedure Room, the low drive on Charting, the errors on ICU Sync, the DNS drift at Dallas Uptown), and there are none with the demo
  off.
- A test's conditions go onto the 80 Harbor cabinets it names; turning the demo off leaves no per-cabinet setting behind.
- Turning the demo off deletes a network check of two simulated cabinets, keeps one of a real and two simulated cabinets with only the
  real cabinet and its result, disables a rule for `WUDFHost` made while the demo was on and leaves one made before it live. The old
  cleanup fails this test.
- From a fresh install, the walkthrough turns the demo on with an authenticator code, opens every step's page and outlines its control
  with Next never waiting, finds the lost drawer address when Check drawer is tried, goes on from enrolling a cabinet to its network
  page without a restart, and started again needs no confirmation and ends there too.
- The support workflows the guided demo used to drive still pass with the pages opened directly: the one-click firewall fix and the
  clean recheck, a saved and an approved fix, the scanner drops and USB ports, a start type change, an error mapped to an issue,
  enrollment, and a site with no baseline.
- Contracts pass unchanged; the console builds and its 165 tests pass.

---

## D200. The reference is written from the code: operations, contracts, server settings and console routes, and CI fails when they differ (2026-12-07)

**Decision.** Plan PR 12. `server/src/reference.ts` writes four pages into `docs/reference`, and `npm run reference` in `server`
rewrites them:
- *Operations*, from the catalog the agent compiles in and each operation's schema: kind, minimum role, confirmation, expiry, rate
  class, safety net and what it does.
- *Contracts*, every schema in `contracts/schemas` by folder, with its description. A new folder stops the script until it is named.
- *Server configuration*, from a new table, `server/src/environment.ts`: every environment variable, who reads it, its default,
  what it takes, whether it is required, secret or for tests only. `config.ts` now takes its whole-number defaults and limits from
  that table, so the page cannot state a range the server does not enforce.
- *Console permissions*, from the route files: each of the 309 routes with the first check it makes, a role directly or through a
  helper in the same file (which may also require an ability), or a live session. A route registered in a loop over a literal
  list, inline or declared by name in the same file, is listed once per entry, so `propose` and `approve` get their own rows. The five routes open without signing in are
  listed in the script with what protects each. Any other route that checks nothing stops the script, naming it.

A CI step runs the script with `--check` before the server's suite, and a server test compares the pages too.

**Why.** The reference a reader needs most (what an operation is, what a variable does, who may call a route) was spread across
specs that drifted from the code. Written from the code and checked on every change, it cannot drift.

**Considered.**
- *Reading the console's permissions from a running server.* Rejected: the role is checked inside each handler, so a running server
  says which routes exist, not who may call them, without calling each one.
- *Declaring each route's role in its registration.* Not done: it changes 309 routes for a page. The scanner reads the code as it
  is, and a route it cannot read fails CI, which is the check that matters.
- *A documentation generator from npm.* Rejected: no new dependency; the pages are tables.

**Costs.** A new environment variable needs a row in the table, or a test fails. A new route needs a role check the scanner
recognises (`o.guards.role`, `o.guards.session`, or a helper in the same file that calls one), or an entry in the open list.

**Proven.**
- The four pages match the code; `--check` passes, and with one schema's description changed it reports the operations and contracts
  pages. With a file reading an unlisted variable, the names-read check reports it with its file.
- Every whole-number range in the table is refused one below and one above, and at both ends accepted, by `loadConfig`; unset, each
  takes the table's default.
- The scanner, on hostile sources: a route with no check, or calling an unknown function, has none; a guard in the next route does
  not count for the one before; a helper's ability is kept; a route added with no check stops the script, naming it and its file.
- The server builds, and the link check passes with the new pages.

---

## D199. The architecture is drawn: containers, deployment, trust boundaries and the main flows, as diagrams kept in the repository (2026-12-07)

**Decision.** Plan PR 11. A new `docs/platform/architecture.md` draws, in Mermaid, the system's context, its containers, the
server's and the agent's components, a deployment, and the trust boundaries, then follows seven flows step by step: enrollment
(and a replacement cabinet), the heartbeat and long poll, a privileged write through the broker, a package checked on the
cabinet, a staged rollout, an approval request, and the enforcement policy's signing and offline hold. Each diagram has a short
text saying what it shows. The flow diagrams name the spec section or code file their steps come from.
The top-level README, `docs/platform/README.md` and 01 link
to it.

**Why.** The specs state each rule in text, one component at a time. Following a request across the console, server, agent and
broker meant reading four files; a reviewer at the end-of-project review needs the whole path on one page.

**Considered.**
- *Diagrams as images (draw.io, PNG).* Rejected: an image cannot be reviewed in a diff, and drifts from the text unseen.
- *Putting the diagrams in 01.* Not done: 01 is the rule; the drawings explain it, and a spec reader does not need thirteen diagrams
  first. 01 links to them.
- *Generating the diagrams from code.* Not done: the flows cross processes and machines that no single source describes; the
  reference generated from code is PR 12's.

**Costs.** A change to a drawn flow updates its diagram in the same PR; nothing checks that automatically beyond the links.

**Proven.**
- All 14 Mermaid diagrams in the repository (13 new, and the README's) parse with Mermaid 11.4.1 in Chromium.
- The link check passes, including every link and heading the new page names.
- Each flow was checked against the code it draws: package staging (the network process downloads to its own folder, the broker
  copies it to staging, then checks hash, signature and publisher), a replacement's settings put back, and approval escalation
  (a Tier 2 decides first, an Admin can decide from 5 minutes, and the request expires after 30 minutes).

---

## D198. The specs describe what is built; milestone and roadmap specs retire, and a link check holds every reference (2026-12-07)

**Decision.** Plan PR 10.
- *Retired* (git history keeps them): 08 (build plan), 12 (milestones 8 to 12), 13 (roadmap), 17 (phases 7 and beyond) and 18 (built
  designs). What they described as built moved into the component specs, checked against the code: the client firewall policy, watched
  services, time zone and clock, crashes and incidents, fleet operations, evidence, cabinet alerts and the troubleshooting workflow
  into 05; `services.list`, `processes.list`, `service.control`, `system.restart` and the service watcher into 04; the visual design
  and authenticator setup into 06; the confirmation levels into 02 control 8. 18's designs, the repository layout and the standing test
  list are sections of 01. What those files still listed as to build is the plan's, not the specs'.
- *Questions.* 09 keeps the 50 sections with anything still open; the 45 the owner has answered move, as written, to the new
  `10-decided-questions.md`, since code and specs cite them by heading.
- *Corrected while moving*: control 10 and 01's scope said the firewall policy was the only bulk write; fleet jobs, rollouts and action
  runs are built, so both now name the fixed set. The visual design takes its colours from `console/src/styles.css`, which has a light
  theme and different muted, critical and information colours from 12's list. Fleet jobs' step-up is bound to the preview digest too.
- *PostgreSQL-era text* leaves the performance and SQL Server documents and the code comments that compared with it; the first load
  test's changes stay, without its PostgreSQL figures.
- *New*: a top-level README with a Mermaid architecture diagram and a map of where each kind of document lives; an index at the top
  of this log; and `scripts/check-links.mjs`, a CI step before the contracts. It checks relative Markdown links and their headings,
  every `docs/…md` path named in code, scripts and configuration, the name quoted after such a path (a heading or a term in that
  file), and that every entry of this log is in the index. Applied migrations are skipped, since their text never changes.

**Why.** Three files answered "what does the platform do", each partly stale, and a reader could not tell a plan from a fact. The
references (over 200 from code and docs) are how a reader gets from code to its reason, so a retired file must not leave them dangling,
and nothing checked them.

**Considered.**
- *Cutting 09's answered questions outright.* Rejected: 27 references in code, schemas and specs cite them as the rule they follow.
- *Splitting the sections that mix answered and open items.* Not done: a section stays in 09 if anything in it is open, so nothing open
  is lost; splitting them is for when each is next worked on.
- *Rewriting old decision-log entries to the new paths.* Rejected: an entry records what was true when it was written. The index is
  the only change to the existing log.
- *An index by area.* Not done: placing 189 entries in areas is a judgement per entry; a dated list with links is exact and the link
  check keeps it complete.
- *A Markdown link checker from npm.* Rejected: the plan rules out new dependencies, and none checks the paths code comments name.

**Costs.** Each new entry here needs an index row, or CI fails. A section quoted from code must keep its name, or the quote changes in
the same PR. The check reads every file in the repository once, under a second here.

**Proven.**
- The link check passes on `main` and on this branch, and three links broken on purpose were each reported. On this branch before
  the types were regenerated it reported the nine retired paths still in `contracts.d.ts`, and its quoted-name check found one quote
  that no longer matched (`"Enforcement engine (section 5.4)"` in `Sign-EnforcementPolicy.ps1`), now fixed.
- Every changed JSON Schema parses, the generated types are regenerated and up to date, and the contracts tests pass (1,393).
- The server, console (165 tests) and agent build with no warnings: only comments and schema descriptions changed in code.

---

## D197. The plan-cache tests survive another test's database work, the lock test waits for its holder, the claim race waits for the claim, and the signing test reports what happened when one Admin signs two waiting versions at the same moment (2026-12-07)

**Decision.** Plan PR 9. Each fix makes a test wait for what it depends on, or survive what another test file does at the same time:
- *The database transition.* `alert-list-plan`, `same-error-elsewhere` and `crash-incident-index` read SQL Server's plan cache, which
  belongs to the instance, not to their database. Another file restoring, changing or dropping a database at the same time can empty
  it, or leave the database "in transition" (error 952) while a statement runs. The transition retry in `server/test/plan-cache.ts`
  covers only the cache clear in `alert-list-plan`, which is tried again after half a second (at most ten attempts). The helper
  runs the statements under test again in all three files when their plans are gone before they could be read (at most five times).
- *The scale lock floor.* The `lock()` test slept 200 ms and assumed the other transaction then held the lock. On a slow runner it
  did not yet, so the second attempt could take the lock at once. The test now waits until the holder has the lock.
- *The alerts claim race* (`console-alerts-e2e`). Three consoles click Claim at once; the test gave each click 3 s and each page 5 s to
  open the cabinet, and counted the pages that did. Under load the winner's page could take longer, and none counted as opened. The
  test now reads who claimed the alert from the database (up to 30 s), waits up to 30 s for that console to open the cabinet, and
  then checks that the other two did not.
- *One Admin signing two waiting versions at the same moment* (`actions`). One failure (2026-12-07), not reproduced in 40 rounds here;
  the newest version was left waiting. The failure message now says what each signing returned, so the next one can be read.

**Why.** The plan's goal for this PR is ten green runs in a row. The transition error failed `alert-list-plan` in CI on 2026-12-07
("Database ... is in transition. Try the statement later."). The welcome tour, also listed for this PR, was fixed in PR 8 (D196).

**Considered.**
- *Running the plan-cache tests alone, or one file at a time.* Rejected: it doubles the suite's time to protect three tests.
- *Capturing the actual plan instead of reading the cache* (`SET STATISTICS XML`). Rejected for now: it needs the second result set,
  which the database wrapper does not return.
- *A deadlock between the two signers.* Considered and ruled out: each signer locks its own row and then the series, and superseding
  seeks the signed-only index, so neither waits on the other's row.

**Costs.** None when the cache is left alone; one more run of the statement when it is not.

**Proven.**
- *The plan cache*, measured here: with the cache emptied once (`DBCC FREEPROCCACHE`) between the statement and the read, the old
  `same-error-elsewhere` failed ("a cached plan for ...") and the new one passed.
- *The lock and the claim race*, worked out from the order of events; neither failed here.
- The changed files pass: `same-error-elsewhere`, `crash-incident-index`, `alert-list-plan`, `scale`, `actions`.

---

## D196. Five tests that failed on timing, not on what they check, now wait for the event they depend on (2026-12-07)

**Decision.** Plan PR 8. Each fix makes a test wait for what it depends on instead of a count or a fixed time:
- *The welcome tour* (`console-welcome-tour-e2e`) reset `tour_completed` before the second tour's save had landed: the save made by
  step 2's Finish arrived after the reset and undid it, so step 3's welcome card never opened. The wait before the reset checked
  `tour_completed`, which was already true from step 1, so it never waited. The tour's Finish now waits for the
  `/api/auth/tour-complete` response, and the polling loop is gone.
- *A repeated command* (`ConnectionLoopTests`, the repeat answered from the store) was offered again on the fourth poll. When the first
  result's post took longer than three polls, the repeat arrived while the result was still being sent; the agent rightly only
  acknowledged it, and the test waited for a second post that never came. The fake server now offers it again once the first result
  has been delivered, until the repeat is answered.
- *Network look gap* (`ConfigMonitorTests`) sent ten changes 20 ms apart and expected them all inside the 800 ms gap. On a stalled
  runner the ten waits stretched past the gap, a change landed after the second look, and a third look followed. The changes are now
  sent for 300 ms of wall time, well inside the gap, however long each wait takes.
- *Long poll wake-up* (`agent-api`) asserted that the poll answered within 1.4 s of the command being issued, against a 1.5 s poll, so
  a slow `issueCommand` made a notification look like a timeout. The test now runs its own API with a 60 s poll, so only a wake-up
  can answer inside 20 s.
- *The demo test's waits* (`demo.test.ts`) had a 10 s limit for the simulator to answer and the drift to clear (20 s for some). The
  limit is 60 s; each wait still returns as soon as its condition holds.

**Why.** Every later PR pays for a flake in reruns and review time. The failures fixed here are the ones in the failed CI runs of the
last four days (the 60 most recent failed runs, from 2026-12-04): the welcome tour three times, the repeat once, the network gap once
(on #395), the long poll once, and the demo test's drift wait once ("timed out waiting for the drift to clear" after 10.75 s, 2026-12-04).

**Considered.**
- *Longer limits for the agent tests.* Rejected: a longer wait does not help when the condition can never come (the repeat), and the
  gap test's failure was a third look, not a slow one.
- *Retrying failed tests in CI.* Rejected: it hides real failures and doubles the cost of a red run.
- *#291, the guided demo's start.* It failed in every run of 2026-12-04 and 05, and in none since. Turning the demo on took 19.9 s and
  15.7 s here with the suite running beside it (load 4 to 5), against the 90 s limit (`DEMO_ON_LIMIT_MS`). The welcome tour's failure
  was the one #291 still described; whether #291 can close is the owner's call.
- *Sign-in contention* (`ConsoleHarness.account`, recorded in November). It appears in none of those 60 runs, so there is nothing
  here to fix from evidence; PR 9's ten green runs in a row is the test of it.

**Costs.** None at run time: each change waits on an event that comes. The demo test can now take up to 60 s to fail where it took 10.

**Proven.**
- *The repeat*, measured here: with the first result's post held for 4 s, the old test timed out waiting for the repeat (15 s) and the
  new one passed in 4 s; held for 400 ms and 1.5 s, both passed, since empty polls come a second apart.
- *The network gap*, worked out, not reproduced: ten 100 ms waits and a 1 s final wait still passed the old test here, because the
  look's settle runs after the last change. The new test sends no change after 300 ms, so a third look needs a single 20 ms wait to
  stretch past 500 ms.
- *The welcome tour*, worked out from the order of requests: the removed loop could not wait, since the value was already true.
- The changed tests pass: agent Core tests (the two classes, six runs in a row alongside the full server suite), `agent-api`,
  `demo` and `console-welcome-tour-e2e` (42 tests, 42 pass).

## D195. Alerts reach Teams, Slack or any endpoint through signed webhooks, grouped by site, retried, and a failing route is itself an alert (2026-12-07)

**Decision.** Plan PR 7. An Admin adds notification routes on Admin -> Settings (`console/src/pages/admin/NotificationRoutes.tsx`): a
name, a kind (Teams, Slack or any endpoint), an https address, an optional client, and any of three things to receive: major alerts
opened and closed, a daily digest of minor alerts, and System health alerts (only on a route for every client). A notify job
(`server/src/services/notify.ts`), every 30 seconds under the `jobs.notify` lease, reads the alerts opened and closed up to 30 seconds
earlier, queues one message per site per route for each scan, a digest after 07:00 UTC, and the System health alerts opened and closed,
then sends what is due. Every body is signed: `X-Mashura-Timestamp` and `X-Mashura-Signature: v1=<hex HMAC-SHA256 of "timestamp.body">`,
with a per-route key shown once. A failed send is retried after 1, 2, 4 ... minutes (at most an hour apart), eight attempts in all.
Three failures in a row, or a message given up, raise `ops_notify` for the route; the next success closes it. Adding and removing a
route need a step-up code bound to the request, address included (`notify.route_create`, `notify.route_remove`). The notify job joins
`job_runs`, so a stopped notifier is a late job (D194). `docs/platform/notifications.md` is the reference.

**Why.** An alert was seen only by someone with the console open. After PR 6 the server's own failures became alerts; this makes them,
and the fleet's, reach a channel.

**Considered.**
- *Email.* Rejected: decision 6 of 2026-11-30 stands (no email); every chat tool takes a webhook.
- *One message per alert.* Rejected: a site going dark is a dozen alerts at once. One message per site per scan, cut at 20 lines with
  the rest counted, keeps a burst readable and under Teams' and Slack's size limits.
- *Sending from inside `raiseSecurityAlert`.* Rejected: it would put a network call inside the caller's transaction and lose the message
  when the transaction rolls back. The scan reads committed alerts only, 30 seconds behind, so a transaction still open is read next time.
- *Following redirects.* Rejected: a redirect could take a delivery to an address the checks never saw.
- *Allowing private addresses.* Rejected by default (09-open-decisions, alert notifications): the server would otherwise post to its own
  network or the cloud metadata address on an Admin's say. Each resolved address is checked when a route is added and before every
  delivery, so a host that later resolves inside is refused (`refused_address`) rather than reached.
- *The alert's detail in the message.* Rejected: detail can hold text a cabinet sent. Messages carry the title, which the server writes.

**Costs.** Four reads every 30 seconds over a 30-second window: cabinet alerts opened and closed, on two new indexes of `alerts`
(`created_at`, and `resolved_at` where set), and System health alerts opened and closed, from `security_alerts`, which stays small. The
digest and the grouping are by UTC day and by scan, so a burst split across two scans is two messages. An address is stored sealed with
`CONSOLE_SECRET_KEY`; a server started without it queues messages but sends none, and its notify job still records success, because
there is nothing it can deliver. A DNS answer can change between the check and the connection (a rebinding window of one lookup);
`fetch` resolves again, and closing that needs a custom dispatcher, which is a dependency the plan rules out.

**Proven.** `server/test/alert-notifications.test.ts`:
- the address rules refuse http, IP literals, user info, `.local` and `.internal` names, and every private, loopback, link-local,
  carrier-grade NAT and multicast address, IPv4 and IPv6, including IPv4-mapped forms;
- the API stores the address sealed, never returns or audits it, refuses a step-up code issued for another address, refuses Tier 2,
  and refuses a duplicate name;
- the scan groups by site, filters by client, skips demo cabinets, waits out the 30-second lag, and cuts a 24-cabinet site to 20 lines
  and "and 4 more";
- the digest counts by title, goes once a day, and not at all on a day with nothing;
- each kind's body, with hostile alert text (`<!channel>`, markup, quotes), renders as plain text, and the signature verifies;
- failures back off, raise `ops_notify` at the third, give up at the eighth, and a success closes the alert; a route whose host now
  resolves to a private address is refused without a connection;
- removing a route gives up its waiting messages and closes its alert; old deliveries are pruned after 30 days.

---

## D194. Each scheduled job and each nightly backup records how it ended, and System health alerts on a late job or a missing off-server copy (2026-12-07)

**Decision.** Plan PR 6. Each scheduled job (the minute job, replacement re-apply, operations checks, the hourly and nightly jobs, error
trends) writes its last success, or its last failure with the steps that failed, to `job_runs` (`server/src/services/job-runs.ts`). A
step that fails no longer stops the steps after it in the nightly and hourly jobs. `deploy/backup.sh` writes one `backup_runs` row per
run: succeeded or the step that failed, and whether its copy reached `BACKUP_TARGET` (`copied`, `not_set`, `not_made`). The operations
checks, every 10 minutes, raise:
- `ops_job`, one open alert per job, once a job is three intervals past the run it was due for, counted from its last success or from
  when the evaluating process started, whichever is later. The title names the job, when it last succeeded, and the steps that failed.
  The start-up allowance only holds back a new alert: while it alone keeps a job from counting as late, an open alert stays open, and
  it clears once a run has succeeded since the process started or the last success is recent enough to be on time.
- `ops_backup_copy`, one alert, when the last recorded run failed (naming its step), when no run has been recorded for 36 hours, or on
  a production install (`NODE_ENV=production`) when the last run had no `BACKUP_TARGET`.
Both close on their own. System health and `platform-admin status` show each job and the last backup run.

**Why.** Two failures were written only to a log: a copy to `BACKUP_TARGET` could fail while the local backup succeeded (System health
showed only the local backup, from msdb), and a stopped job showed nowhere. The minute job raises offline alerts and expires commands;
when it stops, the fleet looks quiet rather than broken.

**Considered.**
- *The server reading the backup log or a status file.* Rejected: the server container does not mount the host's log, and the backup
  script already talks to the database through sqlcmd inside the SQL Server container. The statement is one argument, built only from
  the script's own fixed words, and never passes through a shell.
- *Alerting when backup.sh has never recorded a run.* Rejected: an install that backs up with its own tooling (09-open-decisions, the
  database edition and backups) would alert forever. The msdb age check (`ops_backup`) still covers a server with no backup at all.
- *Lateness from the last success alone.* Rejected for raising: after a restart every job would be late until its first run. The
  summary and the status command use the last success alone, because the process reading them did not start the jobs.
- *Letting the allowance also clear alerts.* Rejected (owner's review of #395): the first check after a restart would close every open
  job alert with no run having succeeded, and a dead nightly job would stay silent for four days after each deploy.

**Costs.** One small write per job run (every 15 seconds for re-apply, every minute for the minute job). A failover between server
instances can raise a short `ops_job` alert for re-apply: its lease (45 seconds) plus one interval reaches four intervals. It closes
at the next check. The operations checks cannot report themselves late while they are not running; System health shows them as late. A check that
resumes after a gap longer than its four intervals raises one alert about itself, and the next check closes it once it has recorded a success.

**Proven.** `server/test/silent-failures.test.ts`: a run records success or the failing steps (a quoted, SQL-like step is stored as
text and cut to 200 characters); later steps run after a failure; lateness starts exactly three intervals past due and waits for a
process that just started; an open alert for a job whose last success is hours old stays open through a restart and closes only
when the job succeeds; the late minute and re-apply jobs raise one alert each, naming the failed steps, and both close once the
jobs run; a failed run, an unset target in production only, and a 40-hour-old run each raise `ops_backup_copy`, and a good copy
clears it; the database refuses a run that does not add up, and the application's account can only read `backup_runs` and cannot
delete `job_runs`; System health and the status command show the jobs and the last run. backup.sh runs against a stand-in for
`docker`: an unsupported edition and a missing key each record a failed run whose statement the database accepts, and `--print-plan`
and an unknown argument record nothing.

---

## D193. The storage-health reads leave the agent and the contracts; older agents' reports are still accepted (2026-12-07)

**Decision.** Plan PR 5, finishing D152 (which removed drive health from the server and left the agent for later). `storage.health` and
`disk.smart` leave the operation catalog, their operation contracts and examples, the command and broker contracts, and the agent: the
two broker reads, the SMART decoder, the NVMe health-log reader, the daily drive check and its `smart_warning`, and the heartbeat's drive
report. The server's own refusal list (`RETIRED_OPERATIONS`) goes with them, since a name in no catalog is already refused as unknown;
the demo's outputs for the two reads go too.

Three things stay, because agents in the field still send them:
- the heartbeat's `health.drives` and the `smart_warning` event kind, both accepted and kept nowhere (as since D152);
- the two names in a capability report, through a separate `retiredOperationName` list in `common.schema.json`. A capability report's
  `operations` items point at the operation-name enum, so removing the names there alone would refuse every heartbeat from an agent
  that reports capabilities and still has the reads;
- the activity report's labels for the two reads, which name commands already in the history.

**Why.** The plan orders the dead code removed. D152 kept the contract entries until no older agent remained; this keeps that promise
narrower: the names leave everything a command can use, and stay only where an older agent's report is read.

**Considered.**
- *Keeping both names in the operation-name enum.* Rejected: every command, runbook, action and console request would go on
  accepting them, with only the server's list refusing them.
- *Loosening capability reports to any string.* Rejected: the report is checked against the catalog so a hostile name is refused; the
  two retired names are the only exception it needs.
- *Removing the `disk_failing` demo scenario.* Not done: since D152 it raises its drive alert from Windows' own System-log disk errors,
  which the platform keeps.

**Costs.** A cabinet that upgrades keeps its old `drive-health.json` state file, which nothing reads. An agent before this change still
reads SMART once a day and sends it; the server ignores it, as since D152.

**Proven.**
- `server/test/storage-health-retired.test.ts` (4 tests): an older agent's drive report and `smart_warning` are accepted and nothing is
  kept or alerted on; neither name is a catalog operation and issuing either is refused as unknown; no CI workflow issues them; a
  heartbeat from an agent that lists both in its capability report is accepted and its report is kept and used, while a report naming
  any other unknown operation is refused.
- Contract examples: `heartbeat/valid/capabilities-with-retired-reads.json` (the existing
  `heartbeat/invalid/capabilities-unknown-operation.json` still refuses any other name), and `command/invalid` and
  `command-request/invalid` for each retired name. The heartbeat example that still carries `drives` stays
  valid for the schema and is left out of the agent's C# round trip, since this agent has no such field.
- Agent: the solution builds with no warnings; the drive-check, SMART-decoder and storage-health tests are removed with their code,
  and the broker tests that used `disk.smart` as a sample read use another.

---

## D192. A transaction refuses a second statement while one is running, at once, with a named error (2026-12-07)

**Decision.** Plan PR 4. `Tx.query` (`server/src/db/db.ts`) keeps the statement in flight. One sent while another runs is rejected
with `TransactionBusy` before it reaches the driver. `transaction()` waits for the running statement before it rolls back. Work that
returns with a statement still running is refused with `TransactionBusy` after that statement ends, and nothing is committed. The
in-flight mark clears in the first reaction to the statement's outcome, so a caller that awaits one statement can send the next at once.

**Why.** In #386, five reads resolved with `Promise.all` on an open transaction. A transaction is one connection serving one request
at a time. The driver refused the second read and then left the rollback waiting for the first, which hung the server suite until
CI's 40-minute step timeout (fixed in a3ab016d by reading in turn). With this check the same mistake fails its test in the time the
first statement takes. No other code does this today: every other `Promise.all` in the server runs on the pool (the demo's reports,
a network diagnosis batch) or touches no database, and the full server suite raises no `TransactionBusy`.

**Considered.**
- *Queueing the second statement behind the first.* Rejected: it hides the mistake, and code that fans out reads on the pool (where
  each gets its own connection) would silently run in turn inside a transaction with no sign of it.
- *A lint rule against `Promise.all` near a transaction.* Rejected: the work passes the transaction to helpers that also run on the
  pool, as in #386, so the source does not show which `Queryable` a helper is given.

**Costs.** One promise reaction per statement on a transaction. `Pool.query` is unchanged: concurrent statements on the pool stay
allowed and each takes its own connection.

**Proven.** `server/test/transaction-busy.test.ts` (4 tests, against SQL Server):
- two statements sent together are refused with `TransactionBusy` while the first (a 2-second wait) runs, nothing is committed, and
  the pool and a later transaction work;
- a statement left running when the work returns is waited for and refused, and its insert is not committed;
- 56 statements awaited in turn, by `await` and by `.then` chains, run with no refusal;
- a statement that fails leaves the transaction free for the next.

Against `db.ts` from before this change, the first two fail and the file hangs until the test runner's timeout, as CI did. The full
server suite passes with the check in place.

---

## D191. A replacement keeps the old name by default, from the console and the command line (2026-12-07)

**Decision.** Plan PR 3 (closes #289). The command line's `approve` takes `--replaces <cabinetId>`, checked against the same
`approve-enrollment` contract as the console and passed to the same `approveEnrollment` with the same approved-programs signing keys,
so a re-enrolled machine approved from the command line replaces its old cabinet instead of becoming a second one, and with list
signing on its copied approved programs wait for a signature as they do from the console. `--replaces` must be a cabinet ID: an
empty value (an unset variable in a script) is refused rather than approving a new cabinet. With `--replaces`, `--cabinet` may be
left out and the old cabinet's name is used, as the console fills it in; any other name may be given. A name stored with a trailing
space still counts as the same name, so the old cabinet is renamed out of the way rather than the approval refused as a duplicate. In the console, choosing what a cabinet replaces
still fills in the old name, a button beside it puts the new PC's name back in one click, and choosing "a new cabinet" again
restores the new PC's name when the old cabinet's was still filled in (a new cabinet cannot share a name at its site).

**Why.** Issue #289: the console could express a replacement and the command line could not, so the same re-enrollment from the
command line left a duplicate with stale health. The plan's PR 3 asks for the old name by default, the new PC's in one click and any
name accepted.

**Considered.** *Refusing a re-enrollment on the command line, pointing to the console* (the issue's other option). Rejected: the
command line approves cabinets on its own before the console exists (09-open-decisions.md "Approval before the console exists"),
and the server's checks already cover a replacement whatever the caller.

**Costs.** The name lookup when `--cabinet` is left out reads the cabinet before the operator is authorised; the command line runs on
the server with the operator's own database access, so it reveals nothing the operator could not already read. Every rule about what
may be replaced (active, same site, same role, at most once) stays in `approveEnrollment`.

**Proven.**
- `server/test/cli-replacement.test.ts` (5 tests, running the real command line against SQL Server): `--replaces` alone, with the id
  in capitals, takes the old name, links the new cabinet, retires and renames the old one and audits the approval, the replacement
  and the revocation; `--cabinet` gives another name and the old cabinet keeps its own; an unknown id with no name, an unknown id
  with a name, a cabinet at another site, an id that is SQL text and an empty `--replaces` (each with and without a name), and
  neither `--cabinet` nor `--replaces` are each refused with their own message, with no cabinet written and the request still
  pending; a cabinet stored as "Ward 5 " is replaced under that name; with list signing on, the old cabinet's approved programs are
  copied as a change waiting for a signature and nothing is in force. Each of the last three fails when its fix is taken back out
  (no signing keys passed, `--replaces ""` accepted, the old name compared untrimmed).
- `server/test/console-replacement-e2e.test.ts`, in a real browser: choosing the cabinet fills in its name; the one-click button puts
  the new PC's name back and then hides; choosing "a new cabinet" restores the new PC's name; a name typed over is kept when
  "a new cabinet" is chosen again; the approval, sent with the new PC's name, names the new cabinet WARD3-NEWDRIVE and retires the
  old one under its own name.

---

## D190. Input patterns end at the end of the text, and a path's "no . or .. step" check covers the root (2026-12-07)

**Decision.** The agent's service name pattern (`ServiceRules`) and the approved list's name and program path patterns
(`ApprovedApps`) end with `\z` instead of `$`. The "no `.` or `..` step" lookahead in the program path pattern, and in the
contract's `windowsProgramPath` and the `disk.folders` and `files.list` path patterns (and the console's copy of the program path
rule), now starts at the beginning of the path, so it also sees the backslash after the drive, and looks across the whole text
(`[\s\S]*` instead of `.*`), so a line separator before the step cannot hide it.

**Why.** Found in the owner's review of #389, both checked against the real classes. .NET's `$` also matches before a final line
feed, so `BioScanSvc` followed by a line feed passed the agent's re-check of a service name, where the contract's ECMA-262 `$`
refuses it: the re-check was looser than the rule it repeats. The lookahead began after `C:\`, where neither its `^` (not the start
of the text) nor a backslash comes before the first step, so `C:\..\tool.exe` was a valid program path in the contract and on the
agent, and `C:\..\Windows` a valid folder for `disk.folders` and `files.list`. The agent's own folder check
(`FilesListing.Canonical`) already refused a `..` step, so no listing escaped; the contract now refuses it first, as it was meant to.
In ECMA-262 the `.` stops at a line terminator, so a path with U+2028 or U+2029 before the step (`C:\a<U+2028>\..\Windows`) also
passed the contract's lookahead (found in review of this change); `[\s\S]` matches every character in both engines.

**Considered.** *Leaving the contract alone, fixing the agent only.* Rejected: `firewall.setRule` takes its program path from the
contract alone, so a rule naming `C:\..\` was valid and reached the agent, and `files.list` and `disk.folders` sent the agent a
request it then failed instead of one refused up front. The approved list was not open: the console's `pathShapeOk` and the
server's program-path canonicalizer already refuse a `..` part there.

**Costs.** None for a well-formed value: a file or folder whose name merely contains dots (`v1..2`, `..tool.exe`) is still allowed;
only a step that is exactly `.` or `..` is refused. A segment ending in a dot or a space (`C:\Vendor\.. \Windows`, which Windows
reads as `..`) is still accepted by the contract and the agent's program pattern; the console and the server refuse it, and the
contract's rule for it is an open decision (docs/spec/09-open-decisions.md, "Path segments ending in a dot or a space"). An approved
list key's rule allows any character but a few path ones, so a key with a line feed inside it is valid in the contract and on the
agent alike; a trailing one after 59 characters is now refused by the agent as the contract refuses it.

**Proven.**
- `contracts/examples`: `files.list` with `C:\..\Windows`, `disk.folders` with `C:\.\Windows` and a firewall rule whose program is
  `C:\..\Windows\System32\cmd.exe`, each now invalid (each was valid under the old pattern); the same three with a U+2028 or
  U+2029 before the `..` step, each valid under the `.*` lookahead and now invalid; the contract suite passes.
- `agent/tests/Cabinet.Agent.Core.Tests`: a service name with a line break at either end is refused; an approved entry whose name,
  path or service name ends in a line feed, whose 59-character key is followed by one, or whose path has a `.` or `..` step from
  the root or after a line separator, is dropped, and a path with dots inside names is kept. Both fail with the old patterns.

---

## D189. Drawer link lost: a major alert when a cabinet's drawer address is gone, seen within about a minute (2026-12-07)

**Decision.** Plan PR 2. After a stored configuration batch changes a cabinet's network, `checkDrawerLink`
(`server/src/services/drawer-link.ts`) reads the network in force. When no connected adapter other than Wi-Fi has an address on one of
the fleet's drawer networks, and one of the cabinet's earlier kept network versions had one, it raises a major "Drawer link lost" alert
(issue `drawer_link_lost`, migration 0057) naming the adapter, the address and when that version was last reported. It closes the alert,
audited, when the address is back. On the agent, a Windows network change starts a network-only look once the network has been quiet for
60 seconds, at most once every 5 minutes, through the same change-only watcher as the regular 15-minute look.

**Why.** The owner asked for a lost drawer link to be an alert, not something a technician finds in the drawer check. The network
report already carries each adapter's type, connection and addresses, so the rule is plain address comparison on the server, with no new
agent operation and no new permission.

**Considered.**
- *Alerting whenever no drawer link is present.* Rejected: a cabinet that has never had a drawer link would alert for ever. Only a
  loss alerts.
- *Matching only the listed address exactly.* Rejected for this alert: an adapter on the drawer network with another address is a
  misconfigured link, which the drawer check already shows, not a lost one.
- *A new table for the last time the address was seen.* Rejected: the kept network versions already say when the report that had it
  was last made.
- *Looking at the network on every change at once.* Rejected: a flapping link would upload on every flap. The 60-second settle drops a
  brief flap, and the 5-minute gap caps a site-wide blip at one extra upload per cabinet.

**Costs and limits.**
- The time in the title is when the report with the address was last made, not the last moment it was there: the agent sends the
  network only when it changes, and once a day.
- Agents before this change send the network at their 15-minute look, so the alert can take up to 15 minutes there.
- A network that keeps changing without a 60-second pause is looked at by the regular 15-minute look instead.
- The check reads the kept network versions (at most 20) only when the network changed.

**Proven.**
- `server/test/drawer-link-sql.test.ts` (4 tests, through the real configuration ingest):
  - a pulled cable raises one major alert naming the adapter and address, and a further change folds into it;
  - the address back closes it, audited;
  - a self-assigned address or Wi-Fi is not the link, and another address on the drawer network is;
  - a cabinet that never had a link raises nothing;
  - a second drawer address added by an Admin counts;
  - malformed and hostile adapter values (strings for flags, numbers or objects in the address list, bad addresses, the next
    network over, a route item, a null) are never the link.
- `agent/tests/Cabinet.Agent.Core.Tests/ConfigTests.cs`, `ConfigMonitorTests` (2 new tests): no look without a change; changes in
  quick succession are one look after the settle; a flap that ends before the settle queues nothing; looks keep their gap however often
  the network changes.
- `server/test/troubleshooting.test.ts` checks the new built-in runbook like the others.

---

## D188. A timed-out input match is a refused value, and the patterns' limit is 1 s instead of 50 ms (2026-12-07)

**Decision.** The four regular expressions the agent checks input with (the service name in `ServiceRules`, and the approved list's
key, name and program path in `ApprovedApps`) go through one helper, `ServiceRules.Matches`, which answers false when a match runs
out of time: the value is refused like any other that does not match. The helper contains the failure; the limit is the backstop.
The four share one limit, `ServiceRules.MatchTimeout`, of 1 second instead of 50 ms each.

**Why.** On the Windows CI runner the service name check threw `RegexMatchTimeoutException` on the ten-character name `BioScanSvc`
(agent-windows at `49018c3e`, on a docs-only pull request); the sibling job on the same commit passed. The owner measured the
match at a quarter of a microsecond, so the 50 ms went on the runner pausing the thread. A longer limit only moves how long a pause
has to be, and on a cabinet a suspended laptop, an antivirus scan or a hung disk can hold a thread far longer than a second. Thrown,
the exception cost more than the value at every call site (owner's review of #389): out of `ServiceWatcher.SetList` it ended one of
the broker's four pipe loops for good; in `ApprovedApps` it abandoned the list, so nothing was approved until the next read; in the
service listing one name failed all of `services.list` and dropped the Services category from that config snapshot; and at the two
direct checks it turned `invalid_params` into `execution_failed`. Through the helper the cost is the one value: a watched name or an
approved entry is dropped and the rest are kept, and a listed service with a name that cannot be checked is left out.

**Considered.**
- *The longer limit alone.* Rejected in review: it makes the exception rarer, not harmless.
- *Non-backtracking matching.* Rejected for now: the program path pattern uses a lookahead, which that engine does not support.

**Costs.** A pattern that did run away would hold its thread for up to 1 s before the value is refused. None of these four can, on
the inputs they are given, so a refusal from the limit means the thread was paused, and a good value can be refused that once; the
next read (the watcher's next list, the approved list's next change, the next listing) checks it again.

**Not in this change.** Two older faults in these patterns, from the same review, get their own fix: .NET's `$` matches before a
final newline, so a key, name or service name ending in a line feed passes the agent's re-check where the contract's ECMA-262 `$`
refuses it, and the program path's lookahead starts after the drive's backslash, so `C:\..\tool.exe` is accepted.

**Proven.** `agent/tests/Cabinet.Agent.Core.Tests`: a pattern built with a 1 ms limit and a value that really runs it out (asserted
to throw when matched directly) is refused through the helper, and a good value still matches; an approved list whose first entry's
key check runs out of time keeps the entry after it. Both fail with the helper's catch removed. A megabyte-long service name is
refused, and an approved list entry with a megabyte-long key, name, path or service name is dropped, each without reaching the
limit. The full Core suite passes.

---

## D187. Low disk space on every drive: the agent reports its drives hourly, the server judges them against thresholds (2026-12-07)

**Decision.** Plan PR 1. The agent (network service) adds each fixed drive's letter, size and free bytes to the heartbeat's
`health.volumes` about once an hour, up to 8 drives. The server keeps the latest reading per drive in `cabinet_volumes` (migration
0056), replaced whole by each report inside the heartbeat's own transaction, and an hourly check (`checkDiskSpace` in `server/src/services/disk-space.ts`, on the hourly
lease in `maintenance.ts`) raises one "Low disk space" alert per drive: a warning below 10% *and* below 10 GB, major below 5% *or*
below 2 GB. An Admin sets the thresholds for the fleet on Device defaults, with client, site and cabinet exceptions (settings keys,
resolved cabinet, site, client, fleet, default, as enforcement modes are). The alert closes on its own only when a fresh reading shows
the drive clear. The free-space forecast
(`disk-forecast.ts`, and `trends.ts`, which only it used) is removed, and the first check closes its open alerts, audited like any automatic close.

**Why.** The owner asked for an alert on every drive, not only C:, with thresholds and no trend (2026-12-07). The approved plan
assumed every drive already reported its free space; only the system drive's percent did, so the owner chose to have the agent
report drives (docs/spec/09-open-decisions.md, "Low disk space on every drive"). A size floor next to the percent keeps a large data
drive from warning at 10% with 100 GB free, and the "or" for major still catches a small drive that is nearly full.

**Considered.**
- *A new agent operation, read on demand.* Rejected: a monitor needs the reading without anyone asking, and the heartbeat already
  carries load samples, so this adds one optional field and no operation.
- *Keeping a history per drive.* Rejected: thresholds need only the latest reading, and the owner asked for no trend.
- *Raising from the heartbeat itself.* Rejected: an hourly set-based pass costs a few reads for the whole fleet and keeps alert writes
  off the heartbeat path.
- *Writing the drives after the heartbeat's transaction.* Rejected in review: a report the contract allows but the table's key does
  not (one letter twice) failed after the uptime had committed, and two heartbeats replacing the set at once could interleave. The
  repeated letter is now refused before anything is written, and the replace runs under the heartbeat's lock on the cabinet row.
- *Closing an alert when its drive is missing from the report.* Rejected in review: a drive whose read failed, or that the 8-drive
  cap pushed out, would be called fine at the worst moment. Its alert stays open until a fresh reading lists the drive clear.
- *Exception editors in the console now.* Deferred: the fleet thresholds have an editor on Admin, Device defaults; the client, site
  and cabinet exceptions are set through the API until the settings table (plan PRs 29 and 30) shows every inherited setting in one
  place, rather than adding one more single-purpose editor at each level.

**Costs and limits.**
- Up to 8 rows per cabinet, about 64,000 for 8,000 cabinets, each cabinet's set replaced once an hour: about 2 replaces a second across the fleet.
- A cabinet with no fresh drive reading but a fresh load sample is judged on its system drive by the percent thresholds alone: an
  agent before this change, or one whose drive read keeps failing. That percent alert closes when its percent is clear, or once
  the cabinet sends drives again.
- A drive the agent stops reporting keeps its alert open; it closes on a fresh reading that lists it clear, or by hand.
- A reading older than 3 hours is not judged and its alert is left open; the offline alert covers a silent cabinet. Demo cabinets
  are not judged.
- The percent is compared in whole numbers (`free * 100 < percent * size`, as bigint), so a drive exactly at a threshold is never
  read as below it.
- An alert keeps the title it was raised with; the current free space is on the cabinet.

**Proven.**
- `server/test/disk-space-sql.test.ts` (4 tests): a forecast alert left open is closed and audited; a heartbeat's drives replace the stored set; one alert per low drive, none repeated
  on an unchanged hour; a warning escalates to major; a recovered drive closes its own alert and leaves the other; a drive missing
  from the report keeps its alert until a reading lists it clear; a warning needs both thresholds; an older agent's percent alert,
  closed once it sends drives; a cabinet whose drive reading went stale judged by its percent with the drive's alert left open; stale
  and demo cabinets left alone; a heartbeat naming a drive twice refused with nothing written (no uptime, no sample, no drives), and
  twelve racing heartbeats leaving one whole set; thresholds
  resolved cabinet to fleet, removal restoring the level above, every change audited; refused bodies (major above warning, fractions,
  out of range, text, extra fields, arrays), a malformed scope id, an unknown client and a stored value gone bad; the threshold
  edges without a database, including 29 GB free of 100 GB against a 29% major threshold (not major), bigint byte counts as SQL
  Server returns them, and fractional or malformed counts.
- `server/test/console-device-settings-e2e.test.ts`, in a real browser: the fleet thresholds shown as the built-in default, a major
  percent above the warning one cannot be saved, a good set saved and shown as set here, then restored to the default; both audited.
- `VolumeReport.System()` asks a drive nothing until it is known to be fixed, so an empty optical drive or a slow network share is
  never queried; it reads the real machine's drives, so it is not unit tested.
- `server/test/storage-health-retired.test.ts` (3 tests, kept from the removed `disk-forecast.test.ts`): the pre-D152 drive health
  heartbeat and event still accepted and ignored, the retired reads refused with the drive tables gone, and no CI workflow issuing one.
- `agent/tests/Cabinet.Agent.Core.Tests/VolumeReportTests.cs` (7 tests): only ready fixed lettered drives, in order, at most 8, a
  letter once, free never above size; sent again an hour after the server accepted them and not before; a clock set back or a failed
  read handled.
- Contract examples under `contracts/examples/envelopes/heartbeat/` and `contracts/examples/console/disk-thresholds/`, valid and
  invalid (a path instead of a letter, a zero size, negative free, too many drives, an extra field; thresholds missing a field, as a
  fraction, too high, with an extra field, empty, as text).

---

## D186. The plan to completion is re-ordered after five adversarial passes: 96 PRs, with hardening, notifications and a pilot track first (2026-12-07)

**Decision.** `plan-to-completion.md` gets a new "Order": PR 0 (this revision) and 96 numbered PRs, each one feature. The owner's
asks and the hardening come first (disk thresholds per drive, a drawer-link-lost alert, a replacement inheriting the old name,
transactions that fail fast, retiring the unused storage-health read path, no silent server failures, alert notifications by
webhook, and the flaky tests). Then documentation (written from the code, with C4 diagrams in Mermaid and generated reference),
scale (SQL Server 2025 Express, resumable downloads, per-loop backoff, cheap first contact, a metrics endpoint, a
10,000-cabinet baseline, a recovery point set from it, and the operations guide), a pilot track (the production CA loader, key ceremony tooling and the
silent installer), and a user experience workstream that replaces section 4. The remaining sections follow the owner's order of
2026-11-30.

**Why.** The D167 estimate of about 70 PRs was low, and the passes found work it did not hold: the last 10,000-cabinet run missed
its own command-delivery target; the 10 GB Express ceiling sat close to the first-year data estimate; two server failures were
written only to logs; alerts reached no one outside the console; a lost drawer link raised no alert; flaky tests turned unrelated PRs
red; the demo showed a disaster at rest; and the console needed a single settings table, previews and multi-select rather than
stacked forms. Each finding is listed in the plan with the PR that fixes it.

**Alternatives considered.** Keeping the field work last (the owner chose to move the pilot track up, so a canary site runs early);
turning the firewall on fleet-wide with a rule set per role (the owner kept it off, with client and site exceptions that add the sync
cabinet's SQL-port allow rule automatically); alerting on repeated corrections (the owner chose failure-only, D185).

**Cost.** About 26 PRs more than D167 estimated. Documentation, screenshots and the operations guide are each written once, after the work
they describe (the console guide after the user experience PRs, the operations guide after the baseline), so they are not rewritten.

---

## D185. Enforcement engine, agent put-back: the broker verifies an Admin-signed per-cabinet policy and holds it, even offline, and acknowledges its revision (2026-12-06)

**Decision.** PR 5 adds the agent half of the §5.4 enforcement engine on top of D184's server-side foundation. The server now
**assembles each cabinet's policy document and batch-signs it** (pending → live: assemble stamps the exact bytes, an Admin downloads
the to-sign batch, signs each on their own computer with the list-signing key, and uploads the signatures, which the server verifies
and promotes), and **delivers the signed policy in the heartbeat answer, version-gated to agents from 0.4.0** (the answer contract is
closed, so a new field only goes to an agent that parses it). The agent (bumped to **0.4.0**) carries:
- `EnforcementPolicyTrust` — verifies the signature over the document's exact bytes against the **list-signing keys compiled into the
  agent** (the same keys and ceremony as the approved list; no signing key ever lives on the server) before reading the document, and
  rejects anything whose `product` is not `mashura-enforcement-policy`, so a signature can never be replayed across document kinds.
- `EnforcementPolicyFile` — reads the signed policy from the persisted heartbeat answer (so the broker enforces from the **last signed
  document even while the server is unreachable** — the offline hold) and resolves it to what is held, applying the Hold-only,
  sync-cabinet (never a kept-disabled list on a sync cabinet) and conflict (a service both kept-running and kept-disabled is enforced
  neither way) safeguards; a malformed desired value drops that one standard, not the whole policy.
- `EnforcementWatcher` — the broker's 30-second put-back of **kept-disabled services** (start type Disabled, stopped), the **firewall
  policy** (each profile on/off as the policy says, keeping its default actions), and **USB selective-suspend-off**. Keeping watched
  services *running* stays the existing `ServiceWatcher`'s job; network is never enforced.
- `EnforcementJournal` — the revision held and the corrections made, written by the broker and read by the network service (the same
  one-way file channel as the firewall journal, since the broker never opens a socket). The network service **acknowledges the held
  revision in the heartbeat** (so the console sees a cabinet lagging a newly signed policy) and turns each correction into an
  `enforcement` event. Each put-back is read back, and the event says whether it held (`corrected`) or not (`failed`: Windows refused
  it, or it still reads back wrong, as when a group policy wins). **Only a failure raises an alert** (owner's decision, 2026-12-07: a
  setting the agent keeps putting back is the hold working); the alert is major and closes when the category is next corrected, never
  by a correction older than the failure that opened it. 0055 replaces the repeated-correction alert 0054 added, closing any open under
  the old meaning, and leaves 0054 unchanged. Each check decides **one outcome per category**, the worst of its standards (one
  kept-disabled service failing is never hidden by another put back). A standard found held while its last record is a failure is
  recorded as corrected, however it came back. A state that cannot be told yet (a stop still pending, USB suspend unreadable after the
  write) records nothing, so nothing claims a standard is held that was not read as held; a stop pending past 2 minutes is a failure.
  The broker puts a drifted standard back on every 30-second check, but the journal repeats **the same outcome for a category at most
  once an hour**, while a change between corrected and failed is recorded at once, so the alert always follows the latest outcome and a
  steady fight costs one row an hour per category. The server keeps `enforcement_corrections` for 7 days (only the last day is read; each one's history stays
  in events) and the nightly retention run prunes it in audited batches. Read-only cabinets stay silent: nothing is put back or
  reported there.

**Why.** The owner chose genuine agent-side put-back (D184) and asked to test the agent on a real Windows machine. Admin-signing (not
server-signing) keeps the agent's two-process, deny-by-default guarantee: a compromised server cannot mint privileged auto-actions
(stopping services, reopening firewall profiles) on clinical cabinets, because the broker obeys only a document signed by a key the
server never holds. The per-cabinet batch-signing unit was confirmed with the owner (`09-open-decisions.md`, option A).

**What it is not.** The **handover hold** (holding during an old/new-agent handover) is still underspecified and is deferred to a
follow-up (PR 5b); **capture-on-deploy** of a cabinet's network baseline stays PR 8. Keeping-running is not re-implemented here — the
signed policy carries `services.watched` for completeness and server-side consistency, but the existing watcher actuates it. The one
trusted check kept on the agent is the compiled-in refused list (its own services and remote-access services are never disabled,
whatever a policy says); all other resolution is fixed in the signed document by the server.

**Tested.** Agent Core tests cover the signature check (good document opens whole; wrong product, algorithm, key, signature, size and
cross-document replay all refused), the held-policy resolution (Hold-only, observe not held, sync-cabinet drops kept-disabled,
conflict dropped both ways, malformed desired dropped), the broker put-back with fakes (kept-disabled disabled+stopped then left
alone, refused services never touched, firewall set once, USB forced only when readable and different, nothing held on a null
revision, several categories each recorded), the journal (ordering and only-new corrections), and the network service turning each new
correction into one event without resending. The whole agent solution compiles (`NUGET_CERT_REVOCATION_MODE=offline dotnet build`),
Core and Contracts suites pass; firewall and USB runtime behaviour is proven on windows-latest CI and the owner's Windows testing. The
server's assembly, signing flow, delivery and correction/alert recording have DB-backed tests. Full reasoning in
`docs/spec/09-open-decisions.md` under "Enforcement engine (§5.4)".

---

## D184. Enforcement engine, server-side foundation: a cabinet's enforceable standards resolved to a desired state with a per-category hold/observe mode (2026-12-05)

**Decision.** The server now resolves, per cabinet, the standards the agent will be told to hold at their value — kept-running
services, kept-disabled services, the firewall policy, and USB selective-suspend-off — each with its desired value, where that value
comes from, and a **mode**: `hold` (the agent puts a drifted setting back) or `observe` (watch and alert only, change nothing). The
mode defaults to **hold** and can be overridden per category at the fleet, a client, a site or a cabinet, most specific winning,
stored as `enforcement.mode.<category>` keys in the settings table (no migration). A content hash over everything the signed document
will carry — the held standards (category, mode, desired value), the cabinet role, the sync-cabinet flag and the conflicts — is the
policy **revision**, so two policies the agent should treat differently can never share a revision. `server/src/services/enforcement.ts` is the resolver; `GET /api/cabinets/:id/enforcement`
reads the policy (any signed-in role), and `PUT .../enforcement/mode` (and the client/site/fleet equivalents) set a mode (Admin,
audited `enforcement.mode.set`). The cabinet's **Standards** tab shows the policy and, for an Admin, the hold/observe control.
**Network is deliberately not in the model** — no network standard is ever enforced — enforced by the body schema's `category`
enum, which has no network value.

**Why.** Fleet-management PR 4, and the §5.4 enforcement engine the spec had deferred as "underspecified and risky". The owner
(2026-12-05) chose **genuine automatic agent-side put-back** for these standards, reversing the earlier "the platform never applies
it on its own" default (recorded at the firewall and USB-power decisions). This PR builds the server-side desired-state foundation
only; the agent does not act on it yet. It reuses the existing standards resolvers (`watched-services.ts`, `disabled-services.ts`,
`firewall-policy.ts`, `power-policy.ts`) rather than re-deriving any standard, so there is one source of truth for what each cabinet's
value should be.

**What it is not, and the PR 4 / PR 5 split.** No agent change and no change to the agent-facing wire contract. The heartbeat
*delivery* of the signed policy and the Admin-signing of it (reusing the approved-list signing pattern — no key ever on the server)
were moved to PR 5, to ship atomically with the agent that consumes them: the heartbeat answer's contract is closed
(`additionalProperties: false`), so a new field must be version-gated together with the agent version that parses it, and a signature
with no verifier buys nothing until the broker checks it — both of which are the PR 5 agent build the owner will test on a real
Windows machine. So PR 4 is purely server-side and fully testable here; PR 5 adds the broker generalising its existing put-back (it
already restarts watched services) to the enforced categories, the revision acknowledgement, the handover hold, and the
repeated-correction alert. The reasoning is recorded in `docs/spec/09-open-decisions.md` under "Enforcement engine (§5.4)".

**Safeguards carried, not re-derived.** The kept-disabled resolver's existing guards ride along for the broker to honour in PR 5: a
kept-disabled list is never applied on a sync cabinet (surfaced as `syncCabinet`), and a service that is both kept running and kept
disabled is a contradiction enforced neither way (surfaced as `conflicts`, matched case-insensitively).

**Tested.** The revision hash is unit-tested pure (deterministic, order-sensitive, changes on any desired-value or mode change,
independent of where a value comes from). DB-backed tests cover the most-specific-wins mode resolution across all four levels and
categories, the default-hold fallback, policy composition (desired/source/mode per item, network observe-only, revision present, the
sync-cabinet and conflict flags), the audit row, null-removes-the-override, and that `setEnforcementMode` refuses a non-enforceable
category, a bad mode, a non-uuid scope and a scope that does not exist. The contract has valid and hostile example vectors
(a network category and a bogus mode are both rejected).

## D183. A driver for a broken device installs from the Devices tab, reusing the library install (2026-12-04)

**Decision.** The Devices and drivers tab now offers, beneath the device table, the approved driver packages from the software
library whose hardware IDs match a device that Windows reports with an error code or with no driver bound, each with the existing
**Install** (Tier 2 and Admin), confirmed with the person's authenticator code. It is the *same* `package.install` operation the Software and Fingerprint scanner sections
already use — the cabinet downloads the package and verifies its hash, signature and trusted publisher itself — surfaced beside the
device that needs it. The matching (a device needs a driver when `errorCode !== null` or `driver === null`; a package matches on a
case-insensitive hardware-ID intersection, MSI installers and no-hardware-ID packages excluded) is a pure helper,
`console/src/lib/driver-fixes.ts`, unit-tested on its own.

**Why.** Fleet-management PR 3. A tech looking at a device stuck on *Code 28 (no driver)* previously had to go to the Software tab
and match hardware IDs by eye to find the right package. Putting the matching package beside the broken device removes that step —
the common fleet repair — without adding any new way for files to reach a cabinet.

**What it is not.** No general file transfer, no new operation, no contract or server change: console-only, reusing `PackageList`
and `/api/packages` (which already returns only approved packages). A device reporting no hardware IDs matches nothing. The
Software tab's cabinet-wide, hardware-matched install stays; this is the same mechanism keyed to one device.

**Tested on a page, not only in the helper.** The matching helper is unit-tested, including a device and a package that match on
their *second* hardware ID (so comparing only the first would fail). A new demo scenario, `device_driver_missing`, has a cabinet
report a device Windows cannot start for want of a driver (Code 28) with its hardware IDs — it is not in the seeded fleet, so one
browser test sets it on a single cabinet, adds a matching approved package and one whose IDs match nothing, and opens the Devices and drivers tab to see the panel,
the hardware-ID line and the package: the Install button for a Tier 2 person, no Install button for a Tier 1 one (the same gate the
Software section uses). The scenario's simulated answers are schema-checked by the demo test like every other scenario's.

## D182. A cabinet not being assigned an IP address raises a tracked alert, on DHCP or a static address (2026-12-04)

**Decision.** A network diagnosis that finds a connected adapter with no usable IPv4 address now raises a tracked alert
(`no_ip`, major, issue type `…130`), so the cabinet shows in Alerts rather than only inside the diagnosis. It covers both of the
owner's cases: DHCP did not answer (Windows self-assigned a 169.254 address) and a static address is missing. `reconcileNoIpAlert`
raises it when any `ip-<index>` finding is a problem, settled before the diagnosis reports done, and the close it verifies is recorded
against the lease-renewal or static-address fix (F18.R1, `fixingOperations`).

**Closing on positive evidence, not on silence.** The alert closes only when an adapter was read and has an address (an `ok` `ip-`
finding) and none is unaddressed. The absence of an `ip-` problem is not enough: a cabinet with its cable pulled reports only the
`link` problem and no `ip-` finding at all, and that must neither close nor raise this — the alert stays as it was, because nothing
about the address was verified. Closing it then would store "every connected adapter has an address" as a resolution that is false
while the cabinet still has none.

**The drawer exclusion is by address.** An adapter on one of the fleet's drawer networks is left out of the `ip-` findings, so a
healthy drawer link never raises this. A drawer adapter that has *lost* its address, or holds only a 169.254 one, is **not** excluded:
it cannot be told apart from any other unaddressed adapter (both show as an unidentified network with no gateway), and the
"unidentified network" heuristic the replacement re-apply uses would, applied here, suppress exactly the case this alert exists for —
a lone main adapter that failed to get an address. So an unaddressed drawer counts like any other adapter and does raise it; a drawer
that has lost a static address that never normally changes is itself a real fault worth surfacing.

**Why.** The owner's answer (2026-12-04): cabinets have static addresses and at times DHCP, so the one thing to catch is a cabinet
that is not being given an address at all. The diagnosis already detected this (the "No usable IP address" finding with its lease-
renewal fix), but only someone who opened that cabinet's diagnosis would see it; an alert surfaces it across the fleet.

**Observe-only, no new agent code.** Nothing is changed on a cabinet; this only reads the diagnosis the console already runs and
opens or closes an alert from it. The fix (renew the lease, or set the static address) stays the operator's existing one-click
action on the diagnosis. Scope is the IP-assignment findings; a disconnected adapter is the separate "No network link" finding and
is not folded into this alert, so the cause a tech sees is the right one.

## D181. The drawer-link addresses are a console-managed fleet list, seeded 172.23.0.1/24, not a hard-coded constant (2026-12-04)

**Decision.** The fixed addresses a cabinet's drawer adapter sits on are now a console-managed list, held in the settings table under
one fleet key (`drawer.addresses`, value `[{ address, prefixLength }]`), so no migration was needed — the same approach as the USB
watch, USB power and kept-disabled policies. `drawer-addresses.ts` stores and resolves it; `getDrawerAddresses` returns the stored
list, or the built-in default `[172.23.0.1/24]` when nothing is set, so the fleet is correct before an Admin touches it. The drawer
check (`console/src/lib/drawer.ts`) and the network diagnosis (`network-findings.ts`) read the list to decide what counts as the
drawer link; a cabinet whose Ethernet adapter holds one of the listed addresses exactly is green, an address on a drawer network with
the wrong mask is a "check", and anything else is a problem. An Admin edits the list on the device-defaults page (one entry per line,
`172.23.0.1/24` or `172.23.0.1 255.255.255.0`; empty restores the default); it changes nothing on a cabinet, so no authenticator code,
and every change is audited (`drawer.addresses.set`).

**Why.** The owner's answer (2026-12-04): the drawer adapter reads an unrecognised-network address — 172.23.0.1, mask 255.255.255.0 —
that never changes, but there is a second address a cabinet may have instead, and the set may grow. The earlier build hard-coded a
single drawer address (172.20.1.0/32, from a 2026-10-28 answer that has since been corrected) in two places, so neither the second
address nor a future one could be recognised without a code change. A console list makes "green if the drawer holds one of ours" a
setting, and corrects the address and mask to the real ones.

**Replacement re-apply now uses the old cabinet's own drawer address.** `planNetwork` previously forced the one hard-coded address
onto a replacement's drawer; with a list it instead re-applies the exact address the replaced cabinet reported (one of the fleet's),
so a cabinet on the second address keeps it. Nothing is guessed from the list: an old reading on no drawer network skips the step.

**Cost and scope.** Detection and display only; no agent code, no enforcement. The demo's simulated drawer moved to 172.23.0.1/24 to
match. Server, console and contracts tests cover the resolver, the routes (Admin-only set, Tier 1 read, malformed/duplicate refused),
the drawer analysis (green / wrong-mask / off-network / found-by-unidentified) and the editor's parser (hostile and duplicate lines).

## D180. Services can be kept disabled, set for the fleet with client, site and cabinet exceptions; shown and applied by hand, never on a sync cabinet (2026-12-04)

**Decision.** There is now a kept-disabled services policy, the "off" side of keep-services-on/off and the counterpart of watched
services (the "on" side). A list of services can be set to stay disabled at the fleet, a client, a site or a cabinet, the most
specific level with a list winning (null inherits, `[]` keeps nothing disabled). It lives in the settings table under scope keys
(`services.disabled` for the fleet, `services.disabled.client.<id>`, `.site.<id>`, `.cabinet.<id>` otherwise), so no migration was
needed — the same approach as the USB watch and USB power policies. `disabled-services.ts` stores and resolves it. The cabinet
view's Services tab shows the kept-disabled list beside each service's live start type (compliant when Disabled, drifted when still
enabled), a per-service "Keep disabled" toggle, and the fleet/client/site editors mirror the watched-services editors. Tier 2 and up
set a client's, site's or cabinet's list with a confirmation click; the fleet default is Admin only; every change is audited
(`service.disabled.set`).

**Why.** §5.3 of the plan calls for each service to be kept running *or* kept disabled, per role, client, site or cabinet — the
flagship being SQL Server kept disabled on satellites so it never runs where it should not. The "kept running" half shipped in
milestone 10 (watched services); this builds the "kept disabled" half so a service can be held off across the fleet with exceptions,
rather than cabinet by cabinet.

**Applied by hand, via existing operations, never on a sync cabinet.** This is the policy and its display only: it reuses the
already-approved `service.control` (stop) and `service.setStartType` (disabled) operations, both built and Windows-CI tested, to
apply the expectation — the §5.1 "expected vs current, with Apply" model the owner chose for firewall drift. No new agent code, and
nothing is written to a cabinet on its own. The resolved read flags a sync cabinet (`syncCabinet`), where the console does not apply
the list (the §5.4 safeguard "never disable a service on a cabinet recorded as a sync cabinet"), and flags any service that is both
kept disabled and watched-running (`conflicts`), a contradiction it shows and never applies. Like the watched list and the other
scoped defaults, it is a Tier 2 confirmation click with no authenticator code.

**Deferred, recorded in `docs/spec/09-open-decisions.md`.** The §5.4 *automatic* agent enforcement (the broker stopping and
re-disabling a kept-disabled service within seconds, even offline), the server-signed role policy with revision acknowledgement, and
the handover holds are a separate, careful build on the agent and are left open. Role-level kept-disabled (deriving the list from a
role's approved baseline, as watched services does) is left out of this policy for now; the SQL-on-satellites case can be expressed
through a client, site or cabinet list, or through a configuration-baseline service item, until role-level enforcement is designed.

## D179. A USB power policy keeps Windows' USB selective suspend off, set for the fleet with client and site exceptions (2026-12-04)

**Decision.** There is now a USB power policy: whether Windows' **USB selective suspend** must be kept off, set at the fleet,
a client or a site, the most specific level winning, with the built-in fleet default being "keep off" when nothing is set
anywhere. It lives in the settings table (`power.usbSuspendOff` for the fleet, `power.usbSuspendOff.client.<id>` and
`power.usbSuspendOff.site.<id>` otherwise, value `{ keepOff }`), so no migration was needed — the same approach as the USB
*watch* policy (`usb-store.ts`). `power-policy.ts` stores and resolves it; `setting-origins.ts` reports where it comes from
alongside the other scoped settings. The cabinet view's Power panel (under Windows info) shows the policy beside the
cabinet's live `power.status` reading and flags a cabinet whose USB selective suspend is on against a keep-off policy; the
already-approved `power.set` operation is what turns it off. An Admin sets the policy on the fleet settings page and on the
client and site pages.

**Why.** USB selective suspend switches a port off to save power and drops a fingerprint scanner or cash drawer until it is
touched — a recurring cause of scanner drops (it is already a built-in runbook fix). The per-cabinet one-click turn-off
existed, but there was no way to say "keep it off across the fleet" without visiting all 8,000 cabinets. Section 5.5 of the
plan calls for USB power off as a fleet default with client and site exceptions; this builds that policy layer.

**No new agent code, and no silent enforcement.** The agent already reads USB selective suspend (`power.status`) and turns
it off (`power.set`, `powercfg.exe`), both approved and tested. This change is the policy and its display only: it writes no
command and changes nothing on a cabinet on its own. The policy is the expected value shown beside the live reading, applied
by the existing one-click turn-off — the section 5.1 "expected vs current, with Apply" model — rather than a new broker loop
that re-applies it silently. An Admin preference that is easily reversed, so, like the time-zone and clock-tolerance fleet
defaults, it needs no authenticator code (it is stricter than those, which are Tier 2).

**Deferred, recorded in `docs/spec/09-open-decisions.md`.** Section 5.5 also lists the per-device "allow the computer to turn
off this device" toggle; the agent has no operation to set that yet (it only reads it per device), so it is a follow-up agent
build. Whether the policy should also be enforced automatically (a correction issued when a cabinet reports suspend on under a
keep-off policy), rather than applied by hand, is left open there too.
## D178. A cabinet can be renamed to match its PC's Windows host name, from the cabinet view (2026-12-04)

**Decision.** An Admin can now rename a cabinet from the cabinet view (`PUT /api/admin/cabinets/:id/name`, Admin-only, with a
transaction-bound step-up token for the new `cabinet.rename` action, audited with the previous name). The write goes through
`renameCabinet()` in `cabinets.ts`, the table's owner (D127), which already existed for cabinet replacement; the admin wrapper
`setCabinetName()` reuses it and maps the per-site unique-name collision to a `name_taken` refusal. The body reuses the
existing `name-change` contract schema (1–128 characters, no control characters or angle brackets). The cabinet view shows the
PC's reported Windows host name as a first-class line under the heading, flags when it does not match the cabinet name
(compared without case), and the Details panel offers an Admin a one-click "Use the PC name" that fills the reported host name
into the rename field.

**Why.** The support team identifies a cabinet by the PC's Windows host name when working on it one at a time, and their
convention is that the cabinet name *is* the PC name. Until now a cabinet's name was fixed at enrollment with no way to change
it afterwards (only replacement freed a name), and the reported host name was buried in a Details row, so a cabinet whose name
had drifted from its PC name could not be put right and was hard to recognise. Surfacing the host name and allowing the rename
makes the convention visible and enforceable.

**Scope.** Display and rename only. The cabinet view already existed and is dense and desktop-only; this adds the host-name
line, the mismatch flag and the rename control, and changes no other behaviour. The rename is Admin + step-up to match the
adjacent role change (`cabinet.role`), which is the closest existing inline admin edit on the same panel; like that edit it is
covered by a server-route test (`admin.test.ts`) rather than a separate browser test. Renaming is a label change only: the
cabinet is keyed by id everywhere, and the per-site unique-name constraint (`cabinets_site_id_name_key`) still holds, so a name
already used by another cabinet at the same site is refused.

## D177. A software-library package declares the Windows versions it is for; a cabinet on another Windows is left out of a rollout, never failed (2026-12-03)

**Decision.** Every software-library package now carries a non-empty set of the Windows versions it supports — a subset of
`windows10` and `windows11` — stored as two bit columns on `packages` (`supports_windows10`, `supports_windows11`, migration
`0051`, with a check that at least one is set). When a package is rolled out, a cabinet whose last capability report names a
Windows the package does not support is left out as **not applicable** — counted in the rollout's `notApplicable`, never a
failure — exactly as a cabinet whose architecture or agent capabilities do not fit is already left out. A direct
`package.install` (an action, or a one-off command) onto such a cabinet is refused the same way an unsupported operation is.
The check rides in `shortfall()` (`server/src/services/capabilities.ts`): the requirement for a `package.install` carries the
package's supported products, loaded by `packageProducts()` from the package the command names, and a reporting cabinet whose
`os.product` is not in that set gets a reason (`its Windows (windows11) is not one this package supports (windows10)`).

**Why.** A driver or MSI built for one Windows version can be wrong, or refused, on another; the plan (decision 10) calls for
releases and packages to state the Windows versions they are for so a rollout never offers a package to a cabinet it is not
meant for.

**Packages only, not agent releases.** The declaration lives on packages, not on agent releases. An agent release is modelled
as one version per architecture (D-earlier, `0008`) and the agent runs on both Windows 10 and 11 of its architecture; it is
not built per Windows version, so a per-version field on a release would describe a distinction the software does not have.
Library packages (drivers, MSIs) are the artifacts that genuinely differ by Windows version, so the field is theirs. (Owner
chose "packages only" over "both releases and packages" on 2026-12-03.)

**A declaration, not read from the bytes.** Unlike a release's architecture — which the server reads from the PE machine field
of the programs inside the zip (`package-architecture.ts`) and so cannot be lied about — a Windows 10 and a Windows 11 build
are identical to the loader. There is nothing in the bytes to read, so the supported-Windows set is the uploader's
declaration, enforced only by the console form, the CLI (`--product`) and the contract. This is written into the
`package-upload` schema's description so it is not mistaken for a verified fact.

**A cabinet that has not reported its Windows is still offered the package.** When a cabinet has no capability report its
Windows is unknown, so there is no product to rule it out and it stays applicable — it is never stranded. This mirrors how an
unreported architecture is treated as `windows-x64`, and how operations a cabinet has not reported are held to the
pre-report default set rather than refused. The default is flagged in `docs/spec/09-open-decisions.md` for the owner to
override (e.g. to skip unknown-Windows cabinets instead) before the milestone ships. The check only tells Windows 10 and 11
apart — the one distinction the declaration is about — so a cabinet that reports `windowsServer` or `other` has no client
version to rule it out and is still offered the package, the same as an unreported one. (The CI cabinet runs on Windows
Server, which is why offering it rather than stranding it is the behaviour the end-to-end install path needs.)

**Proof.** `server/test/capabilities.test.ts`: `shortfall` returns null for a matching or unreported cabinet and a reason for
a `windows11` cabinet against a Windows-10-only package and nothing for a `windowsServer` or unreported one, with the agent's
own capability shortfall still taking precedence; a Windows-10-only package rollout leaves out the Windows 11 cabinet (counted as 1 not applicable),
keeps the Windows 10 and the unreported cabinets, and refuses a Windows 11 canary; a direct `package.install` onto a Windows
11 cabinet is refused and nothing is queued; the store rejects a package that supports neither version. `server/test/writes.test.ts`
and the `package-upload` contract examples reject an empty set and a `windowsServer` value. All server, console and contract
suites pass.

**Alternative.** Putting the field on agent releases as well (the broader reading of plan decision 10), rejected above as
describing a distinction agent releases do not have; and verifying the Windows version from the package bytes, impossible
because Windows 10 and 11 binaries are the same.

---

## D176. The console loads one landing shell, and every other page as its own route chunk (2026-12-03)

**Decision.** `console/src/App.tsx` statically imported almost every page, so the entry bundle carried the whole console.
Now only the shell (router, session, layout, sign-in) and the fleet landing (`FleetHome`, extracted into its own light
module `console/src/pages/FleetHome.tsx`) are eager; every other page — client/site detail, the cabinet pages, and all the
admin, alerts, approvals, baselines, actions, fleet-operations and demo pages — is a `lazy(() => import())` route chunk
loaded on navigation. `FleetHome` was split out of `Fleet.tsx` so the landing no longer drags the client/site editors
(firewall policy, sync, scanner, device settings, network diagnosis, the watched-services and time-zone editors) into the
first paint; those now ship in the `Fleet` chunk, which loads when a client or site page is opened, and also with a cabinet
tab or the admin home (its install-token, pending-cabinet and scanner pages), since those chunks import `Fleet` for the shared editors.
It stays out of the first paint, which is the point.

**Why.** First paint downloaded, parsed and compiled every page whether or not it was ever visited.

**Recovery.** With every route lazy, any page can now fail to load if its chunk request fails (a network blip, or a stale
chunk name after a deploy). React caches a rejected `lazy()` import and throws it on every later render, so the error
boundary's old soft reset re-rendered straight back into the same rejection. The boundary's "Try again" now reloads the
page, which fetches a fresh `index.html` with current chunk names and a clean module graph. Before this change only four
pages were lazy, so this failure mode was rare; now it is every page, which is why the recovery had to be fixed in the same
change.

**Measured** (production `vite build`, raw / gzip):
- Entry chunk `index`: **703 KB → 317 KB** raw, **189 KB → 99 KB** gzip.
- First-paint JS (entry + the shared `ui` chunk the shell pulls in): **~189 KB → ~119 KB** gzip, about **1.6x fewer bytes**
  and ~1.8x less to parse.
- What used to be in the entry is now ~45 route chunks loaded on demand, among them `CabinetPage` (192 KB), `Fleet`
  (65 KB), `Crashes` (39 KB) and `Admin` (37 KB).

**Alternative.** Lazy-loading `FleetHome` too, for a smaller entry still. Rejected: it is the signed-in landing, so a
loading flash on the first view is a worse trade than the few KB saved. Splitting React into its own vendor chunk was also
considered and left out: it does not reduce first-paint bytes (React still loads), only repeat-visit caching, and is a
separate change.

**Proof.** `console/test/code-split.test.ts` reads the component names out of the route dispatch itself (not a fixed list)
and asserts every one is a `lazy()` chunk and not statically imported, except the eager landing `FleetHome`, which must be
the reverse; and that `FleetHome.tsx` imports none of the client/site editors. Reverting any routed page to a static import
turns the first assertion red; pulling a heavy editor back into `FleetHome` turns the second red.
`server/test/console-code-split-e2e.test.ts` fails the Baselines chunk request in the browser, confirms the error page
appears instead of the route, then — with the chunk served — clicks "Try again" and waits for the page to render, which
fails against the old soft-reset boundary.

---

## D175. Test databases are restored from a migrated template, not migrated one by one (2026-12-03)

**Decision.** `server/test/database.ts` builds each test database by `RESTORE`ing a backup of a template database instead of
replaying every migration. The first process to need a database builds the template once (create, migrate, add the
`cabinet_app_test` login and role, back it up to the instance data directory), serialised across processes by
`sp_getapplock` on `test-template:<migration hash>`; everyone else finds it ready and restores from the backup. The template
name and backup carry a 12-character hash of the migration set plus a build version, so a changed migration or a change to the
build code builds a fresh template rather than reusing a stale one. `createTestDatabase({ fresh: true })` keeps the old replay
path for the guard test below. Test concurrency stays at 2, unchanged.

**Why.** Running all ~44 migrations per database dominated per-file setup. Restoring a backup does the schema work once.
Measured against SQL Server on four shared cores: per-file setup 1.7-4.5s down to ~0.45s (one `RESTORE`), which is the inner
dev loop a person actually hits iterating on a single file. On a 20-file DB-heavy batch at the committed `--test-concurrency=2`,
wall time went 89s to 77s (~13%), the CI-realistic figure. Full-suite wall time is dominated by test execution against the
shared SQL container, not by database setup, so the batch gain is modest; the single-file gain is the larger, cleaner win.

**Alternative.** Raising `--test-concurrency` from 2 to 4 took the same batch to 64s locally, but GitHub-hosted runners are
commonly two cores, where over-subscribing the SQL container risks deadlocks and lock timeouts. Rejected for the committed
script: a local-only gain is not worth a CI flake. Concurrency is left at 2 and the template, which is portable across core
counts, is the only change.

**Residual risk.** The template could drift from a true migration run and hide the drift behind the speed-up. The guard test
closes this: it fingerprints a restored database against one built by replaying every migration and fails on any difference.

**Proof.** `server/test/test-template.test.ts`: a database restored from the template has a schema and seed-row fingerprint
identical to one built by running every migration (columns, indexes with auto-named constraints canonicalised, foreign keys,
checks, procedures/triggers/functions/views, and per-table row counts), and the `cabinet_app_test` login can read and write
its tables on a restored database through the `cabinet_app` role.
Proven by making the template build diverge: with `buildTemplate` applying only the first three migrations, the schema
assertion goes red (the restored schema matches a full migration run); with it restored the file is green at 2 of 2. Reverting
`database.ts` to the replay path proves nothing: the full revert does not compile (TS2554 at `test/test-template.test.ts:28`),
and keeping the `fresh` seam makes both sides replay, which the run shows green.

## D174. Running an action on one cabinet, with the two action races closed (2026-12-02)

Plan section 2.2, the first slice: running a signed action on one cabinet. Running on a site, client or the fleet goes through the
batch engine (section 3) and is the next slice. This PR also closes the two races the owner flagged on D173 (#367): a per-series
application lock serializes signing and new-version numbering within a series, so an older waiting version cannot interleave past a
newer signed one, and two proposals against one series cannot collide on the version index.

**What is built:**
- **The run** (`services/action-runs.ts`): the signed action is resolved (a proposed or retired one cannot run), its values are
  checked against its declared parameters, every step is bound, and the cabinet is checked for every step's operation before the
  first is sent. The steps are then issued one at a time; the next is sent when the last answers, and a failure, refusal or timeout
  stops the run there, naming the step.
- **Ability and approval:** running needs Run read / change / high-risk actions by the action's risk, scoped to the cabinet's
  client. The approval table is the rollout one (D169): a Tier 1 running a change or high-risk action waits for a Tier 2 (a new
  `actionRun` approval kind) unless they hold the matching skip-approval ability; a Tier 2 (the approver) and an Admin run it
  directly. A read action never waits and runs even while writes are paused (reads keep working during a pause). The approval
  executes the run in the requester's name, re-checking the ability at execution.
- **The approved-programs list still guards service control:** `service.control` and `service.setStartType` steps reach only what
  the cabinet's approved list names, the same guard a single command applies.
- **Write rules:** the run counts as one write against the hourly limit (its step commands share the run id as their bulk id), and
  the write pause, read-only cabinet and paused-client rules apply, checked once before the first step.
- **Progression without a slow poll:** a step's result, once recorded, sends the next step (a hook in `storeResult` reached by a
  dynamic import, so the module graph stays acyclic); a minute sweep (`checkActionRuns`) is the safety net and the timeout path.
  Step commands are issued through `commands.ts` (`queueActionRunStep`), so the owning module writes the `commands` table.
- **The console:** an Actions tab on the cabinet view lists the signed actions, runs one with its typed values confirmed by a
  step-up code, says "waiting for approval" on a 202, and shows each run's steps as they answer (polling while one runs).
- Migration `0050_action_runs`: `action_runs` (platform) and `action_run_targets` (client), mirroring rollouts/rollout_targets;
  the `approval_requests` kind constraint gains `actionRun`. A retention prune removes finished runs with the jobs cutoff.

**Different from the plan, and why:**
- **One cabinet, not yet the site/client/fleet batch.** The cabinet and site views need the single-cabinet run first; the batch
  run reuses section 3 and is the next slice. 2.2's own test list is single-cabinet-expressible and is covered here.
- **No new abilities:** running reuses the Run read / change / high-risk actions and skip-approval abilities already granted
  since D168, so an action's risk alone decides who may run it and whether it waits.
- **The ability replaces the per-operation minimum role, with one exception.** A grant lets a lower role run an operation its
  own rank could not (a Tier 1 with Run high-risk actions runs a step whose single-command path needs Tier 2), as the owner asked.
  The one guard that stays whatever the grant is shutting a cabinet down: `system.restart` with `mode: "shutdown"` is Admin-only on
  this path too. The run issues its steps through the shared `serverFilled` (console-commands.ts), so the package hash, firewall
  profiles, scanner IDs and sync-cabinet address a single command gets are filled the same way and the two paths cannot drift.

**Proof:**
- `server/test/action-runs.test.ts` (6): steps run in order; a refused step fails the run naming it; values are checked before
  anything is sent; a retired or unsigned action cannot run and an unsupported step is refused before the first command; running
  needs the ability for the risk; a Tier 1 without the skip ability waits for approval and the Tier 2's approval runs it in the
  Tier 1's name.
- `server/test/console-action-run-e2e.test.ts`: an Admin runs an action from the cabinet view and watches its steps answer.
- The two race fixes each go red when reverted (the per-series lock removed, the signing interleaves; proved against the D173 tests).

---

## D173. Actions: an Admin builds a support task from fixed operations, and a second Admin signs it (2026-12-01)

Plan section 2.1. Running actions (2.2) is the next PR. This PR also carries the review fix for #366 (D172), which reached that
branch just after it merged: a stopped rollout's change still in flight keeps its sync group busy, and `--pilot` can be repeated.

**What is built:**
- **Admin › Actions** lists every action with its version, derived risk, state and who built and signed it.
- **The builder:** a name, a description, up to eight typed parameters and up to ten steps.
  - Each step picks an operation, grouped into reads and changes with each change's risk shown.
  - Each field is fixed or taken from a parameter; only parameters of a fitting kind are offered.
  - Steps move up and down, and the page shows the risk the steps will have.
- **The server checks everything** (`services/actions.ts`):
  - the operation is one an action may use;
  - every bound parameter exists and every declared one is used;
  - a service, adapter or package field takes only that kind of parameter, and an adapter is never fixed;
  - each step fits its operation's own schema with every possible value of each parameter;
  - a fixed package is an approved library package.
  Each refusal says which parameter or step is at fault (`invalid_action`).
- **Risk is derived:** high where the single-cabinet path asks for a code (`needsCode`), a change where it asks for a click,
  otherwise read only. The action takes its highest step's. A body that declares a risk is refused by the contract.
- **Signing:** a second Admin signs or rejects with a reason and a code bound to that decision (`action.decide`). A new version
  takes over only once signed; the old one is then superseded. Retiring takes a code (`action.retire`). Names are unique among
  signed actions, whatever the letter case, held by a filtered unique index as well as the check.
- **The builder's fields come from the contracts.** The server reads each operation's parameter schema and serves the field list
  (`/api/admin/actions/catalog`), so the console holds no copy of the catalog.
- Migration `0049_actions`: one row per version, grouped by series; at most one signed version per series.

**Different from the plan, and why:**
- **No per-step fleet-wide declaration.** Decision 1 already stops every change at one client, so fleet-wide simply means read only.
- **Not offered yet:** a fixed IP address, ending a process, a structured firewall rule, firewall restore, and uninstalling an
  update or a driver. They need a value one cabinet has or a structure the builder does not edit, and stay on the cabinet's pages.
- **Only Admins see actions** until 2.2 adds the runners' view.
- **Values are tried one parameter at a time**, not in every combination, so the check stays linear. A combination that is wrong
  only together is refused when the action runs, where the real values are checked against the operation's schema, and again
  by the agent.
- **No pruning:** Admins write a handful of rows, and each version must stay readable for the runs that will name it.

**Proof:**
- `server/test/actions.test.ts`, seven tests. Each was shown red with one piece reverted:
  - the risk derivation;
  - checking every parameter value;
  - the no-self-signing check;
  - superseding the old version;
  - the name check;
  - the fixed-adapter refusal;
  - the allowed-operation list;
  - the Admin-only routes;
  - the newest-version check;
  - a retired action taking a new version;
  - the reason on an invalid step's refusal.
- `console/test/actions.test.ts`, four tests of the builder's body, fitting parameters, preview and round trip.
- `server/test/console-action-builder-e2e.test.ts`: one Admin builds an action by clicking (parameters, steps, binding, reordering), and
  a second Admin signs it in the browser with a reason and a code.

---

## D172. One batch engine: several canaries that must all succeed, sync cabinets first, one change per sync group (2026-12-01)

Plan section 3, first part. It also rebuilds the owner's draft #360 (D166), which is closed unmerged (the owner's choice, 2026-12-01).

**What is built:**
- **Canaries** (D166): `pilotCabinetIds`, one to twenty, replaces `pilotCabinetId` in both start bodies, the console and the command
  line (`--pilot` repeated). A repeat in another letter case is refused (`duplicate_row`). Each refusal names the cabinet.
- **A canary is never released by being skipped.** Batch 1 advances only when every canary has succeeded. A failure, a refusal or a
  skip in batch 1 pauses the rollout at once, naming the canary, whatever the failure limit. An offline canary is not skipped after
  the offline day; the rollout waits for it. A resume accepts what paused it, as before. `package-rollouts.test.ts` proved the
  opposite (an offline canary released batch 2), so that test now proves this.
- **Sync cabinets first** (owner decision 3), for agent upgrades and library packages:
  - the plan puts each sync cabinet in a batch no later than its satellites, for set batches and the default four alike;
  - a satellite is sent nothing until its sync cabinet in the same rollout has succeeded and is in contact again;
  - a satellite whose sync cabinet failed or was skipped is skipped, saying why;
  - a satellite canary whose sync cabinet is in the rollout but not a canary is refused at the start (`canary_behind_sync`).
  Fleet jobs keep their sync-last rule and its test, as the plan says.
- **One change per sync group at a time.** A sync group is a sync cabinet and its linked satellites; any other cabinet is a group of
  its own. A cabinet is not sent a change while another rollout has one in flight in its group. An application lock per group,
  taken before the change is sent, covers two servers deciding at the same moment. A heartbeat never waits for that lock: if the
  minute's check holds it, the cabinet is offered nothing that time and asks again at its next heartbeat. "In flight" is the work
  itself, not the rollout's state: a stopped rollout's install still queued and unexpired, or delivered and not yet answered, and a
  stopped agent rollout's offer within its 30-minute outcome window, keep the group busy (the owner's review of #366).
- **A batch that ends below its rate pauses.** With nothing left to hear from and a new failure inside the limit, the batch would
  otherwise wait for good. It now pauses, naming the batch and its count, and a resume accepts it.
- **The scoped rollout list is one query.** The client scope is applied in SQL before the newest 100 are taken, so a person scoped to
  one client sees that client's rollouts however many newer ones exist. A rollout's page is fetched by its ID with the same filter.
- **The console** picks canaries one by one into a list, and says "waiting for approval" when the server answers 202 instead of
  calling it started (the owner's note on `Upgrades.tsx:216`).

**Different from the plan, and why:**
- **A sync cabinet outside the rollout creates no dependency.** The plan refuses a satellite canary whose sync cabinet is "in a later
  batch, or outside the target". Refusing the second would make a one-cabinet job on a satellite impossible, which the plan's own
  test list requires to complete alone. A sync cabinet outside the rollout is not being changed, so nothing waits for it.
- **"With its kept services running"** waits for the service list (plan section 5). Until then "back" means in contact again.
- **Serialization is per sync group, between rollouts.** Fleet jobs and actions join it when section 2 builds them.
- **No separate canary list in the rollout's detail.** #360 returned one, but each target already carries its batch, so it repeated them.
- **No migration.** #360 added column `pilot_cabinet_ids` (migration 0045). The canaries are the rollout's batch 1 targets, which
  are already stored, so the column would only repeat them.
- **Maintenance windows and Windows 10/11 applicability** stay for the plan items that build them (restart windows and the library).

**Proof** (`server/test/batch-engine.test.ts`, fourteen tests; each listed red with the named code reverted):
- several canaries: batch 2 waits for both, one failing pauses by name, a resume releases batch 2 (red without the batch 1 rule);
- the canary list's refusals, each naming the cabinet;
- an offline agent canary is not skipped after the offline day (red with the offline skip applied to batch 1 again);
- a sync cabinet is never planned after its satellites, with an in-office satellite (red with the ordering removed);
- satellites wait until their sync cabinet succeeded and is back (red without the hold);
- a satellite canary needs its sync cabinet as a canary, and alone it completes (red without the start check);
- satellites behind a failed sync cabinet are skipped and the batch pauses below its rate (red without either);
- an agent rollout and a package rollout never change one sync group at once, in either order (red without the group check);
- a heartbeat does not wait on a group lock another transaction holds (red when it waits);
- a stopped rollout's live install, and a stopped agent rollout's recent offer, still hold the group (red keyed on the rollout's state);
- the command line takes several canaries with a repeated `--pilot` (red with the single-value option);
- a paused rollout sends nothing; the rate and limit at exact equality, and no batch after an automatic pause;
- a scoped person sees an older rollout behind 120 newer fleet rollouts (red with the old filter after the newest 100).

---

## D171. The rollout pages show a person only the clients they may run rollouts for (2026-11-30)

**What was wrong** (the review of #364): since D168 the rollout list, a rollout's page and the upgrade candidates took
anyone holding Run rollouts for any client, and each returned every client's rows. A person granted one client could
read every other client's rollouts and cabinets. The console hid those pages below Admin; the server did not.

**What changed:**
- **The scope:** `grantedClients` gives the clients a person holds an ability for: every client for an Admin or a
  grant for every client, else the named ones.
- **The rollout list and a rollout's page:** `rolloutsInScope` keeps only the rollouts whose target's clients are all
  in that scope. A fleet rollout, or one reaching another client, is never shown; its page answers 404.
- **The upgrade candidates:** filtered to the scope's clients in SQL. No grant shows nothing.
- **An Admin** still sees everything, as before.

**Proven:**
- **`grants.test.ts`:** a Tier 1 granted one client sees that client's rollout, not another client's or the fleet's,
  and only that client's cabinet as a candidate. An empty scope gives no cabinets, and an Admin's scope is every
  client.
- **`admin.test.ts`**, over HTTP: the candidates route gives the granted client's cabinet and never another
  client's, while an Admin sees both.
- **Without the scoping:** both tests fail (29 pass, 2 fail). Restored, the grants, admin, approvals and upgrades
  files are 54 tests, 52 pass, 2 skipped (they need the agent build).

---

## D170. Approvals leave the top bar, and a request is checked against its target's clients when it is asked (2026-11-30)

**What was wrong** (#363, merged):
- **The top bar:** the console added an Approvals link to it. That widened the bar past 1280 px. Every page
  then scrolled sideways, and three browser checks failed at ebc67f0: `console-crawl-e2e`, `console-screens-e2e` and
  `console-widths-e2e`, at 86 px over.
  - CI reported it at 86 px over at 1280 px; the same failure reproduces here (see Proven).
- **Asking out of scope:** the rollout routes let anyone who held Run rollouts for any client file a request for any
  other client. It failed only once approved, when the start checked the scope (the reviewer's note on #363). Nothing
  out of scope ran, but the queue held requests nobody could carry out.

**What changed:**
- **The links:** the top bar no longer carries Approvals. Each waiting request's pop-up has Review and All requests,
  and the Account page links to Approval requests for everyone.
- **The scope check:** `requestApproval` checks the ability the work needs (Run rollouts for both rollout kinds) with
  `holds` for every client the target reaches before it stores anything. A request out of scope is refused
  `ability_required` and nothing is queued.

**Proven:**
- **`approvals.test.ts`:** a Tier 1 with Run rollouts for Alpha is refused for Bravo, with no request stored, and
  still asks for Alpha. Without the check that test fails (8 pass, 1 fail); with it, `approvals` and `admin` are 34
  of 34. The test asking for a client-wide denial now grants its Tier 2 Run rollouts first, as a real request needs.
- **Browser:** at this head `console-widths-e2e` passes (1 of 1, 86 s) and `console-approvals-e2e` passes (1 of 1, 7 s).
  Putting the top-bar Approvals link back and rebuilding the console reproduces the failure the change fixes: at 1280 px
  every page measured 1366 px wide, 86 px over, the figure CI reported.

---

## D169. Approval requests: a Tier 2 decides, with a reason and a code, before a Tier 1's rollout starts (2026-11-30)

**What needs approval** (plan item 1.2, the owner's standing instruction: the recommended choice):
- It applies only to the kinds of work the plan adds: rollouts, library packages, actions and SQL. A single cabinet
  command Tier 1 runs today is unchanged, so nobody's daily work changes.
- It is needed when a Tier 1 starts such work without the skip-approval ability for its risk level, or when anyone
  below Admin starts it for a whole client or the fleet.
- An Admin's own work never waits. This is a deviation from the plan's "client-wide or fleet-wide always", recorded
  here: a one-Admin deployment would otherwise deadlock, and an Admin's work already takes a code, a canary and
  the automatic pause.
- Rollouts are the first work it covers. The table is `approvalRequired` in `services/approvals.ts`.
- A skip-approval ability counts only for the clients it was granted for. `needsApproval` checks it with `holds` for every
  client the work reaches, as `runRollouts` is checked, so a skip for one client never lifts the approval at another.
- The requester's and decider's reasons may run over several lines (tab, newline and carriage return are allowed;
  markup and other control characters are not), matching the form's multi-line box.

**What changed:**
- **The request:** the rollout routes answer 202 with an `approvalId` instead of starting anything when approval is
  needed.
  - The requester's own code is still consumed at that moment.
  - The request keeps its exact body, a digest of that body with every cabinet the target reaches and each one's
    role, a summary, the cabinet and sync counts, the risk and the requester's optional reason (new `reason` field on
    both rollout starts).
  - Migration 0048 adds `approval_requests`.
- **The decision:** `POST /api/approvals/:id/decide` (Tier 2 and up, contract `approval-decide`). It takes approve or
  deny, a required reason, and the decider's own code bound to that exact decision.
  - Nobody decides their own request, in the service and by a database check.
  - In the first 5 minutes only a Tier 2 may decide; an Admin is refused `approval_not_yet` until the request has
    gone to Admins.
  - After 30 minutes it lapses.
  - The decision locks the row, so two deciders at once start one rollout.
- **Approving:**
  - The digest is computed again first. A site that gained or lost a cabinet, or a role that changed, makes the
    request `stale`, and nothing starts.
  - Otherwise the rollout starts in the requester's name with the approval as its authority. Every check a direct
    start makes runs again, the requester's ability among them.
  - A refusal there ends the request `failed`, with the reason given to the requester.
  - The audit shows each step: `approval.request`, then `approval.approved`, `approval.denied`, `approval.stale`,
    `approval.executed`, `approval.failed` or `approval.expired`, and the rollout's own entry names the approval.
- **The minute's sweep:** lapsed requests expire, and those 5 minutes old are passed to Admins. Closed requests are
  pruned with the job retention.
- **The live stream:** an `approval` event goes to every Tier 2 and Admin and to the person who asked. It carries only
  the request's id, state and risk. Nobody else is told, and no parameter or target travels on the stream; the
  pages read the request from the server.
- **The console:**
  - **The pop-up:** for every Tier 2 and Admin, it lists each waiting request (summary, who asked, what it reaches,
    their reason) on every page until it is decided. It has no dismiss button, and its sound plays once per person
    per request, across tabs (only the request id is kept in the browser).
  - **The requester:** sees the decision and its reason as a notice.
  - **Approvals:** a page lists open and recent requests. A request's page shows exactly what runs, and Approve or
    Deny with a required reason and a code.
  - Errors `approval_closed` and `approval_not_yet` have their explanations.
- **From the #362 review:** a grant list naming one client twice is now refused `grant_listed_twice` with its own
  explanation, not `duplicate_row`, whose words are the fleet import's. The over-HTTP duplicate test uses a client
  id that always has a letter in it.

**Proven:**
- **`server/test/approvals.test.ts`** (8 tests):
  - the decision table;
  - a skip granted for one client lifts the approval there and not at another client, not for high-risk work, and
    not for work reaching both;
  - a Tier 1 request starts nothing until a Tier 2 approves, and then starts in the requester's name, linked to the
    request; the requester sees their own request and another Tier 1 sees nothing;
  - a denial carries its reason, and no self-decision;
  - an Admin is refused before the 5 minutes and allowed after, and a code for another decision is refused;
  - a site that gained a cabinet makes the request stale, and a lapsed request cannot be decided;
  - two approvals at once start one rollout;
  - a grant withdrawn meanwhile ends the request `failed`, with nothing started.
- **`notifications.test.ts`:** the stream event reaches Tier 2, Admin and the requester with only its id, state and
  risk, and no other Tier 1.
- **`admin.test.ts`**, over HTTP: 202 with an approval, nothing started, a Tier 1 refused at the decision route, and a
  decision without a reason refused.
- **Browser:** `console-approvals-e2e` shows the pop-up staying across pages, then reviewing, approving with a reason
  and a code, the rollout starting, and the pop-up clearing.
- **Console:** `console/test/approvals.test.ts`.

---

## D168. Abilities an Admin grants, for every client or named ones, with Run rollouts as the first one checked (2026-11-30)

**What changed** (plan item 1.1):
- **The abilities:** eleven, in the contracts (`common.schema.json` `ability`):
  - run rollouts; configure cabinets; change roles and hand over sync; send library packages;
  - run read, change and high-risk actions;
  - run SQL reads and changes;
  - run changes, and high-risk work, without approval.

  An Admin holds every one for every client. A grant is one ability for one client, or for every client.
- **The store:** migration 0047 adds `user_grants`, keyed by person, ability and client, with "every client" as its own
  key. `services/grants.ts` owns it.
- **Setting them:** an Admin replaces a person's whole list at once (`PUT /api/admin/users/:id/grants`, contract
  `user-grants-set`):
  - confirmed with a code bound to that exact list;
  - each client must exist, and a deleted account is refused;
  - a list naming one ability for one client twice, in any letter case, is refused `grant_listed_twice` (400, D169);
  - the before and after are audited.

  Anyone signed in reads their own abilities (`GET /api/me/abilities`).
- **Checking them:** `holds` is true for an Admin, for a grant for every client, or when every client the work reaches
  is covered. An empty scope, a disabled account or another client's grant is not enough.
- **Run rollouts**, the first ability enforced:
  - the rollout routes take any signed-in person who holds it, no longer only Admins;
  - starting, pausing, resuming and stopping a rollout each check it for the rollout's target clients: the client,
    the site's client, the chosen cabinets' clients, or every client for the fleet;
  - release upload and the in-office flag stay Admin only.
- **Withdrawal reaches running work:** every place a rollout can advance checks that its starter still holds the
  ability for its target. If not, the rollout pauses itself, saying why, before another batch is sent. Those places
  are the batch evaluation (reached from each recorded outcome as well as from the minute's check) and the sending
  of a package batch.
- **The console:** a person's page (Admin › Users › name) has an Abilities table: per ability, not granted, every
  client, or chosen clients, saved with a code. `ability_required` has its explanation.
- **Also:** the approved-programs browser test read a request's response with no rejection handler, so a response
  pending when the page closed failed the test on a loaded runner (#361's hosted run). It now ignores that rejection.

**Why a grant per client and not per site:** a client is where the owner draws the line for SQL and change actions
(D167 decision 1), and every target resolves to its clients. Per-site grants can be added as a key later.

**Why replace the whole list:** the code confirms exactly what the person will hold, and the audit shows the
before and after in one entry.

**Proven:**
- **`server/test/grants.test.ts`** (4 tests):
  - the scope rule: client, every client, upper-case ids, an empty scope, another ability, a disabled account, and an
    Admin holding everything;
  - setting: a code for another list refused, an unknown client refused, a deleted account refused, a client named
    twice in two letter cases refused, and replacement;
    the contract refuses `admin` as an ability and a path as a client id;
  - a Tier 1 granted one client starts and pauses a rollout there, but not at another client's site or the fleet, and
    cannot resume it once withdrawn;
  - a withdrawn grant pauses a running rollout before its second batch: only the canary's install was ever sent.
- **`admin.test.ts`**, over HTTP:
  - the routes refuse without the ability and allow with it;
  - a person cannot grant themselves anything;
  - an unknown ability is refused, and so is a code confirmed for another list;
  - the grant and its withdrawal are audited.
- **Browser:** `console-grants-e2e` grants Run rollouts for one client on the page with a code, and the grant is saved.
- **Console:** `console/test/abilities.test.ts`.

---

## D167. The approved plan, and capability reporting as its first item (2026-11-30)

D166 was draft PR #360 (several canaries), so this entry takes the next number; #360 was rebuilt in D172.

**The plan:** the owner approved the revised plan to completion on 2026-11-30 with eleven decisions: fleet-wide targets
only for upgrades, packages, Windows updates and read-only actions; several canaries (#360); sync first for anything
that restarts a cabinet and sync last for link-changing configuration; nothing stored about cases (Salesforce holds
them); data-only file packages plus a managed configuration file class; no email; connectivity checks in place of
packet capture; TPM keys with a software fallback; emergency offline access deferred; Windows 10 and 11, 32-bit and
64-bit applicability; automated tests in the repository. `docs/platform/plan-to-completion.md` is replaced by it, with
the old plan's unscheduled sections carried at its end. CONTRIBUTING.md was dropped from `main` (`7c7046d`); the PR
rule it held, one feature per PR, is in the plan.

**What changed** (plan item 0):
- **The report:** the agent builds one capability report at start-up: the catalog operations its network process has
  a handler for, the package types it installs, its Windows product, build and revision (registry `CurrentBuild`,
  `UBR`, `InstallationType`; build 22000 and later is Windows 11) and its architecture.
- **The digest:** every heartbeat carries `capabilityDigest`. It is the configuration hash (D35's canonical JSON) of
  the report written as items: architecture, os, and one item per operation and package type. Both sides reuse
  the existing hash code, and `contracts/vectors/capability-digest-vectors.json` holds the shared vectors.
- **The exchange:** the server answers `capabilitiesWanted: true` when it holds no report with that digest for that
  agent version, and only to an agent that sent a digest. The agent sends the full report with its next heartbeat,
  early. The server recomputes the digest and keeps the report (migration 0046, `cabinet_capabilities`, one row per
  cabinet) only when it matches. A report is used only while the latest heartbeat still announces its digest, for
  exactly its agent version (compared byte for byte, not by the database's case-insensitive collation). While a new
  report is awaited the cabinet is held to the unreported rule.
- **The preflight:** `capabilities.ts` holds the rule. A cabinet with a report is held to it; one without is held to
  the operations and package types every agent had before reports began (`UNREPORTED_OPERATIONS`, the catalog as it
  stood), so the fleet as deployed behaves exactly as before.
  - A single or bulk command outside the report is refused `operation_unsupported` (409) before it is queued.
  - A fleet job skips the cabinet as "Not applicable", with the reason, when it plans and again before each batch.
  - The firewall bulk preview and apply both leave it out and count it the same way, so the 200-cabinet limit and
    the confirmation count only the cabinets that will be changed.
  - Every bulk path reads the report again as it queues each command. A cabinet that stopped supporting the work
    since the plan was made is skipped with the reason; the queue never throws for it.
  - A package rollout leaves out targets that cannot install the package's type, records how many in its plan and
    list, and refuses a first cabinet that cannot. A target whose report changes during the rollout is skipped as not
    applicable before its batch is sent.
- **The console:** the cabinet page shows "Windows" (product, build, architecture) and "Agent can run" (operation
  count and package types), or says the agent has not reported.

**Why a digest and not the report every time:** at 10,000 cabinets a 3 KB report every 5 minutes is about 100 KB a
second of JSON parsed and compared for nothing. A 64-character digest costs one indexed read. The report crosses the
wire once per agent version or Windows update.

**Why the frozen list and not "unknown means refuse":** every cabinet in the field runs an agent that sends no digest.
Refusing them would stop the fleet; the list is exactly what they can do.

**Size:** one row per cabinet, at most 16 KB by its check and about 3 KB in practice, so 30 MB at 10,000 cabinets. It
is replaced, never appended, so it needs no pruning.

**Proven:**
- **Server:** `server/test/capabilities.test.ts` (10 tests; with `shortfall` returning null, 8 fail) and one test added to `agent-api.test.ts`. They cover:
  - the digest against every shared vector;
  - the rule for reported and unreported cabinets;
  - a refused command that queues nothing, and a stale report ignored after an upgrade;
  - the cabinet details;
  - a package rollout that leaves out a cabinet without MSI support and refuses it as first cabinet;
  - a target whose new report drops the package type mid-rollout, skipped and sent nothing;
  - a fleet job's not-applicable skip;
  - a replaced report not served while its successor is awaited, and an agent version differing only in case;
  - a bulk command that is not queued and says why;
  - the firewall bulk preview and apply counting a left-out cabinet the same way;
  - over the agent API: asked until stored, a mismatched report not kept, asked again after an upgrade, and an
    operation outside the catalog refused by the contract.
- **Browser:** `console-baselines-e2e` now reads the Windows line before and after a report.
- **Contracts:** 7 new hostile heartbeat examples.
- **Console:** `console/test/capabilities.test.ts`.
- **Agent:** `CapabilityReportTests` (the vectors, ordering, Windows 10 and 11 by build) and two loop tests: the
  digest on every heartbeat, the report only after it is asked for, nothing from an agent given no report.
- **Not built here:** the agent's tests run on Windows CI only. This container's NuGet cannot check package
  revocation, and that check is not relaxed.

---

## D166. Batch 1 can name several canary cabinets (2026-11-30, built 2026-12-01 in D172)

The owner's draft #360, rebuilt in the batch engine PR (D172) and closed unmerged. Agent and package rollouts take one to twenty
distinct canary cabinet IDs, each one of the cabinets the rollout is for. Batch 1 is exactly those cabinets, and every one must
succeed before batch 2 starts. A failure or refusal in batch 1 pauses the rollout at once, naming the cabinet. An offline canary
must return and succeed before the rollout advances; it is never skipped. Later batches use the success rate and failure limit set.
The list is not stored on its own: it is the rollout's batch 1, so #360's migration 0045 is not needed.

---

## D165. A change watch across the fleet, the library beyond drivers, a prune pass, and one feature per PR (2026-11-26)

This entry plans the work; nothing is built by it. It rides #356, which already changes the plan (one feature per PR, below).

**Asked by the owner, 2026-11-26:**
- "detect issues across the fleet ... say we pushed an update and now cabinets that got it are having certain issues, it should report
  them and provide a report of the issue"; "it should look at things like updates or software rollouts", researched in depth;
- the software library should "work for more than just drivers, like a file transfer";
- "remove anything we don't need, like those generated files", and prune old, stale and historical traces;
- consolidate PRs: a small issue goes into the earlier PR it belongs to, not a new one.

**The change watch (plan item 2.15), from what the research found:**
- **Correlate each fault with the changes the faulty cabinets received.** Azure's Gandalf (NSDI 2020) correlates each fault signal,
  by place and by time, with every rollout in progress, and halts the rollout it blames. The platform knows which cabinets got which
  change and when, so the correlation is exact, not inferred.
- **Compare with cabinets that did not change, over the same hours.** Google and Waze's canary guidance compares the canary with a
  baseline running the old version at the same time, not with history. Here that baseline is the target's cabinets not yet reached.
  The changed cabinets' own 7 days before is the second comparison, so a problem they already had is not blamed on the change.
- **A simple test, explained in its report.** Kayenta's judge favours tests that are simple to interpret. Its Mann-Whitney test is
  for latency-like series; here the question is whether a cabinet has the problem or not, in groups of a few to a few hundred
  cabinets, so the test is Fisher's exact test, one-sided, on a two-by-two count. It needs no dependency and stays exact at small
  counts. The cut is p below 0.01, divided across the signals watched. D22's margin still applies, so a large fleet cannot raise a
  pattern on a trivially small difference.
- **Pause first, then report.** As Google Play's halt and Gandalf's no-go, the rollout stops reaching more cabinets and the ones that
  have it keep it. Pausing is reversible; resuming takes a person.
- **Rejected:** a learned model, as Windows Update's safeguard holds use, because they need millions of devices. A fixed rate
  threshold is also rejected, because it fires on normal noise in a small batch and misses a doubling in a large one.

**The library beyond drivers (2.16 and 4.17):** "like a file transfer" is met inside the rules. The rules are CLAUDE.md, spec 00
and spec 02: files reach a cabinet only as approved library packages, verified on the cabinet.
- **A standalone Windows update** (`.msu`, Microsoft-signed), installed with `wusa.exe` by full path and fixed arguments.
- **A file package:** plain files for a destination named in the agent's protected configuration. It is signed with an offline
  platform library key applied by a second Admin, and is never run.
- **Still refused:** an arbitrary path, an unsigned file, a pull from a cabinet, EXE installers and scripts. Plain files have no
  publisher signature; the platform's own key, held offline like the release keys, takes the trusted publisher's place for them.
- **The spec text** changes in the PR that builds it.

**The prune pass (2.17):**
- `contracts/generated/ts/contracts.d.ts` is built, not committed;
- dead code, unused columns and settings, and stale docs are removed;
- every growing table is checked for its pruning;
- the security review covers the new paths.

**PRs from now:** one feature per PR. A fix or follow-up to a feature whose PR is open goes into that PR. CONTRIBUTING.md's "One
item, one PR" and the plan's rule say so. As the first use, 2.13 and 2.14 are one PR.

**Order:** 2.13 with 2.14, then 2.15, then 2.16, then 2.17.

---

## D164. A software-library package rolls out on the rollout engine (2026-11-26)

**What changed** (plan item 2.12, the second of D160's four):
- **The start:** `startPackageRollout` starts a rollout of one approved package with the same request as an agent rollout: a target,
  a canary, batches, the success rate and the failure limit. It is the route `POST /api/admin/package-rollouts`, with contract
  `package-rollout-start.schema.json`. Pause, resume and stop are the existing rollout routes.
- **Its cabinets:** the active cabinets of the target, whatever their agent version. The canary must be one of them.
- **Its commands:** each cabinet of a batch reached, in contact now, is sent `package.install`.
  - The package's type and hash come from the library, never from the request.
  - The command is in the starter's name, with the rollout's id as its bulk id.
  - The cabinet still checks the file's hash, signature and trusted publisher itself before anything runs.
  - A cabinet out of contact waits, and is skipped once offline for the whole batch, as in an agent rollout.
- **Outcomes:** a target's outcome is its command's: succeeded; refused by the cabinet (with the check that refused it); failed; or
  timed out when the command expired unanswered. The minute's rollout check reads them, then evaluates the rollout as for an agent:
  - the next batch waits for the success rate;
  - failures above the limit pause the rollout on their own, naming the batch.
- **The same safety controls as a fleet job:**
  - **At the start:** refused while writes are paused fleet-wide.
  - **The write limit:** the whole rollout counts once against the starter's hourly limit (its commands share one bulk id), and
    going over it pauses their writes.
  - **At each pass:** nothing is sent while writes are paused; nothing more once the starter can no longer make changes or the
    package is retired (the cabinets still waiting are closed with the reason); and a cabinet whose client is paused, or that is
    read-only or removed, is skipped with the reason.
- **Migration 0043:**
  - adds `rollouts.kind` (agent or package) and `rollouts.package_id`;
  - makes `version` and `architecture` null for a package rollout, with a check that each kind names only its own;
  - adds `rollout_targets.command_id`;
  - redefines the one-active key per kind. One package rollout and one agent rollout can be active at the same time; never two of
    the same kind.
- **Kept to the agent:** a heartbeat's offer, an agent's upgrade report and the 30-minute offer timeout apply only to agent
  rollouts. A package rollout never offers an agent version.
- **The list:** each rollout gives its kind and its package.

**Why one of each kind:** an agent upgrade and a driver rollout are separate work, and the owner wants both. Two package rollouts at
once would let two installs race on one cabinet.

**Not in this change:** the grantable permission (2.13; the route is Admin only for now) and the console's screen (2.14).

**Proven:** `server/test/package-rollouts.test.ts` (5 tests):
- **A site's package rollout:** the canary alone is sent its install first, with the library's type and hash, in the starter's name.
  Once it succeeds, the next batch's cabinets in contact are sent theirs; the offline one waits; the other site is sent nothing; and
  no agent version is offered to anyone.
- **A refusal:** the cabinet's own check refusing (`signature_invalid`) pauses the rollout, naming batch 1, recorded as refused with
  its check, and nothing more is sent.
- **Concurrency and refusals:**
  - an agent rollout and a package rollout run together, and a second package rollout is refused;
  - a retired, an uploaded or an unknown package is refused;
  - so is a canary outside the target, and a start while writes are paused. None starts anything.
- **A package retired mid-rollout:** it is sent no further, and the cabinets still waiting are closed saying so.
- **The contract** takes a package, a target and batches, and refuses a release's fields, a raw file, a path or SQL as the package,
  and a missing step-up.

**Red proof and the rest:** with #355's `rollouts.ts` the new test file cannot load: the functions it calls are not there. The 45 tests
of the upgrade, rollout-scope, database, ownership, migration, import-cycle and package-architecture files pass unchanged, with 2
skipped without the agent build, and the console's 141 pass.

---

## D163. The cabinet read-only flag defaults to 0 (2026-11-29)

**Decision.** Backfill missing `read_only` values to 0, require the flag on every cabinet and default it to 0.
Registration explicitly sets 0.

**Why.** The first attempt refused writes on NULL. The local gate failed six server tests because console
registration left the flag unset, blocking control writes and the write-volume alert.

**Proof.** `server/test/inherited-write-safety.test.ts` checks registration, refusal for read-only cabinets and the SQL column definition.

---

## D162. The write pause applies at issue and at lease (2026-11-29)

**Decision.** Apply fleet and client pauses when leasing commands to real cabinets as well as when issuing them.
Reads and simulated cabinets continue to receive commands. A queued write keeps its original expiry and waits for resume.

**Alternative.** Check only at issue (spec 05:28). This lets an already queued write reach an agent during a pause,
despite the promise in spec 05:154 that the pause takes effect at once.

**Proof.** `server/test/inherited-write-safety.test.ts` covers reads during a fleet pause, lease on resume with the
original expiry, client isolation and the simulation exemption.

---

## D161. An agent rollout has a target and the batches its starter sets (2026-11-26)

**What changed** (plan item 2.11, the first of D160's four):
- **The target:** `startRollout` takes an optional `target`: the fleet (the default, as before), a client, a site, or up to 500
  chosen cabinets.
  - Only active cabinets in the target are candidates, before the version, architecture and minimum-version filters.
  - The first cabinet, the canary, must be one of them.
  - A client or site that does not exist, or a chosen cabinet that is not active, is refused.
- **The batches:** an optional `batches`, up to eight, each a number of cabinets or a share of those left after the canary.
  - They are taken in order from the in-office cabinets first, then the field in an order nobody can predict (the same
    cryptographic shuffle as before).
  - Whatever is left is one more batch, "Everyone else", so a rollout has at most ten batches.
  - Without `batches`, the four fixed batches apply, to the target only.
- **The plan:** migration 0042 widens both batch checks from 1-4 to 1-10, and adds `rollouts.plan` (JSON, an object, at most 64 KB,
  registered in `json-columns.ts`). The plan holds the target and each batch's label and size.
  - `listRollouts` gives each batch its label and the rollout its target.
  - An automatic pause names the batch by its label.
  - A rollout from before this change has no plan and keeps the four fixed names.
- **The two new refusals,** `pilot_outside_target` and `target_not_found`, have their own explanations in the console.

**Unchanged:**
- one rollout at a time;
- the success gate;
- the automatic pause;
- step-up on start, pause, resume and stop;
- the Admin-only routes (the grantable permission is 2.13);
- the agent's own checks of the release.

**Not in this change:**
- the command line's `rollout start`, which still starts a fleet rollout;
- the console's form (2.14), which still sends neither field, so it starts the same rollouts as before.

**Proven:** `server/test/rollout-scope.test.ts` (5 tests):
- **A one-site rollout:** it holds only that site's cabinets and never offers the release to the other site. The rest of its site is
  not offered it until the canary succeeds.
- **A client's rollout, with batches of 2 cabinets and 50%:** it is the canary, 2, 5 (half of the 9 left, rounded up) and the last 2,
  named "One cabinet", "2 cabinets", "50% of the rest" and "Everyone else"; the other client's cabinets are not in it.
- **A one-cabinet rollout:** it is one batch, and it completes on that cabinet alone.
- **A failure:** it pauses the rollout, naming batch 2 "3 cabinets".
- **Refusals:**
  - a canary outside the target, by site or by chosen cabinets;
  - an unknown site or client;
  - a chosen cabinet that is not active;
  - nine batches.
  None of them starts anything.
- **The contract refuses:**
  - a target of unknown kind, a site without its id, a fleet target with an id;
  - an empty or repeated cabinet list, a non-GUID id;
  - a 0% batch, a batch of both kinds, a text count, an empty batch list.
- **Red proof:** with `main`'s `rollouts.ts`, all five fail. The 33 tests of `upgrades.test.ts` and the database, ownership and
  migration files pass unchanged, and 2 are skipped without the agent build.

---

## D160. Rollouts get a target, a canary and batches, for agent releases and library packages, as a grantable permission (2026-11-26)

D159 went to #353, so this entry takes the next number. This entry plans the work; nothing is built by it.

**Asked by the owner, 2026-11-26, in three messages:**
1. "software library should allow us to deploy software like driver files and such onto select cabinets by client, site and
   batched rollouts, even just one if desired";
2. "Updates to agent should be the same as well so we can do proper canary rollouts for upgrades and software library";
3. "ensure this is an ability that can be given permission to execute, example a Tier 1 if granted permission through the admin can
   do updates".

**What is built now:**
- **Agent rollouts** (`rollouts.ts`, spec 07) are fleet-wide, in four fixed batches: a named cabinet, the in-office cabinets, about 5%
  of the field and everyone else. An Admin starts one with step-up.
- **A library package** installs on one cabinet at a time, from its Software page.
- **Fleet operations** run six fixed operations, package install not among them, on at most 200 cabinets of one site.

**Decided** (the owner's ask; where the ask leaves a detail open, the recommended choice):
- **One rollout engine** for both kinds. A rollout is for one agent release or one library package.
- **The target:** one cabinet, chosen cabinets, a site or a whole client. A whole client is allowed: the canary first batch and the
  automatic pause take the place of the one-site limit that fleet operations keep.
- **The batches:** batch 1 is the canary, the cabinet or cabinets the person names. Later batches are a size or a share the person
  sets. A rollout of one cabinet is one batch.
- **Unchanged:**
  - each batch must reach the success rate before the next starts;
  - failures above the limit pause the rollout on their own;
  - start, pause, resume and stop each take the person's authenticator code;
  - an agent installs only a release that passes its own signature checks, and a cabinet installs a package only after its own hash,
    signature and trusted-publisher check;
  - no other way of putting files on a cabinet is added.
- **Who:** Admins, and any person an Admin grants "can run rollouts", whatever their role, Tier 1 included. This follows the "can
  approve fixes" grant already built.
  - Granting and withdrawing it are audited.
  - Every rollout route checks it on the server; the console only hides what a person cannot do.
- **Driver work:** rolling packages out, driver files among them, comes back from D150's drop list. Driver rollback and repair,
  per-model scanner profiles and publishers per vendor stay dropped.

**Planned:** items 2.11 to 2.14, in that order:
- 2.11, agent rollouts with a target, a canary and batches;
- 2.12, package rollouts on the same engine;
- 2.13, the grantable permission;
- 2.14, the console.

Each item has its own decision entry when it is built. Spec 07's staged rollout section says what will change.

---

## D159. The Windows CI run finds its adapter through the default route (2026-11-26)

D158 went to #352, so this entry takes the next number.

**What failed:**
- **Where:** the agent-windows job's network-writes step looked up the runner's adapter with `Get-NetIPConfiguration` (at
  `.github/workflows/platform-contracts.yml:343`).
- **What happened:** on some runners the cmdlet itself throws `Exception setting "NetAdapter": "Cannot convert the
  "System.Object[]" … to type "…CimInstance"."`, before any command reaches the agent or the server.
- **How often:** twice so far, on #347 (run 45657931196) and #352 (run 45762496575). Each time another run of the same commit
  passed. Neither PR touched the workflow or the agent.

**The decision:** the step takes the IPv4 default route with the lowest metric (`Get-NetRoute -DestinationPrefix '0.0.0.0/0'`), and
that adapter's DNS servers (`Get-DnsClientServerAddress -InterfaceIndex`).
- **What the step reads:** it reads only `$nic.InterfaceIndex` and `$nic.DNSServer`, so `$nic` is now an object with exactly those two
  members.
- **No default route:** a runner without one now fails with a plain message instead of passing a null index on.

**Considered:**
- Retrying the cmdlet: it fails the same way on the same runner.
- Wrapping it in a `try`: the step would then run without an adapter.

**Proven:**
- `server/test/ci-workflow.test.ts` reads the workflow. The cmdlet is no longer called; the default-route lookup and its
  plain failure are there; and every `$nic` member the step reads is one of the two it now has. On the workflow as it was, the test
  fails.
- The step itself runs only on CI's Windows runner. PowerShell 7 is not in the local container, so agent-windows on this PR is the
  first run of the new lines.

---

## D158. The console shows what the affected cabinets are (2026-11-26)

**What was missing** after D157 (plan item 2.3): the crash incident and a fleet pattern's report answer with `sharedAttributes`, and
the console showed none of it.

**Decided:**
- **The Incidents page:** under "What the crashed cabinets have in common", the changes table is now followed by "What they are". Each
  model, Windows build, BIOS and agent version is shown with how many crashed cabinets and how many others have it, and the ones that
  stand out are marked.
- **The case notes:** the copied notes add one "Stands out" line per value that stands out, beside the changes that do.
- **A fleet pattern's report:** "What they are" lists the values that stand out, the way it lists the changes, or says that none
  does.
- **The wording, free of React:** `standingAttributes` and `attributeLine` in `console/src/lib/crash-incident.ts`.
  - An answer without the field (a server before D157) or a damaged list lists nothing and never throws.
  - A damaged count reads as 0, never NaN or Infinity.

**Proven:**
- `console/test/shared-attributes.test.ts` (3 tests): only the values that stand out are listed; an older or damaged answer lists
  nothing; the case-notes line, including damaged counts.
- `server/test/console-incident-response-e2e.test.ts`, extended in a real browser: the eight affected cabinets of the seeded
  pattern have BIOS 1.4.2, and six calm cabinets at another site have 1.5.0. The pattern's report lists "BIOS version 1.4.2: 100% of
  affected cabinets (8), 0% of the others (0)".
- **Red proof:** with the console source as it was on D157's branch, the browser test fails waiting for that line, and the unit
  test has nothing to load.

---

## D157. A fleet incident compares the attributes its cabinets have (2026-11-26)

D156 went to #350, so this entry takes the next number.

**Asked:** plan item 2.3 (roadmap module 11, the owner's top ask) wants one incident with "the attributes they share". The crash
incident and a fleet pattern's report already compared what *changed* on the affected cabinets in the 72 hours before (D22), and
counted the agent version in a pattern. Nothing said what the cabinets *are*: their model, Windows build or BIOS. Taken on the owner's
standing instruction: the recommended choice, recorded here and in docs/spec/09-open-decisions.md.

**Decided:**
- **The attributes:**
  - the model (manufacturer and model, as the cabinet row holds them);
  - the Windows build, from each cabinet's latest stored `system.info` answer;
  - the BIOS version;
  - the agent version.
- **The rule:** each value is counted among the affected cabinets and among the others. It stands out under the rule changes
  already use: at least two cabinets affected, half or more of them have it, and 40 points more than the others. Values match
  whatever their case. A value a cabinet never reported is not counted, so "unknown" never stands out.
- **Where:** `sharedAttributes` in the crash incident's answer and in a fleet pattern's report, at most 20 rows, those that stand out
  first. Like the change comparison, it says what they have in common, never what caused it.
- **The BIOS version on the cabinet:** migration 0041 adds `cabinets.bios_version`, set by `rememberCabinetModel` from the same
  reports that set the model: the system category's hardware item, or a `system.hardware` answer. A configuration version is stored
  packed, so SQL cannot read it, and unpacking every cabinet's system category for a 10,000-cabinet incident would not fit the
  view's budget. Empty until a cabinet next reports.

**Alternatives:**
- Reading the BIOS from the latest `system.hardware` answer only, which a cabinet sends when someone asks, not every day.
- Unpacking the configuration in Node for each incident: correct, but slow at fleet size.

**Not in this change:**
- the console showing the attributes;
- the installed drivers and updates the cabinets share;
- the errors that come with an incident.

These are the next pieces of 2.3.

**Proven:** `server/test/shared-attributes.test.ts` (3 tests):
- **The plan's proof:** ten cabinets of two models and two builds spread over both sides; the four that crash share only BIOS 1.4.2,
  which one other has. The crash incident names exactly that value as standing out: 4 of 4 against 1 of 6. The model is 50% on both
  sides and does not stand out. The build is read from the stored answer, and an unreported value is never counted.
- One affected cabinet makes nothing stand out, values match whatever their case, and an empty fleet compares nothing.
- The BIOS is remembered from the hardware item and from a `system.hardware` answer. A blank value keeps what was known; a hostile
  one is kept as text and cut to 200 characters; a cabinet id that is not a GUID is refused.
- **Red proof:** without the step in the incident, the first test fails; without remembering the BIOS, the third does.
- The 105 tests of the crash, pattern, cluster, signature, demo, baseline, ownership and migration files pass unchanged.
- **The 10,000-cabinet bench:** the crash incident takes 218 ms median (209 to 254). Its seeded fleet holds no `system.info` answers,
  so the build lookups find nothing there.

---

## D156. The console adds process items and shows their differences in words (2026-11-26)

**What was missing** after D155 (plan item 2.2):
- **No way to add one:** the console's draft editor could only trim, mark and grade items a capture or an import had made. A process
  item could not be added from the console.
- **Unreadable differences:** every view of a difference printed a stored object with `String()`. A process difference, whose
  expected and actual values are objects (`{ atMost }`, `{ running, takenAt }`), read "[object Object]". So did the expectation of a
  `match` item with no field in the fleet's group view.

**Decided:**
- **The wording in one place:** `console/src/lib/drift-text.ts` says how a difference reads, used by the cabinet's Baseline tab,
  Compare and the fleet's Differences.
  - A process item reads "Running" or "Not running", or as an amount ("31.5% CPU", "At most 25% CPU", "1200 MB of memory").
  - What it is adds the time of the process list it was judged on: "Not running, in the process list of …".
  - Any other stored object reads as its fields, never "[object Object]".
- **The fields and the category by name:** a process item's fields read "CPU" and "Memory", and its category "Processes".
- **The editor:**
  - "Add a process" on a draft takes the program, must or must not be running, the optional limits (only when it must run), whether
    health depends on it, and its severity.
  - It refuses on the page what the contract refuses: an empty name, one over 180 characters, control characters or angle brackets,
    the same program twice in any case, a CPU limit outside 0 to 100, and a memory limit that is not a whole number from 1 to
    1,048,576.
  - The server checks the saved draft against its contract again.

**Not changed:** how a configuration difference reads. The cabinet's Baseline tab used one wording and the other two views another;
all three now use the Baseline tab's.

**Proven:**
- `console/test/drift-text.test.ts` (4 tests):
  - each kind of process difference, in words and with its time;
  - configuration differences read as before;
  - hostile stored values (`null`, text, numbers, empty arrays, a non-text time, a non-number value) never read "[object Object]",
    "undefined" or "NaN";
  - the editor's check against each name and limit the contract refuses, including `10; DROP TABLE cabinets` as a memory limit.
- `server/test/console-baselines-e2e.test.ts`, in a real browser:
  - the seeded site baseline expects `BioScanAgent.exe`, and the cabinet's stored process list lacks it. The Baseline tab reads
    "Not running, in the process list of …", and the page holds no "[object Object]";
  - the draft editor refuses `<SyncService>`, then adds `SyncService.exe` at most 25% CPU, which the item list reads as "Must be
    running, using at most 25% CPU";
  - the fleet's Differences lists the process difference.
- **Red proof:** with the console as it was, the browser test fails waiting for the "Not running" wording, and the unit test has
  nothing to load.

---

## D155. Process expectations: how they are written, judged and shown (2026-11-26)

D154 went to #348, so this entry takes the next number.

**Asked:** D142 settled that process and task expectations are role baseline items, judged against stored answers and shown as
differences. It left the item's shape open. Taken on the owner's standing instruction: the recommended choice, recorded here and in
docs/spec/09-open-decisions.md.

**Decided:**
- **The item:** category `processes`, key `process:<program>`, the image name as `processes.list` reports it. The name is matched
  whatever its case, as Windows treats it. The same program in two cases is one item, so a draft that lists it twice is refused.
- **The modes:** `present` (it must run) and `absent` (it must not), and `ignore` to cancel a wider expectation. `match` is refused by
  the contract: a process has no listed fields to compare.
- **Thresholds:** an optional `limits` on a `present` item, `cpuPercent` (share of the whole machine) and `workingSetMb`, judged on
  all running instances added together. The contract refuses limits on any other item. Each limit passed is its own difference,
  field `cpuPercent` or `workingSetMb`, expected `{ "atMost": n }`.
- **The answer:** the cabinet's latest stored `processes.list` answer, whatever its age. Each difference carries the time it was taken
  in its `actual` (`{ running, takenAt }` or `{ value, takenAt }`), so the console can say how old it is. With no answer stored, the
  item is unknown and never a difference, like a configuration category the cabinet has not reported.
- **When it is judged:** each time a `processes.list` answer is stored, as well as on a configuration change and a baseline approval.
  The platform never sends `processes.list` to judge it.
- **Tasks:** their existence and state can already be expected through the `tasks` category. "Last ended with result 0" waits for the
  agent to report a task's last result (F9).

**Alternatives:** a configuration category for processes, which the agent would have to report on a schedule (agent work, and a
process list changes every second); a staleness cut-off on the answer, which would hide a real miss behind a guessed age.

**What it costs:** a stale answer judges a process on old data. The time on every difference is what keeps that honest.

**Proven:** `server/test/process-expectations.test.ts` (5 tests):
- A missing program is a difference with the answer's time, a running one is none, and names match whatever their case.
- Limits count every instance together, each limit is its own difference, and a value at the limit is within it.
- A program that must not run is a difference when it does. With no answer, nothing is a difference.
- **Hostile input:**
  - the contract refuses a process item with a foreign key, `match`, limits on an `absent` item or on a service, limits out of
    range or not numbers, markup and a NUL in the key;
  - the content check refuses an empty name and the same program twice.
- **Through the real routes on SQL Server:**
  - a required process missing from a stored answer is a difference that degrades the health and shows in the Differences view,
    in its group too;
  - an answer over the CPU limit is the CPU difference;
  - an answer within the limit clears it, and no alert is ever raised.
- Without the re-judge on a stored answer, the route test fails. Without the judge in the drift engine, four of the five fail.

---

## D154. The fleet reports are measured at 10,000 cabinets, each against its own data, and need no change (2026-11-26)

**What was left** (plan item 2.1, F21.R4): after D153, five views had not been measured with their own data:
- open incidents and fleet differences, which D153's bench ran empty;
- one difference's cabinets;
- a person's activity report;
- the blue-screen kinds and one kind's report.

**What was done:** `fleet-reports-at-scale.bench.ts` seeds each view's own tables at 10,000 cabinets:
- 101,000 incidents with 303,000 steps, a year of them, 1,000 open;
- 150,000 baseline differences, with every category reported and every cabinet judged;
- 200,000 commands and 200,050 alerts by 50 people;
- 300,200 events with 50 blue screens.

Every view comes in at 7 to 249 ms median. `performance.md` has the figures and the machine.

**No change to the code.** The one view over budget was a blue-screen kind's report: past the pools' 10 s statement limit on
`b52bdea`'s `crashes.ts`, and 90 ms with D153's. It shares the incident's change comparison, so D153 already fixes it.

**Fleet patterns are not benched.** Their list reads at most 100 rows of `fleet_patterns`, one row for each pattern, so the fleet's
size does not reach it.

**To watch:** since D153 the crash incident reads every crash in its window across the fleet, then applies the client and the
active status in code (the owner's review of #347). So its cost follows the fleet's crash volume, not one client's. At 50 blue
screens in 10,000 cabinets it is 266 ms. If one client's crash volume grows large, a client filter has to be put back in a form that
keeps the seek.

**Proven:** the bench, run on the branch with D153 and once with `b52bdea`'s `crashes.ts` for the blue-screen report's before
figure. A measurement changes no behaviour, so it has no failing test: the bench is the record, and D153's plan test holds the
statement it relies on.

---

## D153. The fleet crash incident reads its events through events_error_key (2026-11-25)

**What the code did** (at `b52bdea`; F21.R4, plan item 2.1): `fleetCrashIncident` in `server/src/services/crashes.ts` read two
things from `events`, both by opening each event's JSON source.
- **The crashes:** a `JSON_VALUE` comparison per crash key, with the cabinets passed as a JSON list.
- **The changes it compares** (`compareChanges`): a lower-cased `source|eventId` string built per event, with the cabinet ids and
  each affected cabinet's span read from JSON inside the statement. The plan parsed that JSON list of 10,000 ids again for every
  event.

At 10,000 cabinets and 300,050 events the view went past the pools' 10 s statement limit. One cold run with a 10-minute limit
took 68,169 ms: 8,526 ms for the crashes and 58,634 ms for the comparison.

**The decision** (the approach is mine): both statements match on `err_source` and `err_event_id`, the indexed columns migration
0038 added for D138. Each one starts from its list of keys and seeks `events_error_key` once per key, through a forced loop join
and the index hint D138 also needed.
- **The crashes:** the population is applied in code. A cabinet filter in the statement is what turned the seek into a scan
  before (D61).
- **The comparison:** the cabinet ids and spans go into two keyed table variables first, and the statement joins them.

No migration: the index and its columns exist already.

**Considered:** a stored, persisted key column was not needed, because the computed columns are indexed already. Filtering the
comparison's cabinets in code was also considered. It would let the statement's 100,000-row cap fill with other clients'
changes, so the table variable keeps the cap on the cabinets asked about.

**What it costs:** two query hints, which hold the plan to the index even where a scan might be cheaper. That would be a fleet
where almost every event is a crash or a compared change, and there the seeks still read only the matching rows.

**Proven:**
- `fleet-views-at-scale.bench.js` gives 266 ms median (222 to 336) for the crash incident, measured on the machine in
  `performance.md`. Ten more views are now measured in it.
- `crash-incident-index.test.ts`:
  - the answer is unchanged: a crash is matched whatever the case of its source, only in its client, and changes are still
    compared;
  - the cached plan of each statement seeks `events_error_key` and scans neither it nor `events`. That check fails on `b52bdea`'s
    `crashes.ts`.
- The existing crash, pattern, cluster and notification tests pass unchanged.

---

## D152. SMART and drive risk are removed; free space is kept (2026-11-25)

**Asked:** the owner keeps free space only: "all we can get from the hard drive is the amount of space left". SMART cannot be read on
every drive. NVMe drives answer only through their own log, drives behind a USB bridge or a RAID controller often answer nothing, and
no SMART read had been recorded on a real cabinet. So the risk class built on it was not worth keeping.

**Removed from the server and console.**
- **Data:** the drive history and per-drive status (`drives.ts`, tables `drive_samples` and `drive_status`, dropped by migration
  `0040_remove_drive_health.sql`).
- **Risk rules:** the risk class and its rules (`trends.ts` keeps only the slope arithmetic), and the Admin thresholds (settings,
  their contract, Admin › Safety).
- **Views and the diagnosis:** the cabinet's Drive health section, the fleet's drives-at-risk list, the cabinet diagnosis's SMART
  step and its module, the runbook's SMART steps, the SMART check, the crash view's SMART lines and the demo's SMART data.
- **Requests:** the server refuses to issue `disk.smart` or `storage.health` (`RETIRED_OPERATIONS` in `commands.ts`), so nothing
  asks for them again, the Windows CI run's list of reads included.

**Kept.**
- **The free-space forecast** moves to `disk-forecast.ts`. It used to run only when a cabinet's daily SMART report arrived, so
  removing SMART would have stopped it. It now runs from the daily job for each cabinet that sent a load sample in the last two
  days.
- **Windows' own disk and file-system errors** from the System log stay a storage problem. They now open the event logs.
- **The drive issue type** stays, for the alerts it already raised.

**Older agents.** Agent 0.3.1 still reads SMART once a day, sends the report on a heartbeat and queues a `smart_warning` when a drive
predicts failure. The contracts still accept both, so no cabinet's heartbeat or events are refused. The server keeps neither: the
report is not stored, the event is dropped at ingest, and the built-in rule that mapped it to Drive failing is disabled with its
history row (0040).

**Not in this change: the agent.** Removing the agent's two operations, its daily check and the heartbeat field needs the agent to
compile. This container cannot restore its packages: NuGet cannot reach the certificate revocation lists through the proxy, and
relaxing that check is not done. It is plan item 4.16, and the contract entries go when no agent before it remains.

**Proven:** `server/test/disk-forecast.test.ts` (4 tests).
- The daily job raises the forecast alert for a filling drive, keeps it one alert on a second run, and resolves it once the drive
  stops filling, audited as automatic.
- A cabinet silent for two days, or removed, is not forecast.
- An old agent's SMART report and `smart_warning` are accepted, stored nowhere, and open no alert.
- Both SMART reads are refused.
- 0040 dropped both tables, disabled rule 202 and removed the thresholds.

A drive-thresholds body to the settings route is refused by the contract (`invalid/drives-removed.json`). The cabinet findings test
checks that disk errors from the log still make the storage problem, and that the diagnosis no longer asks for drive health. The full
local gate is in the PR.

---

## D151. An applied migration file may never change, even its comments (2026-11-25)

**Asked:** nothing — D150 did it, and the deployment of that merge took the platform down.

**Found:** D150's pruning rewrote one comment in `server/migrations/0010_missing_objects.sql`, a file every existing
database has already applied. `migrate.ts` records each file's sha256 in `schema_migrations` and refuses to start when a
recorded version's bytes differ, so the swap to revision `d9142dd9` stopped at the migrate step:
`Migration 0010_missing_objects was changed after it was applied. Add a new migration instead.` — `cabinet-migrate-1`
exited 1, `cabinet-server-1` never started, and all four doors answered 502/503/000 for about twenty minutes. **No fresh
database can see it:** a test database applies the edited file and records the edited hash, which is why 1195 local
tests and two CI runs on that merge were green. Comments are part of the hash; the migration's behaviour was never at
stake.

**Chose:** restore 0010's original bytes (behaviour-identical, and the hash each existing database recorded matches
again), and make the class impossible to repeat: `server/migrations/checksums.json` holds every migration's sha256 and
`server/test/migration-immutability.test.ts` fails the suite when a recorded file changed, vanished, or arrived without
an entry. `server/scripts/write-migration-checksums.mjs` records a new migration and refuses to rewrite an existing one.

**Also considered:** re-recording the hash on the affected database (`UPDATE schema_migrations SET checksum = …`), which
repairs one deployment and leaves every other one unable to start; and amending the comment again to fit the recorded
hash, which is the same edit that failed. Neither fixes the next person's merge.

**Costs:** adding a migration is now two files, not one (the script writes the second); a migration can no longer be
tidied after the fact, not even a typo in a comment. A deliberate re-record stays possible, but the script forces it to
be a script change someone reviews.

**Proven:** the live `cabinet` database (39 migrations, `0010_missing_objects = 346335fe…`) refused to start under the
edited file (`migrate` exit 1, the message above) and started under the restored one, applying `0039_remove_filefacts`:
40 migrations, `max_version = 0039_remove_filefacts`, `filefacts_cols = 0`, `cabinets = 1`, `/health` 200, console 200,
`/api/auth/me` 401. `node --test server/dist/test/migration-immutability.test.js` passes on the restored tree and fails
after prepending one comment line to `0011` ("an applied migration may not change — add a new migration instead").

---

## D150. The repository consolidated and pruned (2026-11-25)

**Asked:** the owner asked for the repository, its documents and READMEs to be consolidated and pruned before more building:
"everything", in several commits if needed, with finished and historical documents deleted (git history keeps them).

**1. The designs code cites move into the spec.** Five working plans were still cited by code, tests and contract descriptions
for why things are shaped as they are. Their decisions and reasons are condensed into `docs/spec/18-built-designs.md`:
- §1 the 32-bit build;
- §2 the diagnostic engine;
- §3 sync-path health;
- §4 the file-facts read;
- §5 the USB watch;
- §6 the server side of a control request.

Every citation now points there, and the contract types are regenerated. The exception is three applied migrations (`0007`,
`0008`, `0017`). Their header comments name the plans by their first paths, and an applied migration is never edited;
`docs/platform/README.md` says how to read them.

**2. Finished documents deleted.**
- `docs/codex-tasks/`: 14 build briefs, all built or dispatched.
- `docs/platform/archive/`: 7 plans and reports, overtaken.
- `docs/platform/research/2026-10/`: 5 audits and designs, now built or in spec 18.
- `docs/build-program-2026-11-14.md`: replaced by the plan to completion.
- `docs/spec/STANDING-INSTRUCTIONS.md`: word for word the first part of `CLAUDE.md`, which is now the one copy.

Every reference to them was removed or repointed first.

**3. One page for what is left.** `remaining-phases.md` (670 lines) was the history of the count; since 2026-11-23 it deferred to
`plan-to-completion.md`. Its open items move into the plan:
- three test problems still open (1.5 to 1.7);
- the writes not yet run on hardware (6.8);
- the test host's backup (6.9);
- the Windows closed-port timing (6.10);
- a new section 8 for the findings of the 2026-11-07 brief that the owner's 2026-11-15 order left out. That is F5, F7 and F9,
  F10 to F16, F18.R3, F19.R1 to R6, F20's update source and F21.R2's boundary validation. They are recorded as unscheduled,
  not dropped, with the brief's ordering rules.

The engine-phase mapping the capability registry's `phase` field cites moves to spec 18 §2. Every link is repointed, and one
stale claim is corrected on the way (`windows-coverage-review.md` said crash and boot reads did not exist; `crash.list` and
`boot.history` do).

**4. The READMEs and the spec agree with D143.** The spec and the docs still said release signing ran in a cloud KMS, that the
issuing key lived in one, that a code-signing certificate was a yearly cost, and that an independent penetration test was a gate.
D143 decided all four the other way, so the text now says:
- offline release keys and our own publisher root;
- a production issuing CA from an offline root, not built yet;
- no purchase;
- the security review brief worked through by us.

The files: spec 02, 05, 07, 08, 11, 17, the root, server, agent, deploy and contracts READMEs, `supply-chain.md`, `cost.md` and
`security-review.md`. `New-AgentRelease.ps1` keeps its optional KMS switches, and the docs say so.

The contracts README no longer calls the upgrade trust list empty: it holds the operator's release key. The platform index lists
`agent-release-signing.md`, and every relative Markdown link in the repository resolves.

**5. Dead code, and what the owner no longer wants.**
- **Unused symbols.** A scan for TypeScript exports that nothing references found four in modules the server runs:
  `SITE_SYNC_PORTS_MAX`, `FACTS_ACTION`, `rejectionText` and `usbPolicyMemory`. They are removed. The other 403 exports used only
  inside their own file are left exported, which changes no behaviour.
- **The sync-path sampler.** The scan also found server code that the running server never reaches, only its tests. The sync-path
  sampler is the first case (`pathhealth-targets`, `-analysis`, `-correlation`, `-contracts`, their two tests and two schemas).
  The owner removed it: "as long as firewalls are disabled, it should all be fine". The on-demand network diagnosis stays.
  Spec 18 §3 records the decision and keeps the target rules the on-demand tests rely on.
- **The file-facts read.** The owner: viewing files on the machine is not beneficial any more. Its agent operation was never built;
  the server held an allowlist per scope (read only, no route wrote it), a planned read, an ingest and an `app_version` alert.
  - **Removed:** `filefacts-allowlist`, `-ingest`, `-request` with their four tests and two schemas, the four `*.filefacts`
    step-up actions, the setting on the Standards tab and in setting origins, and the copy on cabinet replacement.
  - **Migration `0039_remove_filefacts.sql`** drops the three columns and their checks, the fleet row, and the `app_version`
    issue type when nothing refers to it. The 0010 test now proves they are gone.
  - **Kept:** the path rules the approved-programs list uses, renamed `program-path.ts`. The read's caps, handle cross-checks
    and version check are pruned from it.

**6. The plan follows the owner's answers.**
- **Dropped:** background sync-path sampling; the file-facts read and F11 file staleness; more driver work (4.9, 4.12, F19, F5);
  SMART beyond free space (4.10, and 2.4's crash-to-drive link). The built package library stays. Scanner troubleshooting is
  service control and the USB watch.
- **Next PR:** removing SMART and drive risk (2.4). It changes the agent's catalog and the wire, so older agents' SMART events
  and answers stay accepted and are ignored until the fleet is upgraded.


---

## D149. The approved-programs editor flags a service entry no cabinet can use (2026-11-25)

**Asked:** item 2.7 of docs/platform/plan-to-completion.md. On 2026-11-23 the real cabinet refused entries the console had accepted.
The agent acts on a service only when the key name is on the list and the service runs the program the entry names
(`ApprovedApps.RefuseServiceControl`). A person could save a list that approves nothing and not know it.

**The change.**
- `server/src/services/approved-apps-match.ts` (new): for each service entry, it counts three things over the cabinets of the
  level. A removed cabinet is not counted.
  - `reported`: cabinets whose last `services.list` answer is stored.
  - `named`: of those, cabinets with a service of that key name.
  - `matched`: of those, cabinets where that service's `executablePath` is the entry's program.

  This is the same `executablePath` the agent compares (`ServiceRules.RegisteredProgram`). Names and paths compare without case, as
  the agent does. One statement per list, through `commands_latest_result`.
- The editor's GET and PUT responses at every level carry `checks` for the list the editor shows: the change waiting for a
  signature, else the list in force.
- The console shows a warning under a saved service entry with `reported > 0` and `matched = 0`. It names which half failed: no
  such key name (with a reminder that display names are not accepted), or a different program. The add form says the rule where
  the key name is typed. An entry edited and not yet saved shows no warning, because the check was made on what was saved.

**Choices.**
- **The scope is every cabinet of the level.** That includes cabinets whose own, more specific list overrides it. The count says
  "cabinets here that reported their services", so it claims no more than that.
- **Flag, not refuse.** An entry may be saved before the service is installed. The server and the agent still decide every
  request, as before.
- **Applications are not checked.** No reading names every program a cabinet could start.
- **Freshness:** a cabinet's last answer can be old. The check is as current as the last `services.list` read.

**Proven:** `server/test/approved-apps-match.test.ts` (4 tests) and one console test. Each of these failed its test:
- the responses without `checks`;
- the program not compared;
- removed cabinets counted;
- a console that never warns.

Hostile input: a stored answer whose `services` is not a list, and service names with SQL text. Both count as nothing. The full
local gate is in the PR.

---

## D148. The server README says what a local Linux run of the suite needs (2026-11-25)

**Asked:** item 1.3 of docs/platform/plan-to-completion.md. The local failures counted on 2026-11-23 came from this environment, not
the code. Chromium was missing, and Git refused the checkout as root (`safe.directory`).

**The change (`server/README.md` only).**
- The "Full server suite in a local Linux container" section from the development branch (`a01e71e`): trust the checkout for
  Git as root, install Chromium with Playwright, then run the suite.
- Added for `main`: what is skipped without `TEST_AGENT_DLL` (10 tests) or PowerShell 7 (8 tests), and that each reason is
  printed after `# SKIP`.

**Proven:** a local run on `main` at `e8cd887`, without PowerShell 7 and with the console built, skipped 18: 15 in the
non-browser run, 3 in the browser run. Each was read from its `# SKIP` line: 10 for `TEST_AGENT_DLL` (7 and 3) and 8 for
PowerShell. There were 0 failures. Where PowerShell 7 is present, the same commit skips only the 10 `TEST_AGENT_DLL` ones, as the
owner's run showed. So the total is 10 or 18 depending on the box. Earlier PR descriptions (#340, #341) said 13 and 5; the split
was wrong.

---

## D146. No live document says GitHub Actions is on hold (2026-11-23)

**Asked:** item 1.2 of docs/platform/plan-to-completion.md. Actions runs on free minutes since the repository went public, and
`main` is green on it. Two live sentences on `main` still said it could not run.

**The change.**
- `remaining-phases.md` (since folded into the plan, D150): the closed-port item now names the Windows run in which its strict test passed. That is "Core tests on
  Windows", job 136864014813, at `e8cd887`. The item stays open, because one run is not a measured bound.
- D19's note on the Kernel-Power fields now reads as the development branch has it (`a01e71e`).
- D1's last line names the same Windows run.
- Spec 09, on checking the CI SQL Server installer: the CI run that item waits on can be had now. D2's own reasons are left as
  written, as the record of that day.

The archived reports in `docs/platform/archive/` were left as written; they were removed on 2026-11-25 (D150).

**Proven:** `git grep` over the live Markdown finds no "on hold" or billing claim about Actions apart from D2's own reason,
dated and left as written.

## D147. A network diagnosis counts the fixes it showed before it says it is done (2026-11-23)

**Found:** CI failed at `be5ae8c` (#338) in `real-cabinet-fixes.test.ts`, with `seen_count` expected 1. The second run on the same commit
passed.

**Cause.** `runNetworkDiagnosis` marked the diagnosis done (`finishDiagnosis`) and only then counted each known fix it matched as
shown again (`markSeen`). Anyone who saw it done could read the count before it was written. That is the console, a batch or the
test. Under load the gap was long enough for the test to read 0. The baseline alert above it was already settled first, for this
reason.

**The change (`server/src/diagnose/network.ts`).** The fixes are counted, then the diagnosis is marked done.

**What it costs.** If marking the diagnosis done fails after the count, a fix was counted for a diagnosis that did not finish. That
is one extra in a "shown N times" figure. Counting after done would instead lose it.

**Proven:** a pause of 1.5 s, added after `finishDiagnosis` for the proof only.
- On `main`'s order, the test failed 3 of 3 runs, expected 1, actual 0.
- With the change and the same pause, it passed 3 of 3.

---

## D145. The demo suite answers its time commands itself and waits for the simulator to stop (2026-11-23)

**Asked:** item 1.1 of docs/platform/plan-to-completion.md. The fix was made on the development branch in `a01e71e`, together with
document changes and a sweep runner. Only the test change comes to `main` here.

**What was wrong.** The time test let the simulator answer its commands. The simulator's heartbeat sweep reads a cabinet's time zone
and clock, then writes them. A sweep that read them before the test's fix wrote the old zone back afterwards. The zone alert then
reopened, or never closed, and the test timed out waiting for it. Other demo tests stopped the simulator without waiting for a
sweep in progress, so its writes could land in the next test.

**The change (`server/test/demo.test.ts` only).**
- The time test takes each command from the queue itself, has `answer` run it to the end, and checks the stored result. No sweep
  runs beside it.
- Each test that starts the simulator awaits `settled()` after `stop()`.

No product code changes.

**Proven:**
- A heartbeat changed for the proof only waits until the cabinet's zone or clock changes and then writes what it read. With it,
  the old test failed 1 of 3 runs with "timed out waiting for the zone alert to close", and the new test passed 3 of 3.
- The full local gate is in the PR.

---

## D144. The remaining open choices, taken as recommended (2026-11-23)

**Asked:** the owner said to take the best choice on every question still open, keep the documents current, and plan the rest
(docs/platform/plan-to-completion.md). Each choice below is the one its item builds to. Any of them can be reversed before its item
is built.

- **Scheduled restarts (the schedule's spec, docs/spec/09-open-decisions.md "No bulk restarts").**
  - **Window:** set per site, by an Admin. Days of the week, a start time in the site's time zone, and a length of 30 to 240 minutes.
  - **Order and cap:** each sync cabinet restarts first. Its satellites start only once it has reported back with a new boot time.
    At most 5 satellites of a site restart at once; the Admin may set 1 to 10.
  - **Confirmation:** step-up, bound to the window's exact parameters. Any change is confirmed again.
  - **Audit:** setting, changing and removing a window, and every restart and its outcome.
  - **A cabinet that does not come back within 15 minutes:** nothing more restarts at that site in that window. The cabinet gets a
    major alert.
  - **Skipped:** a cabinet that is paused for writes, read-only or offline is passed over.
  - **Unchanged:** `system.restart` stays out of the fleet job operations, and `fleet-jobs-no-restart.test.ts` stays as it is.
- **Daily and weekly reports:** first in the console and as a downloadable file. Email goes through the operator's own mail relay,
  set as a server setting; nothing is bought. No webhook until one is asked for.
- **Windows Update (row 12):**
  - **Checking** is the read that exists (`updates.status`).
  - **Installing** covers only the updates an Admin approves for a client. It is staged per site like an agent rollout (one cabinet,
    then the rest), and restarts only inside the site's restart window.
  - **Deferral** is Windows' own setting: it is read and shown, never changed.
- **Our own remote access (F22)** stays parked. The development SSH transport stays on the development branch.
- **Service dependencies** are read and shown. The platform never sets them, and no operation is added for it.
- **A device that vanishes** (the owner's ask): a device the cabinet's baseline requires that is no longer present raises a minor
  alert, which closes when the device returns. Other devices that go missing show as differences only (D48).
- **Restarting the agent:** a Tier 2 operation with a confirmation code. The broker restarts the network service.
  `service.control` keeps refusing the agent's own services.
- **Investigative tools:**
  - **Machine variables:** built, with values that look like secrets hidden.
  - **Packet capture:** Admin only, at most 60 seconds, one host or port, size-capped, deleted after retention.
  - **SFC and DISM repair:** Tier 2, with a confirmation code.
  - **On-demand ETW tracing:** last, after everything else.
- **AMT / vPro:** detection only. Wake-on-LAN stays excluded.

---

## D143. No purchases: our own roots and offline keys (2026-11-23)

**Asked:** the owner wants to avoid purchases where possible, starting with the code-signing certificate.

**Already decided, and kept:** code signing uses our own publisher root, not a bought certificate (7 November;
docs/spec/07-upgrade-channel.md "What the repository pins"). The installer pins the root by its SHA-256 and puts it in the
machine's Root and TrustedPublisher stores, and release 0.3.1 was signed this way. Our cabinets are machines we install, so a public
CA buys nothing the pinned root does not already give.

**Decided here** (the recommendations, taken on the owner's instruction):
- **Signing keys stay offline; no cloud KMS.** The release key is an offline key the operator holds outside the repository and uses
  only where releases are cut. This is the "offline key" option of docs/spec/09-open-decisions.md "Signing key location".
- **A production issuing CA for agent certificates, made from an offline root.** Its key is a file on the server, outside the
  repository, readable only by the server's account. The agent API's TLS certificate comes from the same CA, which agents already
  pin. Not built: `server/src/runtime.ts:11` knows only the development issuing key, so the live agent API presents "Mashura Cabinet
  Platform DEVELOPMENT ONLY issuing CA". Building the production loader and the root ceremony script is its own piece of work, and
  field cabinets wait for it.
- **TPM-held agent keys need no purchase.** The cabinets' own TPMs are used through Windows' platform key provider. It is agent work,
  not a purchase, and it waits on a real cabinet to prove it.
- **No bought penetration test for now.** The security review brief (docs/spec/11-security-review-brief.md) is worked through by us,
  with the findings recorded, before the first field site. A client that requires an independent test reopens this.

**Costs:** keys we hold ourselves are only as safe as where we keep them. The release key and the offline roots must be backed up
and kept off any networked machine.

---

## D142. Process and task expectations are baseline items, shown as differences (2026-11-23)

**Asked:** F7 left open how expectations for processes and scheduled tasks are stated and judged (docs/spec/09-open-decisions.md
"What a cabinet's role expects").

**Decided** (the recommendation, taken on the owner's instruction):
- **Stated as items of the role baseline,** like every other expectation (D33). A process item names a program that must be
  running, with an optional CPU ceiling (percent of the machine) and memory ceiling (working set). A task item names a scheduled
  task that must exist, be enabled, and have last ended with result 0.
- **Judged against stored answers:** the cabinet's latest `processes.list` and `startup.list` results. The platform sends no command
  of its own to judge them, and each judgement shows when the answer it used was taken.
- **Shown in the Differences view,** by role and by the level a difference comes from, as F7.R3 already does. A miss is drift and is
  never an alert (D48).

**Alternatives:** a minor alert on a miss, which D48 refuses for drift; or waiting for the agent to report tasks in its
configuration snapshot (F9), which leaves processes unjudged meanwhile.

---

## D141. One database for the fleet (2026-11-23)

**Asked:** F21.R5 asked for a documented path to per-client databases, with the connection resolved per client. The path is done
(D62); the owner was asked whether any client needs a database of its own.

**Decided by the owner:** one database for the whole fleet. Nothing looks a database up per client, and the second half of F21.R5 is
not built. It would route every client to the same database and change nothing in service.

**Why it holds:** at 10,000 cabinets the fleet views read their aggregates in at most 162 ms once the two slow ones were fixed (D138,
D140). No client has asked for its data apart.

**Kept:** the line a split would follow, `server/src/db/client-data.ts` and its test (D62), so a reversal starts from it.

---

## D140. The alert list reads its page through an index (2026-11-20)

D138 (#332) and D139 (#333) are open, so this entry takes the next number.

**What the code did** (at `9977c60`; F21.R4): `listAlerts` in `server/src/services/alerts.ts:428` ran one statement for every filter, each
condition written `($n IS NULL OR …)`, ordered by `CASE` expressions on the state and the severity. SQL Server could neither seek
`alerts_fleet_scope` nor read it in order, so it joined every alert of the state to its cabinet, site and client, sorted them all and
kept 500.

**Measured** (`server/test/fleet-views-at-scale.bench.ts`, by hand; 4 cores, 15 GB, SQL Server 2022 in Docker; 10,000 cabinets over
500 sites, 202,000 alerts of which 200,000 resolved; median of 5 after one warm-up):

| The list | Before | After |
|---|---|---|
| resolved | 3,435 ms | 11 ms |
| one client's | 291 ms | 131 ms |
| active (the default) | 273 ms | 162 ms |
| major only | 108 ms | 20 ms |

The same run measured the other fleet views, which this does not change: the badge count 135 ms, the fleet's clients 162 ms, one
client 50 ms, one site's first page 32 ms, the offline list 24 ms, the fleet search 13 ms.

**The decision** (the approach is mine):
- **Only the filters given.** The statement is built from fixed fragments, one for each filter present, the values still passed as
  parameters. Each combination has a plan of its own.
- **Ordered as the index is.** `ORDER BY a.severity, a.last_seen DESC`. The order is the same: `alerts_severity_check` allows only
  `major` and `minor`, which sort that way, and the old first key, resolved last, was the same for every row of one list (the active
  list has no resolved alert, and every other list is one state).
- **Tried first:** `OPTION (RECOMPILE)` on the old statement brought the resolved list to 279 ms, but sorts every resolved alert and
  compiles on every call.

**Proof:** `server/test/alert-list-plan.test.ts` (new, 2 tests): the list keeps its order (major before minor, then the newest first),
active, resolved, by severity and by state; and with 100,000 resolved alerts the resolved list's cached plan has no Sort and seeks
`alerts_fleet_scope`. With `main`'s `listAlerts` the order test passes and the plan test fails: its plan sorts and seeks neither index.

---

## D139. The services table can wrap its start type and its buttons (2026-11-20)

D138 is #332's, still open, so this entry takes the next number.

**What the code did** (at `9977c60`): on a cabinet's services page (`console/src/pages/cabinet/Services.tsx:118` and `:141`), the Start
cell and the actions cell were `nowrap`. With #271's two dependency columns the table had no room left to shrink: here its narrowest
width was its laid-out width, 996 px. The hosted runner's fonts are wider, and there it was 1,354 px, 74 px past a 1,280 px screen.
`console-screens-e2e` failed on `main` from `881b413` (#271's merge) on. #271's `ca68e05` let the dependency columns wrap, which did not
change the width.

**The decision:** the Start cell is no longer `nowrap`, and the actions are a wrapping row. Each button keeps its own label on one line
(`.btn` is `nowrap`); the start type and its "Change…" button, and the buttons in a row, can stack. Here the table's narrowest width
goes from 996 to 802 px.

**Proof:** `console-screens-e2e` now also checks, on the services page, that each table can shrink below its laid-out width. Fonts differ
from machine to machine, so the check is that there is room, not a number. With `main`'s `Services.tsx` it fails ("a table cannot shrink
below 996px"); restored and `cmp` identical, it passes, twice.

---

## D138. "The same error elsewhere" reads the matching events through an index (2026-11-20)

**What the code did** (at `9977c60`; F21.R4): `sameErrorElsewhere` in `server/src/services/alerts.ts:479` runs on every event's detail
view. It counted the other cabinets that reported the same log, source and event ID in the last 30 days by reading every event in the
window and opening each one's JSON source, as no index held those values. Its cost grew with the fleet's event volume, not with the
matches.

**Measured** (`server/test/same-error-at-scale.bench.ts`, by hand; 4 cores, 15 GB, SQL Server 2022 in Docker; 10,000 active cabinets;
50 of them with the error asked about; 5 runs after one warm-up):

| Events in the window | Before | Through the index |
|---|---|---|
| 300,050 (30 a cabinet) | median 1,342 ms | |
| 2,000,050 (200 a cabinet), first probe | median 3,950 ms (best 3,845, worst 4,096) | median 6 ms (best 5, worst 8) |
| 2,000,050, the committed bench | median 1,980 ms (best 1,772, worst 2,215) | median 5 ms (best 5, worst 9) |

Both return the same answer (49 other cabinets, 50 events). The fleet's planned volume is 20 events a cabinet a day, about 6 million in the
window ([performance](performance.md)); that size was not measured here, and the two runs at 2 million show the scan's cost varies by
half between runs, so no number is projected for it.

**The decision** (the approach is mine):
- **Migration `0038_event_error_key.sql`** adds `err_source` and `err_event_id` to `events`, computed from `source` and not stored, and
  the index `events_error_key` on them with `occurred_at`, including `cabinet_id`. The source is `nvarchar(512)`: the contract allows 256
  characters (`shortText`), which can take more than 256 UTF-16 units.
- **Only events that still have their source are indexed** (`WHERE [source] IS NOT NULL`). After 30 days most events lose it
  (`clearOldEventDetail`), and the view looks back 30 days. SQL Server refuses a filter on the computed columns themselves.
- **Both statements of `sameErrorElsewhere`** filter on those columns and on `source IS NOT NULL`, and name the index. The log is still compared exactly and the
  source without case, as before; `kind` is `nvarchar(max)`, so it is checked on the rows the index finds, not in the index.
- **Numbered 0038:** 0035 to 0037 are `feat/remote-access-tunnel`'s own migrations, so the two lines do not share a number.
- **The cost, and why it is still taken:** the index was 59.1 MB built after 2 million events and 86.7 MB grown while they were
  written, about 30 to 45 bytes an event. [Performance](performance.md) plans 6.6 M events with their source (6 M in the last 30 days
  and 0.6 M older alerted ones), so about 195 to 290 MB, in a database planned at about 9.2 GB of Express's 10 GB. Without it the
  view reads every event in the window: 2 to 4 s at 2 M of the planned 6 M, on every event opened. An unfiltered index would also hold
  the 11.4 M cleared events, about twice the size.

**Proof:** `server/test/same-error-elsewhere.test.ts` (new, 2 tests): the answer counts only the same log (exactly), source (without
case) and event ID, in the window, from error events on other cabinets; and both statements' cached plans seek `events_error_key`. With
`main`'s statements and the index kept, the plan test fails and the answer test still passes, so the answer is unchanged. Restored and
`cmp` identical, 2 of 2, and with `alerts-sql` 15 of 15. The full gate at `19dcf03`, `alerts` included: server 1,174 of 1,189 (15
skipped), browser 46 of 49 (3 skipped), console 138 of 138, 0 failed.

---

## D137. The heartbeat's backoff cap is tested on a clock the test moves (2026-11-20)

**What the code did** (at `8f3744c`): `The_heartbeat_caps_the_backoff_at_its_interval` in
`agent/tests/Cabinet.Agent.Core.Tests/Protocol11Tests.cs:157` timed a real wait capped at 200 ms against 2 s of wall clock. On a busy Windows
runner the wait took 3.62 s (#327's run at `c27a0b4`), though the cap in `Connectivity.EnterAsync` was applied as written.

**The decision:** the test gives `Connectivity` the suite's `ManualClock` and moves it by hand. One millisecond before the cap, entering
still waits; at the cap, it completes at once rather than after the 5-minute backoff. No wall time is measured. The agent is unchanged.

**Proof:** the agent solution does not build in this environment (NuGet's revocation check cannot reach its server through the proxy), so
the hosted runs are the proof: `contracts-server-agent` runs Core on Linux and `agent-windows` on Windows. With the cap removed from
`EnterAsync`, the "at the cap" assertion cannot hold: the backoff is 5 minutes and the clock has moved 200 ms.

---

## D136. The browser tests' sign-in waits for the skipped tour to be recorded (2026-11-20)

D132 to D135 are the numbers `feat/remote-access-tunnel` takes for its own four decisions when `main` is merged into it, so this entry
skips them.

**What the code did** (at `7d38a6a`): `signIn` in `server/test/browser-console.ts:77` clicked "Skip tour" and waited for the Fleet heading.
The console records the skip with a `POST /api/auth/tour-complete` it does not wait for (`console/src/components/WelcomeTour.tsx:53`).
A test that navigated straight after could cancel it, and the next page showed the tour again over the form the test meant to use.
`console-replacement-e2e` failed that way on #327's run at `c27a0b4`: its click on the baseline choice was taken by the tour panel for
30 s.

**The decision:** `signIn` returns only once that request has been answered, as the code step does since D79. The console is unchanged.

**Proof:** `server/test/console-sign-in-tour-e2e.test.ts` (new) delays the answer by 1.5 s and checks the database the moment `signIn`
returns. With the old helper it fails ("the skip is recorded before signIn returns"), twice. Restored and `cmp` identical, it passes,
and with `console-replacement-e2e` 2 of 2 on three runs.

---

## D131. A fleet job's withdrawal compares issue times at their own precision (2026-11-20)

**What the code did** (at `7d38a6a`): `withdrawJobCommands` in `server/src/services/commands.ts:146` withdrew a command whose budget had
passed with `issued_at <= DATEADD(millisecond, -$3, SYSUTCDATETIME())`. `issued_at` is `datetime2(3)`, so a command issued now is stored
rounded, up to half a millisecond ahead of the unrounded clock. With a budget of 0, a command issued within that half millisecond was
not yet due and stayed outstanding. CI failed "a budget of 0 withdraws every outstanding command at once" on #324's run at `c1d6454` and
#326's at `10f8448`; here the same case missed 4 to 12 times in 300.

**The decision:** the statement reads the clock once into a `datetime2(3)`, rounded as `issued_at` is, and compares the budget against
that. A command issued before the withdrawal is then always due. The other clock reads in the statement are unaffected: the heartbeat
window is a second or more, and the expiry CASE comparison of one millisecond against the raw `SYSUTCDATETIME()` still leaves `expires_at` above `issued_at` in every branch, as `commands_check` requires.

**Proof:** a new test in `server/test/job-command-withdrawal.test.ts` withdraws a just-issued command with a budget of 0, 300 times. It issues
each command on the withdrawal's own transaction, so the two clock reads are close enough for the old comparison to miss on every run:
with the old comparison it failed 10 runs of 10, leaving 55 to 77 of 300 outstanding. A first version issued through the pool and missed
only when a round trip landed inside the half millisecond, so it passed 4 of 11 runs against the old code (found in review of #327).
Restored and `cmp` identical, 5 of 5 runs.

---

## D130. The baseline-alert diagnosis test waits for its own diagnosis (2026-11-20)

**What the code did** (at `af30ed4`):
- **The test.** `server/test/network-troubleshooting.test.ts:270` holds the cabinet's alert row on a second connection until a
  diagnosis of that cabinet is done. The holder treated any finished diagnosis that started in the last second as the one the test starts.
- **The failure.** The test before it diagnoses the same site, including the same cabinet. In CI it took 925 to 943 ms on the three runs
  at `c1d6454` and `af30ed4`, so its diagnosis was within that second. The holder stopped at once and gave the row back. The test then
  failed with "the holder never took the alert row". On the runs where the earlier test took 1,099 and 1,411 ms, it passed. Locally it
  takes about 1,330 ms, so the failure never appeared here.

**The decision:** the holder waits for a diagnosis that did not exist before the test, named by the ids that did. The test also plants a
finished diagnosis of the cabinet from a moment ago, so the case is met on every run, not only when the earlier test is fast.

**Proof:** with the old window and the planted diagnosis, the test fails with the same message as in CI (12 of 13). Restored and `cmp`
identical, 13 of 13, three runs.

---

## D129. A replacement renames, re-links and retires through the owners (2026-11-18)

**What the code did** (at `0633751`; the last entry on the ownership debt list, F21.R2):
- **The statements.** `server/src/services/replacement.ts` wrote the cabinets table itself, three times:
  - `freeName` (`:60`) renamed the old cabinet to "<name> (replaced <date>)" with `UPDATE cabinets SET name`;
  - `completeReplacement` (`:71`) moved a replaced sync cabinet's satellites with `UPDATE cabinets SET sync_cabinet_id`;
  - `completeReplacement` (`:83`) retired the old cabinet with `UPDATE cabinets SET status = 'removed'`.
- **The debt it caused.** `cabinets.ts` owns the table and `sync-cabinets.ts` owns `sync_cabinet_id` (D118). Renaming and removing are the
  table owner's, so `replacement.ts` was listed as debt on cabinets, the last entry on the list.

**The decision:**
- **The rename and the retirement through the table's owner.** `cabinets.ts` exports `renameCabinet(c, id, name)` and
  `retireCabinet(c, id)`, the same statements, each answering whether there was such a cabinet. A name in use still fails with the
  unique-index error, and `freeName` still picks a name free at the site first.
- **The satellites through the column's owner.** `sync-cabinets.ts` exports `moveSatellites(c, fromId, toId)`, the same statement: a
  removed satellite keeps its link as history. `sync-cabinets.ts` still sets only its own columns, so it stays covered by them.
- **What stays in `replacement.ts`.** The order of the steps, revoking the certificates, telling the other processes, closing the alerts
  and the audit entries.
- **Checks.** The ids must be uuids and the name must follow the cabinet name rule (D128), checked before the database is touched.
  Satellites cannot be moved to the cabinet they already reach. The old cabinet was read under lock, its name passed the contract when
  it was approved, and `freeName` only shortens it and adds a stamp, so no replacement that reached the database before is refused.
- **Debt count:** `replacement.ts` comes off cabinets, which leaves 0. Every table's writers are now its owner, a column owner that sets
  only its own columns, or a writer accepted with its reason (D108). The ownership test still refuses any new cross-module write.

**Proof:**
- **`server/test/replacement-writes.test.ts`** (new, 4 tests, against the database):
  - **Rename.** Only the named cabinet is renamed. Another cabinet's name at the site fails with the unique-index error. A missing cabinet
    answers false.
  - **Retire.** Only the named cabinet is marked removed, and it keeps its record. A missing cabinet answers false.
  - **Satellites.** An active and a pending satellite move. A removed satellite, and another sync cabinet's satellite, stay where they are.
  - **Hostile input.** 15 bad ids, names and pairs are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `cabinets.js`, `sync-cabinets.js` or `replacement.js`, with `table-ownership`). Each of these
  fails:

  | Edit | What fails |
  |---|---|
  | `replacement.ts` retires the cabinet itself again | The ownership test |
  | The old cabinet not retired | The retire test, and `cabinet-replacement` (3 of 4) |
  | The rename writes nothing | The rename test, and `cabinet-replacement` (3 of 4) |
  | A removed satellite moved too | The satellites test |
  | Satellites not moved at all (run against `cabinet-replacement` only) | `cabinet-replacement` "a sync cabinet's replacement takes its name…" |
  | The name check removed | The hostile-input test |
  | The same-cabinet check removed | The hostile-input test |

  Restored and `cmp` identical: 247 pass, 0 fail.

  `cabinet-replacement` imports none of these modules (it goes through the routes), so the file selection left it out. I ran the three
  write edits against it on their own afterwards, and it is 4 of 4 green once restored.
- **The audit sweep.** The full gate then failed `audit-sweep`: `retireCabinet` sets `status = 'removed'` in a function that does not
  audit, because its caller does. The sweep's `NOT_TRANSITIONS` list gains one entry for it, in the same way `removeSetting` was listed
  in D117. No assertion changed. The reason is held from outside: with the `cabinet.revoke` audit dropped from `completeReplacement`,
  `cabinet-replacement` fails (8 of 9 across it and `audit-sweep`). Restored and `cmp` identical, 9 of 9.

---

## D128. An enrolment approval creates its cabinet through cabinets.ts (2026-11-18)

**What the code did** (at `dcdfb42`; one entry on the ownership debt list, F21.R2):
- **The statement.** `approveEnrollment` in `server/src/services/enrollment.ts:252` created the cabinet row itself. One
  `INSERT INTO cabinets (…) SELECT … WHERE NOT EXISTS (… WITH (UPDLOCK, HOLDLOCK) WHERE site_id = $2 AND name = $3)` wrote 16 fields: the
  place, the name and role, the reported facts, the sync link, and the replaced cabinet's own settings.
- **The debt it caused.** `cabinets.ts` owns the table and row creation is the table owner's (D118), so `enrollment.ts` was listed as debt
  on cabinets.

**The decision:**
- **One place.** `cabinets.ts` exports `insertCabinet(c, k: NewCabinet)`, the one place a cabinet is created. It holds the same
  statement, with the name check and its lock in the insert itself, and answers false for a name in use at the site, which the approval
  turns into `name_taken` as before.
- **What stays in `enrollment.ts`.** The approval still decides every value it passes: the place, the sync cabinet, the replaced cabinet
  and which of its settings carry over.
- **Checks.** Every field is checked before the database is touched:
  - the ids are uuids;
  - the name is 1 to 128 characters with no control character or angle bracket (the approval contract's rule);
  - the role is one of the three, and the architecture one of the two or null;
  - the hostname is 1 to 255 characters, and the agent version at most 64;
  - the carried-over settings are what the replaced row held (text, or the list or object the connection parses it into) or null;
  - a carried-over sync address is a private IPv4 address an Admin set, or there is none.

  The request and approval contracts, and the replaced cabinet's own row, already hold to these, so no approval that reached the database
  before is refused.
- **Found on the way.** `OldCabinet` in `replacement.ts` types the replaced cabinet's settings as text. The connection reads those JSON
  columns back parsed (`shape` in `server/src/db/db.ts`), so at run time they are lists and objects, and they are written back as their
  JSON text (`bind`). A first version of the check took text only. It refused every replacement that carries settings, and
  `cabinet-replacement` caught that. The check now takes either form. The type is left as it is, as its own change.
- **Debt count:** `enrollment.ts` comes off cabinets, which leaves 1: `replacement.ts`.

**Proof:**
- **`server/test/cabinet-insert.test.ts`** (new, 3 tests, against the database):
  - **Writing.** Every field of a replacing sync cabinet with carried-over settings is written as given. Settings given as the
    connection reads them, parsed, are stored as their JSON. A satellite is placed with its sync cabinet.
  - **Names.** A name in use at the site, in another case, is answered false and nothing is written. A removed cabinet keeps its name,
    and another site may use it.
  - **Hostile input.** 22 bad fields are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `cabinets.js` or `enrollment.js`, with `table-ownership`). Each of these fails:

  | Edit | What fails |
  |---|---|
  | `enrollment.ts` inserts a cabinet itself again | The ownership test |
  | The name check in the insert dropped | The names test, and `batch-approval` "a refusal with no sentence of its own…" |
  | In-office not carried over | The writing test, and `cabinet-replacement` "a sync cabinet's replacement takes its name…" |
  | The name check removed | The hostile-input test |
  | The architecture check removed | The hostile-input test |
  | The address check removed | The hostile-input test |

  Restored and `cmp` identical: 369 pass, 0 fail.

---

## D127. A cabinet's role is changed through cabinets.ts (2026-11-18)

**What the code did** (at `8bb4ce3`; one entry on the ownership debt list, F21.R2):
- **The statement.** `setCabinetRole` in `server/src/services/admin.ts:133` wrote the cabinets table itself. One `UPDATE cabinets SET role
  = $2, sync_cabinet_id = CASE …, sync_address = CASE …, sync_address_source = CASE …` changed the role and the sync columns that follow it.
- **The debt it caused.** `cabinets.ts` owns the table. The statement sets `role`, which no column owner holds, as well as
  `sync-cabinets.ts`'s columns, so `admin.ts` was listed as debt on cabinets.

**The decision:**
- **One owner.** `cabinets.ts` exports `changeCabinetRole(c, id, role, reported)`. It holds the same statement and the same conditions
  (an active cabinet only), and answers the role the cabinet had and its site, or null when there is no such active cabinet.
- **What stays in `admin.ts`.** `setCabinetRole` still reads the reported address and consumes the step-up code. It still refuses
  `not_found`, links the site's waiting satellites and audits, as before.
- **Checks.** The id must be a uuid, the role must be one of the three, and the reported address must be null or a canonical private
  IPv4 address, checked before the database is touched. `reportedAddress` only ever answers null or such an address (`lanAddress`), and the
  route's contract holds the role to the three, so no request that reached the database before is refused now.
- **Debt count:** `admin.ts` comes off cabinets, which leaves 2: `enrollment.ts`'s cabinet insert and `replacement.ts`.

**Proof:**
- **`server/test/cabinet-role-write.test.ts`** (new, 3 tests, against the database):
  - **The sync columns follow the role.**
    - A cabinet that becomes a sync cabinet starts from the reported address, and has none when nothing was reported.
    - A sync cabinet that stays one keeps the address an Admin gave it.
    - A satellite that stays one keeps its link, and drops it when it stops being a satellite.
    - A sync cabinet that stops being one drops its address.
    - The role the cabinet had and its site come back.
  - **Active only.** A pending or removed cabinet is not changed, and neither is a cabinet that does not exist.
  - **Hostile input.** 11 bad ids, roles and addresses are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `cabinets.js` or `admin.js`, with `table-ownership`). Each of these fails:

  | Edit | What fails |
  |---|---|
  | `admin.ts` writes the table itself again | The ownership test |
  | A cabinet that is not active changed | The active-only test |
  | A sync cabinet that stays one loses its own address | The sync-columns test, and no test before this one |
  | A satellite that stays one loses its link | The sync-columns test, and no test before this one |
  | The role check removed | The hostile-input test |
  | The address check removed | The hostile-input test |

  Restored and `cmp` identical: 251 pass, 0 fail.

---

## D126. The presence batch records its contacts through cabinets.ts (2026-11-18)

**What the code did** (at `7cd7b7e`; one entry on the ownership debt list, F21.R2):
- **The statement.** `Presence.flush` in `server/src/agent-api/presence.ts:46` wrote `cabinets.last_heartbeat_at` itself, one batched
  `UPDATE k … FROM cabinets k JOIN OPENJSON($1)` per 500 contacts, for active cabinets only and never backwards.
- **The debt it caused.** `cabinets.ts` owns the table and writes the same column on every heartbeat, so the column cannot be given to
  `presence.ts` (D118), and `presence.ts` was listed as debt on cabinets.

**The decision:**
- **One owner.** `cabinets.ts` exports `recordContacts(c, contacts)`. It holds the same statement, the same 500-row chunks and the same
  conditions, and answers the rows written. `presence.ts` keeps the batching in memory, the timer, one flush at a time, and putting a
  failed batch back. It calls `recordContacts` for the write.
- **Checks.** Every id must be a uuid and every time must be in `toISOString`'s own UTC form, checked before the database is touched.
- **What differs.** None of these changes the outcome:
  - a bad entry refuses the whole batch before the database, where before the database's conversion error refused it;
  - the batch is put back for the next flush either way;
  - `presence.ts` only ever passes ids of cabinets that authenticated, so neither path is reached.
- **Debt count:** `presence.ts` comes off cabinets, which leaves 3, all on cabinets: `admin.ts`, `enrollment.ts` and `replacement.ts`.

**Proof:**
- **`server/test/contacts-write.test.ts`** (new, 3 tests, against the database):
  - **Writing.** Only an active cabinet is written; a pending, a removed and another cabinet are not; an older contact does not move it
    back.
  - **Chunks.** 1,001 contacts, with the real cabinets in the first, second and third statements, are all written.
  - **Hostile input.** 11 bad lists, ids and times are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `cabinets.js` or `presence.js`, with `table-ownership`). Each of these fails:

  | Edit | What fails |
  |---|---|
  | `presence.ts` writes the table itself again | The ownership test |
  | A cabinet that is not active written | The new writing test, and `protocol` "a poll counts as contact…" |
  | A contact moved backwards | The new writing test, and `protocol` "a poll counts as contact…" |
  | Only the first statement of 500 written | The chunks test |
  | The id check removed | The hostile-input test |
  | The time check removed | The hostile-input test |

  Restored and `cmp` identical: 232 pass, 0 fail.

---

## D125. An enrolment approval creates its client and site through admin.ts, and sets the site's zone through time.ts (2026-11-18)

**What the code did** (at `3e31b39`; two entries on the ownership debt list, F21.R2):
- **The statements.** `approveEnrollment` in `server/src/services/enrollment.ts` wrote both tables itself:
  - it created the client it names with its own `IF NOT EXISTS … INSERT INTO clients` (`:196`);
  - it created the site the same way (`:208`);
  - it set a new site's time zone with a bare `UPDATE sites SET time_zone` (`:223`) and audited it itself.
- **The debt it caused.** `admin.ts` owns both tables and `time.ts` owns `sites.time_zone` (D118), so `enrollment.ts` was listed as debt
  on clients and sites.

**The decision:**
- **Rows through their owner.** A client or site the approval names is created with `insertClient` or `insertSite` (D124) when the read
  just before found no live one of that name. That read holds an update and range lock, the same condition the `IF NOT EXISTS` checked; a
  concurrent insert that wins anyway is still taken as the same outcome, as before.
- **The zone through its owner.** A new site's zone is written with `writeSiteTimeZone` in `time.ts`, which the site's page already uses.
  It takes an optional `{ enrollment }`, so the audit entry keeps naming the request that set the zone, as it did.
- **What differs.** Three things now happen that did not before, and none of them changes the outcome:
  - the entry's `before` is read from the row, not written as null; a new site has no zone, so it is still null;
  - `writeSiteTimeZone` refuses a site that is not live, and the site was created in the same transaction, so it is live;
  - it checks the site's cabinets' clocks again, and the new site has none yet.
- **Debt count:** `enrollment.ts` comes off clients and sites, which leaves 4, all on cabinets.

**Proof:**
- **`server/test/site-policies.test.ts`**, "a new site's policies are confirmed with its first approval…", gains assertions. No existing
  assertion was changed. They check that:
  - the `site.time_zone` entry's details are exactly `{ before: null, timeZone, enrollment: requestId }`;
  - after three approvals naming the same client, there is one live client of that name, with the sites East and West.
- **Red checks** (every file that imports `enrollment.js`, with `table-ownership`). Each of these fails:

  | Edit | What fails |
  |---|---|
  | The approval inserts a client itself again | The ownership test (1 of 277) |
  | The new client not created | Every approval of a new client: `admin`'s and `agent-api`'s cabinets cannot be enrolled, and those files fail from their first test. The run then hung, was stopped at one hour, and was run again with a 15-minute limit, which failed the same way |
  | The zone written without its request | The site-policies test above (1 of 277) |
  | `writeSiteTimeZone` drops the request | The site-policies test above (1 of 277) |

  Restored and `cmp` identical, 277 of 277 pass.

---

## D124. The bulk import creates its clients and sites through admin.ts (2026-11-18)

**What the code did** (at `20f7b86`; two entries on the ownership debt list, F21.R2):
- **The statements.** `importClientsAndSites` in `server/src/services/fleet-import.ts:83` and `:89` inserted its new client and site rows
  itself, with the same `INSERT INTO clients` and `INSERT INTO sites` that `createClient` and `createSite` in `admin.ts` use.
- **The debt it caused.** Row creation belongs to the table owner (D118), and `admin.ts` owns clients and sites, so `fleet-import.ts` was
  listed as debt on both.

**The decision:**
- **One place.** `admin.ts` exports `insertClient(c, id, name)` and `insertSite(c, id, clientId, name)`, the one place each row is created.
  The Admin screens and the bulk import both use them. The caller still decides who may, consumes the code and audits, as before, and a
  name in use still fails with the database's unique-index error, which each caller turns into its own `name_taken`.
- **Checks.** The ids must be uuids and the name 1 to 128 characters with no control character or angle bracket, checked before the
  database is touched. That is the loosest name any caller's contract allows (`site-create`'s), so no request the contracts accept is
  refused; the contracts stay the first line.
- **Not in this change.** `enrollment.ts` still creates the clients and sites an enrolment approval names, and is the next entry.
- **Debt count:** `fleet-import.ts` comes off clients and sites, which leaves 6.

**Proof:**
- **`server/test/client-site-insert.test.ts`** (new, 2 tests, against the database):
  - **Writing.** A client and a site are created with the id, client and name given; the same name in another case fails with the
    unique-index error.
  - **Hostile input.** 14 bad ids and names are refused, each with its own reason, on a connection that throws if used; a name of 128
    characters outside the basic plane is not refused by the check.
- **Red checks** (every file that imports `admin.js` or `fleet-import.js`, with `fleet-import` and `table-ownership`, 41 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | The import inserts a client itself again | The ownership test |
  | The client row given another id | The new writing test, `fleet-import` "a list is previewed, then imported…", and `sqlserver-services` "clients, sites, issue types…" |
  | The name check removed | The hostile-input test |
  | The client id check on a site removed | The hostile-input test |

  Restored and `cmp` identical, 41 of 41 pass.

---

## D123. A file-facts list is written with one fixed statement per level (2026-11-18)

**What the code did** (at `243d119`; three entries on the ownership debt list, F21.R2):
- **The statement.** `setAllowlist` in `server/src/services/filefacts-allowlist.ts:216` wrote a client's, site's or cabinet's own
  file-facts paths with one statement that built both its table and its column at run time:
  `UPDATE ${TABLE[level]} SET ${ALLOWLIST_COLUMN} …`.
- **The debt it caused.** The file was declared in `RUNTIME_TABLE_WRITES` and listed as debt on clients, sites and cabinets, though nothing
  else writes `filefacts_paths`. It was the same shape D122 removed from `approved-apps.ts`.

**The decision:**
- **Fixed statements.** `filefacts-allowlist.ts` owns `filefacts_paths` on clients, sites and cabinets. It writes the column through
  `writeAllowlistLevel(c, level, key, value)`, with one fixed statement per level, the same stored text, and the same live-row conditions.
- **Checks.** The level and the id are checked before the database is touched. The function answers whether a live client, site or
  cabinet took the list, and `setAllowlist` turns false into `not_found`, as before.
- **Why it is exported.** `setAllowlist` reads the level first (`readLevel` checks the id and refuses a removed scope), so these checks are
  the second line. The function is exported so the module's own test can hold them, as in D122.
- **Run-time writers left.** `filefacts-allowlist.ts` has none, so its `RUNTIME_TABLE_WRITES` entry comes off. Only the accepted demo
  simulator still writes through a table built at run time.
- **Debt count:** `filefacts-allowlist.ts` comes off all three tables, which leaves 8.

**Proof:**
- **`server/test/filefacts-write.test.ts`** (new, 2 tests, against the database):
  - **Writing.** Each level's list goes to that level only, and null clears it. A removed site or cabinet is not written and keeps what it
    had.
  - **Hostile input.** 6 bad levels and ids are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `filefacts-allowlist.js`, with `table-ownership`, 54 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A run-time table name back | The run-time declaration test |
  | A site's list written to its client | The new writing test, `setting-origins` "a cabinet approved after its site…", and the column-owner and covered-set tests |
  | A removed cabinet still written | The new writing test |
  | The id check removed | The hostile-input test |

  Restored and `cmp` identical, 54 of 54 pass.

---

## D122. An approved-programs list is written with one fixed statement per level (2026-11-18)

**What the code did** (at `900a1b9`; three entries on the ownership debt list, F21.R2):
- **One run-time statement.** `writeLevel` in `server/src/services/approved-apps.ts:502` wrote a client's, site's or cabinet's list with a
  statement that built both its table and its column at run time: `UPDATE ${TABLE[level]} SET ${APPS_COLUMN} …`.
- **What that cost.** The reader can see neither, so the file was declared in `RUNTIME_TABLE_WRITES` and listed as debt on clients, sites
  and cabinets. Nothing else writes `approved_apps`.

**The decision:**
- **Fixed statements.** `approved-apps.ts` owns `approved_apps` on clients, sites and cabinets, and writes it with one fixed statement per
  level. The text it stores and the live-row conditions are as before.
- **Checks.** Before the database is touched, the function checks that the level is client, site or cabinet and that the id is a uuid.
- **Why export it.** Every caller in the module reads the level first (`readRaw`, which checks the id and refuses a removed scope), so these
  checks and the live-row condition are the second line. No public path can turn them red. The function is exported as
  `writeApprovedLevel` so the module's own test can hold them.
- **`approved-apps.ts` has no run-time table write left**, so its `RUNTIME_TABLE_WRITES` entry comes off.
- **Debt count:** `approved-apps.ts` comes off all three tables, which leaves 11.

**Proof:**
- **`server/test/approved-apps-write.test.ts`** (new, 2 tests, against the database):
  - **Writing.** Each level's list goes to that level only, and null clears it. A removed site or cabinet is not found and keeps what it
    had.
  - **Hostile input.** 6 bad levels and ids are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (every file that imports `approved-apps.js`, with `table-ownership`, 113 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A run-time table name back | The run-time declaration test |
  | A site's list written to its client | The new writing test, `approved-list-signing-sql` "signing the approved list…", and the column-owner and covered-set tests |
  | A removed cabinet still written | The new writing test |
  | The id check removed | The hostile-input test |

  The last two failed no test before the new file: no public path reaches them.

  Restored and `cmp` identical, 113 of 113 pass.

---

## D121. A client's or site's scanner hardware IDs are written in one place, device-settings.ts (2026-11-18)

Numbered D121 as the next free number on the trunk. `feat/remote-access-tunnel` also carries a D120 and a D121, so it renumbers when it
lands (review of #315).

**What the code did** (at `66e66c4`; three entries on the ownership debt list, F21.R2):
- **`device-settings.ts`.** `setScanner` wrote a client's or site's scanner hardware IDs through a table name built at run time
  (`UPDATE ${TABLE[level]} SET scanner_hardware_ids …`). So the file was declared in `RUNTIME_TABLE_WRITES` and listed as debt on clients
  and sites.
- **`client-scanner.ts`.** Switching a client's fingerprint scanner on with IDs set `clients.scanner_hardware_ids` in its own statement,
  behind a condition built at run time. That made a second writer of the column, so `client-scanner.ts` stayed debt after D120.

**The decision:**
- **One owner for the column.** `device-settings.ts` owns `scanner_hardware_ids` on clients and sites, and exports
  `writeScannerIds(c, level, id, ids)`.
  - It has one fixed statement per level, and writes only a live client or site.
  - It stores the same JSON text as before.
  - Before the database is touched it checks the level, the id, and the list against the contract's rule: 1 to 16 distinct hardware IDs
    of `common.schema.json`'s pattern, or null.
- **The callers.** `setScanner` calls it. The scanner switch calls it when it is given IDs, and without them leaves the client's IDs as
  they were, as before. The switch's own statement is now fixed text that sets only `fingerprint_scanner` and `scanner_service`.
- **The column owners.**

  | Column | Owner |
  |---|---|
  | `scanner_hardware_ids` on clients and sites | `device-settings.ts` |
  | `sync_ports` on clients | `device-settings.ts` (nothing else writes it) |
  | `fingerprint_scanner` and `scanner_service` on clients | `client-scanner.ts` |

- **`device-settings.ts` has no run-time table write left**, so its `RUNTIME_TABLE_WRITES` entry comes off.
- **Debt count:** `device-settings.ts` comes off clients and sites, and `client-scanner.ts` off clients, which leaves 14.

**Proof:**
- **`server/test/scanner-ids-write.test.ts`** (new, 2 tests, against the database):
  - **Writing.** Each level's IDs go to that level only, can be cleared to inherit, and a removed site, or a client that does not exist,
    is not written.
  - **Hostile input.** 13 inputs are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (the new file, `device-settings`, `client-scanner-sql` and `table-ownership`, 22 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A run-time table name back in `device-settings.ts` | The run-time declaration test |
  | A site's IDs written to its client | The new writing test, `device-settings.test.ts` "scanner IDs: the cabinet's own, else the site's…", and the column-owner and covered-set tests |
  | A removed site still written | The new writing test |
  | The list not checked | The hostile-input test |
  | Switching the scanner on and dropping its IDs | `client-scanner-sql` "switching on with signing…" |
  | `client-scanner.ts` writing the IDs itself again | The unlisted-write and covered-set tests |

  Restored and `cmp` identical, 22 of 22 pass.

---

## D120. A watched-services list is written in one place, watched-services.ts (2026-11-18)

**What the code did** (at `af88248`; three entries on the ownership debt list, F21.R2):
- **`watched-services.ts`.** `setWatched` wrote a client's, site's or cabinet's own list with one statement whose table it built at run
  time (`UPDATE ${table} SET watched_services …`). The reader cannot see a table built that way, so the file was declared in
  `RUNTIME_TABLE_WRITES` and listed as debt on all three tables.
- **`client-scanner.ts`.** Switching a client's fingerprint scanner on or off set `clients.watched_services` too, in the same statement as
  its own columns: the scanner's service is added to the list, or taken off it. So the column had two writers, and D118 could give it no
  owner.

**The decision:**
- **One owner for the column.** `watched-services.ts` owns `watched_services` on clients, sites and cabinets, and exports
  `writeWatchedServices(c, level, id, names)`.
  - It has one fixed statement per level, so the table each writes is in the text.
  - It writes only a live client, site or cabinet, and answers whether one took the list.
  - Before the database is touched it checks the level, the id, and every name against the watched-services contract's rule, at most 16.
  - It stores the same JSON text the data layer stored before.
- **The callers.** `setWatched` and the scanner switch both call it. The switch's own statement now sets only `fingerprint_scanner`,
  `scanner_service` and, when given, `scanner_hardware_ids`. Switching off still leaves the list alone unless the service was on it.
- **`watched-services.ts` has no run-time table write left**, so its `RUNTIME_TABLE_WRITES` entry comes off.
- **The column reader** now counts a `SET` with part of it built at run time (`${…}`) as unreadable, not read in part. The scanner
  switch's statement is that shape, with `scanner_hardware_ids` behind a condition. The reader had stopped at the quote inside the
  `${…}` and would have read the statement as setting only the first two columns.
- **What stays debt.** `client-scanner.ts` stays on the debt list for clients. `scanner_hardware_ids` is also written by
  `device-settings.ts` through a run-time table, which is its own change.
- **Debt count:** `watched-services.ts` comes off all three tables, which leaves 17.

**Proof:**
- **`server/test/watched-services-write.test.ts`** (new, 2 tests, against the database):
  - **Writing.** Each level's list goes to that level only, a list can be cleared to inherit, and a removed site or cabinet, or a client
    that does not exist, is not written.
  - **Hostile input.** 11 inputs are refused, each with its own reason, on a connection that throws if used.
- **The reader test** gains the scanner switch's statement, read as unreadable.
- **Red checks** (the new file, `client-scanner-sql`, `services`, `sqlserver-services` and `table-ownership`, 37 tests). Each of these
  fails:

  | Edit | What fails |
  |---|---|
  | A run-time table name back in `watched-services.ts` | The run-time declaration test |
  | A site's list written to its client | The new writing test, `services.test.ts` "watch lists: the most specific level wins…", and the column-owner and covered-set tests |
  | A removed cabinet still written | The new writing test |
  | The names not checked | The hostile-input test |
  | Switching the scanner on without watching its service | `client-scanner-sql` "switching on with signing…" |
  | Switching it off and keeping its service watched | `client-scanner-sql` "switching off: … the service off the watched list" |
  | A run-time `SET` read in part again | The reader test |

  Restored and `cmp` identical, 37 of 37 pass.

---

## D119. A cabinet's make and model are written in one place, config-ingest.ts (2026-11-18)

**What the code did** (at `68e1f67`; two entries on the ownership debt list, F21.R2):
- **Two writers of one pair of columns.** `cabinets.manufacturer` and `cabinets.model` were set by two files with the same statement, each
  trimming what the cabinet reported to 200 characters:
  - `config-ingest.ts:90`, from a configuration snapshot's hardware item;
  - `commands.ts:252`, from a `system.hardware` result.

  With two writers, D118 could give the columns no owner, so both files stayed on the debt list. `commands.ts` also sets `ipv4` and
  `ipv4_at` from a `network.config` result, and nothing else writes those.
- **What no test held.** A `system.hardware` result keeping the make and model. With that write taken out of `commands.ts`, every test
  still passed.

**The decision:**
- **One owner for the pair.** `config-ingest.ts` owns `manufacturer` and `model` and exports
  `rememberCabinetModel(c, cabinetId, { manufacturer, model })`, the statement both files ran. `commands.ts` calls it for a
  `system.hardware` result, in the same transaction as before.
- **What it does.** It checks the cabinet is a uuid before the database is touched, and trims each value to 200 characters. A value the
  cabinet did not give (missing, empty or not text) keeps the stored one, and with neither nothing is written.
  - The `commands.ts` path used `?.trim()` and would have thrown on a value that was not text. The output contract refuses one before it
    gets there, so nothing that works today changes.
- **`commands.ts` owns `ipv4` and `ipv4_at`.**
- **Debt count:** both files are now covered by their own columns, so both entries for `cabinets` come off, which leaves 20.

**Proof:**
- **`server/test/cabinet-model.test.ts`** (new, 3 tests, against the database):
  - **Keeping the values.** They are trimmed and kept. An empty make, or a value that is not text, keeps the stored one, and another cabinet
    is untouched.
  - **Nothing to keep, and hostile input.** Four empty reports write nothing on a connection that throws if used, and seven bad cabinet ids
    are refused there.
  - **The command path.** A real `system.hardware` result, the contract's `typical.json`, sent through `issueCommand` and `storeResult`,
    keeps the make and model it reports.
- **`table-ownership.test.ts`'s covered set** gains `commands.ts` and `config-ingest.ts` for `cabinets`.
- **Red checks** (`cabinet-model`, `baselines`, `readings` and `table-ownership`, 50 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | `commands.ts` writing the columns itself again | The unlisted-write and covered-set tests |
  | A `system.hardware` result no longer kept | The command-path test (no test failed on this before it) |
  | An empty value overwriting the stored one | The first two new tests |
  | The cabinet check removed | The hostile-input test |

  Restored and `cmp` identical, 50 of 50 pass.

---

## D118. A setting column on a client, site or cabinet is owned by its feature module (2026-11-18)

**What the code did** (at `271121a`; the last 32 entries on the ownership debt list, F21.R2):
- **Owners of whole tables.** `clients` and `sites` are owned by `services/admin.ts`, and `cabinets` by `services/cabinets.ts`.
- **What the other writers do.** Most of the 32 entries are feature modules setting their own column on one of those rows:
  - `time.ts` sets `time_zone` and `clock_tolerance_seconds`;
  - `firewall-policy.ts` sets `firewall_policy`;
  - `network-baseline.ts` sets `network_baseline`;
  - `rollouts.ts` sets `in_office`;
  - `sync-cabinets.ts` sets the sync address and the sync cabinet.
- **What the rule assumed.** The ownership rule only knew tables, so every one of these counted as debt to move behind `admin.ts` or
  `cabinets.ts`.

**The decision** (the owner's, asked 2026-11-18; spec 09 "Who owns the setting columns of clients, sites and cabinets"):
- **Column owners.** A table's entry in `table-owners.ts` can name `columns`, mapping each column to the module that owns it.
- **What a column owner may write.** A file is not debt for a table when every write it makes of it is a plain `UPDATE` whose `SET` names
  only columns it owns there. An update through an alias counts, read through the alias.
- **What stays with the table's owner.** `INSERT`, `DELETE`, `MERGE`, a `SET` the reader cannot split into columns, and a table named at run
  time. So do creating, removing and renaming a row, and every column no feature owns.
- **Why not the alternatives.** Moving every write into `admin.ts` and `cabinets.ts` would make those two hold every feature's rules.
  Accepting the writers as exceptions would stop anything checking which module sets which column.
- **What is declared now.** Only columns that one file sets and that cover all of that file's writes of the table:

  | Table | Column | Owner |
  |---|---|---|
  | `clients` | `firewall_policy` | `firewall-policy.ts` |
  | `clients` | `time_zone`, `clock_tolerance_seconds` | `time.ts` |
  | `clients` | `write_paused`, `write_pause_reason` | `writes.ts` |
  | `sites` | `firewall_policy` | `firewall-policy.ts` |
  | `sites` | `time_zone`, `clock_tolerance_seconds` | `time.ts` |
  | `sites` | `sync_ports` | `settings.ts` |
  | `sites` | `network_baseline` | `network-baseline.ts` |
  | `cabinets` | `scanner_hardware_ids` | `settings.ts` |
  | `cabinets` | `in_office` | `rollouts.ts` |
  | `cabinets` | `sync_address`, `sync_address_source`, `sync_cabinet_id` | `sync-cabinets.ts` |

- **What stays debt, and why:**
  - shared columns: `manufacturer` and `model` (`commands.ts` and `config-ingest.ts`), and `watched_services` (`client-scanner.ts` and
    `watched-services.ts`);
  - writes through a table named at run time: `approved-apps.ts`, `device-settings.ts`, `filefacts-allowlist.ts`, `watched-services.ts`;
  - row creation: `enrollment.ts`, `fleet-import.ts`;
  - row removal and renaming: `replacement.ts`, `admin.ts` for `cabinets`;
  - `presence.ts`.

  Each needs its own change.
- **Debt count:** 10 entries come off, which leaves 22.

**Proof** (`server/test/table-ownership.test.ts`, 8 tests, 3 of them new; reader in `server/test/table-writes.ts`):
- **What the new tests check.**
  - Every declared column exists in the migrations.
  - Every column owner sets its column.
  - No column is declared for the table's owner or an accepted writer.
  - The set of files the columns cover is exactly the ten above. Changing it is changing what counts as debt.
  - A debt entry its own columns cover must come off.
- **The reader's self-test** gains column cases:
  - a comma inside `COALESCE(…)` does not split a `SET`;
  - an alias's columns are read;
  - an `INSERT`, a `DELETE` and a `SET` built at run time are other writes;
  - a clause it cannot split is unreadable;
  - a subquery's own `FROM` or `WHERE` does not end the `SET` clause early. The clause is cut only outside parentheses, and a statement
    that ends inside an open one is unreadable (`setClause`, added after review of #313). Before this, `SET a = (SELECT … FROM … WHERE
    …), b = …` was read as setting `a` alone, so a file setting a column it does not own could count as covered;
  - a quoted string (`'…'`, with `''` inside it) and a comment (`--` to the end of the line, `/* … */`) are just as opaque. A word in one
    no longer ends the clause, a comma in one no longer splits it, and text that ends inside one is unreadable (`opaqueEnd`, also after
    review of #313). Before this, `SET write_pause_reason = 'paused from the console', write_paused = 1` was read as setting the reason
    alone;
  - a part of a `SET` that starts with a comment is read past the comment to its column. `alerts.ts` writes one before `severity = …` in
    two of its three folds: the first one (`writeAlerts`, line 289) and `FOLD_EVENT` at 344. `FOLD_EVENT` read as another write until this
    change; `writeAlerts` was not read at all before the reach change below;
  - an `UPDATE` or `DELETE` through an alias is followed to its `FROM` anywhere in its own statement, up to the semicolon or the end of the
    string that holds it. The reader used to look only 600 characters past the verb. The first fold in `alerts.ts` (`writeAlerts`,
    line 289) has its `FROM alerts a` at 610, so that write was not read at all: not as a column update, and not as another write
    (review of #313). The table-writer scan the debt list is checked against had the same window and uses the same reach now. It finds no
    writer it did not find before, since no ownership test changed.
- **Red checks.** Each of these fails:

  | Edit | What fails |
  |---|---|
  | A covered column left undeclared (`clients.time_zone`) | The unlisted-write test and the covered-set test |
  | A covered file left on the debt list | The shrink test |
  | A column the table does not have | The column test |
  | A column owner that never sets its column | The column test |
  | A column owner that also inserts the table, or sets another feature's column (`time.ts` with an `INSERT INTO sites`, or setting `network_baseline`) | The unlisted-write test and the covered-set test |
  | The reader splitting at a comma inside a call | The reader test |
  | The reader not reading an alias's columns | The reader test, the unlisted-write test and the covered-set test |
  | The `SET` clause cut at any depth again | The reader test, on the subquery case |
  | Strings and comments read like the rest of the statement again | The reader test, on the string case |
  | A part's leading comment not skipped | The reader test, on the comment case and the `alerts.ts` folds |
  | The 600-character reach back | The reader test, on the three `alerts.ts` folds |

  Restored and `cmp` identical, 8 of 8 pass.

---

## D117. Settings rows are removed only by settings.ts, through removeSetting (2026-11-17)

**What the code did** (at `db9616f`; seven entries on the ownership debt list, F21.R2):
- **No way to remove a setting.** `services/settings.ts` owns the `settings` table and had `upsertSetting` to write a row, but nothing to
  remove one. Six modules each removed their own fleet-level row with their own `DELETE FROM settings`, to fall back to the default:

  | File | Line | Key |
  |---|---|---|
  | `approved-apps.ts` | 498 | `apps.approved` |
  | `device-settings.ts` | 114 | `sync.ports` |
  | `filefacts-allowlist.ts` | 213 | `filefacts.paths` |
  | `firewall-policy.ts` | 120 | `firewall.policy` |
  | `time.ts` | 69 | `time.zone` |
  | `time.ts` | 144 | `time.clockTolerance` |
  | `watched-services.ts` | 60 | `services.watched` |

  None of these took the per-key lock `upsertSetting` takes, and two (`time.ts`) built the statement text from the key.
- **A hand-written upsert.** `writes.ts:93` wrote the fleet write pause with its own `MERGE settings`.

**The decision:**
- **The counterpart of `upsertSetting`.** `settings.ts` exports `removeSetting(db, key)`. It checks the key before the database is touched:
  1 to 200 letters, digits, dots, colons, dashes or underscores, which is every key the platform uses. It takes the same per-key lock as
  `upsertSetting`, removes only that row, and answers whether there was one. It runs in the caller's transaction.
- **The six modules call it.** Each removal keeps its place, its transaction and its audit.
- **`writes.ts` calls `upsertSetting`.** It writes the same value, author and time, under the per-key lock.
- **The audit sweep's exception moves with the statement.** `audit-sweep.test.ts` excused `approved-apps.ts`'s `DELETE FROM settings`
  because the callers of `writeLevel` audit it. The other five removals passed because their own functions write an audit row. The one
  `DELETE` is now in `removeSetting`, which writes none, so the exception names `settings.ts` and every caller:
  - five audit in the function that calls it: `device-settings`, `filefacts-allowlist`, `firewall-policy`, `time` (twice) and
    `watched-services`;
  - `approved-apps` audits in the callers of `writeLevel`.

  Without the moved entry the sweep fails, naming `services/settings.ts:32`.
- **Debt count:** all seven entries for `settings` come off, which leaves 32. The `settings` table has no debt entry left. Only the
  accepted demo simulator and `usb-sql.ts` write it outside `settings.ts`.

**Proof:**
- **`server/test/settings-removal.test.ts`** (new, 3 tests, against the database):
  - **Removing.** A removal takes only the key it names and says whether it was there.
  - **Rollback.** A removal in a transaction that rolls back leaves the row, and a write after a removal in the same transaction adds it
    back.
  - **Hostile input.** 12 keys are refused on a connection that throws if used: an injection, spaces, a slash, a percent sign, a newline,
    a list and an object among them.
- **Red checks** (`settings-removal`, `table-ownership`, `site-policies`, `writes` and `clock-tolerance`, 30 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | `time.ts` deleting from `settings` again | The ownership test |
  | A removal that removes nothing | Both removal tests and two `site-policies` tests that clear the fleet zone |
  | A removal that takes every key | The first removal test |
  | The key check disabled | The hostile-input test |
  | The fleet zone never cleared | The same two `site-policies` tests |
  | The fleet write pause not written | `writes.test.ts` "a fleet or client write pause stops writes but not reads" |

  Restored and `cmp` identical, 30 of 30 pass.
- **Neighbours.** The 28 files that import a changed module, with `table-ownership`, `import-cycles`, `module-load-order`, `audit-sweep`,
  `settings-removal`, `site-policies` and `writes`: 281 of 288 in the first run, with 5 skipped and 2 failures.
  - **`audit-sweep`:** fixed by moving the exception, as above.
  - **`demo.test.ts`** "every simulated cabinet reports its configuration…": it timed out waiting for drift to clear. It passed alone,
    19 of 19. It writes no setting, so the cause is not established.

---

## D116. The console sign-in's account writes go through users.ts, the users' owner (2026-11-17)

**What the code did** (at `b2fb6f0`; the last entry on the `users` table's debt list, F21.R2):
- **Nine writes.** `server/src/console-api/auth-routes.ts` wrote the `users` table with its own statements, none of which checked
  what it was given:

  | Line | Write |
  |---|---|
  | 101 | Clearing the failure count and lifting a lock (a sign-in that needs no code) |
  | 106 | Recording a finished sign-in |
  | 146 | Spending a sign-in code's step, and recording the sign-in when it completes |
  | 163 | Keeping the authenticator secret being set up |
  | 180 | Turning the authenticator on |
  | 206 | Setting a password the person chose |
  | 231 | Marking the tour done |
  | 250 | Spending a step-up code's step |
  | 278 | Clearing the failure count after a confirmed password |

- **Who owns that table.** `users` belongs to `services/users.ts`.

**The decision:**
- **Each statement moves into `users.ts`, unchanged.** The new functions are `clearAuthFailures` (with `unlock`), `recordSignedIn`,
  `spendSignInStep`, `pendingAuthenticatorSecret`, `enableAuthenticator`, `setOwnPassword` and `markTourCompleted`. The step-up claim was
  already the same statement as D115's `spendCodeStep`, which it now uses. The routes still decide every stage, audit it and manage
  sessions and devices.
- **What each checks** before the database is touched, with a plain error:
  - the account id is a uuid;
  - the step is a whole number, 0 or more;
  - the flags are booleans;
  - the sealed secret is 1 to 1024 bytes;
  - the password hash is 1 to 1024 characters with no spaces.

  Every value comes from the session, the database or the server's own hashing, so no sign-in that works today is refused.
- **Debt count:** the `console-api/auth-routes.ts` entry comes off, which leaves 39. The `users` table has no debt entry left; only the
  accepted demo simulator writes it outside `users.ts`.

**Proof:**
- **`server/test/sign-in-account-writes.test.ts`** (new, 5 tests, against the database). Each function writes only the account it names.
  - **Clearing the count.** It lifts the lock only when asked.
  - **Sign-in steps.** A step is spent once and only when newer, clears the count, and records the sign-in only when it completes.
  - **Authenticator setup.** It keeps the first pending secret and then turns the authenticator on; after that nothing is pending.
  - **Password and tour.** A chosen password no longer has to be changed.
  - **Hostile input.** 18 inputs are refused, each with its own reason, on a connection that throws if used.
- **`server/test/sign-in-route-writes.test.ts`** (new, 3 tests, through the real routes). The first red-check pass found that no test
  checked three of the routes' own writes, before this change or after it. The new tests check them:
  - a sign-in that needs no code clears the count and lifts a lock that has run out;
  - a sign-in finished with a code records it, and a correct password alone does not clear the count when a code follows;
  - a confirmed password clears the count.
- **Red checks** (the two new files, `console-api` and `table-ownership`). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A `users` write back in the routes | The ownership test |
  | Clearing that always lifts the lock | The clearing test |
  | A code step that always records the sign-in | The step test |
  | A code step taken again | The step test |
  | The pending secret swapped | The setup test, and `console-api` "authenticator setup shows the same secret until it is confirmed" |
  | Enabling that forgets the step | The setup test |
  | A chosen password that must still be changed | The password test |
  | The login route not clearing the count | The first route test |
  | The confirm-password route not clearing the count | The third route test |
  | The code route never recording a finished sign-in | The second route test |
  | The account, step or secret check disabled | The hostile-input test |

  The three route edits failed no test until the route tests were added. Restored and `cmp` identical, all pass.

---

## D115. The command line's account writes go through users.ts, the users' owner (2026-11-17)

**What the code did** (at `c1a1c6d`; an entry on the ownership debt list, F21.R2):
- **Four writes.** `server/src/cli.ts` wrote the `users` table four times with its own statements:
  - spending an authenticator step for a command proved with `--code` (`cli.ts:115`);
  - `user resume-writes` (`cli.ts:296`);
  - `user add` (`cli.ts:312`);
  - `user reset-password` (`cli.ts:327`).
- **Who owns that table.** `users` belongs to `services/users.ts`.
- **No input check.** None of the four checked what it was given. A malformed username or name reached the table, whose check
  constraint refused it with a database error.

**The decision:**
- **Each statement moves into `users.ts`, unchanged.** The new functions are `spendCodeStep`, `resumeWritesByUsername`,
  `addUserFromCommandLine` and `setTemporaryPasswordByUsername`. The command line still authorizes each command, audits it and ends
  sessions as before.
- **What each checks** before the database is touched, with a plain error the command line prints (exit code 1):
  - the account id is a uuid;
  - the step is a whole number, 0 or more;
  - the username follows the table's rule;
  - the name is 1 to 128 characters with no control characters;
  - the role is tier1, tier2 or admin;
  - the password hash is 1 to 1024 characters with no spaces.
- **What changes for an operator.** `user add` with a username the table would refuse now gets the rule in words, not the constraint error.
  A name with a control character is refused now; that one the table accepted. A name made only of spaces is refused in words too, where
  the table refused it already with a constraint error, because its length check ignores trailing spaces and counts a name of spaces as none,
  and the command line refused an empty one before the table was reached.
- **Behaviour kept as it was.** The command line's `user resume-writes` still resumes whatever paused the person (unlike the console's,
  which refuses when they are not paused), and its `user add` still relies on the table's unique key for a username already used.
- **Debt count:** the `cli.ts` entry for `users` comes off, which leaves 40. The console sign-in routes (`auth-routes.ts`) are the last
  writer of `users` outside `users.ts`.

**Proof:**
- **`server/test/cli-account-writes.test.ts`** (new, 4 tests, against the database):
  - **Steps.** A step is spent once and only when newer, and clears the failure count. Another account is untouched, and an unknown
    account answers false.
  - **Resume.** Resuming by username clears the pause and its reason. An unknown username is not found, and a capitalised one is refused.
  - **Add and reset.** An added account must change its temporary password. A temporary password clears the lock and touches no other
    account.
  - **Hostile input.** 21 inputs are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (`cli-account-writes`, `cli-authority` and `table-ownership`, 22 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A `users` write back in `cli.ts` | The ownership test |
  | A spent step taken again | The first new test |
  | Resuming that keeps the reason | The second new test |
  | A new account that need not change its password | The third new test |
  | A temporary password that keeps the lock | The third new test |
  | The username check skipped | The second and fourth new tests (TypeScript reported a type error but still built) |
  | The step check or the name check disabled | The hostile-input test |

  Restored and `cmp` identical, 22 of 22 pass.
- **One check that stays green.** The command line ignoring a step already spent fails no test.
  - `totp.verify` already refuses a step not newer than the last one spent, so a code used twice in a row is refused before the
    statement runs (`cli-authority` "a code is used once" holds either way).
  - The statement's own condition matters only for two uses of one code at once. The first new test holds that condition.

---

## D114. A person over their write limit is paused by users.ts, the users' owner (2026-11-17)

**What the code did** (at `7b97ddc`; an entry on the ownership debt list, F21.R2):
- **The write.** `recordLimitPause` in `server/src/services/writes.ts:75-86` paused a person's writes when a write went over their hourly
  limit, with its own `UPDATE users`:
  - it sets `writes_paused` and keeps a reason already given;
  - it runs only when the person was not paused already.

  Then it audited `writes.user_paused` and raised the `write_volume` security alert, with the person's username and limit.
- **Who owns that table.** `users` belongs to `services/users.ts`, which already holds the opposite write, `resumeUserWrites`.

**The decision:**
- **The pause moves; the audit and the alert stay.** `users.ts` exports `pauseUserWritesForLimit(c, id)` with the same statement, in the
  caller's transaction. It answers the username and limit when it paused the person, and null when they were paused already or there is no
  such account. `writes.ts` audits and raises the alert only on an answer, as before when exactly one row changed.
- **The account is checked** to be a uuid before the database is touched.
- **Debt count:** the `services/writes.ts` entry for `users` comes off, which leaves 41.

**Proof:**
- **`server/test/write-limit-pause.test.ts`** (new, 3 tests, against the database):
  - **Pausing.** A person is paused once, with the reason, and the answer gives their username and limit (id in upper case). A second
    pause answers null, another account is untouched, and an unknown account answers null.
  - **Reason and rollback.** A reason an Admin already gave is kept, and a pause in a transaction that rolls back leaves the account as
    it was.
  - **Hostile input.** Nine accounts that are not a uuid are refused on a connection that throws if used.
- **Red checks** (`write-limit-pause`, `writes`, `write-safety` and `table-ownership`, 24 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A `users` write back in `writes.ts` | The ownership test |
  | The pause not recorded | Four write-limit tests in `writes.test.ts` and `write-safety.test.ts` |
  | A pause that repeats | The first new test |
  | The reason overwritten | The second new test |
  | The account check removed | The hostile-input test |

  Restored and `cmp` identical, 24 of 24 pass.

---

## D113. A failed sign-in is counted against the account by users.ts, the users' owner (2026-11-17)

**What the code did** (at `d4ccf11`; an entry on the ownership debt list, F21.R2):
- **The write.** `recordAuthFailure` in `server/src/services/auth-failures.ts:10-16` counted a failed sign-in or step-up code against the
  account with its own `UPDATE users`. The statement:
  - starts the count again at 1 once an earlier lock has run out;
  - locks the account for 15 minutes at the fifth failure;
  - lifts a lock that has run out.

  At the fifth failure the function then raised a security alert.
- **Who owns that table.** `users` belongs to `services/users.ts`.
- **Who calls it.** The console's sign-in and step-up routes, the command line's sign-in, and its per-command code check.

**The decision:**
- **The statement moves; the policy stays.** `users.ts` exports `countAuthFailure(db, id, lockAt, lockMinutes)` with the same statement.
  It returns the count and the username after the change, or null when there is no such account. `auth-failures.ts` keeps the policy
  (five failures, 15 minutes), the alert and its title, and calls it.
- **What it checks** before the database is touched, each with its own message:
  - the account is a uuid;
  - the failures that lock are a whole number from 1 to 100;
  - the minutes locked are a whole number from 1 to 1440.

  Every caller passes an account id read from the database, so no sign-in that works today is refused.
- **Debt count:** the `services/auth-failures.ts` entry for `users` comes off, which leaves 42.

**Proof:**
- **`server/test/auth-failure-count.test.ts`** (new, 3 tests, against the database):
  - **Counting and locking.** Each failure counts one. The third of three locks the account for its 15 minutes, given the id in upper
    case. Another account is untouched, and an unknown account answers null.
  - **An expired lock.** A lock that has run out starts the count again at one and is lifted.
  - **Hostile input.** 11 inputs are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (`auth-failure-count`, `console-api` and `table-ownership`, 27 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A `users` write back in `auth-failures.ts` | The ownership test |
  | A failure not counted | Three `console-api` sign-in tests (five failures lock; guessing codes locks; the count starts again after a lock) |
  | Reaching the limit not locking | The first new test and those three |
  | A lock that ran out not starting the count again | The second new test (no `console-api` test catches this alone) |
  | The account check or the number check disabled | The hostile-input test |

  Restored and `cmp` identical, 27 of 27 pass.

---

## D112. A batch's event links are written by events.ts, the events' owner (2026-11-17)

Numbered D112 because #271 takes D111 (D110 went to #306).

**What the code did** (at `e67dc55`; an entry on the ownership debt list, F21.R2):
- **The write.** `processBatch` in `server/src/services/alerts.ts:215-219` ended by recording, for every event of the batch that raised,
  joined or resolved an alert or matched a rule, that alert and rule, with its own `UPDATE events … FROM OPENJSON(…)`.
- **Who owns that table.** `events` belongs to `services/events.ts`. This was the last entry on its debt list.
- **Who calls it.** `processBatch` has one caller, `storeEvents` in `events.ts`, in the same transaction.

**The decision:**
- **`alerts.ts` decides, `events.ts` writes.** `processBatch` returns the links (`{ e, a, r }`, only those with an alert or a rule) with its
  outcomes. `storeEvents` passes them to a new `linkEventsToAlerts(c, cabinetId, links)` in the same transaction.
  - `alerts.ts` imports nothing new.
  - `events.ts` already imported `alerts.ts`, so no new import cycle.
- **What the function checks** before the database is touched, each with its own message:
  - the cabinet is a uuid;
  - the links are a list of at most 100, one per event in a batch (the event batch contract's `maxItems`);
  - each link's event is a uuid, and its alert and rule are each a uuid or null, never both null;
  - no event is linked twice.

  An empty list writes nothing.
- **One thing it adds.** The statement touches only the given cabinet's events. The old one matched on the event id alone. A batch's
  events are always its own cabinet's, so nothing that happens today changes.
- **Debt count:** the `services/alerts.ts` entry for `events` comes off, which leaves 43.

**Proof:**
- **`server/test/event-links.test.ts`** (new, 3 tests, against the database):
  - **Links.** An event raised, one suppressed and one resolved each get their alert and rule. An event not named is untouched, and
    another cabinet's event named under this cabinet is untouched.
  - **Rollback.** A link in a transaction that rolls back leaves the event as it was.
  - **Hostile input.** 17 inputs are refused, each with its own reason, on a connection that throws if used.
- **Red checks** (`event-links`, `alerts` and `table-ownership`, 31 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | An `events` write back in `alerts.ts` | The ownership test |
  | `storeEvents` not recording the links | `alerts.test.ts` "an unrecognized error is mapped … and the next one raises the issue" |
  | The statement not limited to the cabinet | The links test |
  | The duplicate, size or empty-link check disabled | The hostile-input test |

  Restored and `cmp` identical, 31 of 31 pass.

---

## D110. A failed migration's alert is raised by security.ts, and the command line asks for it (2026-11-17)

**What the code did** (at `568a693`; an entry on the ownership debt list, F21.R2):
- **The write.** `alertMigrationFailed` in `server/src/db/migrate.ts:36-44` raised the "Database migration … failed" operations alert with
  its own `UPDATE security_alerts … IF @@ROWCOUNT = 0 INSERT …` on the owner's connection. `migrate()` called it when a migration failed
  (`migrate.ts:71`).
- **Who owns that table.** `security_alerts` belongs to `services/security.ts`.
- **Why it was left** (D88): moving the write into a service would make the database layer depend on that service.
- **What it skipped.** Every other security and operations alert goes through `raiseSecurityAlert`, which audits each raise
  (`security.alert`) and wakes the Admins' live streams. The migration alert did neither. A version name longer than the title column
  made it fail (it answered false), where `raiseSecurityAlert` cuts the title to fit.

**The decision:**
- **The alert moves to `security.ts`.** `alertMigrationFailed(owner, version)` raises it through `raiseSecurityAlert`, in its own
  transaction on the owner's connection. It is still best effort and still answers whether it was raised.
- **`migrate()` asks its caller instead.** It takes `onFailed(version)`, called after the failed migration's transaction has rolled back
  and before its error is thrown. A failing `onFailed` never hides that error.
- **The command line connects the two.** `platform-admin migrate` (`src/cli.ts`) passes `alertMigrationFailed`. The database layer imports
  no service, which answers D88's reason for leaving it.
- **What changes for an Admin:**
  - The alert is audited, like every other operations alert.
  - It appears on the live stream at once.
  - A long migration name is cut to fit instead of losing the alert.
- **Unchanged:** the kind, the signature (one open alert), the title and the detail.
- **Who calls `migrate()` without `onFailed`.** The test database setup and the migration tests. A failure there now raises no alert;
  none of them asserted one.
- **Debt count:** the `db/migrate.ts` entry for `security_alerts` comes off, which leaves 44.

**Proof** (`server/test/operations.test.ts`, two new tests, against the database):
- **The alert.** A hostile version name of 339 characters (an injection and padding) is raised: it folds into the one open migration
  alert, is stored as text cut to 256, is audited once as a repeat, and adds one notification.
- **The callback.** A broken migration added after the real ones:
  - fails with its own error;
  - tells the caller its version once;
  - leaves neither its half-built table nor a `schema_migrations` row.

  A caller whose alert throws still gets the migration's error. The command line's source passes `alertMigrationFailed`.
- **Red checks** (`operations` and `table-ownership`, 27 tests). Each of these fails:

  | Edit | What fails |
  |---|---|
  | A `security_alerts` write back in `migrate.ts` | The ownership test |
  | The command line passing no alert | The callback test |
  | `migrate()` never telling its caller | The callback test |
  | A failing alert allowed to replace the error | The callback test |
  | The alert's transaction not committed | The existing migration test, the new alert test, and the two system-health tests that count open alerts |

  Restored and `cmp` identical, 27 of 27 pass.

---

## D109. The clock tolerance is set site by site, from 10 to 120 seconds (2026-11-17)

**What the code did** (at `6aef428`):
- **One fleet-wide tolerance.** "Clock is off" opened when a cabinet's clock was more than `CLOCK_TOLERANCE_SECONDS` (120) from the
  server's (`server/src/services/cabinet-conditions.ts:15-21`).
- **Copied in five places.** The same 120 was written out again in the heartbeat's decision to check the time (`cabinets.ts:20`, its own
  copy "to avoid a circular import"), a fleet sync's verification (`fleet-jobs.ts:430`), the cabinet's time facts (`time.ts:98`) and the
  diagnosis (`cabinet-findings.ts:360`).

**The decision** (the owner's, spec 09 "Where the time zone, clock and firewall alerts live, and who adjusts them": what these alerts judge
must be adjustable site by site):
- **Three levels and a default, like the zone.** `sites.clock_tolerance_seconds` and `clients.clock_tolerance_seconds` (migration 0034)
  and the settings row `time.clockTolerance` give the site's own, else the client's, else the fleet's, else 120 seconds. All five users
  read one expression, `SITE_CLOCK_TOLERANCE_SQL`. `cabinet-conditions.ts` imports nothing, so `cabinets.ts` drops its copy.
- **10 to 120 seconds, taken as recommended** (the spec gives no range):
  - Not above 120, because the agent refuses a command issued more than two minutes ahead of its own clock (03-protocol.md). A looser
    tolerance would hide a clock that already breaks commands.
  - Not below 10, because the offset a heartbeat reports includes its own round trip.
- **Where the range is checked.** The contract (`clock-tolerance`), the service before it opens a transaction, and the column checks as
  the backstop. A fleet row outside the range, edited outside the platform, is ignored, so 120 applies.
- **Who sets each level.** Tier 2 and up for a site or a client, the same as the zone; an Admin for the fleet.
- **What a write does.**
  - It is audited with what it replaced: `{before, seconds}`.
  - It judges the cabinets it reaches again in the same transaction, so their alerts open or close at once.
  - It answers with what applies, read back from the database.
  - A failure rolls the whole change back. Undoing a change is setting the `before` its audit entry names.
- **Also changed.** The setting-origins read lists the tolerance after the time zone, and the console edits it on the site page, the
  client page, the Admin device defaults and the cabinet's Standards tab. The diagnosis gives an offset under two minutes in seconds
  (it said "0 minutes"). The closing sentence and a sync's verified text say "within its site's tolerance" in place of "within two minutes".
- **Unchanged:** the alert is still the cabinet's own and minor. With nothing set, every cabinet is judged at 120 as before.
- **No new debt.** `time.ts` was already listed for `sites`, `clients` and `settings`.

**Proof:**
- **`server/test/clock-tolerance.test.ts`** (new, 7 tests, against the database):
  - **The levels.** Each level applies in turn, and the alert opens with the site's write and closes when the site's own is cleared.
  - **The heartbeat.** A heartbeat checks the clock against the site's 20 seconds.
  - **Sync and diagnosis.** A fleet sync is verified only within the site's 30, and the diagnosis says "45 seconds ahead".
  - **Permissions.** Each refused role, and nobody signed in, writes nothing.
  - **Audit.** Each change is audited with its before.
  - **Hostile values.** 15 bodies are refused on each of the three routes, and 3 hostile site ids. Eight values reach the service on a
    connection that throws if used, and each is refused with its own message.
  - **Backstop.** The column checks refuse values outside the range, and five fleet rows edited outside the platform are ignored.
- **Red checks.** Each of these 11 edits fails that file:
  - the alert, the heartbeat, the verification or the diagnosis back on a fixed 120;
  - the title back to minutes;
  - the service check disabled;
  - the site route at Tier 1, or the fleet route at Tier 2;
  - the fleet row's range guard removed;
  - the audit's `before` dropped;
  - the site route answering what it was sent instead of reading back.

  Restored and `cmp` identical, 7 of 7 pass.

---

## D108. The demo simulator and usb-sql.ts are accepted writers, not debt (2026-11-17)

**What the code did** (at `4e84a42`; the ownership debt list, F21.R2):
- **The list.** `server/src/db/table-owners.ts` named every file other than a table's owner that writes it, as debt to move behind the
  owner: 76 entries.
- **Thirty of them were not meant to move.**
  - `demo/demo.ts` (24 tables), `demo/troubleshooting.ts` (4) and `demo/config.ts` (1) are the demo simulator, which seeds its own
    simulated cabinets' rows across the schema. The file's own header already said its reach is listed "so it stays visible".
  - `services/usb-sql.ts` (alerts and settings) keeps the USB layer's statements as data, in a module with no database driver, so
    `usb-sql.test.ts` checks each one against the migrations without a database; `usb-store.ts` runs them. Moving them behind
    `alerts.ts` would end that check.

**The decision** (the owner's, asked 2026-11-17: accept them as exceptions):
- **Accepted, with a reason.** Each table that one of these files writes lists it under a new `accepted`, and `ACCEPTED_WRITERS` names
  the reason for each of the four files. They are no longer counted as debt.
- **Still checked.** `table-ownership.test.ts` treats an accepted writer as allowed, holds it to the same "no longer writes" rule as debt,
  and adds a test: every accepted file has a reason, every reason is used by a table, no file is both debt and accepted, and no owner is
  accepted for its own table. A new write by one of these files to a table that does not accept it still fails the ownership test.
- **Debt list:** 45 entries on main after #303, with 30 accepted. Spec 01 "Module boundaries" says so.

**Proof** (`table-ownership.test.ts`, 6 tests):
- With usb-sql.ts's reason removed, with a reason no table uses, or with `demo/troubleshooting.ts` listed for `case_notes` as both debt
  and accepted, the new test fails.
- With a file accepted for a table it does not write, the "no longer writes" test fails.
- With `usb-sql.ts` taken off the `alerts` table's accepted list, the unlisted-write test fails.
- Restored and `cmp` identical, 6 of 6 pass.

---

## D107. The firewall alert opens and closes through alerts.ts, by named condition (2026-11-17)

**What the code did** (at D106's head, `b7b9c8b`; an entry on the ownership debt list, F21.R2):
- **The writes.** `evaluateDrift` in `server/src/services/firewall-policy.ts:93-117` opened each cabinet's minor "Firewall differs from
  client policy" alert with its own `MERGE alerts`, and closed it with its own `UPDATE alerts` through `closeAutomatically`, both built
  from its own condition text (`DIFFERS_SQL`, with the fleet policy as `$1`).
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`.

**The decision** (the owner's, as for D106; spec 09 "Where the time zone, clock and firewall alerts live"):
- **A third named condition.** The condition text moves to `cabinet-conditions.ts` as `firewallDiffersSql(n)` and `firewallPolicySql(n)`,
  where `n` numbers the fleet policy's placeholder. At `n = 1` both are the same text as before, compared character for character.
  `firewall-policy.ts` builds its own reads (the heartbeat's pre-read, the bulk candidates) from them at `$1`, as before.
- **The fleet policy is a value, not SQL.** `foldCabinetCondition` takes it as `{ fleetPolicy }` and checks it before the database is
  touched: an object whose three profiles are each "on" or "off". A stored policy can hold more keys (`isPolicy` in `firewall-policy.ts`
  allows them); only the three profiles are passed on, and nothing that holds them is refused.
- **What each condition judges.** The time checks judge only cabinets heard from within the offline window; the firewall check judges
  every active cabinet, as it did. Each condition says which (`recentOnly`).
- **Per cabinet, adjustable per site.** The alert stays the cabinet's own, minor. The policy it is judged against is the site's own, else
  its client's, else the fleet's, so it is set site by site, as the owner asked.
- **Unchanged:** which cabinets get or lose the alert, the sentence, the closer (`firewall-policy`), the audit and the transaction.
- **One existing assertion changed:** D106's hostile-input test listed "firewall" among the names `alerts.ts` does not know. It now
  knows it, so that case names "firewallPolicy" instead; the count of 27 there is unchanged, and nine firewall refusals are added (36).
- **Debt list:** the `services/firewall-policy.ts` entry for `alerts` comes off, which leaves 75 once D106 has merged.

**Proof:**
- **The owner function.** `server/test/cabinet-condition-alerts.test.ts`, new firewall tests, against the database:
  - A site with its own all-on policy: both of its cabinets that differ get a minor alert, one of them not heard from in the offline
    window. A site following the fleet's all-off policy judges its all-on cabinet against that. Put right, the first site's alerts close,
    each audited by `firewall-policy` with its sentence, and the other client's alert stays.
  - A fleet policy holding a fourth key is judged on the three profiles, and a matching cabinet gets no alert.
  - Nine malformed fleet policies (missing, null, two profiles, "yes", booleans, a JSON string, an array) are refused before a connection
    that throws if used.
- **Load order.** `module-load-order.test.ts` also loads `firewall-policy.js` first; all six orders pass.
- **Red checks** (`cabinet-condition-alerts`, `firewall-policy`, `table-ownership`, `module-load-order`; 23 tests):
  - With `firewall-policy.ts` as at D106's head, `table-ownership.test.ts` fails.
  - With the firewall judged only on cabinets heard from recently, the site test fails.
  - With the site's own policy left out of `firewallPolicySql`, the site test fails.
  - With the fleet-policy check disabled, the hostile-input test fails.
  - With a policy of more than three keys refused, the fourth-key test fails.
  - Restored and `cmp` identical, 23 of 23 pass.
- **Neighbours.** The 21 non-browser files that import `services/firewall-policy.js`, `services/alerts.js` or
  `services/cabinet-conditions.js` (chosen by that exact import), with `module-load-order`, `table-ownership`, `audit-sweep` and
  `import-cycles`: 185 of 185.

---

## D106. The time zone and clock alerts open and close through alerts.ts, by named condition (2026-11-17)

**What the code did** (at `ee44fe6`; an entry on the ownership debt list, F21.R2):
- **The writes.** `evaluateTime` in `server/src/services/time.ts:42-67` opened each cabinet's minor time-zone or clock alert with its own
  `MERGE alerts`, and closed it with its own `UPDATE alerts` through `closeAutomatically`. Both statements were assembled in `time.ts`
  from its own condition text (`ZONE_WRONG`, `CLOCK_OFF`) and a scope fragment.
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. Moving the statements there as they were would have meant
  `alerts.ts` taking SQL from its callers.

**The decision** (the owner's, asked 2026-11-17; spec 09 "Where the time zone, clock and firewall alerts live"):
- **Named conditions.** The condition texts move to a new `services/cabinet-conditions.ts`, which imports nothing. `alerts.ts` gains
  `foldCabinetCondition(db, name, scope, { open, close })`: the caller names the condition (`timeZone` or `clock`) and a typed scope (one
  cabinet, site or client by id, or all), and `alerts.ts` builds the same MERGE and close from its own table of conditions. No caller
  passes SQL.
- **What `time.ts` keeps.** The lock-free read a heartbeat makes first, which says whether either statement is needed, and the zone
  rules. It re-exports `SITE_ZONE_SQL` and `CLOCK_TOLERANCE_SECONDS`, so `fleet-jobs.ts`, `replacement-reapply.ts` and
  `diagnose/cabinet.ts` are unchanged.
- **Checked before the database.** The name must be one of the table's own (not an inherited name such as `toString`), the scope's id a
  uuid, and the open and close flags booleans.
- **Load order.** `alerts.ts` and `rules.ts` import each other, and the table names `rules.ts`'s `ISSUE`, so it is built on first use, as
  D104 did for the event insert. With it built at load, a process that loads `rules.js` first stops.
- **Unchanged:** which cabinets get or lose an alert and when, the minor severity, the sentences, the closer (`time-check`), the audit and
  the transaction. No existing assertion changed.
- **Debt list:** the `services/time.ts` entry for `alerts` comes off, which leaves 76 on main after #300.

**Proof:**
- **The owner function.** `server/test/cabinet-condition-alerts.test.ts`, against the database:
  - A cabinet in the wrong zone gets one minor alert; one in the right zone, one not heard from in the offline window, and a cabinet at
    another site do not. Again, the alert is kept, not doubled. Put right, it closes, audited once by `time-check` with its sentence.
  - A clock 300 seconds off opens the clock alert (119 seconds does not, nor the zone's). Asked only to close, nothing opens; asked only
    to open, nothing closes. A removed cabinet's alert closes.
  - A fold in a transaction that rolls back leaves no alert.
  - 27 hostile inputs (unknown and inherited names, a SQL fragment as a name, an injection string as an id, malformed scopes and flags)
    are refused before a connection that throws if used, each by its own message. Asked to run neither, nothing reaches the database.
- **Load order.** `module-load-order.test.ts` now also loads `time.js` and `cabinet-conditions.js` first; all five orders pass.
- **Red checks** (`cabinet-condition-alerts`, `module-load-order`, `table-ownership`; 14 tests):
  - With `time.ts` as on main, `table-ownership.test.ts` fails.
  - With the table of conditions built at load, the `rules.js` load-order case fails.
  - With the MERGE's scope, or its offline window, dropped, the zone test fails.
  - Each of the three input checks disabled on its own fails the hostile-input test.
  - Restored and `cmp` identical, 14 of 14 pass.
- **Neighbours.** The 20 non-browser files that import `services/time.js`, `services/alerts.js` or `services/cabinet-conditions.js`
  (chosen by that exact import), with `module-load-order`, `table-ownership`, `audit-sweep` and `import-cycles`: 172 of 172.

---

## D105. An alert folded into itself keeps its events, as before D104 (2026-11-16)

**What the code did** (at `ee44fe6`, since #300):
- `moveAlertEvents` in `server/src/services/events.ts:114` refused a move whose two alerts are the same, and so stopped the rule's
  activation that called it.
- Before #300 (D104), `rules.ts` ran the statement in that case: the events stayed on the alert and recorded the rule
  (`UPDATE events SET alert_id = $2, matched_rule = $3 WHERE alert_id = $1` with `$1 = $2`).
- The #300 review found the difference. No path builds that case today: the regroup folds only alerts with no issue type, under an issue
  signature they do not carry.

**The decision** (the owner's, asked 2026-11-16: go back to the earlier behaviour):
- The refusal is removed. The statement runs as it did, so an alert folded into itself keeps its events and they record the rule, and a
  rule going live never fails on it. The three uuid checks stay.
- **Assertions changed:** the hostile-input test in `alert-events-move.test.ts` no longer expects the same-alert refusal, so its count
  goes from 22 to 21 and its title drops "two alerts that differ". That is the behaviour this entry changes back.

**Proof:**
- `server/test/alert-events-move.test.ts`, new test "an alert folded into itself keeps its events and records the rule": with the same
  alert in other letter case on both sides, both of its events stay on it and record the rule, and another alert's event is untouched.
- **Red check:** with the refusal put back, that test fails. Restored and `cmp` identical, the file passes 4 of 4.

---

## D104. A rule's regroup moves the alert's events through events.ts, the events' owner (2026-11-16)

**What the code did** (at `ca8e7c0`; an entry on the ownership debt list, F21.R2):
- **The write.** When a rule goes live, `regroupOpen` in `server/src/services/rules.ts:354` folds each matching unrecognized alert into
  its issue's alert and moved that alert's events with its own `UPDATE events SET alert_id = $2, matched_rule = $3 WHERE alert_id = $1`.
- **Who owns that table.** `events` belongs to `services/events.ts`. The regroup is audited by the rule's activation; the event move
  itself writes no audit row, then or now.

**The decision:**
- **A new owner function.** `moveAlertEvents(c, fromAlertId, toAlertId, ruleId)` in `events.ts` holds the same statement, in the caller's
  transaction, and returns how many events moved. The three ids must be uuids and the two alerts must differ, checked before the
  database is touched.
- **An import both ways, and what it needed.** `events.ts` already imports `rules.ts`, so `rules.ts` importing `events.ts` makes them
  import each other. `events.ts` built its event insert when the module loaded, from `rules.ts`'s `RULES_STAMP_SQL`. With the import
  added, a process that loads `rules.js` or `alerts.js` first stopped with "Cannot access 'RULES_STAMP_SQL' before initialization", the
  failure D73 met in another pair. Main loads in all three orders. The insert is now built on first use and kept
  (`insertEventsSql()`), so the order modules load in no longer matters. The statement's text is the same.
- **Unchanged:** which events move, the rule they record, and the transaction. No existing assertion changed.
- **Debt list:** the `services/rules.ts` entry for `events` comes off, which leaves 77 on main after #299.

**Proof:**
- **Load order.** `server/test/module-load-order.test.ts` loads `rules.js`, `events.js` and `alerts.js` each first, in a fresh process.
  With the insert built at load again, the `rules.js` and `alerts.js` cases fail with the error above; with it built on first use, all
  three pass.
- **The owner function.** `server/test/alert-events-move.test.ts`, against the database:
  - Both events of the alert moved from go to the alert moved to, with the rule, including one that had matched an earlier rule. An
    event already on the target keeps its rule; another alert's event and an event with no alert are untouched. A repeat moves nothing.
  - A move in a transaction that rolls back leaves the events where they were.
  - 22 hostile inputs (ids including an injection string, an array and a number, and the same alert in other letter case) are refused
    before a connection that throws if used, each by its own check's message.
- **Red checks** (`alert-events-move`, `module-load-order`, `table-ownership`; 11 tests):
  - With `rules.ts` as on main, `table-ownership.test.ts` fails.
  - With the insert built at load again, the two load-order cases fail.
  - With the move's `WHERE` made always true, the move test and the rollback test fail.
  - With the id check, or the same-alert check, disabled, the hostile-input test fails.
  - Restored and `cmp` identical, 11 of 11 pass.
- **Neighbours.** The 30 non-browser files that import `services/rules.js` or `services/events.js` (chosen by that exact import), with
  `module-load-order`, `table-ownership`, `audit-sweep` and `import-cycles`: 282 of 282.

---

## D103. A fleet job withdraws its outstanding commands through commands.ts, the commands' owner (2026-11-16)

**What the code did** (at `73c8fcd`; an entry on the ownership debt list, F21.R2):
- **The write.** While following a batch, `followUp` in `server/src/services/fleet-jobs.ts:343-360` withdrew the batch's commands that
  were overdue, or still queued for a cabinet not heard from, with its own `UPDATE commands`. One delivered, or whose cabinet is offline,
  became `expired`; one undelivered to an online cabinet became `failed`. Its expiry was pulled in to now, kept above its issue time.
- **Its own audit.** It then wrote its own `command.expire` rows with `auditMany`: actor `command-expiry`, naming the job, why
  (`fleet-job-withdrawal`) and whether the command had been delivered.
- **Who owns that table.** `commands` belongs to `services/commands.ts`. With the insert moved by D102, this was the last write to
  `commands` in `fleet-jobs.ts`.

**The decision:**
- **A new owner function.** `withdrawJobCommands(tx, jobId, commandIds, offlineAfterSeconds, batchMs)` in `commands.ts` holds the same
  statement and the same audit, in the caller's transaction. `fleet-jobs.ts` keeps the read of the commands' outcomes that follows it.
- **Checked before the database.** The job and every command id must be uuids, 1 to 200 of them (a job covers at most 200 cabinets,
  `fleet-job.schema.json`), the offline window 1 to 86,400 whole seconds, and the batch budget 0 to 86,400,000 whole milliseconds.
  Tests run jobs with a budget of 0, so 0 is allowed.
- **A target without a command.** A target a restart left as answered but unverified has no command id, and `followUp` used to pass
  its null key to the statement along with the others, where it matched nothing. The first version of this change refused the null, and
  `fleet-jobs-sync-last.test.ts` "a satellite left waiting for verification by a server restart" failed (the sync cabinet stayed
  pending instead of skipped). `followUp` now passes only the real ids, and skips the call when there are none. Nothing changes: the
  read that follows still finds that target missing, as before.
- **Unchanged:** which commands are withdrawn, their new status and expiry, the audit, and the transaction. No existing assertion
  changed.
- **Debt list:** the `services/fleet-jobs.ts` entry for `commands` comes off, which leaves 78 on main after #298. `commands` now lists
  only `demo/demo.ts`.

**Proof:**
- **The owner function.** `server/test/job-command-withdrawal.test.ts`, against the database:
  - Of five commands given, the one queued to an offline cabinet is withdrawn at once as expired, the one overdue to an online cabinet
    as failed, and the delivered overdue one as expired. The one within its budget and the finished one are left alone, as is one not
    given. Each withdrawal is audited once, with the job, the cabinet, the reason and whether it was delivered. Every expiry stays after
    its issue time. A repeat withdraws nothing.
  - A budget of 0 withdraws a command issued that moment, with its expiry still after its issue time.
  - A withdrawal in a transaction that rolls back leaves the command queued and unaudited.
  - 30 hostile inputs (ids including an injection string and 201 of them, windows and budgets that are negative, fractional, NaN,
    infinite, too large or strings) are refused before a connection that throws if used, each by its own check's message.
- **Red checks** (`job-command-withdrawal`, `fleet-jobs-sync-last`, `table-ownership`; 15 tests):
  - With `fleet-jobs.ts` as on main, `table-ownership.test.ts` fails.
  - With the filter of null ids removed, the restart test above fails.
  - With the offline rule removed, the withdrawal test and the rollback test fail.
  - With the audit disabled, the withdrawal test fails.
  - Each of the four input checks disabled on its own fails the hostile-input test.
  - Restored and `cmp` identical, 15 of 15 pass.
- **Neighbours.** The 20 non-browser files that import `services/commands.js` or `services/fleet-jobs.js` (chosen by that exact
  import), with `table-ownership`, `audit-sweep` and `import-cycles`: 217 of 217.

---

## D102. Bulk changes queue their commands through commands.ts, the commands' owner (2026-11-16)

**What the code did** (at `10a9972`; entries on the ownership debt list, F21.R2):
- **The writes.** Two bulk paths inserted queued commands into `commands` themselves, each with its own `INSERT INTO commands …
  'queued', bulk_id`: the bulk firewall change (`server/src/services/firewall-policy.ts:190-191`) and each fleet-job batch
  (`server/src/services/fleet-jobs.ts:297-298`).
- **Who owns that table.** `commands` belongs to `services/commands.ts`. Its single-command path, `issueCommand`, checks the operation
  against the catalog and the parameters against the operation's schema before anything is stored. The two bulk inserts stored what
  they were given.

**The decision:**
- **A new owner function.** `queueBulkCommand(c, cmd)` in `commands.ts` holds the insert both paths shared, in the caller's transaction.
  The callers keep what is theirs: the person, the fleet pause, the write limit, each cabinet's state, and the audit of what they queued.
- **Checked where it is stored.** Before the database is touched it checks, as `issueCommand` does, that the operation is a catalog
  write, that the parameters match its schema, that the four ids are uuids, and that the expiry is after the issue time.
- **What that changes.** Both paths build their parameters on the server (a fleet job's plan, `fleet-jobs.ts:94-132`, where the
  network fixes are already schema-checked; the firewall switches from the policy), so every command they queue today passes. A command
  that did not, which only a server defect or a hand-edited `fleet_job_targets` row could produce, is now not stored: the batch's
  transaction rolls back with the error, where before it was queued for the agent to refuse. Spec 05 "Fleet safety controls" says so.
- **Debt list:** the `services/firewall-policy.ts` entry for `commands` comes off, which leaves 79 on main after #296. `services/fleet-jobs.ts` stays on it: it also withdraws a batch's unanswered commands with its own `UPDATE commands`
  (`fleet-jobs.ts:345`), which is its own entry to move.
- **No import cycle:** `commands.ts` reaches neither `fleet-jobs.ts` nor `firewall-policy.ts`.

**Proof:**
- **The owner function.** `server/test/bulk-command-queue.test.ts`, against the database:
  - A command is stored as given: queued, in its bulk, by its issuer, with its parameters and times.
  - One queued in a transaction that rolls back is not stored.
  - 45 hostile inputs are refused before a connection that throws if used, each by its own check's message: ids (an injection string, a
    number), operations (not in the catalog, a shell-like name, the wrong case, and a read with parameters its schema accepts),
    parameters, and times (equal, earlier, invalid, strings).
- **Red checks** (`bulk-command-queue`, `table-ownership`):
  - With `firewall-policy.ts` as on main, `table-ownership.test.ts` fails.
  - Each of the six checks disabled on its own fails the hostile-input test. The first version of that test accepted any refusal, and
    two checks stayed green when disabled (a later check, or a `TypeError`, refused the same value); it now asks for each check's own
    message.
  - Restored and `cmp` identical, it passes.
- **Neighbours.** The 23 non-browser files that import `services/commands.js`, `services/fleet-jobs.js` or
  `services/firewall-policy.js`, with `table-ownership`, `audit-sweep` and `import-cycles`: 255 of 255 on the second run. On the first
  run, `fleet-jobs.test.ts` "a cabinet that took the command and never answered is failed" failed once. That file passed 3 of 3 alone.
  The test waits a fixed 300 ms for the batch to queue its command before marking it taken. That timing is not proven to be the cause.

---

## D101. A cabinet replacement closes the old cabinet's alerts through alerts.ts, the alerts' owner (2026-11-16)

**What the code did** (at `dbee3d3`; an entry on the ownership debt list, F21.R2):
- **The write.** `completeReplacement` in `server/src/services/replacement.ts:86-93` retires the replaced cabinet. It resolved every
  unresolved alert of that cabinet itself, with its own `UPDATE alerts … WHERE cabinet_id = $1 AND state <> 'resolved'`, resolution
  "Replaced by <name>.".
- **Its own audit.** It then wrote its own `alert.resolve` rows with `auditMany`: actor the user who approved the replacement, with
  `issueTypeId`, `resolution`, `automatic: true` and `replacedBy`.
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `replacement.ts` wrote `alerts` nowhere else.

**The decision:**
- **A new owner function.** As with D100, it is a user's action that closes these alerts, and the audit names the replacing cabinet, so
  `closeAutomatically` (actor system) does not fit. `closeReplacedCabinetAlerts(db, userId, cabinetId, replacedBy, resolution)` in
  `alerts.ts` holds the same statement and audits each close by that user with the same details, in the caller's transaction.
- **Checked before the database.** The user and both cabinets (each a uuid, and the two cabinets different), and the resolution (1 to 500
  characters, no control characters), are checked before any query.
- **Why the resolution check refuses nothing real.** The resolution is built from the new cabinet's name. The approval contract
  (`contracts/schemas/console/approve-enrollment.schema.json`, `cabinet`) already allows only 1 to 128 characters with no control
  characters, so every name a replacement can carry passes.
- **Unchanged:** which alerts close and when, the sentence, the actor, the details and the transaction. No existing assertion changed.
  `replacement.ts` drops `auditMany`, which nothing else there used. No import cycle: `alerts.ts` does not import `replacement.ts`.
- **Debt list:** the `services/replacement.ts` entry for `alerts` comes off, which leaves 80 on main after #295.

**Proof:**
- **Behaviour.** `server/test/cabinet-replacement.test.ts` asserts the old cabinet's alert is resolved as "Replaced by SYNC." and the
  replacement reports one alert resolved. It passes through the new call.
- **The owner function.** `server/test/replaced-cabinet-alert-close.test.ts`, against the database:
  - Every unresolved alert of the replaced cabinet closes, with an issue type or without, a claimed one included. Each is audited once by
    the user with its issue type, the resolution, `automatic: true` and `replacedBy`. One resolved already and another cabinet's alert
    are left alone. A repeat closes nothing.
  - A close in a transaction that rolls back leaves the alert open and unaudited.
  - 30 hostile inputs (ids including an injection string, an array and a number; a cabinet replacing itself in other letter case;
    resolutions) are refused before a connection that throws if used.
- **Red checks** (`replaced-cabinet-alert-close`, `cabinet-replacement`, `table-ownership`, `audit-sweep`, `import-cycles`; 19 tests):
  - With `replacement.ts` as on main, `table-ownership.test.ts` fails.
  - With the cabinet scope made always true, the new close test fails.
  - With the audit disabled, the new close test fails.
  - With the self-replacement check disabled, the hostile-input test fails.
  - Restored and `cmp` identical, 19 of 19 pass.
- **Neighbours.** The 34 non-browser files that import `services/alerts.js`, `services/replacement.js` or `services/enrollment.js`
  (chosen by that exact import), with `table-ownership`, `audit-sweep` and `import-cycles`, at main with #295 merged in: 347 of 349
  pass, with 2 skipped that need `TEST_AGENT_DLL`. The first commit's message gives 344 of 346 for 36 files chosen by a looser text
  match, which also caught files that only mention the words.

---

## D100. Switching a client's fingerprint scanner off closes its alerts through alerts.ts, the alerts' owner (2026-11-16)

**What the code did** (at `82d6e84`; an entry on the ownership debt list, F21.R2):
- **The write.** `applyScannerChoice` in `server/src/services/client-scanner.ts:57-68`, when an Admin switches a client's scanner off,
  resolved the unresolved scanner alerts on every cabinet of that client itself: its own `UPDATE a … FROM alerts a JOIN cabinets k JOIN
  sites s WHERE s.client_id = $1`.
- **Its own audit.** It then wrote its own `alert.resolve` rows with `auditMany`: actor the user who switched it off, with `issueTypeId`,
  `resolution` and `automatic: true`.
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `client-scanner.ts` wrote `alerts` nowhere else.

**The decision:**
- **A new owner function.** The existing closes are by one cabinet, and they audit as the system through `closeAutomatically`. This one
  spans a client's cabinets, and it is a user's choice that closes the alerts. `closeClientIssueAlerts(db, userId, clientId,
  issueTypeId, resolution)` in `alerts.ts` holds the same statement, and audits each close as `alert.resolve` by that user with the same
  details, in the caller's transaction.
- **Checked before the database.** The user, the client and the issue type (each a uuid), and the resolution (1 to 500 characters, no
  control characters), are checked before any query.
- **An import both ways.** `alerts.ts` already imports `scannerUsedFor` from `client-scanner.ts`, and now `client-scanner.ts` imports
  `closeClientIssueAlerts` from `alerts.ts`. As with `crashes.ts` since #292, neither calls the other while loading, so the order they
  load in does not matter. `import-cycles.test.ts` guards `maintenance.ts` only, and still passes.
- **Unchanged:** which alerts close and when, the sentence, the actor, the details and the transaction. No existing assertion changed.
  `client-scanner.ts` drops `auditMany`, which nothing else there used.
- **Debt list:** the `services/client-scanner.ts` entry for `alerts` comes off, which leaves 81 on main after #294.

**Proof:**
- **Behaviour.** `server/test/client-scanner-sql.test.ts`, "switching off: … open scanner alerts resolved and audited", passes through the
  new call.
- **The owner function.** `server/test/client-issue-alert-close.test.ts`, against the database:
  - The client's open and claimed scanner alerts, on cabinets at two sites, close and are audited once each by the user, with the
    details as before. Another issue's alert, another client's alert and one resolved already are left alone. A repeat closes nothing.
  - A close in a transaction that rolls back leaves the alert open and unaudited.
  - 29 hostile inputs (ids including an injection string, an array and a number; resolutions) are refused before a connection that
    throws if used.
- **Red checks** (`client-issue-alert-close`, `client-scanner-sql`, `table-ownership`, `audit-sweep`, `import-cycles`; 24 tests):
  - With `client-scanner.ts` as on main, `table-ownership.test.ts` fails.
  - With the client scope made always true, the new close test fails.
  - With the audit disabled, the new close test and the switch-off test fail.
  - With the user id check disabled, the hostile-input test fails.
  - Restored and `cmp` identical, 24 of 24 pass.
- **Neighbours.** The 17 non-browser files that reach `alerts.ts`, `client-scanner.ts` or `fleet.ts` pass: 141 of 141.

---

## D99. The site-outage check closes its alerts through alerts.ts, the alerts' owner (2026-11-16)

**What the code did** (at `e8c176d`; an entry on the ownership debt list, F21.R2):
- **The write.** `checkSiteOutages` in `server/src/services/site-outage.ts:51-71` closed the site-outage alerts of sites heard from again
  itself: up to 500 ids per statement, with its own `UPDATE a … FROM alerts a JOIN cabinets k`, and the site's liveness checked again in
  that statement.
- **Its own audit.** It then wrote its own `alert.resolve` rows with `auditMany`: actor `site-outage`, with `issueTypeId`, `resolution`
  and `automatic: true`.
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `site-outage.ts` raises the alert through `foldAlert` and wrote
  `alerts` nowhere else.

**The decision:**
- **A new owner function.** None of the existing closes re-checks a site's liveness, and that re-check is what keeps an alert about a
  site that went quiet again open. `closeSiteOutageAlerts(db, by, alertIds, liveWithinSeconds, resolution)` in `alerts.ts` holds the
  same statement. It closes only the ids given, at most `SITE_OUTAGE_CLOSE_SLICE` (500) at a time.
- **Checked before the database.** The closer, every id (a uuid), the window (1 to 86,400 whole seconds) and the resolution (1 to 500
  characters, no control characters) are checked before any query. Only the placeholders are composed, from the count; every value is a
  parameter.
- **The audit through `closeAutomatically`.** Each close is still audited as `alert.resolve` by `site-outage`, with `automatic: true`,
  in the caller's transaction.
- **What `site-outage.ts` keeps.** The snapshot read of which alerts to close, and the slicing. It drops `auditMany`.
- **One difference in what is recorded.** The audit details now carry `cabinetId` and `verifiedFix` (null: no platform write fixes a
  site outage) instead of `issueTypeId`, as every automatic close does (`automatic-close.ts`). The alert the entry targets still holds
  its issue type. Nothing reads `issueTypeId` from an `alert.resolve` entry.
- **Unchanged:** which alerts close and when, the sentence, the actor and the transaction. No existing assertion changed.
- **Debt list:** the `services/site-outage.ts` entry for `alerts` comes off, which leaves 82 on main after #293.

**Proof:**
- **The owner function.** `server/test/site-outage-close.test.ts`, against the database:
  - Given alerts at a live site close and are audited once each by `site-outage`. Those at a site not heard from in the window, at a
    site where only a removed cabinet reports, or not given, stay open. One resolved already is not rewritten. A repeat closes nothing.
  - The window is the one given: a cabinet heard from 400 seconds ago does not make its site live in a 300-second window, and does in
    a 500-second one.
  - A close in a transaction that rolls back leaves the alert open and unaudited.
  - 36 hostile inputs (closers, ids including an injection string and 501 of them, windows, resolutions) are refused before a
    connection that throws if used. A full slice of 500 is accepted.
- **The check.** `server/test/integrity-system-audit.test.ts` still finds the close re-checking the site and one audited
  `alert.resolve`. Its stand-in database now answers the close with the cabinet and resolution columns `closeAutomatically` reads back.
  That is a change to the stand-in, not to an assertion.
- **Red checks** (`site-outage-close`, `integrity-system-audit`, `table-ownership`, `audit-sweep`; 17 tests):
  - With `site-outage.ts` as on main, `table-ownership.test.ts` fails.
  - With the liveness re-check made always true, the first two tests above fail.
  - With the id check disabled, and separately the window check, the hostile-input test fails.
  - Restored and `cmp` identical, 17 of 17 pass.
- **Neighbours.** The 14 non-browser files that reach `alerts.ts` or `site-outage.ts` (among them `alerts-sql`, `scale` and `demo`)
  pass: 122 of 122.

---

## D98. The disk-filling forecast closes its alert through alerts.ts, the alerts' owner (2026-11-16)

**What the code did** (at `e8c176d`; an entry on the ownership debt list, F21.R2):
- **The write.** When the system drive stops filling, `checkDiskForecast` in `server/src/services/drives.ts:79-87` closed the cabinet's
  unresolved `disk-forecast` alert itself, inside `inTransaction`, with its own
  `UPDATE alerts … WHERE cabinet_id = $1 AND signature = 'disk-forecast' AND state <> 'resolved'`.
- **Its own audit.** It then wrote its own `alert.resolve` rows with `auditMany`: actor `drive-forecast`, with `cabinetId`, `resolution`
  and `automatic: true`.
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `drives.ts` raises the alert through `upsertAlert` and writes
  `alerts` nowhere else.

**The decision:**
- **The owner function from D94.** The statement is the close by signature that `closeSignatureAlert` holds. `drives.ts` now calls it
  with closer `drive-forecast`, the cabinet, `disk-forecast` and the same sentence.
- **The audit through `closeAutomatically`.** Each close is still audited as `alert.resolve` by `drive-forecast`, with `automatic: true`,
  in the caller's transaction or a new one.
- **Imports.** `drives.ts` drops `auditMany` and `inTransaction`, which nothing else there used.
- **One difference in what is recorded.** The audit details now also carry `verifiedFix`, as every automatic close does
  (`automatic-close.ts`, F18.R1). It names the platform fix that explains the close, or null. Nothing reads its absence.
- **Unchanged:** which alert closes and when, the sentence, the actor and the transaction. No existing assertion changed.
- **Debt list:** the `services/drives.ts` entry for `alerts` comes off, which leaves 83 on main after #292.

**Proof:**
- **Behaviour.** `server/test/drives.test.ts`, "the disk-filling forecast resolves itself once the system drive stops filling", asserts
  the alert closes and is audited once by the system with `automatic: true`. It passes through the new call.
- **Red checks** (`drives`, `table-ownership`, `audit-sweep`, `import-cycles`; 20 tests):
  - With `drives.ts` as on main, `table-ownership.test.ts` fails.
  - With the signature passed as `disk_forecast`, the forecast test fails, so it watches this close.
  - Restored and `cmp` identical, 20 of 20 pass.
- **Neighbours.** The 25 files that test `drives.ts` and the modules that call it (`cabinets.ts`, `maintenance.ts`, the reading routes,
  the demo) pass: 291 of 298, with 7 skipped that need `TEST_AGENT_DLL`.

---

## D97. The baseline-alert ordering test locks the alert by its id (2026-11-15)

**What the test did** (`server/test/network-troubleshooting.test.ts:270`, at `2f45af4`, after D93):
- **The holder.** It locked the alert with `SELECT … WITH (UPDLOCK, ROWLOCK) WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <>
  'resolved'`.
- **The probe.** D93's probe checked for that lock with `UPDLOCK, READPAST` on the same predicate, and gave up after 10 s with "the
  holder never took the alert row".
- **Seen.** That failure, once, in the #285 gate (non-browser files at concurrency 2). The re-run passed.

**What I found:**
- **Not the login.** D93 put the late holder down to a slow login. With the holder's acquire limit forced to 1 ms, the test fails with
  the timeout itself ("operation timed out"), not with "never took". A holder batch that fails is also reported with its own error. So
  neither produces this message.
- **A mechanism that does.** On the test database the holder's read by cabinet and issue type reads other alert rows too, so it blocks on
  another cabinet's alert held by another transaction, while the probe skips that row and sees this alert free. With another cabinet's
  baseline alert held for 11 s from a third connection, main's version failed 2 of 2: once "the holder never took the alert row", once
  with the diagnosis failing after the holder got through late.
- **Not proven:** that this is what happened in the #285 gate. What held a lock that long there is not known.

**The decision:**
- **Lock and look up by id.** The test reads the alert's id once, then the holder locks `WHERE id = $2` and the probe looks it up by the
  same id. That is a primary-key seek that reads the alert alone, so another cabinet's locks no longer reach the test.
- **D93's comment** no longer blames the login. It says the holder was late taking the row.
- **Unchanged:** the order the test proves, the 7 s hold, the 10 s wait and every assertion.
- **Noted, not changed:** on the test database the diagnosis's own close (`closeIssueAlert`, D92) blocked on that other cabinet's lock too,
  although `alerts_open_issue` covers it. That points at a scan on a table with few rows; whether it happens at production size is not
  measured, so no product change is made.

**Proof** (that one test, run alone):
- **Another cabinet's alert held for 11 s:** the fixed test passes 2 of 2. Main's version fails 2 of 2, as above.
- **Red check:** with `finishDiagnosis` moved before `reconcileBaselineAlert` in `network.ts`, the fixed test fails. Restored and `cmp`
  identical, it passes 3 of 3.
- **The whole file:** 13 of 13.

---

## D96. The heartbeat closes a reboot-loop alert through alerts.ts, the alerts' owner (2026-11-15)

**What the code did** (on #284's head, `467d79f`; an entry on the ownership debt list, F21.R2):
- **The write.** `bootFromHeartbeat` in `server/src/services/crashes.ts:67` closed the cabinet's unresolved `reboot_loop` alert once the
  cabinet had run for 2 hours, with its own `UPDATE alerts … WHERE cabinet_id = $1 AND signature = 'reboot_loop' AND state <> 'resolved'`
  passed to `closeAutomatically`, resolution "Running for 2 hours without restarting."
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `crashes.ts` raises through `upsertAlert` and writes `alerts`
  nowhere else.

**The decision:**
- **The owner function from D94.** The statement is exactly the close by signature that `closeSignatureAlert` holds, so `crashes.ts`
  calls it with closer `reboot-loop`, the cabinet, `reboot_loop` and the same sentence. The close is still audited as `alert.resolve` by
  `reboot-loop` through `closeAutomatically`. `crashes.ts` drops its now-unused `automatic-close.js` import.
- **Unchanged:** which alert closes and when, the audit, and the input check, which is `closeSignatureAlert`'s (D94).
- **No new owner code and no existing assertion changed.**
- **Debt list:** the `services/crashes.ts` entry for `alerts` comes off, which leaves 84 after #285.
- **Depends on #284**, which adds `closeSignatureAlert`. This branch started from #284's head; main, with #284 and #285, is merged in.

**Proof:**
- **Behaviour:** `server/test/crashes.test.ts` "3 in an hour is a reboot loop, 2 hours up ends it" asserts the loop alert is resolved
  after 2 hours up. It passes through the new call.
- **Red checks** (`crashes`, `table-ownership`, `audit-sweep`, `import-cycles`; 27 tests):
  - With `crashes.ts` as on #284's head, `table-ownership.test.ts` fails.
  - With the signature passed as `reboot-loop` instead of `reboot_loop`, the 2-hour test and the went-quiet test fail, so the existing
    tests watch this close.
  - Restored and `cmp` identical, 27 of 27 pass.
- **Neighbours:** `crashes`, `alerts-sql`, `fleet-patterns`, `scale` and `signature-alert-writes` pass, 62 of 62.

---

## D95. A rule going live closes the alerts it regroups through alerts.ts, the alerts' owner (2026-11-15)

**What the code did** (at `dd7190c`; an entry on the ownership debt list, F21.R2):
- **The write.** When a rule goes live, `regroup` in `server/src/services/rules.ts` folds each matching open unrecognized alert into the
  issue's alert with `foldAlert`, which is the owner's. It then closed the old alert itself (`:356`): `UPDATE alerts … WHERE id = $1`,
  passed to `closeAutomatically` with the resolution "Regrouped under <issue name>."
- **Who owns that table.** `alerts` belongs to `services/alerts.ts`. `rules.ts` writes `alerts` nowhere else. (It also moves the old
  alert's events to the new one with `UPDATE events`, an entry under `events` that this does not touch.)

**The decision:**
- **An owner function.** `alerts.ts` exports `closeAlertById(db, by, alertId, resolution)`. It holds the same statement, by id alone,
  because the caller has just read the alert as unresolved in the same transaction. It runs through `closeAutomatically`, so the close is
  still audited as `alert.resolve` by `rule-regroup`, with `automatic: true`, in the caller's transaction.
- **The caller** passes what it passed before. `rules.ts` drops its now-unused `automatic-close.js` import.
- **Input check, before the database is touched:**
  - the closer is a lower-case name of 1 to 64 letters, digits and hyphens;
  - the alert is an id;
  - the resolution is 1 to 500 characters, not blank, with no control characters, as in `closeIssueAlert` (D92). The longest one
    `regroup` writes is "Regrouped under " and an issue name of at most 128 characters (`issue_types.name`).
- **Unchanged:** which alert closes, the audit and the transaction. No existing assertion changed.
- **Debt list:** the `services/rules.ts` entry for `alerts` comes off, which leaves 85 after #284 (89 against main at `dd7190c`).

**Proof** (`server/test/alert-close-by-id.test.ts`, three tests):
- **Closing:** that alert is closed with the resolution and audited once by the closer, with its cabinet and the resolution. Another
  alert of the cabinet stays open. An unknown id closes nothing.
- **Rollback:** a close in a transaction that rolls back leaves the alert open and unaudited.
- **Bad input:** 22 bad calls are refused through a connection that fails the test if it is used, including an injection string, a line
  feed and a NUL. Nothing is closed.
- **Red checks** (`alert-close-by-id`, `table-ownership`, `audit-sweep`, `import-cycles`; 15 tests):
  - With `rules.ts` as on main, `table-ownership.test.ts` fails.
  - With the id check disabled (`false && …`), the bad-input test fails.
  - Restored and `cmp` identical, 15 of 15 pass.
- **Neighbours:** `alerts`, `alerts-sql`, `crash-signatures` and every file that imports `rules.ts` (26 files) pass, 243 of 248, with 5
  skipped that need `TEST_AGENT_DLL`.

---

## D94. Service recovery, peer differences and firmware drift retitle and close their alerts through alerts.ts (2026-11-15)

**What the code did** (at `dd7190c`; three entries on the ownership debt list, F21.R2):
- **Three writers of `alerts`, the same two statements each.** Each check raises its alert with `upsertAlert`, which is the owner's,
  then wrote `alerts` itself twice:
  - **a retitle**, `UPDATE alerts SET title = $2 WHERE id = $1 AND title <> $2`, because the fold keeps an alert's first title and these
    titles name what the latest reading found;
  - **a close by signature**, `UPDATE alerts … WHERE cabinet_id = $1 AND signature = $3 AND state <> 'resolved'`, passed to
    `closeAutomatically`, when the condition was gone.
- **Where:** `server/src/services/service-recovery.ts:37` and `:40`; `server/src/services/peer-differences.ts:115` and `:118`;
  `server/src/services/baseline-drift.ts:112` and `:115`. None of the three writes `alerts` anywhere else.

**The decision:**
- **Two owner functions** in `alerts.ts`, holding the same statements:
  - `retitleAlert(db, alertId, title)`;
  - `closeSignatureAlert(db, by, cabinetId, signature, resolution)`, through `closeAutomatically`, so each close is still audited as
    `alert.resolve` by `by`, with `automatic: true`, in the caller's transaction or a new one.
- **The callers** pass what they passed before: the closer (`service-recovery`, `peer-difference`, `firmware-drift`), the cabinet, the
  signature constant and the same sentence. All three drop their now-unused `automatic-close.js` import.
- **Input check, before the database is touched:**
  - the alert id and the cabinet are ids, and the closer is a lower-case name of 1 to 64 letters, digits and hyphens;
  - the signature is 1 to 450 characters (the column's width), not blank, with no control characters;
  - the resolution is 1 to 500 characters, not blank, with no control characters, as in `closeIssueAlert` (D92);
  - the title must be a non-blank string. It has no upper bound here: it is the title `upsertAlert` has just stored, which has none, so
    a bound would refuse a retitle the insert accepted.
- **Unchanged:** which alerts close (open and claimed, not resolved), the audit, the transactions, and when each check retitles.
- **No existing assertion changed.**
- **Debt list:** the three entries for `alerts` come off, which leaves 86.

**Proof** (`server/test/signature-alert-writes.test.ts`, four tests):
- **Retitle:** that alert takes the new title, and another alert keeps its own. A retitle with the title it already has is the same
  statement again, and its guard is in the statement, so the test does not claim it changed nothing.
- **Close:** the cabinet's open alert of the signature is closed with the sentence and audited once by the closer. Another cabinet's,
  another signature's and an already resolved alert are left as they were. A claimed alert counts as unresolved, and a repeat closes and
  audits nothing.
- **Rollback:** a close in a transaction that rolls back leaves the alert open and unaudited.
- **Bad input:** 41 bad calls are refused through a connection that fails the test if it is used, including an injection string, a line
  feed, a tab and a NUL. Nothing is changed.
- **Red checks** (`signature-alert-writes`, `table-ownership`, `audit-sweep`, `import-cycles`; 16 tests):
  - With the three callers as on main, `table-ownership.test.ts` fails.
  - With the signature check disabled (`false && …`), the bad-input test fails; so it does with the retitle's id check disabled.
  - Restored and `cmp` identical, 16 of 16 pass.
- **Neighbours:** `alerts`, `alerts-sql`, `issue-alert-close`, `firmware-drift`, `peer-differences` and `service-reboot-recovery` pass,
  46 of 46. The 14 files that import the three changed modules pass, 111 of 111 (one of them is a benchmark).

---

## D93. The baseline-alert ordering test starts the diagnosis only once its holder holds the alert (2026-11-15)

**What the test did** (`server/test/network-troubleshooting.test.ts:270`, at `6d2d73a`):
- **What it proves.** D64: a diagnosis is shown as done only once its baseline alert is settled. Another connection, from a new pool,
  takes an `UPDLOCK` on the alert row and reports whether the diagnosis said done while the row was held.
- **The race.** The test waited a fixed 300 ms after starting that connection, then started the diagnosis. Under load, the new pool's
  login can take longer. The diagnosis then closed the alert and said done before the holder ran. The holder locked no row, saw done and
  reported `done_while_held = 1`, which failed the test although the code's order was right.
- **Seen.** Once in the gate for #282 (non-browser files at concurrency 2). In a scratch copy with the holder started 4 s late, it failed
  the same way and printed `held = null`.

**The decision:**
- **Wait for the lock, not for a time.** Before starting the diagnosis, the test polls the alert with `UPDLOCK, READPAST`, which skips
  a row someone holds. It goes on only once the row is skipped, and fails after 10 s with "the holder never took the alert row".
- **Say what was held.** The holder returns the id it locked, and the test asserts it held one.
- **Unchanged.** The order it proves, the 7 s hold and every other assertion.

**Proof** (that one test, run alone):
- **Fixed test:** 3 of 3 pass.
- **Holder started 4 s late:** passes, where the old test failed.
- **Red check:** with `finishDiagnosis` moved before `reconcileBaselineAlert` in `network.ts`, it fails with "the diagnosis said done while
  its alert was still being settled". Restored and `cmp` identical, it passes.
- **The whole file:** passes.

---

## D92. The network diagnosis and the file-version check close their alerts through alerts.ts, the alerts' owner (2026-11-15)

**What the code did** (at `6d2d73a`; two entries on the ownership debt list, F21.R2):
- **Two writers of `alerts`, one statement.** When the condition its check raises was gone, each closed the cabinet's unresolved alert
  of one issue type. Each did it with its own `UPDATE alerts … WHERE cabinet_id = $1 AND issue_type_id = $2 AND state <> 'resolved'`,
  passed to `closeAutomatically`:
  - `server/src/diagnose/network.ts:209`, `reconcileBaselineAlert`, for the network-baseline alert;
  - `server/src/services/filefacts-ingest.ts:233`, `reconcileVersionAlert`, for the file-version alert.
- **Who owns that table:** `alerts` belongs to `services/alerts.ts`. Neither file writes `alerts` anywhere else; each raises through
  `upsertAlert`, which is already the owner's.

**The decision:**
- **One owner function.** `alerts.ts` exports `closeIssueAlert(db, by, cabinetId, issueTypeId, resolution)`. It runs the same statement
  through `closeAutomatically`, so each close is still audited as `alert.resolve` by `by`, with `automatic: true`, in the caller's
  transaction or a new one. The resolution sentence is now a parameter instead of a literal in the SQL.
- **The callers** pass what they passed before: closer `network-diagnosis` or `file-versions`, the cabinet, the issue type and the same
  sentence. Both drop their now-unused `automatic-close.js` import.
- **Input check, before the database is touched:**
  - the closer is a lower-case name of 1 to 64 letters, digits and hyphens;
  - the cabinet and the issue type are ids;
  - the resolution is 1 to 500 characters, not blank, with no control characters.
- **Unchanged:** which alerts close (open and claimed, not resolved), the audit, and the transaction.
- **An existing assertion changed:** `filefacts-ingest.test.ts` checked the close's parameters as `[cabinet, issue type]`. It now checks
  `[cabinet, issue type, the resolution sentence]`, which also covers the sentence.
- **Debt list:** the `diagnose/network.ts` and `services/filefacts-ingest.ts` entries for `alerts` come off, which leaves 89.

**Proof** (`server/test/issue-alert-close.test.ts`, three tests):
- **Closing:** the cabinet's open alert of the issue type is closed with the sentence and audited once by the closer. Another cabinet's,
  another issue type's and an already resolved alert are left as they were. A claimed alert counts as unresolved, and a repeat closes and
  audits nothing.
- **Rollback:** a close in a transaction that rolls back leaves the alert open and unaudited.
- **Bad input:** 29 bad calls are refused through a connection that fails the test if it is used: bad closers, cabinets, issue types and
  resolutions, including an injection string, a line feed and a NUL. Nothing is closed.
- **Red checks** (`issue-alert-close`, `table-ownership`, `audit-sweep`, `import-cycles`; 15 tests):
  - With both callers as on main, `table-ownership.test.ts` fails.
  - With the resolution check disabled (`false && …`), the bad-input test fails.
  - Restored and `cmp` identical, 15 of 15 pass.
- **Neighbours:** `alerts`, `alerts-sql`, the four `filefacts` files, `network-troubleshooting` and `troubleshooting` pass, 107 of 107.

---

## D91. A diagnosis that has finished stays as it finished (2026-11-15)

**What the code did** (at `fdee60e`):
- **The path.** `run` in `server/src/diagnose/network.ts` marks the diagnosis done (`:185`), then counts the known fixes it showed
  (`fixesForFindings` and `markSeen`, `:187-188`).
- **What a failure there did.** An error in that count rejects `run`, and the handler at `:120-122` calls `failDiagnosis`. That rewrote
  the done row as failed, with "The diagnosis stopped because of a server error", while its findings and readings stayed stored.
- **The misreport.** The console showed a failure for a run that had finished and found what it found.

**The decision:**
- **At the store.** `failDiagnosis` in `server/src/diagnose/diagnoses.ts` changes only a diagnosis that is still running
  (`AND state = 'running'`), and returns whether it did. A done, failed or offline diagnosis keeps what it finished with.
- **Why there, not in `network.ts`:** the rule holds for both callers and for any later one. It needs no second handler.
- **Unchanged:** a run that never finished is still marked failed, as before. The cabinet diagnosis's own path cannot reach this, because
  marking it done is the last thing its `run` does.
- **Left as is:** when the known-fix count fails, the network incident is not recorded for that run, as before. The error is logged.
- **Spec:** `docs/spec/16-network-troubleshooting.md` says a finished diagnosis stays as it finished.

**Proof** (`server/test/diagnosis-writes.test.ts`, a fifth test):
- A done diagnosis stays done with its findings and no failure when `failDiagnosis` is called, which returns false.
- A running one is marked failed. A second failure does not rewrite the first, and an offline batch member stays offline.
- **Red check:** with the `state = 'running'` condition removed, this test fails. Restored and `cmp` identical, `diagnosis-writes`,
  `table-ownership` and `audit-sweep` pass, 15 of 15.
- **Neighbours:** `network-troubleshooting`, `troubleshooting`, `diagnosis-incidents` and `owner-retention` pass, 36 of 36.

---

## D90. Every write to diagnoses goes through diagnose/diagnoses.ts, the table's new owner (2026-11-15)

**What the code did** (at `74ac54f`; an entry on the ownership debt list, F21.R2):
- **Two writers of one table.** `diagnose/cabinet.ts` owned `diagnoses` and wrote its own runs, and kept the retention delete.
  `diagnose/network.ts` wrote its own runs with six statements of its own: the start, the full command list, done, failed, and two
  inserts for batch members that never ran (offline, or could not start).
- **Why it stayed on the list.** `cabinet.ts` imports `network.ts` (`beginDiagnosis`, `waitFor`). Moving network's writes into `cabinet.ts`
  would make `network.ts` import it back, a cycle.

**The decision:**
- **A store below both.** `server/src/diagnose/diagnoses.ts` holds every write to the table and becomes its owner in `table-owners.ts`:
  - `startDiagnosis`: a running diagnosis of either kind, with its first commands and its batch, if any.
  - `recordDiagnosisCommands`: the full command list once all are issued.
  - `finishDiagnosis` and `failDiagnosis`: done with findings and readings, or failed with the sentence the console shows.
  - `recordUnstartedDiagnosis`: a batch member that never ran, stored finished as offline or failed.
  - `pruneOldDiagnoses`: the retention delete, moved unchanged from `cabinet.ts`. `maintenance.ts` and `owner-retention.test.ts` import it
    from the new file.
- **The statements are the ones the callers ran.** No `WHERE` clause changed, and each caller keeps its `.catch(() => undefined)` where it
  had one. A command's label and params are still not stored: only key, operation and command id, as both callers wrote them.
- **Input check, before the database is touched:**
  - every id must be an id, the kind network or cabinet, and an unstarted state offline or failed;
  - a command list holds at most 200 commands, each with a key and an operation of 1 to 64 characters and a command id;
  - findings must be a list, and readings must be given;
  - a failure is 1 to 1,000 characters, not blank, with no control characters other than tab and line feed.
- **The audit sweep** lists the done and failed updates under the new file with the same reason as before: a read-only diagnosis's
  progress, whose every read is audited as `command.issue`.
- **Debt list:** the `diagnose/network.ts` entry for `diagnoses` comes off, which leaves 91.
- **Not changed here:** `failDiagnosis` can still overwrite a diagnosis that is already done, because `run` marks it done and then counts
  known fixes, and a failure in that count reaches the failure handler. Whether a done diagnosis may become failed is a behaviour question,
  not part of moving the writes. D91 settles it.

**Proof** (`server/test/diagnosis-writes.test.ts`, four tests):
- **A run:** started with its first commands and batch, then all its commands, then done with findings and readings. A cabinet run with no
  batch fails with its sentence.
- **Unstarted members:** offline and failed members are stored finished in their batch.
- **Rollback:** a start in a transaction that rolls back leaves nothing.
- **Bad input:** bad ids, kinds, command lists, findings, failures and states are refused through a connection that fails the test if it
  is used, so each refusal comes from the check. Nothing is stored.
- **Red checks** (`diagnosis-writes`, `table-ownership`, `audit-sweep`, `import-cycles`; 16 tests):
  - With `network.ts` as on main, `table-ownership.test.ts` and `audit-sweep.test.ts` fail.
  - With the failure check disabled (`false && …`), the bad-input test fails.
  - Restored and `cmp` identical, 16 of 16 pass.

---

## D89. Every place that checks a certificate serial uses one rule, the table's: upper-case hex, 2 to 64 digits (2026-11-15)

**What the code did** (at `41e30e7`):
- **Three rules for one value:**
  - `recordIssuedCertificate` in `server/src/services/cabinets.ts` (D87) allowed 1 to 40 digits.
  - `authenticate`, in the same file, allowed 2 to 64.
  - `server/src/agent-api/server.ts:355` and `:495` read the serial a TLS peer presents, also 2 to 64.
- **What the table allows:** `cabinet_certificates_serial_check` (`server/migrations/0001_baseline.sql:281`) allows 2 to 64.
- **The effect:**
  - A 1-digit serial passed the service check and was refused by the constraint, as a database error rather than the check's refusal.
  - A serial of 41 to 64 digits was refused when recorded, though the table, `authenticate` and the agent API accept it.
  - Our CA issues 32 digits (`server/src/pki/x509.ts:126`, 16 random bytes), so no cabinet met either case.

**The decision:**
- **One rule.** `cabinets.ts` exports `CERTIFICATE_SERIAL = /^[0-9A-F]{2,64}$/`, the table's range.
- **Who uses it:** `recordIssuedCertificate`, `authenticate` and both agent-API reads. The agent API upper-cases the peer's serial
  before testing it, which is what its old case-blind pattern did.
- **`authenticate` also refuses a value that is not a string**, as `recordIssuedCertificate` does.
- **What changes:** only the serials a recording accepts. 1 digit is now refused by the check, before the database is touched, and 41
  to 64 digits are now recorded. Nothing else accepts or refuses differently.
- **An existing assertion changed with the rule:** D87's bad-input test listed 41 digits as a bad serial. It now lists 1 and 65 digits.

**Proof** (`server/test/certificate-writes.test.ts`):
- **New test:** serials of 2, 32, 41 and 64 digits are recorded and then authenticate. 1 and 65 digits are refused by both
  `recordIssuedCertificate` and `authenticate`.
- **Red checks** (`certificate-writes`, 4 tests):
  - With D87's 1-to-40 rule back in `recordIssuedCertificate`, the new test fails.
  - With the serial check disabled (`false && …`), the bad-input test fails.
  - Restored and `cmp` identical, 4 of 4 pass.
- **Neighbours:** `certificate-writes`, `agent-api`, `table-ownership` and `enrollment-decision` pass, 34 of 34.

---
## D88. The operations checks resolve their alerts through security.ts, the alerts' owner (2026-11-15)

**What the code did** (`server/src/services/ops-health.ts`, `settle`, at `430cf57`; an entry on the ownership debt list, F21.R2):
- **What `settle` did itself:** when an operations check passed again, it resolved the open alert of that kind with its own
  `UPDATE security_alerts`. It audited each resolved row as `security_alert.auto_resolve`.
- **Who owns that table:** `security_alerts` belongs to `services/security.ts`.

**The decision:**
- **The statement and its audit move.** `security.ts` exports `autoResolveSecurityAlert(c, signature, { actorId, details })`, which
  holds the same statement and the same audit per row. It works in the caller's transaction and returns the ids it resolved.
- **`settle` calls it** with actor `ops-check` and `{ kind }`, as before.
- **Input check:** the signature must be 1 to 256 characters with no control characters, and the actor 1 to 64 characters. Anything else
  is refused before the database is touched.
- **Left on the list:** `db/migrate.ts` still writes `security_alerts` directly. It raises the migration-failed alert through the raw
  owner connection, at a point where the schema may be half built. Moving it into a service would make the database layer depend on that
  service, so it stays.
- **Debt count:** the `ops-health.ts` entry comes off, which leaves 92 on this branch.

**Proof** (`server/test/security-auto-resolve.test.ts`, three tests):
- **Resolving:** the open alert of a signature is resolved and audited once with the actor and details given. Another signature stays
  open, and a repeat resolves and audits nothing.
- **Rollback:** a resolve in a transaction that rolls back leaves the alert open and unaudited.
- **Bad input:** 8 bad signatures and 6 bad actors are refused with nothing resolved. The bad signatures include one of 257 characters,
  a NUL, a line feed and a number.
- **Red checks:**
  - With the signature check disabled (`false && …`), the bad-input test fails.
  - With `ops-health.ts` as on main, `table-ownership.test.ts` fails.
  - Restored and `cmp` identical, these and `operations` and `security-stale` pass, 33 of 33.

---


## D87. Enrollment and replacement record and revoke certificates through cabinets.ts, their owner (2026-11-15)

**What the code did** (at `28b2cd1`; two entries on the ownership debt list, F21.R2):
- **`services/enrollment.ts:282`** inserted the certificate it had just issued into `cabinet_certificates`, in the transaction that
  approves the cabinet.
- **`services/replacement.ts:82`** revoked every certificate of the cabinet being replaced. It used the same statement as `revokeCabinet`
  in `services/cabinets.ts`, the table's owner.

**The decision:**
- **Two writers in `cabinets.ts`:** `recordIssuedCertificate(c, cabinetId, serialHex, notAfter)` and `revokeCabinetCertificates(c,
  cabinetId)`. They hold those statements, and the callers use them in the same transactions as before.
- **One revoke statement:** `revokeCabinet` uses `revokeCabinetCertificates` too, so the statement is written once.
- **Input check:**
  - the cabinet id must be an id;
  - the serial must be upper-case hex of at most 40 digits, which is 20 bytes (RFC 5280), as `x509.ts` gives it (D89 later made it
    2 to 64, the table's range);
  - the expiry must be a real date.
  - Anything else is refused before the database is touched.
- **Unchanged:** the REVOCATION_CHANNEL notification and the audit, which stay with each caller, and what each flow does.
- **No import cycle:** `enrollment.ts` and `replacement.ts` now import `cabinets.ts`, and nothing it imports reaches either.
  `import-cycles.test.ts` passes.
- **Debt list:** the `cabinet_certificates` entries come off it, which leaves 93.

**Proof** (`server/test/certificate-writes.test.ts`, three tests):
- **Recording:** the certificate issued at enrollment is recorded with its serial and expiry.
- **Revoking:** it revokes all three of a cabinet's certificates and not another cabinet's. A repeat revokes none.
- **Bad input:** 8 bad cabinet ids, 9 bad serials and 5 bad expiries are refused with nothing recorded. The bad serials include
  lower-case hex, a space, 41 digits, an injection string and a number.
- **Red checks:**
  - With the serial and expiry checks disabled (`false && …`), the bad-input test fails.
  - With `enrollment.ts` and `replacement.ts` as on main, `table-ownership.test.ts` fails.
  - Restored and `cmp` identical, these and the enrollment, replacement and agent-API tests pass, 70 of 70.

---

## D86. The console routes' two writes to sessions go through auth/sessions.ts, its owner (2026-11-15)

**What the code did** (at `e5465f7`; two entries on the ownership debt list, F21.R2):
- **`console-api/fleet-routes.ts:52`** set `current_cabinet` on the viewer's session when a cabinet view was opened, in the transaction that
  audits `cabinet.view`.
- **`console-api/auth-routes.ts:208`** deleted every other session of a user who changed their own password, in the transaction that
  audits `auth.password.change`.
- **`sessions` is owned by `auth/sessions.ts`** (`server/src/db/table-owners.ts`).

**The decision:**
- **`auth/sessions.ts` exports `setCurrentCabinet(db, sessionHash, cabinetId)` and `endOtherSessions(db, userId, keepSessionHash)`.**
  They hold the same statements, and the routes call them in the same transactions as before.
- **Input check:** the session hash must be a 32-byte buffer, as `hashId` makes it, and the cabinet id and user id must be ids. Anything
  else is refused before the database is touched.
- **Unchanged:** what each route does, and its audit.
- **The audit sweep's listed exception** for `DELETE FROM sessions WHERE user_id` now names `auth-routes.ts` among the callers that audit
  it.
- **The debt list:** `sessions` comes off it, which leaves 95.

**Proof** (`server/test/session-writes.test.ts`, three tests):
- **The cabinet:** a session records the cabinet it has open, and another session of the same user does not change.
- **Other sessions:** ending a user's other sessions keeps the one given and leaves another user's alone, and a repeat ends nothing.
- **Bad input:** 9 bad session hashes and 8 bad ids are refused by both functions, with nothing recorded and nothing ended. They include
  a hex string, buffers of 0, 31 and 33 bytes, an injection string and a number.
- **Red checks:**
  - With both hash checks disabled (`false && …`), the bad-input test fails.
  - With both route files as on main, `table-ownership.test.ts` fails.
  - Restored and `cmp` identical, these and `console-api` and `auth` pass, 31 of 31.

---

## D85. A screen that picks one of a site's cabinets offers every cabinet of the site (2026-11-15)

**What the code did** (at `e5465f7`; left out of scope in #269, D81):
- **Two pickers were built from one answer of `GET /api/fleet/sites/:id`.** Asked without a page, the route sends the site's first 200
  cabinets (D81).
  - `console/src/pages/admin/ApprovedApps.tsx:22`: the approved-programs cabinet picker.
  - `console/src/pages/admin/Admin.tsx:161`: the cabinet an enrollment replaces.
- **So on a site of more than 200 cabinets, cabinet 201 and later could not be chosen** in either.

**The decision:**
- **One full read.** `console/src/lib/site-cabinets.ts`, `everySiteCabinet`, reads the first page exactly as before, with no query
  string, then the rest 500 at a time (`?limit=500&offset=…`) until the server says there are no more. It returns the first answer
  with `cabinets` holding all of them.
- **A partial list is never offered.**
  - It stops with "The site's cabinets could not be read in full" when a page that says there is more comes back empty, or after 200
    pages.
  - A page that fails fails the whole read.
- **Both screens use it.** The approved-programs picker goes through `useEverySiteCabinet`, which has `useLoad`'s shape, so its
  existing "Try again" path is unchanged.
- **A site of 200 or fewer is still one request.**
- **A failed read says so on the enrollment approval** (review of #275). `Admin.tsx` used to discard the read's failure. The cabinets
  for "Replaces" and the sync cabinets both come from that read, so on a large site a failed second page would leave both lists empty
  with nothing on screen, which reads as "this site has nothing to replace". It now shows "This site's cabinets could not be read, so
  the cabinet this replaces and the sync cabinet cannot be offered", with "Try again".
- **Not a snapshot of one moment.** The pages are read by offset, so a cabinet added or removed between two pages can shift the list
  under the read. A picker is a snapshot, and the route has no cursor, so this is left as is.

**Alternative.** A search box in the pickers. Rejected for now: the site route has no search, and a picker that offers every cabinet
of one site is what these two screens were written to do. A site of thousands of cabinets would want one.

**Proof:**
- **`console/test/site-cabinets.test.ts`, five tests:**
  - a site of 1,234 is read in four requests, every cabinet once and in order;
  - a site of 200 or fewer is one request;
  - a server that never stops saying "more", or an empty "more" page, ends in the error;
  - a failed page fails the read;
  - the site id goes into the path encoded.
  - With the paging loop disabled (`false && page.cabinetsPage.hasMore`), three of the five fail.
- **`server/test/console-site-picker-e2e.test.ts`, in a real browser:** on a site of 230, the approved-programs cabinet picker offers
  all 230 in name order, and the requests are the bare first page and then `?limit=500&offset=200`.
  - With `ApprovedApps.tsx` as on main, the test fails waiting for "Cab 230".
- **`console-approved-apps-e2e`**, whose "Try again" check intercepts the bare site URL, still passes.
- **A second browser test, the enrollment approval on a site of 230 with the second page failing once:** the alert appears and no
  "Replaces" list is offered. After "Try again", all 230 are offered and the alert is gone.
  - With `Admin.tsx` as it was before the review, the test fails waiting for the alert.

---


---

## D84. An agent's firewall event is recorded by commands.ts, the firewall history's owner (2026-11-15)

**What the code did:** `storeEvents` in `services/events.ts` wrote `firewall_changes` (owner `commands.ts`) for each `firewall_changed`
event it had just stored:
- **Event for a platform write:** if the event named a command whose history row had no event yet, it set the event on that row. The
  row was recorded from the write's own result, so the event confirms that change.
- **Any other event:** otherwise it added a row, marked explained when the event named a command.

**The decision** (F21.R2):
- **`commands.ts` exports `recordFirewallEvent(c, cabinetId, event)`.** It holds both statements, unchanged.
- **`storeEvents` calls it** in the batch's transaction, for each `firewall_changed` event it has just stored, as before. An event
  already stored by an earlier batch is still not recorded again.
- **Input check:**
  - The cabinet id must be an id.
  - The event is checked against `event.schema.json` with the contract's own validator, and must be a `firewall_changed` event.
  - Anything else is refused before the database is touched.
  - The agent API already checks each batch against its contract, so a stored event always passes. The check guards the function's
    own boundary, for any later caller.
- **No new cycle:** `events.ts` now imports `commands.ts`, and nothing `commands.ts` imports leads back to `events.ts`.
  `import-cycles.test.ts` passes.
- One entry comes off the debt list, which leaves 97.

**Proof.** `test/firewall-history.test.ts`, three tests:
- **The cases:** a platform write's first event confirms its row and adds none. A later event for the same command is a further
  change, and one with no command is an unexplained one.
- **Through `storeEvents`:** an event goes in once, and a repeat of the same event or another kind adds nothing.
- **Hostile input:** 8 bad cabinet ids and 13 bad events are refused with nothing recorded. The bad events include an injection string
  in the event id, a bad command id, a bad time, an unknown field, a message over its length and a missing field. So is an event of
  another kind.
- **Red check:** with the contract check disabled in place (`false && envelopes.event.parse(event)`), the hostile-input test fails
  (8 tests, 7 pass, 1 fail). With the old `events.ts` back, `table-ownership.test.ts` fails with "services/events.ts writes firewall_changes (owned by
  services/commands.ts)".

---

## D83. A cancelled fleet job's page follows it until the batch already sent has finished (2026-11-14)

**What the code did** (`console/src/pages/FleetOperations.tsx`, `FleetJob`, at `91d64d3`; finding 6 of the 2026-11-13 fleet audit):
- **The page refreshed the job every 1.5 s only while it was `running`.**
- **Cancelling set the state to `cancelled` at once** (`cancelJob`), but the batch already sent goes on: its commands are followed up and
  verified, and only then does the runner end the job and set its finish time.
- **So the page stopped refreshing at the moment it mattered.** It showed "Cancelled" over cabinets still marked "Sent" or "Done;
  verifying", and stayed like that until someone reloaded it. That is the freeze the audit saw.
- **The server was not the cause:** the cancel route is one short transaction, and the job's own answer already carries `finishedAt`.

**The decision** (console only):
- **`console/src/lib/fleet-job-status.ts` gives a job one of four phases:** running, cancelling (cancelled with no finish time),
  cancelled, or finished.
- **The page keeps refreshing while the job is running or cancelling.**
- **The badge says what is happening:**
  - "Cancelling: finishing the N cabinets already sent", counting the cabinets sent and not yet answered or verified;
  - "Cancelling: ending the job" once none is left;
  - "Cancelled" once the job has ended.
- **"Cancel the rest" is shown only while the job runs,** as before.
- **A count that is not a whole positive number counts as none,** so a bad answer cannot make up cabinets.

**Proof:**
- **`console/test/fleet-job-status.test.ts`, three tests:** the phases and their wording; running and finished jobs read as before; nine
  bad counts read as none.
- **`server/test/console-fleet-cancel-e2e.test.ts`, in a real browser:** a job in the state a cancel leaves (one cabinet sent, two
  cancelled, no finish time).
  - The page says "Cancelling: finishing the cabinet already sent", with no cancel button.
  - When the cabinet is verified, the page shows "Verified" and "Cancelling: ending the job" without a reload.
  - When the job ends, it shows "Cancelled" and the finish time.
  - The runner's own part (following up, verifying, ending) is covered by `fleet-jobs.test.ts`; here it is two statements.
- **Red check:** with the cancelling phase disabled in place (a cancelled job read as ended at once), the console test fails (2 pass,
  1 fail) and the browser test fails waiting for "Cancelling: finishing the cabinet already sent". Restored and `cmp` identical, both
  pass.

---


---

## D82. A rollout batch whose every cabinet stays offline moves on, rather than holding the rollout open (2026-11-15)

**What the code did** (`server/src/services/rollouts.ts`, `evaluate`, at `d669848`; found in review of #268, and on main before it):
- **The rate is measured over the counted cabinets:** `counted` is the batch's targets minus those waiting offline and those skipped.
- **A batch of offline cabinets has nothing to count.** While they wait out their 24 hours, `counted` is 0, and `evaluate` returns while
  it is 0. After the day, the skip moves them to `skipped`, and `counted` is still 0.
- **So the batch never reached its rate, and the rollout stayed `running` for good.** One rollout runs at a time, so every later
  rollout was refused with `rollout_active`. The reviewer measured it: a rollout whose batch 2 was two offline cabinets was still at
  batch 2 twenty-five hours later.

**The decision:**
- **A batch whose every target was skipped moves on:** nothing is waiting offline any more, at least one target was skipped, and none
  was counted. It goes to the next batch, or the rollout completes, through the same path and audit (`rollout.batch` with `counted: 0`,
  or `rollout.complete`).
- **Unchanged:** while any cabinet is still waiting out its day, the batch waits as before. A batch with anything counted needs its rate
  as before. Offline cabinets still do not count against the rate.

**Alternative.** Counting skipped cabinets as failures, which would pause the rollout. Rejected: the spec says offline cabinets do not
count against a batch, and a pause would still need an Admin to resume a rollout that has nothing left to try in that batch.

**Proof** (`server/test/upgrades.test.ts`, one new test, the reviewer's case):
- the pilot upgrades, and batch 2 is two offline cabinets;
- within the day the rollout stays at batch 2;
- with the batch started 25 hours ago, the two are skipped as `offline` and the rollout moves past batch 2, audited with `counted: 0`;
- the last cabinet upgrades and the rollout completes;
- a second rollout then starts.
- **Red check:** with `allSkipped` disabled (`false && …`), the new test fails (14 tests, 11 pass, 1 fail, 2 skipped). Restored and
  `cmp` identical, 12 pass, 0 fail, 2 skipped.

---


---

## D81. A site's cabinets are paged by the server, from the route to the site page (2026-11-14)

**What the code did** (finding 7 of the 2026-11-13 fleet audit, at `91d64d3`):
- **The service pages; the route never asked.** `fleet.site(db, id, page)` reads one page of a site's cabinets and the site's full
  count. `GET /api/fleet/sites/:id` (`server/src/console-api/fleet-routes.ts:39`) never passed a page, so it always sent the first
  `SITE_CABINET_PAGE` (200).
- **The site page paged those 200 in the browser** (`console/src/pages/Fleet.tsx`, `SitePage`). For a site with more than 200
  cabinets it showed "of 200", and the rest could not be reached.
- **The network standard panels were told the wrong count:** they were given the length of that list as the site's cabinet count, on
  the site page and on the cabinet's Standards tab.

**The decision:**
- **The route takes `limit` and `offset` from the query string,** checked against a new contract, `site-page-query`, before anything
  else: `limit` 1 to 500, `offset` 0 to 999999, both as whole numbers in plain digits.
- **Anything else is refused with 400.** That includes an unknown parameter, a repeated one and a leading zero. Left out, it is 200
  from the first, as before, so every other caller is unchanged.
- **The site page asks the server for each page of 25,** and its pager counts from `cabinetCount`. While the next page loads, the site
  stays on screen, so the panels below it keep what is being typed in them.
- **Both network standard panels are given `cabinetCount`.**

**Not changed here** (each its own finding): two pickers still list only the first 200 cabinets of a site, the approved-programs
cabinet picker (`ApprovedApps.tsx:22`) and the site-cabinet list on the Admin page (`Admin.tsx:161`). A list that long wants a search,
not pages; noted on the tracker.

**Proof** (`server/test/console-site-paging-e2e.test.ts`, a site with 230 cabinets, in a real browser):
- **The route:** the default page is 200 of 230 with `hasMore`. The last page, 25 from 225, holds the last five. Pages of 60 return
  every cabinet once, in name order.
- **Refused with 400:** 11 queries outside the contract, among them an injection string, `1e3`, a repeated `limit` and an unknown
  `page`.
- **The page:** it shows "1–25 of 230 · page 1 of 10", and nine clicks on Next reach "226–230 of 230" with the last five rows.
- **Red checks** (each disabled in place, rebuilt, run, then restored and confirmed identical with `cmp`):
  - The route's page replaced by `false ? page : {}`: the test fails at the API checks.
  - The page's count replaced by `false ? cabinetCount : rows on hand`: it fails waiting for "1–25 of 230".
  - Restored: it passes.
- **Contracts:** 1,261 tests, 0 fail, with three valid and nine invalid examples for the new schema.
## D80. A rollout completes only with every offer answered, and closes every target still waiting (2026-11-14)

**What the code did** (`server/src/services/rollouts.ts`, `evaluate`, at `91d64d3`; finding 4 of the 2026-11-13 fleet audit):
- **A batch advances on its success rate.** Offline cabinets are not counted, so a batch can move on with targets still `pending`
  (offline, or online but not yet offered) and with offers still open.
- **Completion looked at the last batch only:** its rate, and `offered === 0` in that batch.
- **Nothing reached the earlier batches afterwards.** The 24-hour offline skip applies to the current batch only, and the 30-minute
  timeout in `checkRollouts` only to running or paused rollouts.
- **The result:** once a rollout completed, every earlier-batch target still `pending` or `offered`, and every offline target in the
  last batch, kept that state for good. A completed rollout offers nothing, so they could never move. The existing staged-rollout test
  said as much: "complete, the offline one skipped later".

**The decision** (no migration: `skipped` and the `offline` outcome already exist):
- **Completion also waits for any offer still open in an earlier batch.** It gets its outcome, or times out after 30 minutes as before.
- **At completion, in the same transaction, every target still `pending`, in any batch, is closed as `skipped`.** The outcome is
  `offline` with "Offline when the rollout completed: not upgraded." when the cabinet was out of contact. Otherwise there is no outcome,
  with "The rollout completed before this cabinet took the version."
- **The `rollout.complete` audit entry counts both** (`closedOffline`, `closedNotReached`).
- **The Upgrades screen tells the two kinds apart** (review of #268). It called every skipped cabinet "Skipped (offline)", true until
  now, and showed a target's message only when it had an outcome. `console/src/lib/rollout-target.ts` now gives "Skipped (offline)"
  for outcome `offline` and "Skipped (not reached)" otherwise, and shows the message of a cabinet skipped with no outcome. The
  screen's state filter calls the option "Skipped".
- **Unchanged:** stopping a rollout, which an Admin does on purpose and which leaves its targets as they were; the batch rules; the
  thresholds; and the offer to a cabinet that comes back while the rollout still runs.

**Proof** (`server/test/upgrades.test.ts`):
- **New test.** It runs at a 50% rate, so batch 2 advances with one target offered and one offline. The last batch has one offline, one
  online that never takes the offer, and one that upgrades. Then:
  - the rollout stays running until batch 2's offer times out;
  - it completes, with nothing pending or offered;
  - the two offline cabinets are skipped as `offline`, and the idle one is skipped with no outcome;
  - `rollout.complete` is written once with 2 and 1;
  - a cabinet that comes back afterwards is offered nothing.
- **Red check:** with `rollouts.ts` as on main, the new test fails.
- **The staged-rollout test** now also asserts that its offline cabinet ends `skipped` / `offline`, and its comment says so. No
  existing assertion was changed.
- `upgrades.test.ts` passes 11 of 11, with two real-agent tests skipped, and `audit-sweep.test.ts` passes 5 of 5.

---


---

## D79. The browser tests' sign-in helper returns only once the sign-in is complete (2026-11-10)

**What the code did:** `signInAs` in `server/test/browser-console.ts` filled in the code step, clicked Continue and returned. It did not
wait for the answer. `console-cabinet-system-e2e.test.ts` calls `page.goto` straight after, and that navigation can cancel the code
request still in flight. The page then reloads half signed in, on the code form, and the System panel never appears. It is a test
fault, not a product one: a person does not navigate away in the moment between Continue and the answer.

**How it was found** (**measured**, 2026-11-10):
- The full suite at `f648960` failed the System panel test once: it timed out after 30 s waiting for the System region.
- Run alone, it failed 1 of 3 times. With a probe on the wait it passed 8 of 8 alone, and failed 3 of 9 with three copies at once.
- All three failures were on the cabinet's address with the page showing "Enter your code".

**The decision:**
- **`signInAs` waits for the answer:** it waits for the answer to `POST /api/auth/totp`, then for the code form to close.
- **A refused code is reported:** if the code step is refused, it fails with "signing in as <user>: the code step answered <status>",
  rather than returning on the code form.
- **No product change.**

**Proof:**
- **New file `test/console-sign-in-helper-e2e.test.ts`,** two tests:
  - The code request is held back 1.5 s and the test navigates straight after. It must arrive signed in, with the only session
    `complete`.
  - A refused code must make the helper fail.
  - With the old helper, both fail: the first times out on the code form, and the second finds no failure.
- **The fix under load:** with three copies at once, as above, the System panel test passed 9 of 9. `console-welcome-tour-e2e`, the
  other user of `signInAs`, passes.

**Not covered:** the intermittent `console-approved-apps-e2e` timeout. That test signs in through `signIn`, which already waits for
the Fleet heading, so this is not its cause.

---

## D78. Load samples are stored only by the heartbeat in cabinets.ts (2026-11-10)

**What the code did:** `recordHealth` in `services/readings.ts` inserted a load sample into `health_samples` (owner `cabinets.ts`)
unless one was stored in the last 15 minutes. No server code called it. Heartbeats store their sample through the same insert inside
`recordHeartbeat` in `cabinets.ts`. The only caller was the race test in `test/scale.test.ts`, so that test covered code the agents
never reach, and the path they do take had no race test.

**The decision** (F21.R2):
- **`recordHealth` is removed.** It is a second copy of the owner's statement with no caller.
- **The race test calls `recordHeartbeat`:** twelve heartbeats for one cabinet at once, 25 rounds, must store exactly one sample. It
  now fails if the fixture has no cabinet, where it used to pass without running.
- **Unchanged:** the heartbeat's insert, its 15-minute guard and its locks.
- One entry comes off the debt list, which leaves 98.

**What the test showed.** It fails when the 15-minute guard is taken out of the heartbeat's insert. It still passes with both lock
hints taken out (`UPDLOCK, ROWLOCK` on the cabinet row and `UPDLOCK, HOLDLOCK` on the samples), because the heartbeat updates the cabinet's row
before the insert, and that update alone makes two heartbeats for one cabinet wait for each other. The hints stay: removing them is a
separate change with its own proof, not part of this one.

**Alternative.** Moving `recordHealth` into `cabinets.ts` and having the heartbeat call it. Rejected for this PR: the insert runs
inside the heartbeat's single T-SQL batch, its transaction and its TRY/CATCH, and splitting it out adds a round trip on the hottest path.

**Proof.** With `recordHealth` back in `readings.ts`, `table-ownership.test.ts` fails with "services/readings.ts writes
health_samples (owned by services/cabinets.ts)".

---

## D77. Old drive and load samples removed by drives.ts and cabinets.ts (2026-11-10)

**What the code did:** `rollUpAndTrimSamples` in `services/maintenance.ts` wrote two tables it does not own:
- **`drive_samples`** (owner `drives.ts`): it deleted a chunk of cabinets' samples older than the drive history, through `inBatches`.
- **`health_samples`** (owner `cabinets.ts`): it deleted a chunk of cabinets' raw samples once they were folded into `health_hourly`,
  in the same transaction as the fold.

**The decision** (F21.R2, the D71 pattern, helpers from `db/batches.ts`):
- **`drives.ts`** gets `pruneOldDriveSamples(db, cabinetIds, cutoff, o)`, which runs the same statement through `inBatches`. Every
  batch that removes anything is audited as `retention.batch` for `drive_samples`, as before.
- **`cabinets.ts`** gets `dropRolledUpHealthSamples(c, cabinetIds, before, o)`, which runs the same delete on the connection it is
  given. The roll-up passes its transaction, so the fold and the delete still commit or roll back together.
- **Unchanged:** the statements, the cut-offs (whole hours for the load samples), the chunks of 40 cabinets, the order, and the
  `health_hourly` insert and trim, which `maintenance.ts` owns.
- **Input check:** the cabinet ids must be a list of ids, and the time must be one that has already passed. The load-sample delete
  also needs a whole-number timeout. Anything else is refused before the database is touched. An empty list does nothing.
- **Safe to repeat:** a second run removes nothing more.
- **No new cycle:** `import-cycles.test.ts` passes. `maintenance.ts` now imports `drives.ts` and `cabinets.ts`, and neither leads back.
- Two entries come off the debt list, which leaves 99. With these, `maintenance.ts` writes no table it does not own.
- **The audit sweep:** the listed exception for the load-sample delete moves to `cabinets.ts`, with the same reason. The one for the
  drive-sample delete is dropped: the sweep counts a change run through `inBatches` with its audit argument as audited (D71).

**Alternative.** Moving the whole roll-up to `cabinets.ts`. Rejected: `health_hourly` is the retention run's own table, and the fold
and the trim are one retention step.

**Proof.** `test/sample-retention.test.ts`: three tests (the drive batches and their audit rows, the load delete inside a transaction
that rolls back, and 12 bad id lists, 6 bad times and 6 bad options refused with nothing removed). With the old `maintenance.ts` back,
`table-ownership.test.ts` and `audit-sweep.test.ts` fail.

---

## D76. Old notifications are removed by db.ts, their owner (2026-11-09)

**What the code did:** `pruneNotifications` in `services/maintenance.ts` deleted notifications older than an hour, hourly and in the
nightly run, through `inBatches`. The table is owned by `db/db.ts`.

**The decision** (F21.R2):
- **`db.ts` exports `pruneOldNotifications(db, o)`,** which holds the statement and its own batch loop. The batching helper in
  `db/batches.ts` imports `db.ts`, so `db.ts` importing it back would be the cycle D73 removed. It writes the shape of the batch
  options out itself and imports nothing from the helper.
- **`maintenance.ts` keeps `pruneNotifications`** as a wrapper with no SQL, so the hourly timer and the tests that call it are
  unchanged.
- **Not audited batch by batch,** as before. A notification only wakes other server processes, and the nightly run records the count.
  The audit sweep's listed exception moves with the statement, from `services/maintenance.ts` to `db/db.ts`, with the same reason.
- **Input check:** the batch size, pause and timeout must be whole numbers (a batch of at least 1, a timeout of at least 1 ms), so a
  bad option can never spin the loop. A repeat removes nothing more.
- The entry comes off the debt list, which leaves 101. Two of those are what `maintenance.ts` still writes: drive samples and load
  samples, both inside the sample roll-up.

**Proven by:** `notify.test.ts` adds two tests:
- five old notifications go in batches of two while the new one stays, and a repeat removes nothing;
- seven bad option sets are refused with nothing removed.

The existing retention, scale and service tests that call `pruneNotifications` pass unchanged, with the audit sweep and
`import-cycles`: 76 of 76.

**Red checks:**
- Without the option check, the refusal test fails.
- With the old statement back in `maintenance.ts`, `table-ownership.test.ts` fails with "services/maintenance.ts writes notifications
  (owned by db/db.ts)".

---

## D75. Event and alert retention run by events.ts and alerts.ts (2026-11-09)

**What the code did:** `runRetention` in `services/maintenance.ts` wrote two tables it does not own:
- **`events`** (owner `events.ts`) in three ways: it deleted old events; it cleared the detail and source of events older than 30 days
  (`clearOldEventDetail`, with its cursor in settings); and it unlinked events from old resolved alerts.
- **`alerts`** (owner `alerts.ts`): it deleted old resolved alerts that no event pointed at any more.

**The decision** (F21.R2, the D71 pattern, helpers from `db/batches.ts`):
- **`events.ts`** gets `pruneOldEvents` and `unlinkEventsOfOldAlerts`, and `clearOldEventDetail` moves there whole, together with
  `EVENT_DETAIL_DAYS` and its cursor. `maintenance.ts` re-exports both for the callers that import them there.
- **`alerts.ts`** gets `pruneResolvedAlerts`.
- **Unchanged:** the statements, cut-offs, order, audit table names (`events`, `events.detail`, `events.alert_id`, `alerts`) and the
  per-batch transaction of the detail clearing.
- **Order still matters:** an old alert goes only once its events are unlinked, so an event kept longer than its alert never points
  at nothing. An open alert is never removed.
- **Input check:** a cut-off that is not a time already passed is refused. `clearOldEventDetail` keeps its own `now` and `days`
  arguments, as before.
- **Safe to repeat:** a second run changes nothing more.
- **No new cycle:** `import-cycles.test.ts` passes. `events.ts` now imports `settings.ts` and `crashes.ts`, and neither leads back to
  `maintenance.ts`.
- Two entries come off the debt list, which leaves 102. Three of them are what `maintenance.ts` still writes: drive samples and load
  samples (both inside the sample roll-up) and notifications.

**Proven by:** `event-alert-retention.test.ts`, a new file:
- old events go and recent ones stay;
- a resolved alert with an event pointing at it stays until the event is unlinked, then goes, and the event stays;
- an open alert and its events keep theirs;
- every repeat changes nothing;
- five bad cut-offs are refused by each of the three, with nothing changed.

The existing event-detail, retention, operations and alert tests pass unchanged (`operations`, `admin`, `alerts`, `alerts-sql`), as
do `server-roles`, `audit-sweep` and `import-cycles`: 94 of 94.

**Red checks:**
- Without the cut-off check in `alerts.ts`, the refusal test fails.
- With the old statements back in `maintenance.ts`, `table-ownership.test.ts` fails with "services/maintenance.ts writes alerts (owned
  by services/alerts.ts)" and the same for `events`.

---

## D74. Five more retention sweeps run by their tables' owners (2026-11-09)

**What the code did:** `runRetention` in `services/maintenance.ts` deleted old rows from five more tables that other modules own, each with
one `DELETE TOP`:

| Table | Owner | Which rows |
|---|---|---|
| `cabinet_boots` | `crashes.ts` | boot records |
| `config_changes` | `config-ingest.ts` | configuration changes |
| `diagnoses` | `diagnose/cabinet.ts` | diagnoses |
| `health_transitions` | `cabinet-health.ts` | health transitions |
| `incidents` | `incidents.ts` | closed incidents only |

**The decision** (F21.R2, the D71 pattern, with the helpers from `db/batches.ts` as D73 requires):
- **One prune in each owner:** `pruneOldBoots`, `pruneOldConfigChanges`, `pruneOldDiagnoses`, `pruneOldHealthTransitions` and
  `pruneClosedIncidents`. Each holds the same statement as before and runs it through `inBatches` with the same audit table name.
- **Same cut-offs:** `maintenance.ts` still passes them from the retention settings.
- **Input check:** a cut-off that is not a time already passed is refused.
- **Safe to repeat:** a second run removes nothing more.
- **An open incident is never removed,** however old, as before.
- **No new import cycle:** `maintenance.ts` now imports `diagnose/cabinet.ts`, which pulls in `fleet.ts`, the module from D73's load
  failure. `import-cycles.test.ts` passes, so none of the five imports `maintenance.ts` back.
- Five entries come off the debt list, which leaves 104. Three of those are the remaining sweeps: alerts, drive samples (inside the
  sample roll-up) and notifications.

**Proven by:** `owner-retention.test.ts`, a new file:
- one test per table: five bad cut-offs are refused with nothing removed; only rows older than the cut-off go, in one audited batch;
  a repeat removes nothing;
- one more: an open incident 2,000 days old stays.

**Red checks:**
- Without the cut-off check in `incidents.ts`, that table's test fails.
- With the old statements back in `maintenance.ts`, `table-ownership.test.ts` names all five, for example "services/maintenance.ts
  writes incidents (owned by services/incidents.ts)".
- The retention test in `admin.test.ts`, the audit sweep, `import-cycles`, `replacement-reapply`, `sync-cabinets` and `server-roles`
  pass.

---

## D73. Finished fleet jobs and their results are retained by fleet-jobs.ts (2026-11-09)

**What the code did:** `runRetention` in `services/maintenance.ts` deleted a finished job's per-cabinet results, then the job itself, once
both were older than the job retention setting. Both tables are owned by `services/fleet-jobs.ts`.

**The decision** (F21.R2, the D71 pattern):
- `fleet-jobs.ts` exports `pruneFinishedJobs`. It runs the two statements in the same order as before (targets first, so no job loses
  its results while it is still there), each through `inBatches` with the same audit table names, and returns the number of jobs
  removed.
- **A running job is never removed,** as before.
- **The commands a job sent, and the audit log, stay.**
- **Input check:** a cut-off that is not a time already passed is refused.
- **Safe to repeat:** a second run removes nothing more.
- Two entries come off the debt list, which leaves 109. Eight of those are the remaining sweeps.

**What went wrong first, and the fix.** The first version had `fleet-jobs.ts` import the batching helpers from `maintenance.ts`, which
imports `fleet-jobs.ts` back. The full suite at 8556807 failed six files before any test ran: "Cannot access 'LIVE_LINK' before
initialization". In that cycle, `fleet.ts` ran before `sync-cabinets.ts` had set the constant it reads while loading. D71 had judged
such a cycle harmless because each side only calls the other later. That holds only until the cycle drags in a module that reads a
constant while it loads, so the judgement was wrong.
- **The fix:** the batching helpers (`inBatches`, `BatchOptions`, `RETENTION_BATCH`, `BatchAudit`, `checkRetentionCutoff`) move to
  `db/batches.ts`, which imports nothing but `db.ts`. Every owner's prune takes them from there: the two auth modules from #229,
  `commands.ts` from #230, and `fleet-jobs.ts`. `maintenance.ts` re-exports them for its other callers.
- **The guard:** `import-cycles.test.ts` reads the import graph of `src/` and fails when `maintenance.ts` is part of any cycle, naming
  the module that leads back. Loading a few files is not a guard: with `fleet-jobs.ts` pointed back at `maintenance.ts`, the two files
  that had failed loaded fine, because whether a cycle bites depends on load order. The graph test names `services/fleet-jobs.ts` every
  time.

**Proven by:** `fleet-jobs-retention.test.ts`, a new file:
- an old done job and an old cancelled job go with their results;
- an old running job and a recent job stay, results and all;
- one audited batch per table, and a repeat removes nothing;
- 6 bad cut-offs are refused with nothing removed.

**Red checks:**
- Without the cut-off check, the refusal test fails.
- With the old statements back in `maintenance.ts`, `table-ownership.test.ts` fails with "services/maintenance.ts writes
  fleet_job_targets (owned by services/fleet-jobs.ts)" and the same for `fleet_jobs`.
- With `fleet-jobs.ts` importing `maintenance.ts` again, `import-cycles.test.ts` fails, naming `services/fleet-jobs.ts`.
- The retention test in `admin.test.ts`, the audit sweep, `replacement-reapply`, `sync-cabinets` and `server-roles` pass.

---

## D72. Old command results and firewall history are retained by commands.ts (2026-11-09)

**What the code did:** `runRetention` in `services/maintenance.ts` cleared old command results (`UPDATE TOP … commands SET result =
NULL, search_text = NULL`) and deleted old firewall changes. Both tables are owned by `services/commands.ts`.

**The decision** (F21.R2, the D71 pattern):
- `commands.ts` exports `clearOldCommandResults` and `pruneFirewallChanges`. Each runs its own statement through `inBatches`, with the
  same table name in the batch audit as before (`commands.result`, `firewall_changes`).
- `maintenance.ts` passes the cut-offs from the retention settings, as before.
- **Input check:** a cut-off that is not a time already passed is refused (`checkRetentionCutoff`).
- **Safe to repeat:** a second run changes nothing more.
- **The command itself stays:** what was asked, who asked, when, and the outcome. Only the stored answer and its search text are
  cleared, as before.
- Two entries come off the debt list, which leaves 111. Ten of those are the remaining sweeps.

**Proven by:** `commands-retention.test.ts`, a new file:
- old results are cleared together with their search text, while the commands and the newer results stay;
- old firewall history goes and newer stays;
- each has one audited batch, and a repeat changes nothing;
- 5 bad cut-offs are refused for both, with nothing changed.

**Red checks:**
- Without the cut-off check, the refusal test fails.
- With the old statements back in `maintenance.ts`, `table-ownership.test.ts` fails with "services/maintenance.ts writes commands (owned
  by services/commands.ts)" and the same for `firewall_changes`.
- The retention test in `admin.test.ts`, the audit sweep and `server-roles` pass.

---

## D71. Retention sweeps move to the tables' owners, starting with sessions and step-up tokens (2026-11-09)

**What the code did:** `runRetention` in `services/maintenance.ts` deleted old rows from 14 tables other modules own, each with its own
`DELETE TOP` (D66 found them). Expired sessions and step-up tokens were two of them (lines 242 and 243 before this change).

**The decision** (F21.R2; the pattern is mine, and the other twelve sweeps follow it):
- **Each owner exports a prune.** The prune holds its own statement and runs it through `inBatches`, which keeps the batching and the
  audit entry per batch. `maintenance.ts` decides when to prune and with which cut-off; the owner decides how its own rows are removed.
  Here: `pruneExpiredSessions` in `auth/sessions.ts` and `pruneExpiredStepUpTokens` in `auth/stepup.ts`.
- **Input check:** a cut-off is refused unless it is a real time that has already passed (`checkRetentionCutoff`, shared). A mistaken
  call can never remove what is still live.
- **Safe to repeat:** a prune only removes rows older than its cut-off, so running it again removes nothing more. A batch that removes
  nothing writes no audit entry.
- **Behaviour unchanged:** the same statements, cut-offs, batches and audit entries.
- **Import cycle:** the auth modules import the batching helper from `maintenance.ts`, which imports their prunes back. Each uses the
  other only when called, never while loading. `server-roles.test.ts` starts the real built server and passes.
- Two entries come off the debt list, which leaves 113. Twelve of those are the remaining sweeps.
- **The audit sweep learns what `inBatches` does.** `audit-sweep.test.ts` accepted the old sweeps only because `runRetention`, around
  them, called `audit(`. A prune calls no `audit(` of its own: it passes `{ table, cutoff }` to `inBatches`, which writes a
  `retention.batch` row for every batch that removed anything. The full suite at 826989f failed on exactly the two prunes. The sweep now
  counts a change as audited when it runs through `inBatches` with that argument, on the statement's line or the two after. Without the
  argument the batches are not logged, and the change still fails. A test holds the rule both ways, so the next twelve sweeps need no
  exception each.

**Proven by:**
- `auth-retention.test.ts`, a new file, run for each table:
  - only what expired before the cut-off goes, audited as one batch, and a repeat removes nothing and logs nothing;
  - a cut-off in the future, an invalid date, a string, a number, `null` and `undefined` are refused with nothing removed.
- The existing retention, account and sign-in tests pass, with `server-roles`: 62 of 62.

**Red checks:**
- Without the cut-off check, the two refusal tests fail.
- Without the sweep's new rule, the audit sweep names `auth/sessions.ts` and `auth/stepup.ts` as unaudited deletes.
- With the old sweeps back in `maintenance.ts`, `table-ownership.test.ts` fails with "services/maintenance.ts writes sessions (owned by
  auth/sessions.ts)" and the same for `step_up_tokens`.

---

## D70. sign_ins and user_devices: each auth module stops writing the other's table (2026-11-09)

**What the code did:** the two sign-in tables are owned by two modules (D56), and each wrote the other's:
- **`sign_ins`** is owned by `auth/sessions.ts`, but `auth/devices.ts` inserted the row in `recordSignIn` (line 69 before this change).
- **`user_devices`** is owned by `auth/devices.ts`, but `endAllSessions` in `auth/sessions.ts` cleared every trusted browser of the
  account with its own `UPDATE` (line 62). That was the same statement as `forgetTrustedDevices` in the owner, with nothing kept.

**The decision** (F21.R2):
- **`sign_ins`:** the insert moves into `sessions.ts` as `addSignIn`. Before anything is written, it checks the input against the
  table's own rules:
  - the user's id;
  - an address and a network of 1 to 64 characters;
  - a device label of 1 to 120 characters;
  - the two new-or-not flags as booleans.
  Each call is one sign-in, so each records a row of its own; that is the table's purpose, not a repeat to suppress.
- **`user_devices`:** `endAllSessions` calls `forgetTrustedDevices(db, userId)`, so the owner's statement does the work. It is safe to
  repeat: a browser already forgotten stays forgotten.
- The two modules now import each other, as `alerts.ts` and `crashes.ts` already do. Each uses the other's function only when called,
  never while loading.
- Both come off the debt list, which leaves 115 entries.

**Proven by:**
- `sign-in-record.test.ts`, a new file: a sign-in is recorded and returned by its id; 13 malformed or hostile sign-ins are refused with
  nothing written.
- The existing sign-in, sign-in limit, account and settings tests pass unchanged, 60 of 60. That includes "changing the password
  forgets every other trusted browser; ending all sessions forgets them all".

**Red checks:**
- Without `addSignIn`'s check, the hostile test fails.
- With `endAllSessions` no longer forgetting, "ending all sessions forgets them all" fails.
- With the old `devices.ts`, and separately the old `sessions.ts`, `table-ownership.test.ts` names the cross write: "auth/devices.ts
  writes sign_ins" and "auth/sessions.ts writes user_devices".

---

## D69. Every write to issue_types goes through rules.ts (2026-11-09)

**What the code did:** `issue_types` is owned by `services/rules.ts` (D56). Two places wrote it, in two different ways:
- **`services/admin.ts`**, for the Admin's create and edit, took a name lock and checked the exact name before writing.
- **`rules.ts` itself**, when an Admin mapping a symptom created a new issue type, inserted it with neither and relied on the table's
  unique key.

**The decision** (F21.R2):
- **Two writers in the owner:**
  - `addIssueType`: check, lock the names, check the exact name, insert, audit `issue_type.create`, noting `from` when it came from a
    mapping.
  - `editIssueType`: check, lock the row, take the same name lock and exact-name check, update, audit `issue_type.update` with what the
    issue type was.
- **Callers:** both the Admin routes and the mapping path use them, so every new name goes through one lock. `admin.ts` keeps the
  step-up check and calls the owner.
- **Input checked first, by the table's own rules:**
  - a name of 1 to 128 characters that is not blank;
  - major or minor;
  - a description of up to 1,024 characters.
- **Safe to repeat:**
  - A repeated create is refused by name (`name_taken`) and leaves one issue type.
  - An edit with the same values writes and audits nothing.

**What changes for a person:**
- An edit that changes nothing is no longer written to the audit log.
- A mapping that creates an issue type now waits on the same name lock as the Admin's list. Its answer to a name already taken is the
  same `name_taken`.

`admin.ts` comes off the debt list for `issue_types`, which leaves 117 entries.

**Proven by:**
- `issue-types.test.ts`, a new file:
  - a created type is audited once, and the same name again is refused;
  - an edit is audited with what it was, a repeat audits nothing, and a taken name and an unknown id are refused;
  - 10 malformed or hostile issue types are refused with nothing written.
- The existing issue type, alert and rule tests pass unchanged: `sqlserver-services`, `admin`, `alerts` and `alerts-sql`, 77 of 77
  with `table-ownership`.

**Red checks:**
- Without the input check, the hostile test fails.
- Without the unchanged-edit check, the edit test fails.
- With the old `admin.ts` back, `table-ownership.test.ts` fails with "services/admin.ts writes issue_types (owned by services/rules.ts)".

---

## D68. The certificate check's write to notifications goes through notify() (2026-11-09)

**What the code did:** `notifications` is owned by `db/db.ts`, whose `notify()` every other caller already used. The one exception was
`authenticate` in `services/cabinets.ts`. When a renewed certificate was used for the first time, it retired the certificate it
replaced and, in the same batch, inserted the revocation notice itself (`IF @@ROWCOUNT > 0 INSERT INTO notifications`).

**The decision** (F21.R2):
- **The batch reports instead of writing.** It returns how many certificates it retired, and `authenticate` calls
  `notify(REVOCATION_CHANNEL, cabinetId)` when that is more than 0. This adds one round trip, only on the first use of a renewed
  certificate, never per request.
- **`notify()` checks its input before writing.** A channel is a name of 1 to 40 lower-case letters and underscores, as every channel
  in the code is. The payload must be text, and is still cut to the column.
- **Repeating is safe.** A notification is a wake-up call: every listener re-reads what changed, so one sent twice does no harm.
- `services/cabinets.ts` comes off the debt list for `notifications`, which leaves 118 entries.

**Proven by:**
- `notify.test.ts`, a new file: a notification is written with its payload cut to 450 characters, and 9 malformed or hostile channels
  and 4 non-text payloads are refused with nothing written.
- `agent-api.test.ts`, the renewal test, now also checks the notice: the first use of the new certificate sends exactly one, and a
  later use sends none.

**Red checks:**
- Without the channel check, the notify test fails.
- Without the notice in `authenticate`, the renewal test fails.
- With the old inline `INSERT` back, `table-ownership.test.ts` fails with "services/cabinets.ts writes notifications (owned by db/db.ts)".

---

## D67. Approval's write to enrollment_baselines goes through its owner (2026-11-09)

**What the code did:** `enrollment_baselines` is owned by `services/baselines.ts` (D56), which reads it and moves a capture from
waiting to drafted or failed. Approving a cabinet in `services/enrollment.ts` inserted the cabinet's baseline decision itself (line 278
before this change).

**The decision** (F21.R2): the insert moves into the owner as `recordEnrollmentDecision`, called in the approval transaction as before.
- **Input check, before anything is written:** the cabinet, the site and the deciding user are ids; the decision is inherited, attach
  or capture; only an attach names a version. These are the same rules as the table's own CHECKs.
- **A repeat is safe:** the same decision recorded again writes nothing.
- **A conflict is refused:** a different decision for a cabinet that already has one is refused, never overwritten. Approval records
  a decision once, for a new cabinet, inside its own transaction, so in service neither case arises today; the writer holds the rule
  for whoever calls it next.
- `enrollment.ts` comes off the debt list, which leaves 119 entries.

**Proven by:** `enrollment-decision.test.ts`, a new file:
- each decision is recorded as the table has it (a capture as waiting);
- the same decision again writes nothing, and a different one is refused with the first standing;
- 12 malformed or hostile decisions are refused with nothing written.

**Red checks:**
- Without the input check, the hostile test fails.
- Without the repeat handling, the repeat test fails.
- With the old `INSERT` back in `enrollment.ts`, `table-ownership.test.ts` fails with "services/enrollment.ts writes enrollment_baselines
  (owned by services/baselines.ts)".
- The enrollment and baselines tests pass unchanged.

---

## D66. The write to config_changes from the drift check goes through its owner (2026-11-09)

**What the code did:** `config_changes` is owned by `services/config-ingest.ts` (D56). After working out a cabinet's drift,
`services/baseline-drift.ts` set `violates_baseline` on the cabinet's changes of the last 30 days with its own `UPDATE` (line 69
before this change).

**The decision** (F21.R2): the statement moves into the owner as `markBaselineViolations(c, cabinetId)`, called in the same
transaction as before, so behaviour is unchanged.
- **Input check:** anything but a cabinet id is refused before the database is touched.
- **Safe to repeat:** the flag is set from the drift as it stands, so calling it again changes nothing.
- **Debt list:** `baseline-drift.ts` comes off it.
- **The reader was blind to a row limit, and the list was short by 14 (review of #224).** `test/table-writes.ts` took a write's
  table to follow its verb (or `FROM`/`INTO`) directly, so `DELETE TOP ($1) FROM t` and `UPDATE TOP ($1) t` were never seen. The
  retention sweeps in `services/maintenance.ts` write that way. The reviewer proved it with a planted `DELETE TOP ($1) FROM cabinets`
  in a file nobody listed, and the ownership test stayed green. The reader now takes an optional `TOP (…)` between the verb and the
  table, in both the literal and the run-time reader. It finds 14 more writes, all `maintenance.ts` sweeps:
  - alerts, cabinet_boots, commands and config_changes;
  - diagnoses, drive_samples and firewall_changes;
  - fleet_jobs and fleet_job_targets;
  - health_transitions, incidents and notifications;
  - sessions and step_up_tokens.

  They are listed as debt. The list holds 120 cross-module writes, not the 108 that D56 counted or the 106 this change first said.

**Proven by:**
- `table-ownership.test.ts`: the reader test now plants four writes with a row limit (a `DELETE TOP … FROM`, an `UPDATE TOP` on a
  table, an `UPDATE TOP` through an alias, and one on a table named at run time). With the old reader that test fails, and so does
  the stale-entry test, since the 14 entries would read as writes that are not there.
- `config-changes.test.ts`, a new file, since no test checked the flag before.
- A change against its baseline is marked and a matching one is not.
- A change older than 30 days and another cabinet's change are left alone.
- A repeat changes nothing, and a cleared drift clears the flag.
- 8 hostile or malformed ids are refused.

**Red checks:**
- Without the id check, the hostile test fails.
- With the old `UPDATE` back in `baseline-drift.ts`, `table-ownership.test.ts` fails with "services/baseline-drift.ts writes config_changes (owned by services/config-ingest.ts)".
- The baselines tests pass unchanged.

---

## D65. The first cross-module write paid down: every write to fleet_patterns goes through its owner (2026-11-09)

**What the code did:** `fleet_patterns` is owned by `services/fleet-patterns.ts` (D56), but `services/crash-clusters.ts` opened,
counted up and resolved its own patterns with its own SQL. The same three writes appeared twice more inside the owner, in the
minute sweep and the rising-errors pass, each with its own copy of the insert, the audit, the alarm and the notification.

**The decision** (F21.R2; the shape is mine):
- **Three writers in the owner:**
  - `openPattern`: insert, audit `fleet_pattern.open`, ring if it deserves to (D25), notify every console.
  - `countUpPattern`: counts only grow while the pattern is open, and a major reading makes it major.
  - `resolvePattern`: resolve one by id, audit, notify.
- **All three callers use them:** the sweep, the rising errors and the new-kind pass. Behaviour is unchanged. The sweep's own
  bulk resolve, which runs one statement over many patterns, stays as it is, inside the owner.
- **Input checked at the boundary**, before anything is written:
  - a key of 1 to 450 characters;
  - a title of 1 to 300;
  - major or minor;
  - counts that are whole numbers from 1;
  - real times.
- **Each write can be repeated safely.** A second open of the same key returns null and writes nothing (the unique key on open
  patterns). A second resolve does nothing and audits nothing. Counting up a resolved pattern finds none open.
- `crash-clusters.ts` comes off the debt list in `table-owners.ts`, which now holds 107 cross-module writes. The ownership test fails
  if it is listed again without a write.

**Proven by:**
- `fleet-patterns.test.ts`, "the pattern writers": 13 malformed or hostile inputs are refused with nothing written; a repeated open,
  count-up and resolve behave as above, with one audit row each. It fails without the input check, and fails without the
  duplicate-open handling.
- `table-ownership.test.ts` fails with `crash-clusters.ts` still listed ("no longer writes fleet_patterns").
- The existing fleet-pattern, crash-cluster and rising-error tests pass unchanged, 18 of 18.
- The full suite run for this change caught a race in `fleet-patterns.test.ts` itself. It swept straight after storing events, while the
  background check that storing events asks for (`checkFleetSoon`) could run at the same moment. The losing sweep counts nothing
  until the next one, so it read 50 occurrences against 51. The race is on main too; in service the next minute's sweep counts the
  difference. Every sweep in that test now waits for the background check first (`fleetCheckSettled`), as one already did.

---

## D64. A network diagnosis settles its baseline alert before it says it is done (2026-11-09)

**What the code did:** `run` in `server/src/diagnose/network.ts` (lines 182 to 183) wrote the diagnosis as done, then raised or closed the
cabinet's network-baseline alert in a second statement. Anyone who saw the diagnosis done in between, the console or a batch, saw
the alert it was about to close still open. The review of #219 found it as a failure under load in `network-troubleshooting.test.ts`
("Uptown Exam 1: the baseline alert closed"), which passed 10 of 10 alone.

**The decision:** settle the alert first, then write the diagnosis as done. Nothing else changes. If settling the alert fails, the
diagnosis is marked failed, as it already was, since the error handler overwrote "done" with "failed".

**Proven by:** a new test in `network-troubleshooting.test.ts`. A second connection holds the cabinet's open baseline alert until
the diagnosis says done, for at most 7 s. The test fails if the diagnosis was done while the alert was held. With the old order it fails
(2 of 2 runs); with the new order it passes (3 of 3), and the alert is closed when the diagnosis finishes.

---

## D63. The readings search reads each answer's names, not its stored JSON (2026-11-09)

**What the code did:** a fleet search by name (`searchReadings` in `server/src/services/readings.ts`) took the newest stored answer
of each cabinet and opened its JSON (`OPENJSON`) to compare every name in it. At 10,000 cabinets, a software search took a median
of 9,256 ms with 81 programs a cabinet (measured below). Real software lists are longer, so it ran past the pools' 10 s statement
limit and near the console's 15 s search limit.

**The decision** (F21.R4; the approach is mine):
- **The searchable names are stored beside the answer**, in a new `commands.search_text` column (migration 0032). They are written in
  the same statement as the result (`storeResult`), in lower case, one value per line. The fields are exactly those the search
  compares, defined once in `server/src/services/reading-search-text.ts`. A test holds that list equal to the readings searched by
  name.
- **The search reads that text**, with a binary `CHARINDEX`, and opens the JSON only for the matches it shows. Each cabinet's newest
  answer is chosen from the index alone.
- **An answer stored before this has no text** and is read from its JSON as before, so nothing is lost while the fleet re-reads.
  Retention clears the text with the result.
- **Case:** both sides are lower-cased by the server's JavaScript, so a match no longer depends on SQL Server's `LOWER` for
  non-ASCII text.

**Measured** (`server/test/readings-search-at-scale.bench.ts`, by hand; 4 cores, 15 GB, SQL Server 2022 in Docker; 10,000
active cabinets, two software lists each of 81 programs, 100 of them match; 5 runs after one warm-up): without the text (as before)
median 9,256 ms (best 8,440, worst 9,602); with it, median 943 ms (best 832, worst 1,128).

**Tried first, and dropped** (each measured on the same data):
- **Choosing the newest answer by the index alone:** 8,896 ms, no gain on its own.
- **A text check of the stored JSON before opening it:** 13,583 ms; 20,938 ms with the column's own collation. A case-insensitive
  search of 70 MB of text costs more than it saves.

**Alternatives:** a table of one row per name, which is a second table to keep in step for no measured gain over a column. A full-text
index, which needs the full-text feature (not in every SQL Server Express install) and matches words, not parts of names.

**Proven by:** `readings.test.ts`:
- An answer stored through `storeResult` carries its names, and a reading the search does not cover by name keeps none.
- `%`, `_`, `[` and `'` are plain text, and non-ASCII matches without case.
- A text that disagrees with its JSON is what the search follows, which shows the text is read. With the old condition, that test
  fails. Without the write in `storeResult`, it fails too.
- `admin.test.ts`: retention clears the text; without that, it fails.

---

## D62. The line a client's own database would follow, written down and tested (2026-11-09)

**What the code did:** every table is in one database, with nothing saying which data belongs to a client and which to the platform.
Moving one client's data to its own database (F21.R5) would have started with working that out, table by table, under pressure.

**The decision** (F21.R5; the placement is mine, from the schema's own foreign keys):
- **Three placements**, in `server/src/db/client-data.ts`:
  - **platform**: one database for the whole platform;
  - **directory**: `clients`, `sites` and `cabinets`, held by the platform database for routing and copied into each client database
    for that client's rows, so its foreign keys still hold;
  - **client**: what a client's cabinets produce.
- **Kept with the platform although they name a cabinet:**
  - **Certificates, enrollment requests and site tokens.** A cabinet is resolved to its client through them before anything else is
    known.
  - **Security alerts.** They are about people and sign-ins as much as cabinets.
  - **Fleet jobs, rollouts and fleet patterns.** They span clients; only their per-cabinet rows go with a client.
- **Settings and baselines stay with the platform at every scope.** A cabinet's value is resolved from the fleet's, its client's, its
  site's and its own in one read (D38). Splitting the rows by scope would turn that one read into reads from two databases.
- **The 11 foreign keys from a client table to a platform table are listed** (`CROSS_REFERENCES`). In a split each becomes a reference
  the code checks on write, because SQL Server cannot enforce a foreign key across databases.

**Not built here:** the connection resolved per client (the second half of F21.R5), migrations per client database, and fleet views
that read each client database in turn. Whether and when a client moves is the owner's decision (open decisions, "Per-client
databases").

**Alternatives:** a `client_id` on every table and row-level security in one database. That isolates reads but not storage, size or
backups, and changes every query. Who may see which client is a separate question, already decided as one organization
(spec 18 §2, decision 5). Separate databases per module rather than per client: that is F21.R2's direction, and does not help a client that needs
its data apart.

**Proven by:** `client-data.test.ts`. It reads the foreign keys and columns of a freshly migrated database, as its owner, and fails on
each rule. Red checks: with `events` placed with the platform, two tests fail (the platform would depend on `alerts`). With
`commands -> users` taken off the list, they fail with "unlisted cross reference: commands -> users".

---

## D61. The kinds of blue screen are read through their alerts, not from every event (2026-11-09)

**What the code did:** the console's list of blue-screen kinds and each kind's report (`crashesIn` in
`server/src/services/crash-signatures.ts`) loaded every active cabinet of the scope with its names, then scanned every event in the
window for those cabinets, filtering each one's JSON source for BugCheck 1001. The cost grew with the fleet and its event volume,
not with the number of crashes.

**The decision** (F21.R4; the approach is mine):
- **Read the events the blue-screen alerts hold.** The alerts are found by issue type (`alerts_issue_recent`) and their events
  through the filtered `events_alert` index, as the hourly new-kind pass already does (`crash-clusters.ts`). Both BugCheck sources
  map to the blue-screen issue in the built-in rules, and the engine links every event to the alert it raised or folded into.
- **Two statements, not one.** The cabinets' names are read second, for the crashed cabinets only. A filter on the JSON source in the
  first statement made SQL Server scan every event (1,849 ms against 4 ms without it, measured below), and a filter on
  `cabinets.status` made it start from every active cabinet (189 ms against 3 ms). So the source and event ID are read in the
  select list and checked in code, over the alerts' rows only.
- **The report's comparison group** (the active cabinets of the same kind, real or demo) is fetched on its own, only when a report
  is asked for.

**What changes for a person:** a blue screen that an approved rule hides, or files under another issue, is no longer on the list,
since no blue-screen alert holds it. Every alert view and the hourly new-kind pass (D52) already work this way. Nothing else changes.

**Measured** (`server/test/crash-kinds-at-scale.bench.ts`, by hand; 4 cores, 15 GB, SQL Server 2022 in Docker; 10,000 active
cabinets, 300,050 events, 50 blue screens, 5 runs after one warm-up): the old query median 3,861 ms (best 3,534, worst 4,102); the
whole list now median 11 ms (best 10, worst 12). Recorded in `performance.md`.

**Alternatives:** an aggregate table of crashes per cabinet and signature, kept by the ingest. Not needed at these numbers, and a new
write with its own rollback; the alerts already are the aggregate. A computed, indexed column for the event source: a schema change
to the largest table for a query that no longer needs it.

**Proven by:** `crash-signatures.test.ts`, "the list reads what the alerts engine filed as a blue screen". It fails with the old
query (an unfiled entry is listed) and without the check in code (an entry from another source held by the alert is counted).

---

## D60. The cabinets' ingest and the console run apart when asked to (2026-11-09)

**What the code did** (F21.R3, "the agent-facing ingest can be deployed separately from the console API: separate port and process,
same codebase, no shared in-process state"): `main.ts` always started the agent API and, in the same process, the console and the
background jobs. With `AGENT_API_WORKERS` above 1 the agent API ran in forked workers, but the primary still ran both of the others.
Restarting the console meant restarting the process that also answered every cabinet.

**What was already true:** the separate port and the "no shared in-process state". The agent API and the console have their own
listeners. Everything that crosses between them goes through the database:
- commands and results, woken by the notifications table;
- alerts;
- the fleet checks;
- contact, which the jobs read back from the database.

The jobs take leases (F21.R1). Each process flushes its own rule-hit counts. So the only missing piece was a way to start a process
with less than everything.

**The decision** (mine, within the brief):
- **`SERVER_ROLES`**, a comma-separated list of `agent`, `console` and `jobs`. Unset means all three, so every existing deployment is
  unchanged.
- **`processPlan` decides what a process runs.** It is a pure function of the roles, the worker count and whether the process is the
  primary. `main.ts` opens only the pools, listeners and jobs that plan names. Workers serve agents only, and only a process with the
  `agent` role forks them.
- **A primary that only forks serves nothing, so it opens nothing.** With `SERVER_ROLES=agent` and `AGENT_API_WORKERS` above 1 the
  primary has no pool, no notification feed and no operations counters; it forks the workers and replaces any that stop. Each worker
  reports its own counters, as before. (Found in review of #218: the primary handed a null pool to the feed and died before forking.)
  The alternative, a pool of its own, would keep a connection and a poll open for a process that reads nothing.
- **Refuse what cannot work, at start.** An empty or unknown role stops the server. So does `console` named without the console's
  settings, which would otherwise start a process that serves nothing and says nothing.
- **Rejected:** a separate entry point per part (two builds to keep in step, and the brief asks for one codebase); splitting the
  repository (nothing is extracted before F21.R1 and F21.R2, per the brief's ordering rule).

**How it was proven.** `server-roles.test.ts` starts the real built server twice against one test database: `SERVER_ROLES=agent`, and
`SERVER_ROLES=console,jobs`.
- It stops the console process: the console port closes, and the agent port keeps accepting.
- It starts the console again, then stops the ingest: the agent port closes, and the console keeps answering.
- It starts the ingest again.
- It starts `SERVER_ROLES=agent` with `AGENT_API_WORKERS=2`: the workers listen, the primary is still running 3 s later, and the port
  closes when it is stopped. Without the fix, this fails with the review's `TypeError`.

Plus the role parsing with hostile values, the plan for every combination, and the start-up refusals.

The red check: with the plan ignoring the roles, the plan test and the two-process test fail. The second process takes ports and work
that belong to the first.

---

## D59. A read-only acceptance check on the cabinet itself (2026-11-09)

**What the code did:** a freshly installed agent was checked from the console only ("Test <cabinet>": read-only operations through the
platform). That proves the agent answers. It cannot show whether the install itself is sound: which accounts the services run as,
whether a non-administrator can change the programs or the data folder, whether the cabinet reaches the server at all. Those were
checked by hand during the real-machine tests.

**The decision** (the owner asked for a test ready to run when the agent is on a machine; the shape is mine):
- **`agent/install/Test-CabinetAgent.ps1`**, shipped in the package and left by the installer beside the uninstaller in
  `C:\Program Files\Mashura`, so it is on every cabinet and runs from the remote management tool as SYSTEM.
- **What it checks** is the install's own security promises, read back: the two services and their accounts, the network service
  outside the Administrators group, signatures, folder owners and who can write, the configuration and CA, the path to the server,
  and a recent log.
- **Read only.** It changes nothing, writes only its results file, never opens a token, a key or the certificate store, and prints
  only the server address from the configuration.
- **Held to that by an allowlist, not a list of forbidden commands.** A test in `installer-scripts.test.ts` removes the comments, the
  help block and every string's contents from the script. It then requires each word left to be on a reviewed vocabulary: keywords,
  its own functions and parameters, and the read-only cmdlets, .NET types, methods and properties it calls. Any new word fails,
  whatever it does. The forms that could run text are held to their one reading use:
  - the call operator only as `& $Body`;
  - `.Invoke` only as `.Invoke('Members')`;
  - `InvokeMember` only as `'GetProperty'`;
  - nothing dot-sourced.

  Its writes are held to their single use: `New-Item` for its results folder, `WriteAllText` to its results file. The test also holds
  the script to ASCII (Windows PowerShell 5.1 reads a BOM-less script as ANSI).
- **The review of #217** showed the first version of that test was a list of forbidden verbs, which stayed green for a download, a
  registry delete, a service disabled through a script block built from Base64, .NET file writes, `icacls` and more. Those thirteen
  forms are now probes the test must catch.
- **The program folder is checked item by item,** owner and who can write, as the installer checks it. A loosened permission on one
  program inside a sound folder is caught; the first version read only the folder's own permissions.
- **Exit 0 or 1,** with a JSON results file, so the remote management tool and support read the same thing.
- **The uninstaller removes it**, and with `-RemoveData` its results.
- **Rejected:** a new agent operation that reports the same facts (an agent change, which cannot be built here, and a new write path
  to the server for what a local read-only script answers); a check of every catalog read on the cabinet itself (that is the
  console's "Test <cabinet>", through the real path).

**What is not proven here.** The script is Windows PowerShell and this environment has no Windows. The parse test runs where
PowerShell 7 is installed, and is skipped here. Its first run on a real cabinet is its proof.

The red checks:
- the review's three lines (a download, a registry delete, a script block from Base64) added to the script fail the read-only test;
- dropping the script from the package fails the same test;
- a non-ASCII character fails the ASCII test.

The per-item walk is PowerShell and runs only on Windows, so it has no test here; its first run on a cabinet is its proof.

## D58. The cabinet at a glance, and a denser console (2026-11-09)

**What the code did:** the cabinet Overview had a summary (contact, agent version, uptime, alerts) and a Details list. The machine's
memory, storage, processor and Windows were on separate tabs (Windows information, Services and processes), each read on demand. A
person had to open two tabs, and ask the cabinet twice, to see how much memory and disk it had left.

**The decision** (the owner asked for every user to see a cabinet's memory, storage and other useful facts, in a compact, professional
layout; the shape is mine):
- **One System panel at the top of the Overview, for every role.** It shows Windows, the processor, memory, the machine and each
  drive.
- **Read from what is already stored.** It uses the latest stored answer of `system.hardware`, `system.info` and
  `system.performance`, and the latest heartbeat load sample (`GET /api/cabinets/:id/summary`). Opening a cabinet asks it nothing,
  and an offline cabinet still shows its last known figures.
  - Every figure carries how long ago it was read.
  - A part never read says so.
  - A malformed stored answer is dropped field by field, never shown as a wrong figure.
  - "Read now" runs the two reads again, as the existing tabs do.
- **Meters with a number beside them.** The meter colours are status colours (amber at 85% used, red at 95%, 92% for a drive) and
  always sit next to the figure, so colour is never the only signal.
- **Denser everywhere, from the tokens.** Table cells, panel padding, the key-value grid and page margins are tightened in the
  design tokens (`--cell-y`, `--cell-x`, `--panel-pad`), so every page gets more on screen without a page-by-page change. The type
  scale and control heights are unchanged, so nothing gets harder to read or to hit.
- **Fixtures come from the contract.** The tests start from the contract's example answers, and check every stored answer against
  the operation's output contract before storing it. The first version read Secure Boot as a boolean. The contract stores `"on"`,
  `"off"` or `"unsupported"`, so the tile said "unknown" on every cabinet. Its fixtures used `true`, a value the agent cannot send,
  so the tests passed (review of #215). The panel now reads the three states, words "unsupported" as "not supported" as the
  Windows tab does, and treats any other value as unknown.
- **Rejected:** a new periodic read for these figures. The stored reads and the heartbeat already carry them. A new stream would need
  its own line in the capacity budget, and the brief allows none without one.

The red checks:
- taking the oldest stored answer instead of the newest fails the first server test;
- accepting volumes without a drive and real sizes fails the malformed-answer test.

The browser test checks the panel's text, drive rows and meters for a Tier 1 user.
## D57. A site installer as a script a remote management tool runs as SYSTEM (2026-11-09)

**What the code did** (F6, "a site set up end to end in one sitting"): the installer for a site was a `.cmd` launcher
(`installer-launcher.ts`) a person runs on each cabinet. It needs the agent package downloaded beside it, an elevation prompt, and a
folder in the person's profile. The fleet is managed with a remote management tool that runs PowerShell scripts as SYSTEM (the owner's,
2026-11-09), so installing a site meant visiting every cabinet.

**The decision** (the owner asked for the fewest steps to get the agent on the fleet; the shape is mine):
- **One script per site installer**, made on Admin → Setup with the same limits and the same authenticator confirmation. The format is
  part of what the code confirms, so a code confirmed for a launcher cannot make a script. A script is made only for a site installer:
  a one-cabinet token in a script meant for many cabinets would be used once and then fail everywhere else.
- **The script downloads the package itself**, from the console over HTTPS (`GET /api/install/package`), with the site installer's
  token in the `Authorization` header.
  - Why the console address: it carries the certificate Windows already trusts. The agent API's certificate is issued by the platform's
    own CA, which Windows PowerShell 5.1 cannot be told to trust for one request without weakening TLS for the whole process.
  - What the server checks: the token must still be able to enroll a cabinet. A one-cabinet token is refused. A download is never
    counted as a use, so a failed install followed by a retry costs nothing. Each download is audited (`install.package`).
- **Integrity does not rest on the transport.** The script refuses any package whose SHA-256 is not the one built into it, then unpacks
  it in a new folder only SYSTEM and Administrators can change, and runs the same installer as the launcher, which checks the programs'
  signatures before it creates a service.
- **Built for a tool, not a person:** no parameters, no questions, plain output. It exits with 0 when installed or already installed
  (so a re-run is harmless), and with 1 when not, with the reason and the next step on the last two lines.
- **Rejected:**
  - pushing the package file with the tool and pointing the script at it (one more manual step for every agent release);
  - a download from the agent API (the TLS trust above);
  - a token in the URL (it would land in proxy and server logs).

**What is not proven here.** The script is Windows PowerShell and this environment has no Windows. What the tests prove:
- the script is made from checked values only;
- it pins the right SHA-256 and the console address;
- it keeps the token out of the URL;
- the download route serves only to a usable site token and never counts a use.

Running the script on a real cabinet is the first item of the on-machine test, with the agent build.

The red checks:
- accepting a one-cabinet token fails the refusal test;
- counting the download as a use fails the download test;
- making a script without a site fails the first test.

## D56. Each table has one owner, written down; today's cross-module writes are listed debt that can only shrink (2026-11-08)

**What the code did** (F21.R2, "a module owns its tables and nothing else writes them"): nothing said which module owns a table, and
nothing stopped any file from writing any table. Read from the source (the new `test/table-writes.ts`), the migrations create 62
tables:
- 34 are written from more than one file, 108 cross-module writes in all;
- `alerts` is written from 17 files, `cabinets` from 14, `clients` and `sites` from 12 each, `settings` from 10;
- the three audit tables are written only through the `audit_append` procedures.

Sixteen of those writes name their table at run time, in five files. Four settings services update `clients`, `sites` or `cabinets`
through a per-level lookup (`approved-apps.ts`, `device-settings.ts`, `filefacts-allowlist.ts`, `watched-services.ts`), and the demo's
seeding and clearing helpers insert and delete by table name (`demo/demo.ts`).

**The decision** (mine, within the brief):
- **Write the ownership down and enforce it as a ratchet, rather than move 108 writes in one change.** `src/db/table-owners.ts` names
  one owner per table and lists every other writer today under `also`. `table-ownership.test.ts` fails on:
  - a write by a file not listed: a new cross-module write;
  - a listed writer that no longer writes: the debt was paid, so the entry must come off;
  - a table without an owner;
  - a write whose table is named at run time, in a file that does not declare the tables it can write (`RUNTIME_TABLE_WRITES`).

  So the boundary holds from now on, and the debt is visible and can only go down. Moving the writes one table at a time behind their
  owners is later work, each a PR of its own.
- **The owner** is the module named for the table where there is one (`alerts.ts` for alerts, `cabinets.ts` for cabinets, `admin.ts`
  for clients and sites, `settings.ts` for settings, `users.ts`, `commands.ts`, `events.ts`, `auth/sessions.ts`), otherwise the main
  writer.
- **The demo simulator** seeds its own demo rows across the schema. It is listed like any other writer rather than exempted, so its
  reach stays visible.
- **How it reads:** statement text (INSERT INTO, UPDATE, DELETE, MERGE), against the tables the migrations create, with an UPDATE or
  DELETE through an alias followed to its table. A statement whose table is interpolated at run time is found too. The reader cannot
  tell which table such a statement writes, so its file declares the tables in `RUNTIME_TABLE_WRITES`. Those count as writes like any
  other, and a declaration whose file no longer has such a statement must come off. The reader is a test helper, never run at run
  time. It errs towards counting: a statement inside a string or comment counts. Run-time writes are matched on upper-case keywords
  only, as this codebase writes SQL, so prose such as "Update KB…" is not taken for a statement.
- **The review of #213** found that the first version saw only literal table names. Five files writing through a run-time name passed
  unseen, and a write to `alerts` through a variable left every test green. This entry first said no file wrote a table that way,
  which was wrong.
- **Rejected:**
  - moving every write now (a change across dozens of files with no behaviour to show for it, too large to review);
  - a lint rule (no linter in the repository, and the rule CLAUDE.md sets against new dependencies).

The red checks:
- an added "UPDATE alerts" in `job-lease.ts` fails the unlisted-write test;
- the same write through a variable (the review's case) fails the run-time test;
- a declared run-time write missing from `also` fails the unlisted-write test;
- a file with a run-time write left undeclared fails the run-time and shrink tests;
- a stale `also` entry fails the shrink test;
- a table removed from the map fails the owner test;
- the reader's own test covers alias forms and reads that do not write.

Boundary input validation and idempotent writers (the rest of F21.R2) are not part of this change.

## D55. Which Windows the fleet runs, from what it already reports; what F20 leaves open (2026-11-08)

**What the code did** (F20): the brief's F20 "today" lists four gaps. Three are already closed in the code, so this entry records them,
naming the file and line, rather than building them again:
- **Release uploads isolated per attempt:** each upload streams to its own file, `uploadTempName(version, architecture, randomUUID())`
  opened with `wx` (`server/src/services/releases.ts:169`, `:231`, `:242`). Tested in `integrity-release-upload.test.ts`, "streams to a
  temporary file of its own, named for that upload".
- **Bounded, paginated list paths:** site and cabinet detail page their cabinets with `pageWindow`, `OFFSET … FETCH`, and `hasMore`
  (`server/src/services/fleet.ts:138` and `:167`).
- **A bounded fleet-wide read search:** two searches at once and four waiting, then 429; a match cap; a time limit
  (`server/src/services/readings.ts:146`, `SEARCH_CONCURRENCY`, `SEARCH_QUEUE`, `MAX_MATCHES`, `limitMs`).

What was missing is the distribution report: which Windows the fleet runs.

**The decision** (mine, within the brief):
- **Built from what cabinets already report.** The edition and build come from each cabinet's latest `system.info` answer (`osVersion`,
  `osBuild`), and the architecture from the one recorded at approval. Grouped by edition, build family (before the first dot) and
  architecture, with the lowest and highest full build in each family. The revision is compared as a number, because 19044.999 is older
  than 19044.5011. At most 200 groups. Demo cabinets are left out.
- **Honest about what it does not know.** Cabinets never read are counted apart. The update source is not read by any operation, so
  the report says so rather than guessing.
- **Cost.** One grouped statement over the latest answer per cabinet, through the existing `commands_result_by_operation` index. No new
  table or stream.
- **Left open, and why:**
  - **The update source** needs an agent operation (the agent cannot be built here: NU3018 behind the HTTPS-only proxy).
  - **The real-cabinet smoke test per build family** needs real cabinets of each family.

  Both stay open in the tracker.

The red checks:
- counting every answer instead of the newest fails the first test;
- comparing revisions as text fails it;
- letting demo cabinets in fails it;
- hiding the panel fails the browser test.

## D54. A change that leaves a cabinet unlike all its peers is an alert, where no baseline declares the setting (2026-11-08)

**What the code did** (F17, "mine new cabinet-level differences as they appear"): drift (`baseline-drift.ts`) needs a baseline to say
what a setting should be, and the Differences view counts drift across the fleet. A setting no baseline declares was recorded as a
change (`config_changes`) and nothing else: a cabinet that changed so that it no longer matched every other cabinet at its site was
visible only to someone comparing two cabinets by hand.

**The decision** (mine, the recommended choice):
- **The peers are the expectation.** The other active cabinets of the same role at the same site: the narrowest group that should be
  set up alike, and the one a person would compare with. Not the client or the fleet, where sites legitimately differ.
- **Only where the peers agree, all of them, and at least two report it.** Unanimous peers are a clear signal and simple to explain;
  a majority rule needs a threshold to defend, and one peer is a comparison of two, not a group. Peers that disagree among themselves
  give nothing to stand out from.
- **As it appears.** Only items this cabinet changed in the last 30 days are compared, checked when an upload changed something. A
  cabinet that always differed is not raised the day this ships; one that just changed is. The limit: a cabinet left behind when its
  peers all change (it did not change, they did) is not raised by this. The peers' own changes are checked against it instead, so the
  ones that changed alone are caught.
- **What is never compared.** The fields a baseline capture already leaves out because they differ from cabinet to cabinet
  (`CAPTURE_SKIP`, `PER_CABINET`, now exported from `baselines.ts`), the devices category, and an item a baseline in force declares,
  which is drift's job. One rule set, so a baseline captured later never disagrees with this about what is per-cabinet.
- **One minor alert per cabinet** (issue type 129 `peer_difference`, migration 0031), the first difference in its title and a count of
  the rest; it says "may be deliberate" and suggests capturing a baseline. Closed automatically, audited, once nothing differs or a
  baseline declares the setting. Peers with it open are re-checked when this cabinet changes.
- **Cost.** One check per upload that changed something: the cabinet's and at most 50 peers' current configuration, for the categories
  it changed in the last 30 days. Uploads are on change only, so this follows the rate of change, not the fleet. No table, no stream.
- **Rejected:** a nightly fleet-wide scan (every cabinet's configuration against every peer group every night, mostly finding nothing
  new); a list page only (nobody is told); comparing with the client's or the fleet's cabinets (sites differ on purpose).

The red checks, each guard taken out in turn:
- not checking after an upload fails the first two tests;
- comparing the per-cabinet fields fails the second (a stopped service raised);
- not requiring the peers to agree fails the second (raised at a site whose peers disagree);
- one peer enough fails the second;
- comparing a declared item fails the third.

## D53. The site-baseline offer, and what "healthy" means where no baseline applies (2026-11-08)

**What the code did** (F17, "offer capture this cabinet's configuration as the site baseline where a cabinet is healthy and the site has
none"): the capture exists (`captureDraft`, the Baseline page's "Capture a baseline from this cabinet" form, Tier 2), but nothing offered
it. A cabinet with no baseline is never judged healthy at all: `judge` (`cabinet-health.ts`) returns "unknown" with `no_baseline`, so
"healthy" had no meaning in exactly the case the offer is for. This is the decision the tracker said was needed.

**The decision** (mine, the recommended choice, as the owner asked):
- **Healthy, where no baseline applies, is the health judgement with the configuration part counted as met.** In contact within the
  health settings' offline limit, its configuration reported, no required item drifting from a baseline that does apply (a client's, a
  model's), and no major alert open (offline and site outage aside). These are the checks `judge` already makes; the only change is that
  "no baseline" does not stop the judgement. Where a baseline applies, it is the same as the judgement itself, so there is one meaning.
- **Rejected:** "no alerts open at all" (a minor alert is not a reason to doubt a configuration, and the health judgement does not count
  it either); "healthy for a stretch of time" (a new rule with a new threshold to defend, and the capture is reviewed by a person and
  approved by an Admin before it judges anything, which is the real check); "never offer without a baseline" (that is the case the brief
  names).
- **The site has none** means no site baseline approved, pending or in draft: an offer while one is being drafted would make a second.
  A client or model baseline does not count; the brief asks for the site's.
- **The categories it captures, reported.** Accepting captures the capture form's six defaults (network, services, firewall, time,
  drivers, hosts), the settings a site's cabinets share; the offer waits for exactly those six. (As first built it waited for all ten a
  site baseline can hold while capturing the six: the review of #207 caught the mismatch. Waiting for four it does not capture only
  delayed the offer. The server now names the six once, `OFFER_CATEGORIES`, returns them with the offer, and the console captures
  what it returns, so the two cannot drift apart. A test checks the draft holds those six, no more and no less.) Updates,
  applications, scheduled tasks and the hardware differ from cabinet to cabinet and stay a hand capture.
- **Accepting is the existing capture**, for the site, with the capture form's six default categories: a draft, reviewed, and approved by
  an Admin with step-up. No new write, permission or route; the offer is a field on `/condition`, computed on the server, and the
  console shows the button to Tier 2 and above (the route enforces Tier 2).
- **Why not offered** is returned, one sentence per unmet condition, so a person who expects the offer can see what is missing.

The red checks:
- judging without the configuration part counted as met makes all three server tests fail (no cabinet without a baseline is healthy);
- dropping the site check makes the first fail (offered again while the site's draft exists);
- hiding the offer in the console makes the browser test fail.
## D52. A new kind of blue screen on two cabinets is its own fleet pattern (2026-11-08)

**What the code did** (F17, "cluster new crash signatures"): crash signatures (D26) group blue screens by stop code and the exception or
subtype, and the Incidents page lists the kinds with a 24-hour trend. But a blue-screen alert is one per cabinet whatever the kind
(issue type 109, folded), so the fleet pattern for blue screens (`fleet-patterns.ts`, `KEY` is `issue:<id>`) held every kind at once, and
opened only at the site threshold. A new failure that starts on a few cabinets after a driver or update read as more of the usual crashes
until someone opened the kinds list.

**The decision** (mine, within the brief):
- **A fleet pattern per new kind.** Once an hour a pass groups the crashes the platform alerted on by signature. A kind new to the fleet
  (its first crash at most 7 days old) that has reached 2 or more cabinets opens one major pattern, keyed `crash:<signature>`, while one
  of those cabinets still has a blue-screen alert open.
- **Why 2 cabinets and 7 days.** One cabinet's new crash is already its own major alert; the second cabinet is what makes it a cluster.
  Seven days matches the rising mark's week (D50). "New" looks back 90 days, as far as events are kept; crash events are kept whole.
- **Why major.** Blue screens are major alerts; a new one spreading is not less.
- **Read through the alerts.** The pass reads only BugCheck 1001 events linked to a blue-screen alert (the filtered `events_alert` index),
  never a scan of all events, so its cost follows the number of crashes, not the fleet. No new table, column or stream.
  Only the two sources the kinds list reads count (BugCheck and WER-SystemErrorReporting), so the pass and the list count the same
  crashes even if another source is ever mapped to a blue screen (review of #206; the follow-up's test goes red without the filter).
- **Its own resolution.** No alert carries a kind, so the minute sweep would resolve the pattern a minute after it opened. The sweep now
  leaves `crash:` keys to this pass, which resolves one once none of its cabinets has a blue-screen alert open. That is a second
  resolution path, the cost of not splitting blue-screen alerts by kind; splitting them would change every cabinet's crash alert and
  crash incident (D21).
- **The report.** A crash pattern's report reads its cabinets through their blue-screen alerts, so the common-factors comparison works as
  for any pattern.
- **Rejected:** a "new" mark on the kinds list only (nobody is told); a pattern per kind for every kind, new or not (the blue-screen
  pattern already covers the usual ones, and it would double them).

The red checks:
- with the sweep's `crash:` exclusion removed, the first test fails: the sweep resolves the pattern;
- with the pass never opening one, the first and third fail;
- with "new" not required, the second fails: a kind first seen 10 days ago opens one.

## D51. The trends say where they were cut (2026-11-08)

**What the code did** (F17, "keep the limit on screen"): the trends answer was cut silently:
- 100 issue types and 200 errors in `errorTrends`;
- the 40,000 busiest error groups a day in `computeTrendDay`.

A cut list read as the whole, so an error ranked 201st or dropped on a flood day was invisible without a sign that anything was missing.

**The decision** (mine, within the brief):
- **The answer carries its limits.** For each list, how many are shown and how many matched, and the days at the per-day group limit.
- **The page says so.** The Error trends view shows a note only when something was cut, with the way to narrow it: a client or a mark.
- **The limits stay.** They keep one answer and one night bounded; what changes is that they are never silent.

**Cost.** One grouped count over `error_daily` for the 30-day window, beside the reads the answer already makes.

**How it was proven.** `server/test/trend-limits.test.ts`:
- 205 different errors give 200 listed and `{ shown: 200, matched: 205, limit: 200 }`, with no day at the group limit.
- A day with 40,000 groups is named in `daysAtGroupLimit`.

The red check: with "matched" reported as the rows shown, the first test fails.

## D50. A rising unrecognised error opens a fleet pattern (2026-11-08)

**What the code did** (F17, first requirement): a new unrecognised error opens a minor alert on its cabinet as it arrives, and the nightly
trends mark each error group (log, source, event ID) new or rising. The trends page and the triage queue show the mark. But a group
that grows, at one or two sites, never alerted. Fleet patterns open only at the site threshold within hours (D22), and the rising mark was
only something a person might notice.

**The decision** (mine, within the brief):
- **A fleet pattern per rising group.** After each nightly trend run, each unrecognised group marked rising fleet-wide opens one minor
  fleet pattern, while any active cabinet still has its alert open. The title reads "Rising: Disk event 153 (System), 21 events in the last
  7 days, 1 the 7 before".
- **Why a fleet pattern, not per-cabinet alerts.** The cabinet alerts already exist; what was missing is the fleet seeing the growth. A
  fleet pattern is that alert, with its report, its list and its notification, and it is the one place the console already shows a
  problem across cabinets.
- **The alerts' own signature as its key.** So the minute sweep counts it up while it spreads, and resolves it once none of its alerts is
  open, exactly as it does every pattern. No second resolution path.
- **Crash and hang groups: one pattern per program** (review of #204). An Application Error 1000 or Application Hang 1002 alert carries
  its program in its signature ("…|1000~cabinetui.exe", D29); the trends count the group without it, so keying by the group's signature
  matched no alert and opened nothing for the very case F17 names. The pattern now opens for each program whose alert is open in that
  group, keyed by that alert's signature. Rejected: one pattern for the whole group (the sweep would find no alert with that key and
  resolve it at once) and a program taken from the group's one stored sample (a group can hold more than one program). The cost: the week
  counts in the title are the group's, not the program's, and the title says "the group" so it is not read otherwise. Splitting the trends
  by program would change the trends tables and is not part of this change.
- **No duplicates.** A group already open as a pattern, rising or spread, is left alone.
- **Nothing open, nothing opened.** A group with no open alert opens nothing: there is nothing to look at.
- **Bounded.** At most 50 open in a night.
- **Minor.** Rising is a sign to look, not a failure. It rings like any minor pattern only from the alarm level (D25).

**How it was proven.** `server/test/rising-errors.test.ts`, through the real nightly run and sweep:
- A group at 1 event in the week before and 21 this week, open on one cabinet at one site, opens one minor pattern with that title and
  an audit carrying both counts. A second night does not open another.
- A steady group and a rising group with no open alert open nothing. Closing the alert lets the sweep resolve the pattern.

`fleet-patterns.test.ts` and `troubleshooting.test.ts` still pass.

The red check: without the rising step in the nightly run, both tests fail (the second depends on the first's pattern).

---

## D49. One writer per background job across instances: a lease per job (2026-11-08)

**What the code did** (F21.R1): `server/src/main.ts` runs every background job in the primary process (node:cluster workers serve
agents only), so one host never runs a job twice. Nothing stopped two instances on two hosts from both running every job: two offline
checks, two retention runs, two demo simulators answering the same commands, two resumes of the same fleet job.

**The decision** (mine, within the brief's "single-writer under a named lock or a job row"): a job row, not a held lock.
- **A lease per job.** `job_leases` (migration 0030) holds one row per job name with its holder and when the lease runs out. An instance
  runs the job only while it holds the lease and renews it every run. Each lease outlasts its interval, so the holder keeps it.
- **Takeover only after a lapse.** Another instance takes a lease only once the holder has stopped renewing and the lease has run out:
  after a crash or a shutdown, at most one lease length later.
- **One statement, two cannot win.** Taking and renewing is one `MERGE … WITH (HOLDLOCK)`, so two instances asking at the same moment
  cannot both get it.
- **A failed read is "not held".** The job is skipped that time, never run by two.
- **Why not `sp_getapplock` held for the job.** A session-owned lock needs one connection kept for the whole job, and a long job (retention,
  the chain check) would pin it. A transaction-owned lock would put the job inside one transaction. A lease row needs neither, and survives
  a dead holder by running out.
- **Covered:** the minute loop, the replacement re-apply, resuming fleet jobs at start, the daily chain check and retention, the hourly
  prune, the operations checks, the error trends and the demo simulator.
- **Not covered:** per-poll and per-request work (agents, console), which is not a background job. A fleet job's own batches already run
  under row locks once started.

**Cost.** One indexed statement per job run: about one a minute, plus one a second while demo mode is on.

**How it was proven.** `server/test/job-lease.test.ts`, on a real SQL Server:
- 25 rounds of two instances asking for one lease at the same moment: exactly one wins each time.
- The holder renews, and the other is refused while the lease runs. Once it has run out the other takes it over, and the first is then
  refused.
- A job run by two instances' loops for 10 rounds runs 10 times, always by the same instance. When that one stops it moves to the other.
- A lease that cannot be read runs nothing.

The red check: with `takeLease` granting every request, tests 1 to 3 fail. `maintenance.test.ts` and `demo.test.ts` still pass with
the guards in place.

---

## D48. Firmware that differs from its model's expectation is a named, minor alert (2026-11-08)

**What the code did** (F19.R7): the agent already reads the BIOS version and date into the `hardware` item of the `system` category,
and baselines can already be approved for a model and expect any field of any item. So a model baseline expecting `biosVersion` already
made a cabinet on other firmware drift. But drift only feeds health (and only a required item degrades it), and nothing raised an alert.
Old or silently changed firmware stayed a line in a drift list, and the brief asks for "detect, alert, hand to a human".

**The decision** (mine, within the brief):
- **Raised from the drift.** When a cabinet's drift includes the hardware item's `biosVersion` or `biosDate`, one minor alert opens:
  issue type `firmware_drift`, migration 0029. It reads "BIOS 1.12.0, expected 1.18.0; BIOS date …", and the title follows the latest
  drift.
- **Closed automatically.** When the drift clears, the alert closes through `closeAutomatically`, audited by `firmware-drift`.
- **Minor, not major.** Firmware that differs is a risk to look at, not a failure. A required item in the baseline still degrades health
  for whoever wants that.
- **Equality, not "at least".** A newer, unplanned firmware is drift too: the brief names "silently changed" beside "old", and the fix for
  an approved newer firmware is to approve it in the baseline.
- **Never flashed.** The platform never updates firmware. A vendor's signed driver package installs like any other package.

**How it was proven.** `server/test/firmware-drift.test.ts`, through the real baseline approval, ingest and drift:
- A cabinet of the model on older firmware opens one minor alert naming both values. Reporting the expected firmware closes it, audited
  by `firmware-drift`.
- A cabinet that matched and then reported a newer, unplanned firmware opens it. A cabinet of a model with no baseline opens nothing.
- The title shows "unknown" for a missing value.

`baselines.test.ts` and `audit-sweep.test.ts` still pass.

The red check: without the firmware check in the drift evaluation, tests 1 and 2 fail.

---

## D47. A close found by the cabinet's reading names the fix it verifies, with before and after (2026-11-08)

**What the code did** (F18.R1): an alert whose condition the cabinet's own reading shows gone was already closed by the platform, and the
close was audited (F4). The time zone, clock, firewall policy, service watch and network baseline checks all work this way. The
platform writes that fix those issues already return their before and after (`time.setZone`, `firewall.applyPolicy`, `service.control`,
`network.setDns`, and so on). But nothing joined the two: the audit said "closed automatically", never "closed because the zone change
person X made at 10:02 took, from Pacific to Eastern".

**The decision** (mine, within the brief):
- **Joined in the one closing path.** `closeAutomatically`, which every automatic close goes through, looks up the fix for each closed
  alert: the newest successful platform write of an operation that fixes that issue type, on that cabinet, since the alert opened.
- **What the audit records.** The entry's `verifiedFix` carries the command, operation, who, when, and before and after from the write's
  own result. `time.sync` gives the last successful syncs and `network.renewLease` the address before and after; a test reads every
  fixing operation's output schema, so one that reports no such pair cannot be added to the list.
- **No credit without a fix.** `verifiedFix` is null when nothing the platform did since the alert opened explains the close, so a
  cabinet that put itself right is never shown as fixed by someone.
- **Why since the alert opened.** A write from before the alert did not fix it; crediting it would be wrong.
- **Bounded.** At most 100 closes in one call look the fix up (one indexed read each). A fleet-wide sweep that closes more audits the
  rest without it.

**How it was proven.** `server/test/verified-fix.test.ts`, through the real time check:
- A cabinet in the wrong zone opens the alert. A `time.setZone` the platform ran, then the cabinet's next reading showing the site's
  zone, closes it. The audit names `time.setZone`, the person, and Pacific → Eastern.
- A cabinet that put itself right is closed with `verifiedFix: null`. A write from an hour before the alert opened is not credited.

`audit-sweep.test.ts` still passes.

The red check: with the lookup removed, the first test fails. The review of #201 found that `network.renewLease` reports
`addressBefore`/`addressAfter`, which the first version did not read; the third test now covers every fixing operation's output schema,
and it fails with that pair taken out.

---

## D46. A fleet job's cabinet that never took the command is "offline", not "failed" (2026-11-08)

**What the code did** (F18.R2): `fleet-jobs.ts` recorded each cabinet's final state as skipped, failed, verified, not verified or
cancelled. A cabinet out of contact for the whole job, whose command expired without being delivered, was "failed" with "did not answer
before the command expired". A cabinet that took the command and then went quiet read the same. The brief asks for per-cabinet final
states that are not uniform, offline among them. These two need different next steps:
- **Offline:** nothing was tried on it. Bring it back and run the job again for it.
- **Took the command and went quiet:** the change may have been made. Check it.

**The decision** (mine, within the brief):
- **A new final state, `offline`** (migration 0028 widens the state check). It is used when the command expired without ever being
  delivered.
- **Still `failed`** when the command was delivered and expired unanswered, with the detail "took the command but did not answer; check
  whether the change was made".
- **Counted as a problem.** The list of jobs counts offline with failed and not verified. The sync-cabinets-last rule already treats
  anything but verified or skipped as doubt, so an offline satellite still holds its sync cabinet back.
- **Shown.** The console shows "Offline: not reached".

**How it was proven.** `server/test/fleet-jobs.test.ts`:
- The existing partial-failure test now expects the never-delivered cabinet to be offline. The other cabinet is verified, the counts
  are one offline and one verified, and the list of jobs counts one problem.
- A new test: a cabinet whose command was delivered and then expired is failed, with "took the command but did not answer".

The red check: without the offline branch, the partial-failure test fails.

---

## D45. "Nothing to compare" always says why (2026-11-08)

**What the code did** (F8.R5): with no healthy mark, `/compare-healthy` returned an empty answer, and both tabs said "This cabinet has not
been seen healthy" for every cause. That one sentence covered six different situations, each with a different next step:
- not judged yet;
- no configuration reported;
- no approved baseline;
- judged and never healthy;
- healthy once with no mark kept;
- a mark whose configuration is gone.

The last one was shown as a list of "unavailable" categories under a heading that implied there was a comparison.

**The decision** (mine, within the brief): one reader, `nothingToCompare`, in `since-healthy.ts`.
- **No mark:** the reason is the health evaluation's own (F8.R1), else `no_mark`.
- **A mark kept but every one of its categories unavailable:** `versions_pruned`.
- **Something to compare:** null.

Both routes return it, and both tabs show one sentence per reason, saying what would change it. The wording is defined once, in
`ConfigParts.tsx`.

**How it was proven.** `server/test/nothing-to-compare.test.ts`, through both routes, which must agree:
- A new cabinet is `not_evaluated`. After the real evaluation of a cabinet that reported nothing, it is `no_configuration`. With
  configuration and no baseline, the real evaluation gives `no_baseline`. A judged, never-healthy cabinet is `never_healthy`. A cabinet
  healthy once with no mark is `no_mark`.
- A mark pointing at a version no longer kept is `versions_pruned`. A mark of what is in force now is comparable, so null.

The red check: with the reader always returning null, both tests fail.

---

## D44. "What changed since it was healthy" is one route, ranked by closeness to the problem (2026-11-08)

**What the code did** (F8.R4): the answer was spread over four routes and two tabs.
- `/drift` gave the drift from the baseline.
- `/config-changes` and `/config-history` gave the changes, newest first, marking those within an hour before the problem.
- `/compare-healthy` gave the comparison with the mark.
- `changesSinceHealthy` on the health view was only a count.

Nothing put the changes in the order a technician needs: the ones nearest the moment the cabinet stopped being healthy.

**The decision** (mine, within the brief):
- **One route.** `GET /api/cabinets/:id/since-healthy` returns the health, the drift, the comparison with the mark (F8.R3's lists
  included) and the configuration changes since the mark, in one read.
- **Ranked by closeness to the problem.** The order is by absolute distance in minutes from when the problem was first observed
  (`cabinet_health.degraded_since`). At an equal distance, the change before comes ahead of the one after, because a cause comes before
  its effect. While the cabinet is healthy there is no problem to measure from, so the order is newest first. Each change carries its
  signed distance.
- **Closeness, never cause.** The page says this order is about time only, as the history already does.
- **Bounded.** At most 200 changes, read from the 400 newest since the mark.
- **No route removed.** `/compare-healthy` stays for the Compare tab and anything else that reads it.

**How it was proven.** `server/test/since-healthy.test.ts`, through the real ingest and the real route:
- A degraded cabinet with changes 20 minutes before, 5 before and 5 after the problem: the answer ranks them 5 before, 5 after, 20
  before. It carries the health, the problem time, empty drift (no baseline), the comparison with all three, and where the changes start.
- A healthy cabinet lists its changes newest first with no distance. An unknown cabinet gets 404; no session gets 401.
- `rankChanges` on its own: distance first, before ahead of after on a tie, newest first without a problem.

The red check: with the order changed to newest first, tests 1 and 3 fail.

---

## D43. A service set to restart the computer is a named, minor alert (2026-11-08)

**What the code did** (F14.R3): `services.list` has always returned each service's recovery actions (`ServiceRecovery` in the agent's
contracts). The Services tab showed only the first one, as muted text ("On failure: restart"). A "reboot" in the second or later
actions was never shown at all, and nothing raised an alert. A service that keeps failing with such a setting restarts the cabinet over and
over, and each restart then looks like a crash.

**The decision** (mine, within the brief's "visible and alertable"):
- **Raised from the reading.** When a `services.list` result is stored, a "reboot" in any of the three actions opens one alert per
  cabinet: issue type `service_reboot_recovery` (migration 0027), **minor**, titled with the services, up to five and then how many more.
  The check runs in the same transaction as the stored result.
- **Minor, not major.** It is a setting that makes a failure worse, not a failure. Major alerts make the cabinet unhealthy; this should
  not.
- **The title follows the reading.** The alert fold keeps an open alert's first title, and this one lists names, so the service updates it.
- **Closed when it is gone.** The next reading with none closes the alert automatically, through `closeAutomatically`, audited as
  `alert.resolve` by `service-recovery` (F4).
- **Visible.** The Services tab shows a warning badge, "Restarts the computer if it fails", for any of the three actions.

**What it does not do yet.** The reading is on demand (the Services tab, a diagnosis). Making recovery actions part of the stored services
configuration, so a change to them is drift and is seen without anyone looking, needs the agent's config builder (F14.R1, with the
dependencies), and the agent cannot be built here.

**How it was proven.** `server/test/service-reboot-recovery.test.ts`, through issue, take and store of a real `services.list` command:
- A restart of the service itself opens nothing.
- Two services with a reboot in any position open one minor alert of the new type naming both. The same setting seen again updates that
  alert and its title.
- A reading with none closes it, audited by `service-recovery` with `automatic: true`.
- The title stops at five names.

`audit-sweep.test.ts` still passes, so the close goes through the audited path.

The red check: with the hook removed from `storeResult`, the first test fails.

---

## D42. "Changed since healthy" also lists what changed and came back (2026-11-08)

**What the code did** (F8.R3): `compareWithHealthy` in `cabinet-health.ts` skips a category whose version now equals the mark's, and
diffs the rest item by item. Both snapshots are compared item by item already. What the comparison could not see is anything that
changed and changed back: an item set A → B → A, or a whole category that returned to the marked version. It reads as "nothing differs"
though the change records hold the changes, and a change that came and went can be the very thing that made the cabinet unhealthy at the
time.

**The decision** (mine, within the brief):
- **Read both sources.** Keep the end-state comparison as it is, and also read the change records since the mark. Every item they name
  that is not in the end-state list is returned as `changedAndBack`, with the number of changes and when last.
- **No guessing for categories that cannot be compared.** A category whose old version is gone is still reported as unavailable, and its
  in-between changes are not called "back as they were".
- **Say when the list may be short.** `interimComplete` is false when the mark is older than change records are kept (the events
  retention), because older changes have been pruned.
- **On screen.** The Baseline tab's "Since last healthy" shows the list under its own heading, 50 at most with a pointer to the History
  view.

**Cost.** One grouped read of `config_changes` for one cabinet since one time (indexed by cabinet), capped at 500 rows. No new storage.

**How it was proven.** `server/test/changed-and-back.test.ts`, through the real ingest and the real route:
- A service disabled and then restored after the mark: no end-state difference, and listed once with 2 changes and the time of the last.
- Two services changed; one stayed changed and one came back: each is in its own list.
- A mark older than the 90-day default keeps says the list may be incomplete; a cabinet with no mark returns empty lists.

The red check: with the list emptied, tests 1 and 2 fail.

---

## D41. Last known healthy is the health evaluation's, everywhere (2026-11-08)

**What the code did** (F8.R1): two values had the same name.
- **The cabinet's page** (`fleet.ts:179-181`): before the oldest open alert began; with none open, now when online, else the last
  heartbeat.
- **The configuration health and its comparison** (`cabinet_health.last_healthy_at`): the last time the evaluation judged the cabinet
  healthy against its baseline.

So a cabinet with an open minor alert could read "3 hours ago" on its page and "healthy" on its health tab. A cabinet with no baseline
read "now" on its page though nothing had judged it.

**The decision** (mine; the brief asks for one definition and leaves which to me): the health evaluation's.
- It is the one "changed since healthy" compares against. A page that says "healthy 3 hours ago" while the comparison starts from a mark
  of yesterday sends a technician to the wrong window.
- It is judged against something: the approved baseline, required items, major alerts and contact.
- The page's old value counted any open alert, minor ones too, and called "online" healthy. Neither is a judgement.
- **With no time,** the page says why rather than guessing: not judged yet, no configuration reported, no approved baseline, or never seen
  healthy. That is part of F8.R5's honest empty state, here for the page.

`lastKnownHealthy()` in `cabinet-health.ts` is the one reader. The cabinet detail route returns it as `lastHealthy`, and `lastHealthyAt`
stays as its time, though nothing in the tree reads it now: the cabinet summary reads `lastHealthy`. The cabinet timeline already used `cabinet_health.last_healthy_at`.

**Cost.** One indexed read by primary key in place of the alerts aggregate the page ran before.

**How it was proven.** `server/test/last-known-healthy.test.ts`, through the cabinet and condition routes:
- Judged healthy with an open minor alert: "now" on both.
- Degraded since being healthy 5 hours ago, though online and clear: the same 5 hours on both.
- Offline for 2 hours, last healthy a day ago: a day ago, not the last heartbeat.
- With no time: not evaluated, no configuration (the real evaluation of a silent cabinet), no baseline, never healthy.

The test in `scale.test.ts` that pinned the old value ("now when online and clear, the start of the oldest open alert otherwise") is
replaced by this one, since that is the behavior F8.R1 removes.

The red check: with the page's old computation restored, both tests fail.

---

## D40. The healthy mark in use is never pruned: kept by the prune, held by the database (2026-11-08)

**What the code did** (F8.R2): `keepMark` in `server/src/services/cabinet-health.ts` prunes marks after adding one (30 days, always the
newest 10, a cap of 60). The mark `cabinet_health.last_mark_id` points at was the one just added, the newest, so it could not be pruned
in practice. But nothing stated that, nothing tested it, and nothing stopped another path (a retention job, a manual delete) from
deleting it. The brief's "a mark can be pruned while it is referenced" was a risk without a guard, not something seen happening.

**The decision** (mine, within the brief): both of the guards the brief allows.
- **The prune skips the mark in use**, whatever its age or rank, in the same statement.
- **A foreign key** from `cabinet_health.last_mark_id` to `healthy_marks.id` (migration 0026) makes the database refuse any other
  deletion of it, and any reference to a mark that does not exist. A reference already pointing at nothing is cleared first; none is
  expected. Removing a cabinet still removes both, through the existing cascades.

The config versions a mark points at were already kept (`config-ingest.ts`, any version a healthy mark points at), so a kept mark can
always be compared.

**How it was proven.** `server/test/health-mark-reference.test.ts`:
- 70 marks older than 30 days, with the cabinet pointing at the third: the prune keeps the newest 10 and that one, and removes the other
  59. With 65 recent marks and the cabinet pointing at the oldest, the cap keeps 60 plus that one.
- The database refuses to delete the mark in use and to point at a mark that does not exist; another mark deletes normally; removing the
  cabinet removes its marks and its health row.

The red checks: without the prune's exclusion, the first test fails (the database refuses the delete); without the foreign key, the second
fails.

---

## D39. Bulk import: clients and sites from a pasted list; cabinets by enrolling (2026-11-08)

**The decision** (F6.R4; mine, within the brief, as the owner asked me to take the recommended choice and record why):
- **What is imported.** Clients and sites: one line per site, naming its client. A preview says, line by line, what would be created and
  what exists already, and saves nothing. The import takes one authenticator code bound to exactly those rows.
- **What exists is used.** A client or site already there is matched the way the database's unique indexes match names (capitals do
  not make a new one) and left as it is. The same list can be imported again after new lines are added; a list with nothing new is
  refused, so a repeat does not look like work done. The same site listed twice is a mistake in the list and is refused.
- **All or nothing.** One transaction: the code, every new client and site with the same audit entry it has when created on its own
  (marked `via: import`), and one `fleet.import` entry. A list that half imports is harder to reason about than one that did not import.
- **Cabinets are not imported.** A cabinet exists once it enrols with its own key and an Admin approves it. Importing cabinet records
  would create cabinets with no identity, and importing installer tokens would be a second way to hand out enrolment secrets. A site
  installer for up to 100 cabinets (D35) and batch approval (D36) already make many cabinets one action.

**Why a pasted list and not a file upload.** The platform has no general file transfer by rule, and a list of names is text. A
spreadsheet's copy pastes as tab-separated lines, which the console reads as well as commas. The console only shapes the text into rows;
the server checks every name against the contract (no control characters, no markup, no leading or trailing spaces, 1 to 128
characters) and decides what exists.

**Limit.** 200 rows per import, so one transaction stays short (worked out: at most 400 inserts and their audit rows).

**How it was proven.** `server/test/fleet-import.test.ts`:
- A preview of four rows against one existing client and site reports one new client (named twice with different capitals) and three
  new sites, and saves nothing. The import creates exactly those, with their audit entries. The same list again is refused with
  `nothing_to_import`; extended by one line, only that line is created.
- Refused, creating nothing: Tier 2, no code, a code confirmed for one row used for two, a site listed twice, a list naming a demo
  client, and eight hostile bodies (empty, a missing site, a padded name, markup, an extra field, a control character, 129 characters,
  201 rows).
- With the database refusing the second site (a trigger the test adds), neither the client nor the first site nor their audit entries are
  kept.
`console/test/import-rows.test.ts` covers reading the list (commas, tabs, quotes, a heading, bad lines named by number), and
`server/test/console-fleet-import-e2e.test.ts` previews and imports a list in a real browser.

The red checks: without the transaction around the inserts, the third test fails; without the existing-name lookup, the first fails.

---

## D38. Where a cabinet's settings come from: read, never copied (2026-11-08)

**The decision** (F6.R5; mine, within the brief's requirement):
- **Inherit by reading.** A new cabinet inherits every setting with a parent scope because every such setting is resolved when it is read,
  cabinet → site → client (→ role or model where the setting has one) → fleet. Approval writes nothing of them onto the cabinet. This was
  already how each setting worked; R5 proves it for all of them at once and shows it.
- **One read, the enforcing resolvers.** `GET /api/cabinets/:id/setting-origins` lists, for each such setting, the level that applies,
  every level that sets it, and any level whose stored value was refused. It calls the resolver each setting is enforced with
  (`sitePolicy`, `siteTimeZone`, `syncPortsForSite`, `scannerLevels`, `watchLevels`, `appLevels`, `allowlistLevels`, `usbPolicyLevels`,
  `approvedFor`), so the console cannot name one origin while the cabinet follows another.
- **Shown where the settings are.** The Standards tab gains approved programs, file-facts paths and USB watch lines, the sync line says
  where its ports come from, and each line's window names the other levels that set it and any refused one.

**Why read and not copy.** A copy taken at approval goes stale the first time the site or client changes, and then the cabinet silently
differs from its siblings. Reading keeps one value per level and makes a change at the site reach every cabinet there.

**Why a refused level is shown.** A level whose stored list fails its own hash denies everything; it does not fall through to the level
above. Showing it as "not set" would hide why a cabinet may do nothing.

**Alternative.** Each tab reading its own setting's levels, as before. Rejected for the three settings with no line on the Standards tab,
and because a new setting would have nowhere it must be added; the schema test below now makes that a failing test.

**How it was proven.** `server/test/setting-origins.test.ts`:
- With settings at the fleet, client and site, a cabinet approved through the real route follows each from the right level, and its own
  columns stay empty.
- A cabinet's own scanner IDs win; an empty site port list still overrides the fleet's; a damaged site approved-programs list and a damaged
  client USB policy are reported as rejected.
- The read needs a session and a live cabinet: no session 401, a bad or unknown id 404, a removed cabinet 404.
- Every column on `clients` and `sites` is either a setting the read covers or on a short list of things that are not settings, so a new
  column fails the test until it is added.
`server/test/console-setting-origins-e2e.test.ts` opens the Standards tab in a real browser and checks the new lines and the refused note.

The red checks: without the route, every test in the first file fails; with a setting left out of the read, the order check fails.

---

## D37. Applying a site's standards: from its own cabinets, or copied from another site (2026-11-08)

**The decision** (F6.R3; mine, within the brief): a site's standards are applied in one action, from one of two sources.
- **"Suggested":** what the site's own cabinets report, as `siteStandards` already worked out.
- **Another site's own settings:** a site set up the way this one should be.

Each chosen part goes through the writer it has when set on its own (`writeNetworkBaseline`, `writeSiteTimeZone`, `writeSitePolicy`),
with that part's audit entry, all in one transaction. A part with nothing to apply is skipped with the reason, and nothing at all to apply
is refused. It is an Admin action with a code bound to the request, because it can set the firewall policy, which is Admin only on its
own; an Admin who does not want the firewall leaves it out of the parts.

**Why "another site" is the saved template.** The brief asks for a captured template applied rather than retyped. A site that is set up is
that template, kept current by the people who run it: there is nothing to keep in step and no second store of the same settings. A named
template detached from any site would need its own lifecycle and approval, and nothing in the brief needs that yet.

**Why one transaction.** A site half set up (its time zone but not its firewall) is worse than one not set up: it looks done. Either the
parts that can be applied are, or nothing is.

**How it was proven.** `server/test/site-standards-apply.test.ts`:
- A copy sets all three, each with its own audit entry and the summary.
- Applying the suggestions sets the time zone and firewall and skips the network, with why. Nothing to apply is refused and writes nothing.
- These are refused and write nothing: Tier 2, a code confirmed for fewer parts, a copy onto itself, an unknown site, and five hostile
  bodies.
- A copy skips what the other site does not set itself.

The red checks: with the firewall part never written, the first two tests fail; without the refusal when nothing applies, the second fails.

---

## D36. Approving a batch: one code, each cabinet on its own (2026-11-08)

**The decision** (F6.R2; mine, within the brief's requirement and D35):
- **One action.** An Admin approves up to 50 pending cabinets at one client and site, with one role and one baseline decision, confirmed
  with one authenticator code bound to the whole body: every cabinet's request id and name, the place, the role and the decision.
- **Each cabinet on its own.** Each one goes through the same `approveEnrollment` as a single approval, in its own transaction and with its
  own audit entry. One refused (another site's installer, a taken name) does not undo or stop the others; it stays pending and the answer
  gives its reason. The batch is audited once more, with what was approved and what was refused.
- **Attach once.** An `attach` decision attaches the version with the first cabinet approved, and the rest use it as the baseline in force.
- **No capture.** A capture turns one cabinet's first report into the site's draft, so it is chosen one cabinet at a time.

**Why each cabinet on its own, and not all or nothing.** A batch is for a site's worth of cabinets arriving together. One with a problem
(installed with another site's installer, a name already taken) should not hold back the rest, and should not be approved by default
either. Running each through the single approval keeps one code path for every rule a cabinet is approved under: site and role held to the
installer, the baseline check, a satellite's sync cabinet, the audit entry.

**Why one code is enough.** The code is bound to the exact list. It cannot approve a cabinet left off it, or one under another name, and a
code confirmed for one cabinet does not approve two.

**How it was proven.** `server/test/batch-approval.test.ts`:
- Three cabinets from one site installer and one from another site's are approved together: the three are issued under their chosen
  names, and the fourth is refused with `not_this_site` and stays pending. Each approval has its own audit entry, and the batch entry
  records 3 approved and the one refused.
- An attach is made once for two cabinets.
- These approve nothing: a request listed twice, two names alike, a code confirmed for one cabinet, Tier 2, a capture, an empty list, a
  bad id and a `<script>` name.

The red checks: with a refusal stopping the batch, the first test fails; without the switch from attach to inherited after the first
cabinet, the second fails.

---

## D35. One installer per site: bounded by count and days, held to its site at approval (2026-11-07)

**Owner's decision.** Asked how a site installer (one token several cabinets of one site can use) should be bounded, the owner chose the
recommendation, "Admin sets count".

**The decision.**
- **Limits.** The Admin chooses the site, optionally a role, how many cabinets (1 to 100, default 10) and how many days (1 to 30, default 7).
  The authenticator code confirms exactly those. The token stops at either limit, and `token.revoke` stops it early.
- **Counting.** Each use is counted under the token row's lock, so two cabinets at once count as two. Each is audited with the token's id
  and site.
- **Approval.** A request made with it arrives with its client, site and role filled in. It is approved only at that site, and with that
  role when one was named.
- **What stays the same.** A token with no site is still for one cabinet, once. The agent and the installer script are unchanged: the token
  they carry looks the same.

**Why this, and not the alternatives.**
- **Every cabinet still needs an approval**, so the token alone enrolls nothing. Its risk is a leaked file filling the pending queue with
  requests. The count bounds that, and a per-site count keeps each installer to the site it was made for.
- **A fixed small batch** would need several installers for a large site. **Unlimited until revoked** would let one leaked file make
  any number of requests.
- **Holding the approval to the installer's site** makes "scoped to a site" mean something: the person who made the installer confirmed
  that site with a code, and a cabinet that turns up claiming it can only be placed there or rejected.

**How it was proven.** `server/test/site-installer.test.ts`, through the real console routes and enrollment path:
- A 2-cabinet token takes two and refuses the third, and is used up at its last. Its creation and both uses are audited.
- The pending list carries the intended client, site and role.
- Approval at another site, or with another role, is refused and changes nothing. The right one passes. Without a role the approver chooses.
- A revoked, or expired, token enrolls nothing. Revoking is Admin only and happens once. A one-cabinet token is still used once.
- A code confirmed for 2 cabinets does not make one for 50. Seven hostile bodies are refused, and so are a missing site and Tier 2. The
  database refuses 500 uses, and refuses more than one use without a site.

The red checks: with the site check taken out of the approval, the second test fails; with tokens single-use again, the first fails.

---

## D34. A role baseline's required services are that role's watched services (2026-11-07)

**Owner's decision.** Asked whether a role baseline's required services should also be watched (restarted when they stop), or stay
separate from the watch list, the owner chose the recommendation: "Required = watched".

**The decision.** When a role baseline is approved, its required running services become the watch list of that role, the widest level,
below the fleet's. They are stored as `services.watched.role.<role>` in the approval's transaction and audited as `services.watched.role`.
"Required running services" means required `services` items that are present, or matched without asking for them to be stopped or
disabled. Only names the contract accepts count, at most 16. The heartbeat reads the role's list in the statement it already runs (one
more keyed `settings` lookup), and the existing rule applies: the most specific level with a list wins, and only approved services are sent.

**Where this differs from the option as worded.** The option said the watch-list setting "stays for additions and for turning one off at a
site or cabinet". Both work, but through the levels' existing rule rather than as a union: a site's own list replaces the role's. A site adds
a service with a list that includes the role's and the extra one (the console starts the list from the one it replaces), and turns one off
with a list that leaves it out. The client and site editors show each role list their cabinets fall back to, and a new list starts from them (added in review of #185: without it, a site watched only by its role read "no services are watched", and a list saved there to add one service dropped the rest). A union would have needed a way to subtract, and per cabinet a resolved baseline on every heartbeat. The rule
"the most specific level wins, null inherits, [] watches nothing" is unchanged, and the hot path keeps one statement.

**How it was proven.** `server/test/baselines.test.ts`:
- Which items count: required present or matched-running services count. Optional, stopped, disabled and absent ones do not, nor drivers,
  names the contract refuses (a semicolon, a leading space, 81 characters), or a repeat. The list is sorted and capped at 16.
- Through the real routes: approving a standalone role baseline stores `["Spooler"]` and audits it with the version. A standalone cabinet's
  watch source is the role and a satellite's is not. A site's empty list replaces it.
- The heartbeat sends nothing until the service is approved, then `["Spooler"]`. This check caught a column left out of the heartbeat's
  outer select while it was being written.

With the store step taken out of the approval, the second test fails.

---

## D33. A cabinet's role carries its expected set, as a baseline level (2026-11-07)

**Owner's decision.** Asked whether F7's role template is keyed by the three roles a cabinet already has (sync, satellite, standalone) or
is a named template an Admin creates and assigns, the owner chose the recommendation, "The three roles".

**The decision.** A baseline can apply to a `role`. Its id is the role, and nothing but the three roles is accepted (contract, and the
`baselines_role_check` constraint in migration 0024). It sits between the fleet's baseline and a model's. Admins make it, as for the fleet's
and a model's. It applies to every active cabinet of that role, and is counted when a cabinet is approved with "use the baseline in force".

**Why this, and not the alternatives.**
- **No new step at setup.** Every cabinet has a role from the moment it is approved, so its expectations follow without an assignment. A
  named template would be one more choice per cabinet or site, against F6's aim of fewer fields per cabinet.
- **Everything baselines already do comes with it:** capture from a working cabinet, two-person approval, item-by-item inheritance, drift,
  "degraded" with the item named, the fleet view and the timeline. A separate template system would have duplicated all of it.
- **Between fleet and model**, because a role says what a cabinet does and a model says what hardware it is: a model baseline (a driver
  version for that hardware) narrows a role's expectation, and a client, site or cabinet narrows both.
- **What it does not cover:** cabinets of one role that run different workloads. If that appears, a narrower client or site baseline says
  so; named templates remain the way to go further, and would need their own decision.

**How it was proven.** `server/test/baselines.test.ts`:
- Tier 2 is refused, and so are hostile role ids (an unknown role, the wrong case, empty, null, an injection string, a trailing space, 65
  characters). The database refuses an unknown role written directly.
- A role baseline applies to its role and not another; it sits after the fleet's and before a model's; a model's item replaces the
  role's.
- A cabinet missing the service its role requires is degraded, with the service named; once it runs it, the reason goes.

With the role left out of a cabinet's scopes, the second test fails. `server/test/enrollment-baseline.test.ts`: a sync role baseline is
"in force" for a sync approval (preview and approval) and refused as such for a standalone one.
## D32. What F4's audit sweep counts as a transition (2026-11-07)

**The decision.** `server/test/audit-sweep.test.ts` reads the server's source. Every statement that changes a row's `state` or `status`,
and every `DELETE`, must sit in a function that writes an audit row, or close alerts through `closeAutomatically`. Otherwise it must be
listed in the test with its reason. Four kinds are listed and not audited row by row:
- **A delivery lease** (a command's `delivered`, renewed on each re-offer). The command's issue, result and expiry are audited.
- **One step's progress inside a run** (a fleet job's target, a re-apply step, a rollout offer, a diagnosis's own state). The run's start
  and end, and every command it issues, are audited.
- **Derived or cached rows** recomputed from others (drift, daily error counts, healthy marks and configuration versions past their cap).
- **Telemetry retention** (notifications, raw samples folded into hourly rows, operations counters). The nightly run is audited as
  `retention.run` with each count, and batch retention as `retention.batch`.

**Why.** F4 asks for every automatic and destructive transition. Read literally ("every row change"), it would put one audit row on
every poll and every heartbeat. The chain is serialized through one head row (`audit_append` takes `UPDLOCK, HOLDLOCK` on it), so that
would make the audit log the platform's bottleneck. The four kinds above either are not decisions, or are already covered by an audited
row that says what happened. Everything a person relies on as an outcome is audited: an alert closed, a command expired, a job ended.

**The cost moved off the poll.** The long poll used to mark expired commands itself, with two bare `UPDATE`s. Auditing them there would
need a table variable on every poll, which the poll's own comment rules out (tempdb queued at 10,000 cabinets). The minute job now
expires all three cases (`expireCommands`) and audits each with why. The poll still never hands over an expired command, so the only
visible change is that one can read as queued or delivered for up to a minute. The poll runs two fewer statements when it has work.

**How it was proven.** The sweep test passes, and with one converted close put back to a bare `UPDATE` (`crashes.ts`) it fails, naming
that line. `closeAutomatically` is tested to write one row per alert closed, none when nothing closed, to roll back with its caller, and
to refuse to run without its `OUTPUT` clause.

---

## D31. The operator command line acts only on the named person's authenticator code (2026-11-07)

**Owner's decision.** Asked how the command line should prove who is acting (finding F3), the owner chose the recommendation, "Their
authenticator code".

**The decision.** Every `platform-admin` command that changes something needs `--as <username> --code <6 digits>`, and the code is checked
as the console checks a step-up (02-security-model.md "Control 8"): one use per 30-second step, claimed in the same `totp_last_step` the
console uses; a locked account refused; a wrong code counted toward the same lock (`recordAuthFailure`, now in
`server/src/services/auth-failures.ts`, shared by both doors). Every attempt that reaches the code check is audited as `cli.authenticate`, `via: "cli"`,
`proof: "authenticator"`; a refusal before it (no `--as`, a missing or malformed code, an unknown name, a lower role, no authenticator, a locked
account) leaves no audit row. Read-only commands are unchanged. `user add` runs without `--as` only while there is no active Admin.

**Why this, and not the alternatives.**
- **Before, a name was the whole proof.** `--as` only looked the name up (`server/src/cli.ts`, the old `userId`), so anyone with a shell on
  the server could act as any Admin, and the audit log named that Admin. The code makes the audit row true.
- **A password** would be typed into a shell history or a process list. A code is useless a step later.
- **Signed requests or a separate CLI key** would be a second credential to issue, store and revoke, for a tool used rarely.
- **Leaving it to the shell's own access control** is what F3 found wanting: the platform's accounts, roles and lock would not apply.

**What it costs.** Each change from a script needs a fresh code, so one account can make about two changes a minute (the current step and
the next). The Windows CI job has its own test accounts' authenticators (`.github/ci/ci-authenticator.mjs`, never shipped), which wait for
the next step when needed. If every Admin loses their authenticator there is no command line way back; this is open in
09-open-decisions.md, with the recommendation to keep two Admins.

**How it was proven.** `server/test/cli-authority.test.ts` runs the real command line against a test database: a right code acts and is
audited; a missing, malformed, wrong, out-of-window, reused or someone else's code acts on nothing; five wrong codes lock the account,
raise one security alert, and a right code is then refused; the first Admin needs no `--as`, the second does. With the code check taken
out, three of its six tests fail. The CI helper was run here against a test database: enroll, then two changes and a user creation in a
row, all accepted.

---

## D30. The agent will send an application crash's faulting module and exception code (2026-11-07)

**Owner's decision.** Asked whether the agent should send these for Application Error 1000 (the open question D29 left), the owner chose
the recommendation: "go with your recommended decision, and ensure that you document the reason for that choice."

**The decision.** For Application Error 1000 only, the agent sends the faulting module and the exception code as event fields, the way it
already sends Kernel-Power 41's fields (D19). Each value is bounded and checked against the event schema before it leaves the cabinet. The
server adds them to the crash's signature and title. Application Hang 1002 stays program-only, because its message holds no module or code.

**Why this, and not the alternatives.**
- **The detail decides the fix.** Today two crashes of one program share one alert whatever the cause. A crash in `ucrtbase.dll` with
  0xc0000409 (the program corrupted its own memory) and a crash in a driver's DLL with 0xc0000005 (often the driver) need different people.
  Grouping them hides the second behind the first.
- **It reuses a path that already exists and is checked.** Kernel-Power 41's fields already go through `EventDetail.Fields`, the contract
  and the server's validation. No new kind of data leaves the cabinet: the module name and the code are already in the event Windows
  wrote, only on a later line than the agent sends today.
- **It is a read, not a write.** It changes what the agent reports, not what it does to the cabinet. It is still an agent release, so it
  waits for the signed release channel (F1) like every other agent change.
- **Rejected: send the whole message.** It is unbounded text, it would grow every event row for every source, and the capacity budget
  counts event rows. Two named, bounded fields cost almost nothing.
- **Rejected: leave it program-only.** That is honest but leaves the hidden-cause case above unsolved, which is the reason the owner asked
  for crashes to be raised in the first place.

**Order.** The server side, which reads the fields when present and keeps the program-only signature when absent, can land first. The agent
side ships with the first signed release after F1. Until then nothing changes on a cabinet.

---

## D29. Application crashes and hangs are known by their program, so different programs never fold together (2026-11-04)

**Spec.** Roadmap Phase 3 lists "application-crash correlation (Application Error and hang events are not mapped)". This follows the
owner's 4 November request that problems from the event logs across the fleet be raised as things that deserve attention (D25).

**What was wrong.** An unrecognized error was known only by its log, source and event ID. So every Application Error 1000, whatever
program crashed, was one alert per cabinet. Across the fleet it was one pattern: CabinetUI.exe crashing at 5 sites and a reader tool
crashing at 5 others read as "Application Error 1000 at 10 sites".

**What is built.**
- **What the signature carries.** For an Application Error 1000 or an Application Hang 1002, the signature also holds the program.
  - It is read from the first line of the message by its label ("Faulting application name:", or "The program … version"), in any
    letter case, without regular expressions.
  - It is appended after a `~`, with `|` and `~` removed and the name cut at 80 characters.
- **How it shows.** The alert title names the program: "CabinetUI.exe crashed" or "CabinetUI.exe stopped responding".
- **Folding.** Repeats of the same program fold into one alert with its count. A different program is its own alert, and so its own fleet
  pattern (D22), with its own alarm level (D25).
- **Still unrecognized.** The alert can still be mapped to an issue type, which then takes over as before.
- **Triage** reads the signature by splitting on `|` and dropping the `~` tail after the last `|`, so its counts and samples are unchanged.

**Why the program only.** The agent puts only the first line of a message into an event (`EventLogWatch.ToEvent`, `Message =
e.FirstLine`; D19 says the same). For an Application Error 1000, that line names the program. The faulting module and exception code are
on later lines, so a cabinet never sends them. The review of #164 checked this against the live database on 7 November 2026: no
Application Error or Application Hang event from a real cabinet carried the faulting module or the exception code.

An earlier version of this PR also read the module and code. It worked only on the demo's one-line messages and its own test fixture, so
it was removed.

**Open.** Sending the module and code would mean the agent sends them as fields for these two events, as it already does for Kernel-Power
41 (D19). That changes what the agent sends and needs an agent release. It is recorded in 09-open-decisions for the owner to decide.

**Limits.**
- Alerts opened before this change keep their old signature and resolve as usual.
- A first line without the label (Windows in another language, say) falls back to the plain signature: one alert per source, as before,
  never a wrong program.

**Proof.** `app-crash-signatures.test.ts`, on exactly the first line a cabinet sends:
- the parsing, including letter case;
- hostile input: separators and a 10,000-character name, other logs and IDs, a hang with no version, empty values;
- one cabinet: the same program twice is one alert with 2 occurrences, and another program is its own alert;
- across the fleet: two programs at five sites each are two fleet patterns.

All four fail with the parsing switched off, and all pass with it on.

---

## D28. Anyone may restart a cabinet; shutdown stays Admin; the authenticator code stays (2026-11-04)

**Owner's decision.** Asked about the device-restart operation approved on 25 October, the owner answered about restarting the
machine: "as for devices I'm assuming you mean like restarting the windows machine, that can be everyone can restart since it's a
common fix". Also: "We should be able to restart services". Service restart already exists (`service.control`, Tier 2, one click, approved
services only) and is unchanged.

**What changed.**
- `system.restart` is now open to every role, Tier 1 included, in the operations catalog (`minimumRole: tier1`) and in the agent's copy
  of it. That covers restart now or after a delay, and cancelling a waiting restart.
- The server's separate rule keeps shutdown for Admins only, because a shut-down cabinet stays off until someone switches it on.
- The console shows the restart panel to everyone, and the shutdown choice only to Admins, both from the same catalog.

**What did not change, and why.**
- **The authenticator code stays.** A restart interrupts whoever is at the cabinet. The code ties the confirmation to that exact restart
  and delay, so a stray click or a reused confirmation cannot restart a cabinet. The 10 October answer was "all tiers, one click".
  Dropping the code to a click is a one-line catalog change if the owner wants it.
- **No bulk restarts** (29 October) still holds: one cabinet at a time, from its own page.
- **Device-level restart** (restarting one hardware device, such as the scanner) is not built. The owner's answer was about the machine,
  so that operation waits until it is asked for again.

**Proof.** `support-actions.test.ts`:
- Tier 1 restarts with a code and is refused without one;
- Tier 1 may cancel a waiting restart, and is refused a shutdown (403);
- Tier 2 and Admin behave as before.

With the catalog back at Tier 2 the test fails, and at Tier 1 it passes. The contract test's list of Tier 1 writes now includes
`system.restart`.

---

## D27. Every test that turns the demo on waits the same 90 s; the seed stays one cabinet at a time (2026-11-04)

**The failure.** A review run of #161 (on a machine where another job held both cores, load 9 to 11) had three browser tests time out:
`console-actions-e2e`, `console-crawl-e2e` and `console-readings-e2e`. Each waited 60 s in the shared `startDemo` for the demo tour's "Site
overview". The same timeout is in the reviewer's logs from 23 and 27 October, and the three passed alone on a quiet machine.

**Cause.** Turning demo mode on is slow, and the shared helper gave it less time than D17 had settled on.
- **Measured** (`enableDemo` alone on a fresh test database, this container, two runs): 18.5 and 16.6 s in all.
- By phase (first run):

  | Phase | Time |
  |---|---|
  | Each cabinet's heartbeat, drift and time checks and events, one cabinet at a time | 9.0 s |
  | History | 4.5 s (inserts 1.5 s, drive refresh 1.2 s, stored readings 1.4 s) |
  | Configuration snapshots | 4.1 s |
  | Fleet checks | 0.4 s |
- D17 gave the setup test 90 s for this step, but the shared helper used by every other browser test still waited 60 s.

**Decision.** One limit, `DEMO_ON_LIMIT_MS` (90 s) in `test/browser-console.ts`, used wherever a browser test waits for demo mode to turn on:
- `startDemo`, the shared helper;
- the setup test ("Turn demo mode on");
- the guided demo test, both for its first tour step and for the wait after it resets the demo. Its other tour steps keep 60 s, since they
  do not wait on the seed.

(`console-demo-e2e` turns the demo on through the server before the browser opens, so it has no such wait.) Every one of these tests allows
300 s or more overall, so the longer wait fits.

**Tried and rejected: seeding sites side by side.** Running four sites at once, with each site's cabinets still one at a time, made
things worse when measured:
- the per-cabinet phase went from 9.0 s to 13.2 s;
- the second run hung for over nine minutes and was stopped.

The cabinets wait on each other across sites too, on the alert and fleet-pattern writes, not only within a site as D17 found. Making that
safe means reworking the locking on those paths, which a demo seed does not justify.

**Still open.** Writing the history and snapshots in fewer statements would save a few seconds. It stays listed under the open fixes.

---

## D26. Crash signatures: the stop code, and the exception or subtype that names the failure; the faulting driver waits on a sample dump (2026-11-04)

**Spec.** Roadmap Phase 2: "A crash signature (stop code plus faulting module) groups crashes across the fleet."

**Owner's decision.** The faulting module needs the driver list inside a small dump. Microsoft does not publish its layout, and there is no
real dump here to check a reading against. Asked how to proceed, the owner chose to supply one or two real small dumps. Until then, crash
signatures group by stop code and parameters. This is recorded in 09-open-decisions.

**What is built.**
- **The signature.** The stop code, plus the first parameter where Microsoft's bug-check reference documents it as the kind of failure:
  - the exception code for 0x1E, 0x3B, 0x7E and 0x8E, and the two the reference documents with a 0x1000 prefix (0x1000007E, 0x1000008E);
  - the subtype for 0x1A, 0x9F, 0xC2, 0x124, 0x133 and 0x139.

  Common exception codes and a few subtypes are named in plain words (0xC0000005 is an access violation, for example). For every other
  stop code the parameters are addresses or counts that differ from crash to crash, so they are left out: they would split one failure into
  many.
- **Parsing.** Read from the BugCheck 1001 message without regular expressions, for 64-bit and 32-bit formats. A sign-extended
  exception code (0xffffffffc0000005) is the same signature as the plain one. Anything malformed gives no signature or no parameters,
  never a wrong one.
- **One crash, counted once.** Windows logs a crash under both BugCheck and WER-SystemErrorReporting. The second entry is taken as the
  other half only when it comes from the other source, within 10 minutes, for the same cabinet and signature. Two real crashes minutes
  apart, as in a reboot loop, stay two.
- **Across the fleet** (Incidents page, "Kinds of blue screen"):
  - each kind with its cabinets, sites, clients and crashes, first and last seen, and its trend (the last 24 hours against the 24 before);
  - per kind, who has it and what they had in common before their first crash of that kind, using the same comparison as the fleet
    incident;
  - demo cabinets are their own rows, never mixed with real ones.
- **Limits on the query.** Tier 1, read only. It covers up to 14 days, one query per person at a time, under the 15-second limit
  fleet-wide queries already use. Its query is checked against `crash-signature-query.schema.json`, and the key is re-checked against
  exactly the form the list gives.

**Alternatives.**
- Stop code only. Rejected: 0x7E alone mixes access violations with other exceptions that have different causes.
- All four parameters. Rejected: addresses make every crash unique.
- Reading the driver list now, from what is known of its layout. Rejected by the owner's answer: untested, it risks naming the wrong
  driver.

**Proof.**
- `crash-signatures.test.ts`:
  - parsing, including 32-bit, sign-extended and hostile input (three or five parameters, 17-digit numbers, a megabyte of text, 100,000
    stray brackets);
  - keys accepted back only in the exact form;
  - across the fleet, 8 cabinets with 10 crashes (8 logged twice, plus a reboot loop's 2 more) and the driver they all installed standing
    out.
- `crashes.test.ts`: the demo's overnight incident is one 0xD1 signature through the console API, real and demo kept apart, and
  hostile queries refused.
- Console: the trend text.

---

## D25. Fleet alarm level: major problems ring at once, minor ones only when they spread; each report says what to do (2026-11-04)

**Owner's request and decision.** "Any event log, system log and other such things happening across the fleet should be raised: not small
issues but issues that deserve attention, along with the tools for the job. The goal is a fleet management tool that can help diagnose
and resolve issues." Asked which fleet problems should ring the alarm (banner, sound, desktop notification): **major ones at once; a
minor one only once it has spread**, to 20 sites by default (the recommendation).

**What was already there.** The agent sends every Critical and Error entry from the System and Application logs (warnings too from the
hardware and WHEA logs). An entry no rule knows becomes an "unrecognized" alert of its own, and any alert seen at 5 or more sites within
24 hours becomes a fleet pattern (D22). What was missing was the line between noise and attention: every fleet pattern rang the alarm,
including a minor warning.

**What is built.**
- **Alarm level.** A fleet pattern rings when it is major (blue screens, reboot loops, disk, power and hardware errors, or anything a rule
  marks major) as soon as it opens. A minor one is listed on the Incidents page as "Open, listed" and rings only once it reaches the
  Admin's number of sites (Settings, Alerts: "A minor one rings the alarm at", 2 to 1000, default 20). When it starts to ring, every console
  hears it within seconds, as for a new one.
- **Once rung, it stays rung.** The time it first rang is kept (`alarmed_at`, migration 0023, audited as `fleet_pattern.alarm`). Raising the
  number afterwards does not silence a problem that people were already told about. Patterns that opened before this change rang under
  D23, so they keep their alarm.
- **What to do, in the report.**
  - For a known issue, the report has its runbook, with every check and one-click fix run on a still-affected cabinet you choose. The
    roles, confirmations and limits are the same as anywhere else.
  - Once a fix works on one cabinet, "Recovery, site by site" (D24) stages it for the rest.
  - For an error no rule knows yet, the report says how to name it for the whole fleet ("Map to issue" on an affected cabinet's alert, Tier
    2), after which a runbook can be written for it.

**Why stored rather than worked out on each read.** The alarm must reach consoles at the moment a minor pattern crosses the line, which
needs the sweep to notice the crossing. Keeping the time also shows afterwards when people were told.

**Limits.**
- What counts as major comes from the rules and issue types. An error no rule knows is minor until someone maps it, and so it rings only
  once it is widespread. Mapping it to a major issue type makes the next one ring at once.
- Nothing is sent outside the platform (D23).

**Proof.** `fleet-patterns.test.ts`:
- a major pattern at 5 sites rings at once;
- a minor one at 5 and then 7 sites stays listed, and rings at 8 (the test's setting), once across repeated sweeps;
- raising the number afterwards keeps it rung;
- 60 sites in reboot loops ring, while a minor clock problem at 3 sites does not.

The minor-pattern test fails when every pattern rings, as before this change. Console: a pattern never rung does not sound the alarm,
however wide.

---

## D24. Incident response mode: recovered and still-affected counts, an hourly timeline, and recovery staged site by site (2026-11-04)

**Spec.** Roadmap module 42: "Incident page: affected and recovered counts, groupings, comparisons, staged recovery." Groupings (by
client, site and agent version) and comparisons (what affected cabinets have in common against the rest) came with fleet patterns (D22).
This adds the rest to the fleet alert's report. No owner question was needed: each choice below follows from the spec or an earlier
decision.

**What is built.**
- **Recovered and still affected.** A cabinet has recovered when every one of its alerts in the pattern is resolved. One resolved alert
  beside an open one does not count, because the problem is still showing there. It recovered when the last of those alerts was resolved.
- **How it went.** A table by hour of how many cabinets began to show the problem and how many recovered, so the people handling it can
  see whether it is still spreading and whether fixes are working.
- **Staged recovery, site by site.** The report lists the sites with cabinets still affected, those with the most first. "Stage" opens
  Fleet operations on that site with exactly its still-affected cabinets chosen. From there the fix runs the way every bulk change does:
  pick the operation, preview it, confirm with the password, and it runs in the batches you set, with each cabinet's result recorded and
  verified.

**Why one site at a time.** A fleet operation covers the cabinets of one site, and the server refuses anything wider (`one_site_only`).
That rule is there so a mistake can only reach one place. Staging the whole fleet in one go would have meant loosening it during an
incident, the moment a wrong choice costs most. Site by site keeps the rule, and is also what "staged" asks for: fix one site, watch it
recover in the report, then do the next.

**Alternatives.**
- One button for every still-affected cabinet. Built first, then dropped: the server refused it at preview, because it spans sites.
- A new multi-site recovery job. Rejected for the same reason: it would be a second way to bypass the one-site rule.

**Limits.**
- The hand-off travels through the browser tab's own storage, the same way Fleet operations keeps its selection. If storage is blocked,
  Fleet operations opens with no site chosen.
- Fleet operations runs its own fixed operations (time zone, clock sync, firewall policy). A recovery needing another kind of fix (a driver
  roll-back, say) still goes through that fix's own page.
- The report lists up to 500 sites, as it did before.

**Proof.**
- `fleet-patterns.test.ts` checks:
  - the counts (12 affected; after 5 recover, 5 and 7);
  - that a cabinet with one resolved and one open alert is not recovered;
  - that the hourly totals match the counts;
  - that each site lists exactly its still-affected cabinets.
- `console-incident-response-e2e.test.ts` drives a real browser through it. The report shows 6 still affected and 2 recovered, and lists 5
  sites (not the one that recovered). Staging the three-cabinet site opens Fleet operations with "2 of 3 selected", the two still affected.

---

## D23. Fleet alarm: in every open console within seconds; nothing sent outside (2026-11-04)

**Owner's request and decision.** "We need to know as soon as possible when something like the reboot loops happen, or other things
affecting fleet error logs." Asked how to reach people: **console only**, keeping the October decision that the platform sends nothing
outside (no email, SMS, chat or webhooks).

**What is built.**
- **Detection within seconds.** An event batch that raises a new alert asks for a fleet check, which runs about 2 seconds later instead
  of at the next one-minute sweep; a burst of batches shares one check (`checkFleetSoon`). The one-minute sweep stays as the safety net
  (and catches reboot loops and outages, which are raised outside event batches).
- **Everyone signed in hears it.** Opening or resolving a fleet pattern is announced on the live stream to every signed-in console,
  whatever the role (`event: fleet`). The console shows a **red banner on every page** naming the problem and its reach (sites,
  cabinets, clients) with a link to the report, plays a short sound, and shows a **desktop notification** where the browser allows it
  (a button asks for that permission). A console opened later shows the open patterns at once; the tab title counts them.
- **Acknowledge** hides the banner in that browser only; the pattern stays open until no cabinet has the problem.

**Limits.** Nobody hears about it until a console is open: that is what console only means. Browsers can hold the sound until the page
has been used once, and a desktop notification needs the browser's permission; the banner shows either way.

**Proof.** `alerts.test.ts`: a tier1 console's stream hears a fleet pattern open within 15 seconds when the same error arrives from 5
sites through ingest alone, with no sweep run by hand; red with the ingest check removed. Console: the alarm's choice of what to show
(open and unacknowledged, widest first), its text, and acknowledgements read safely from browser storage.

---

## D22. Fleet patterns: the same problem at 5 sites within 24 hours is one fleet alert, with a report (2026-11-04)

**Owner's request and decision.** "100 sites get a new installed driver, 50 get the same error message: that should be detected as a
common thing the cabinets have; and if, say, 60 sites have an outage, a blue screen or something else, it should raise that as an alert
and report what is happening, which clients, sites and cabinets are affected, and any common factors." Asked when: the same problem at
**5 or more sites within 24 hours** (the recommendation), and it must also cover the case a few weeks ago of **60 sites in reboot loops**.
Both numbers are Admin settings (Settings, Alerts: "Fleet alert at N sites within H hours").

**What is built.**
- **A problem is the alerts' own grouping:** one issue type (blue screen, reboot loop, offline, a mapped error...) or, for an error no
  rule recognizes, one alert signature (the same log, source and event ID). Repeats on a cabinet already fold into one alert; two cabinets
  at one site count as one site.
- **The one-minute sweep** (`sweepFleetPatterns`, `server/src/services/fleet-patterns.ts`) counts the sites per problem among alerts
  seen within the window. At the threshold it opens **one fleet pattern** (migration 0022, one open per problem by a unique index),
  audited; later sweeps count it up (sites, cabinets, clients, occurrences only grow while it is open); it resolves itself once no
  cabinet has the problem unresolved, audited. A new one opens only while at least one of its alerts is unresolved: the resolved alerts
  of a pattern that just closed are still inside the window, and until 7 November 2026 they opened it again on the next sweep (a new
  alarm and notification every minute after the fleet recovered; found from a test that failed under load in review of #181). Demo
  cabinets are counted apart from real ones.
- **The report** (`GET /api/fleet-patterns/:id`, Tier 1 and up, read only): clients, sites and cabinets affected with their counts and
  first and latest times, agent versions, and **what they have in common**: the changes (drivers, updates, software) each affected
  cabinet recorded in the 72 hours before its problem began, compared with the rest of the fleet; a change at least half of them had,
  and 40 points more than the others, stands out. This is the comparison the crash incident view already used (`compareChanges`, now
  shared).
- **Console:** the Incidents page lists fleet patterns (open first, widest first) with the report beside each.

**Considered.** A share of the fleet (10% of sites): scales, but a small fleet trips on very few sites and a large one waits long. A
fixed number caught early, adjustable, was chosen. One fleet alert per issue per client: a bad driver crosses clients, and that is the
signal.

**Limits.** "The same error message" is the same log, source and event ID; two different messages under one event ID group together.
Outages are counted through the offline and site-outage alerts that already exist. The sweep reads alerts seen in the window only.

**Proof.** `fleet-patterns.test.ts`: 50 of 100 sites with one error after the same driver install give one pattern (50 sites, 51
occurrences), counted up to 55, and the driver stands out in the report; 60 sites in reboot loops (two cabinets each) give one pattern of
60 sites and 120 cabinets, major; four sites do not, until an Admin lowers the threshold to three; resolving every loop alert resolves
the pattern, with open and resolve audited; alerts outside the window and a mix of 3 real and 3 demo sites make none. Red with the demo
split removed, with the self-resolve removed, and with the window removed. `crashes.test.ts`: the routes (Tier 1, 401, 404).

---

## D21. Crash incidents: an alert opens one, repeats count on the alert, all resolved closes it (2026-11-04)

**Owner's decision.** Asked what opens and closes a crash incident (engine part 5b): a blue-screen or reboot-loop alert opens one
incident per cabinet, later crash alerts join it, and it closes when all its crash alerts are resolved. In the owner's words, a site
must not "show 20 alerts if the same kind": the same alert is shown **once with the number of times it occurs**, and incidents have
to be built for that.

**What is built.**
- **Module `crash-incidents` v1** (`contracts/diagnostics/modules/crash-incidents.json`, registered as built, phase 2). Its rule
  `crash.incident` (`planCrashIncident`, `server/src/services/crash-incidents.ts`) decides from the cabinet's crash alerts: open,
  add the alerts not yet linked, close when none is unresolved, or nothing.
- **Repeats never multiply.** Alerts already fold every repeat of one kind into one alert with a count (`occurrences`). The incident
  links each alert once, with one evidence step when it joins; a repeat adds no step and no row. Fifteen blue screens are one alert
  counted 15 times on one incident.
- **Kept in line from the alerts**, not followed through the ~20 places an alert can be raised or resolved: after every event batch
  that raised a crash alert or reported a start, after a person resolves a crash alert, and in the one-minute sweep (which also
  catches the reboot loop's own 2-hour recovery). A failure there never fails the event batch.
- **One open crash incident per cabinet**, enforced by a unique filtered index (migration 0021). Two runs at once: the second open
  fails and adds to the first one's incident instead.
- **The crash page** shows the incident with each of its alerts once: how often, first and latest, open or resolved
  (`GET /api/cabinets/:id/crash-incident`, Tier 1 and up, read only).

**Considered.** Closing after quiet days (the owner chose the alerts' own resolution). Opening only on repeated crashes (a single blue
screen matters to a cabinet that runs a pharmacy). Following every resolve path directly: about twenty places, each a chance to miss
one; reconciling from the alerts cannot drift.

**Costs.** One extra query per event batch that touches crashes or starts; the sweep reads only cabinets with an unresolved crash
alert or an open crash incident, at most 500 a minute.

**Proof.** `crashes.test.ts`: the rule on its own (opening, a blue screen naming the incident before a loop, joining, a repeat adding
nothing, one open alert keeping it open, closing); fifteen BugCheck events through the real ingest give one incident, one alert with
15 occurrences, two steps; a reboot loop joins it; resolving one keeps it open, resolving both closes it on the sweep; the next blue
screen opens a new incident; three runs at once open one incident with one link and one evidence step; the route's 404s and 401.
Red: without the unique index (two incidents), without the ingest hook (no incident until the sweep), and without the close rule.

---

## D20. New crash dumps and short uptimes raise agent events; a short run is under 20 minutes (2026-11-04)

**What the spec asks.** "New dumps, short uptimes and repeated boots raise events" (13-roadmap.md, phase 2, agent monitors). It does
not say how short a short uptime is.

**Decision.**
- **New dumps.** Every 5 minutes (first look a minute after start) the agent runs `crash.list` in the broker. A small dump whose name
  was not there last time is sent once as a `crash_dump` event (major) with its name, time, size, and the stop code and parameters its
  header gave, or why the header could not be read. The first look after install sends only dumps written in the last day, so an old
  Minidump folder is not a flood and a crash just before the agent started is not lost. At most 10 per look, oldest first: a name
  counts as seen only once it was sent (or the first look left it out), so the rest go on the next looks and none is lost.
- **Short uptimes.** Every 5 minutes the agent runs `boot.history` for 2 days. Each start newer than the last one looked at, whose run
  before it lasted under **20 minutes**, is sent once as a `short_uptime` event (minor) with both starts, how long the run lasted, and
  how it ended (and why, D19). A run's length is the uptime Windows logged at a clean or requested shutdown, else the time between its
  start and the next. Starts dated more than 5 minutes ahead of the cabinet's clock are ignored. At most 10 per look, oldest first; when more
  are waiting, the bookmark stops at the last one sent.
- **On the server.** A `crash_dump` raises the blue-screen issue on the same alert signature as the BugCheck 1001 event, so a dump and
  its event are one alert (two occurrences), and a dump whose event was lost still raises it. A `short_uptime` raises nothing itself:
  both its starts are recorded as boots (once each, inside the same-boot window), so the reboot-loop rule (3 starts within 60 minutes)
  sees loops even when no heartbeat or start record arrived. Times that do not parse, more than 5 minutes ahead or older than 3 days
  record nothing.

**Why 20 minutes.** It is worked out from the server's existing reboot-loop rule, not measured: three starts in 60 minutes means runs
of 20 minutes or less on average, so a run under 20 minutes is one step of what the platform already calls a loop. It is a constant
(`UptimeWatch.ShortRunSeconds`); the spec does not set it, so it is noted in 09-open-decisions.md for the owner to change.

**Considered.** Sending every start and letting the server judge: the server already gets starts from heartbeats and Kernel-General 12;
what it misses is a cabinet that crashes before it reaches the server, which is exactly what the agent's own record covers. Raising a
minor alert per short run: one bad restart would page people; the loop alert is the signal that matters.

**Costs.** One `crash.list` and one `boot.history` read in the broker every 5 minutes (a directory listing with 4 KB per dump, and a
filtered System-log query). An agent on this version needs a server that knows the two event kinds: deploy the server first.

**Proof.** `CrashWatchTests` (15, after review): first look bounded to a day, each dump once, survives an agent restart, header problems reported,
at most 10, a future-dated dump; short runs once each, Windows' logged uptime before the gap, the limit's edge, the first look's day,
a loop oldest first, a future start ignored. 30 dumps and 15 short runs are all sent across looks, none lost (red
  with the first version, which marked every name seen and moved the bookmark to the newest start; found in review). Red with each guard removed (1, 3, 1 and 1 failures). `crashes.test.ts`: a dump alone
raises the blue screen; with its BugCheck event it is one alert with 2 occurrences; three short runs make 4 boots and a reboot-loop
alert and no other alert; hostile times record no boot. Red with the dump handling removed, and with the time bounds removed.

---

## D19. Unexpected restarts are classified: blue screen, power button, or power lost / frozen (2026-11-03)

**What the spec asks.** Phase 2 "power-loss classification": tell a bug check from a power loss from a forced power-off
(13-roadmap.md). Before this, every Kernel-Power 41 and EventLog 6008 was one "restarted without shutting down cleanly".

**Decision.** Each unexpected restart on a cabinet's crash view gets one cause (`classifyShutdowns`, `server/src/services/crashes.ts`):
1. **Its own fields first.** Kernel-Power 41 carries `BugcheckCode` (non-zero after a blue screen) and `PowerButtonTimestamp`
   (non-zero when the button was held). When the event arrives with them, they decide.
2. **Else a blue screen within 10 minutes**, either side: Windows logs the BugCheck 1001 when it starts again, usually a minute or two
   after its Kernel-Power 41. Bug check.
3. **Else power lost, or Windows froze and was reset.** The event cannot tell these two apart, so the platform does not claim either.

The crash view returns `shutdownCauses` (counts by cause) and each timeline entry says its cause; the console shows "Why they restarted".

**The agent's half.** The event watch sent only the first line of each event's message. Since the follow-up PR, `eventlog.query`
returns, for Kernel-Power 41 only, the event's `BugcheckCode`, `BugcheckParameter1`, `PowerButtonTimestamp` and `SleepInProgress`
(`KernelPowerFields`), and the watch puts them in the event's `detail.fields`. The contract allows only those four names and only plain
decimal or 0x-hex numbers, so this is not a way to send other event data. Field values that are not plain numbers never decide a
cause. GitHub Actions runs on free minutes for this public repository. The Windows read of the fields can be verified on a
real Windows cabinet. The picking and the event are tested on Linux. The agent's check on values is exactly the contract's pattern (a
lower-case 0x only), so it never sends a value its own outbound check would refuse. A cabinet on an older agent sends no fields and keeps the step 2 and 3 classification.

**Why 10 minutes.** Long enough for a slow start after a blue screen, short enough that an unrelated blue screen hours later does not
claim a power cut. Worked out, not measured on cabinets.

**Proof.** `crashes.test.ts`: the rules with hostile field values; the pairing window both inside and just outside; a cabinet with four
restarts (no fields, button held, blue screen paired, bug-check field) counted 2 / 1 / 1 through the API, red with the classification
removed; and the demo's blue-screen cabinet classified as a bug check.

---

## D18. Drive risk classes, with thresholds an Admin sets (2026-11-03)

**Owner's decision.** Asked what "configurable rules" means for the spec's five drive classes (13-roadmap.md, line 5): an Admin sets
the thresholds, and the defaults follow the metrics drive makers and field studies already use ("most are the same").

**What is built.**
- **The classes.** Healthy, Attention, High risk, Critical, and Unknown for a drive with no stored assessment. They are the existing
  levels under their spec names (ok, watch, act, urgent), so stored history and alerts carry on unchanged. The API gives `riskClass`
  beside `level`; the console shows the class, with the advice (plan a replacement; back up now) next to it on the Fleet page too.
- **The thresholds** are a new `drives` group in Admin > Settings, saved like every other platform setting: a code bound to the exact
  change, an audit entry with before and after, Admin only, every value range-checked by the contract and again by the server. The
  server also refuses a set whose steps do not rise (for example Attention at or above High risk) and saves nothing. A stored set that
  is out of range or does not rise is read as the defaults. Drives are judged again on their next report (about daily).
- **What an Admin can set, and the defaults** (today's values, so nothing changes until someone changes them):
  - rated life used (SSD wear, NVMe "percentage used"): Attention 80%, High risk 90%, Critical 95%;
  - projected days until 100% of rated life: High risk 180, Critical 60;
  - temperature: Attention 60 °C, High risk 70 °C; a rise of 10 °C over 30 days is Attention;
  - new reallocated sectors: High risk at 1 in 7 days, Critical at 8 in 30 days.
- **What stays fixed**, because every source agrees on it: the drive's own failure prediction and a "failing" health are Critical;
  pending or uncorrectable sectors are High risk and Critical when they grow; any reallocated sector is Attention.

**Where the defaults come from** (the common reference points, not measurements of this fleet):
- Field studies of large drive fleets (Backblaze's published SMART statistics; Google's 2007 "Failure Trends in a Large Disk Drive
  Population") found that drives with any reallocated, pending or uncorrectable sectors fail far more often than drives with none, and
  that growth in those counts is the stronger sign. Hence any reallocated sector is Attention and growth is High risk or Critical.
- The NVMe specification's "percentage used" reaches 100 at the end of the drive's rated endurance; makers warrant to that point,
  not past it. Hence the wear ladder ends at 95%, short of 100.
- Drive makers commonly rate operation up to about 70 °C (SSDs) or 60 °C (many hard drives). Hence Attention at 60 and High risk at 70.

**Alternatives.** Fixed thresholds (nothing to misconfigure, but a release for every change); per-client thresholds (more flexible,
more to manage). Both were offered; the owner chose Admin-set fleet-wide values with industry defaults.

**Proof.** `trends.test.ts`: the class names, Unknown for no level, thresholds moving the line both ways, and non-rising sets
refused. `admin.test.ts`: the defaults, a change with a code, a non-rising change refused with nothing saved, hostile values refused
by the contract, Tier 2 refused. `drives.test.ts`: a stored threshold changes the class of a real report (red with the thresholds not
passed in). `console-admin-e2e`: an Admin changes "Critical at" in Settings with a code and it is stored (red against the old page).
`console-readings-e2e`: the Fleet page and the drive history show Critical, High risk and Attention.

---

## D17. The setup test waits 90 s for "Turn demo mode on"; the seed stays one cabinet at a time (2026-11-03)

**The failure.** `console-setup-e2e` failed twice in full runs: "the confirmed request was still running after 30 s (the dialog says
Confirming…)". Both times it was the "Turn demo mode on" step; it passed alone each time.

**Measured** (`enableDemo` alone on a fresh test database, this container, three runs): 22.7, 25.1 and 23.3 s in all. By phase
(runs 2 and 3): inserting the fleet 0.4–0.6 s; each cabinet's heartbeat, drift and time checks and events, one at a time, 8.7–9.2 s;
the history 5.0–5.3 s; configuration snapshots and baseline alerts 4.9–5.1 s; the fleet checks 0.5 s. So the step uses most of a 30 s
wait on an idle machine, and the suite runs two files at once.

**Decision.** The test gives that one step 90 s (`DEMO_ON_LIMIT_MS`); every other confirmation keeps 30 s. Proof: with the limit set to
15 s the test fails alone ("still running after 15 s"); at 90 s it passes alone (47 s for the whole test).

**Tried and rejected: seeding six cabinets at once.** Running the per-cabinet step six at a time made one statement exceed the
driver's 10 s limit (`ETIMEOUT`) on the first run: the cabinets of one site wait on each other in the database. Making that safe means
reworking the locking on the heartbeat and alert paths, which is not worth it for a demo seed, so the change was reverted.

**Cost.** An Admin waits about 20–25 s behind "Confirming…" when turning demo mode on. Speeding the seed up (for example by writing
the history and snapshots in fewer statements) was listed under the open fixes in remaining-phases.md (since folded into the plan, D150).

---

## D16. A diagnosis that finds a problem opens the incident (2026-11-03)

**Owner's decision.** Asked what should create an incident, the owner chose: a diagnosis that finds a problem (over "a person opens
it" and "both").

**What is built.** One open incident per cabinet and module (`server/src/services/diagnosis-incidents.ts`):
- **Network diagnosis:** module `network-diagnosis`, from its findings. A problem counts once, through the finding that explains it.
- **Cabinet diagnosis:** one incident per cabinet module (`cabinet-storage`, `cabinet-time` and so on), from each area's state. The
  network area is left out: the network diagnosis run alongside records its own.
- **A problem** opens the incident if none is open, with the first problem as its symptom. Every run adds an evidence step with what it
  found and is linked to the incident.
- **Warnings only** add evidence to an open incident, and open nothing.
- **A clean run** adds evidence and closes the incident as resolved, by the platform. If a repair was running it is recorded as a
  passed verification instead, which ends the same way.
- **A run that could not tell** (a cabinet area that was not read; the network settings could not be read and no problem was
  found) changes nothing, so a cabinet that is offline or half-read never closes an incident by saying nothing.
- Steps and the opening are by the system actor `diagnosis`, audited like every incident step. A failure to record never fails the
  diagnosis: it is logged and the diagnosis stays done.
- Finding titles come from cabinet data, so they are made one line and cut to the record's limits, never refused.

**Why.** Every incident then has evidence behind it, nobody has to remember to open one, and "fixed" is shown by a later run rather
than asserted, which is what the incident record was for (spec 18 §2).

**Costs and limits.**
- Two diagnoses of the same kind on one cabinet finishing at the same moment could open two incidents. Both diagnosis kinds already
  share a running run per cabinet, so this needs two runs started more than a run's length apart and finishing together; not guarded
  further.
- An incident awaiting approval or approved, with no repair run yet, is closed by a clean run: the problem went away by itself.
- Beyond a cabinet's History tab, Triage's **Open incidents** view lists every incident that is not closed (built 2026-11-03, PR #146, fleet-wide and per client); the crash incident page is the next part.

**Proof.** `server/test/diagnosis-incidents.test.ts`: the outcome rules, open, add, close, reopen as a new incident, modules kept
apart, the repair-then-verify path, and hostile titles. `demo.test.ts`: a real network diagnosis on a demo cabinet opens the incident,
and the clean run after the one-click fix closes the same one. `troubleshooting.test.ts`: a real cabinet diagnosis of a failing drive
opens the storage incident. Each goes red with its wiring removed.

---

## D15. The SQL connectivity ladder runs in the network diagnosis, on sync port 1433 (2026-11-03)

**Decision.** The ladder is its own diagnostic module, `sql-connectivity-ladder`, now registered as built. The network diagnosis runs it
after its own checks, and its findings sit in the sync layer. It checks:
- only the sync cabinet;
- only port 1433, SQL Server's default;
- only when the site's sync ports include 1433.

Its database check counts against the agent's 10 network tests a minute, so with four sync ports including 1433, two DNS servers are
tested instead of three.

**Findings.**
- **Something other than SQL Server answers on 1433:** a problem (`sql-not-sql`). The likely causes are another program on the port,
  or SQL Server listening elsewhere.
- **SQL Server answers:** ok, with its version and certificate, and a note that no sign-in was tried.
- **SQL Server requires encryption with a certificate a checking client would not trust:** info (`sql-cert`). It only matters if the
  sync software checks certificates.
- **The check did not come back:** "could not check" (`sql-nc`).
- **A closed or silent port:** nothing new; the existing port tests already report it, so nothing is said twice.

**Why 1433 only.** The sync ports are whatever the site lists; the others may not be SQL Server at all, and a pre-login to a different
service only proves it is not SQL Server. 1433 is where SQL Server answers by default.

**Alternatives.**
- **Every sync port.** Rejected: it doubles the network tests and checks services that are not databases.
- **A separate "database port" setting.** Rejected for now: one more setting, and nobody has needed a non-default port yet. It is the
  change to make if a site does.

**Cost.**
- A site whose SQL Server runs on another port gets no ladder check.
- The fourth (and now third) DNS server goes untested when 1433 is among four sync ports.

**Proof.**
- `sql-findings.test.ts` covers each answer, what is left to the port tests, a sync cabinet, a diagnosis made before the ladder
  existed, and that the module declares exactly the causes the rule can raise.
- `network-module.test.ts` covers that the plan runs the check exactly when 1433 is a tested sync port, within the 10-test limit, and
  that the module declares exactly that read.
- An empty rule fails five tests; dropping the check from the plan fails two.

---

## D14. One-off security alerts close themselves after 14 days with no recurrence (2026-11-02)

**Decision (owner's, from three options).** Open security alerts of the event-driven kinds close automatically when they have not recurred
for 14 days. The kinds are write volume, failed sign-ins, failed step-ups, new location, new device, agent self-check, refused package,
signature failure and certificate. Each closure:
- has the resolution "No recurrence in 14 days; closed automatically";
- has no person as the resolver;
- writes an audit entry.

The check runs with the daily jobs. Nothing is deleted, and a recurrence opens a fresh alert.

**Why.** Product test 2026-11-02, finding 3: these kinds are raised by one event and nothing clears them, so the list became a
permanent backlog (four rows idle for 11+ days whose causes were gone), and a new alert was harder to spot.

**Options not chosen.**
- **Keep manual resolution, sorting stale alerts last.** The backlog still grows.
- **Mark stale alerts and move them aside without resolving.** Still needs a person for every one.

**Not included.**
- An audit chain break: a person must look before it closes.
- The `ops_*` kinds: they already close when their condition clears.

**Cost.** An alert nobody looked at within 14 days closes anyway. It stays in the resolved list and the audit log, marked automatic.

**Proof.** `security-stale.test.ts` checks:
- old certificate and new-device alerts close, with an audit entry and no person as resolver;
- a 13-day-old alert, a broken chain and an ops alert stay open;
- a second run closes nothing more;
- a recurrence opens a new alert.

Making the close a no-op, or adding `audit_chain` to the closable kinds, fails the test.

---

## D13. The SQL connectivity check: how it is built (2026-11-02)

The engine plan already decided *that* this check exists and that a login-free TDS pre-login is allowed
(spec 18 §2, decision 7). These are the choices made while building it.

**1. It runs in the network service, not the broker.** The plan says "implemented in the agent's broker". CLAUDE.md says the
broker never opens a network connection, and that rule does not bend. The check needs no rights, so the unprivileged network
service answers it, beside `network.test`. **This differs from the plan, for that reason.**

**2. The target is the sync cabinet only, on an allowed port.** The plan says "a target an Admin configured". The sync cabinet's
address and its ports are already set by Admins (per cabinet, site, client or fleet), and the agent already enforces them for
TCP tests:
- the address must be private and on the cabinet's own network;
- the port must be in the local allowed list or the site's sync ports.

Reusing that adds no new setting and no new way to aim the agent. **Rejected:** a separate "database target" setting, which
would be one more thing to configure and a second path to the same server.

**3. The steps are TCP, pre-login, then TLS inside TDS.**
- The pre-login offers "encryption off", so the answer says whether the server *requires* encryption.
- When the server supports encryption, the TLS handshake runs inside TDS packets, as SQL Server expects, so the certificate it
  presents can be read.
- The certificate is judged by the system's own checks: a certificate the system trusts completes the handshake, and anything
  else stops it, after the certificate has been recorded. Nothing is ever sent over the session.
- **There is no DNS step.** The target is an IP address set in the console, so there is nothing to resolve.
- **Not covered:** TDS 8 "strict" servers, which expect TLS before the pre-login. They would read as "not SQL Server" until
  that case is added.

**4. It counts against the 10 network tests a minute** (`rateClass: network_test`). It is a network probe like the others,
so the agent's limit on probing a client's network covers it.

**5. A hostile server is expected.**
- Every TDS packet is capped at 4,096 bytes and every pre-login option's offset and length are checked against the packet.
  Anything malformed is "not SQL Server", never a guess.
- The TLS handshake stops after 64 KB.
- Each step has the 5 s limit of a network test.

**Cost.**
- It opens a connection to the sync cabinet's SQL Server, which logs a pre-login with no login after it. A server that alerts
  on that would see one per check.
- The certificate check uses no revocation lookup (the cabinets' network has no route to revocation servers).

**Proof (Linux container).**
- `SqlConnectivityTests` (20 tests), against servers made in the test:
  - a SQL-like server with real TLS inside TDS;
  - one with no encryption support;
  - a closed port;
  - an HTTP server;
  - a silent listener, given up on at 5 s;
  - wrong packet types;
  - a junk handshake;
  - the size cap;
  - 8 malformed pre-login answers;
  - a cabinet with no sync cabinet.
- Every output was checked against the contract.
- Removing the size cap fails a test; removing the pre-login bounds check fails three.
- **Against the real SQL Server 2022 (16.0.4305) in Docker:** answered as SQL Server, encryption "off", and its self-signed
  certificate read, with "does not name this address" and "not trusted".
- The validator refuses a port that is not allowed and every hostile parameter tried (a host name, a user and password, a
  database name, a query). The server replaces any address or ports the browser sends; with that removed, its test fails.
- Agent Core: 819 of 819. Full server suite: 849 of 849, 1,257 s at `--test-concurrency=2`.
- **Demo and console.**
  - The demo's sync cabinets answer as a default SQL Server install, through the same result path as a real agent. That
    path rejects any output that does not match the contract.
  - `demo.test.ts` checks that the database check agrees with the TCP test of the same port.
  - `console-actions-e2e` clicks "Check the sync database" on a healthy satellite and reads the version and certificate, and
    on a blocked one reads "No answer".
- **One difference.** On a *sync* cabinet the server fills in no address. A real agent then checks the sync address in its
  own configuration, or reports "no sync cabinet" when there is none. The demo checks the sync cabinet's own address, as its
  TCP test already does.
- **Not run:** on Windows, and against a real sync server on a real cabinet network.

---

## D12. Console e2e tests launch the browser first, through one helper with a 30-second limit (2026-11-02)

**Decision.** All 25 console e2e test files start Chromium through `server/test/browser-launch.ts`, as the first thing in
the test, before they start a database, a server or the demo simulator. The helper:
- gives the launch 30 seconds (Playwright's default is three minutes);
- fails with a message that names which browser it tried (the `PLAYWRIGHT_CHROMIUM` path, or Playwright's own) and why.

**Why.** Every file launched the browser after starting its servers and simulator, and outside the `try` that stops them. When
the browser could not start, the test failed, but the servers kept the process alive. **Measured** here with a browser path
that does not exist: on `main`, `console-actions-e2e` was still running after 150 s and was killed; with this change it fails
in 2 s, exits, and the error names the missing path.

**Alternatives.**
- **Move each launch inside its file's `try`.** Rejected: the cleanup in each file is different, and a launch failure would
  still have started everything first.
- **A global hook that kills leftover browsers.** Rejected: it hides the cause instead of reporting it.

**Cost.** If a test's own setup fails after the browser started, the browser is not closed by that test. That is the same
kind of leak as before, now for the browser instead of the servers. A setup failure is rare, and the runner's per-test limit
still ends it.

**Proof.**
- `browser-launch.test.ts`: a missing browser is refused at once, naming the path; a browser that starts but never answers
  is given up on at the limit (a script that only sleeps, 3 s limit).
- All 25 e2e files with the real browser: 28 of 28 passed, 660 s.

---

## D11. A diagnosis waits up to two minutes and never plans more than ten network tests (2026-11-02)

**Decision.**
- The time a network or cabinet diagnosis waits for its reads goes from 60 s to 120 s (`RUN_LIMIT_MS`,
  `server/src/diagnose/network.ts`). Reads still unanswered at the limit are reported as "no answer within 2 minutes".
- The planned network tests never exceed the agent's limit of 10 a minute. When a cabinet has four DNS servers and four
  sync ports (11 tests), the fourth DNS server is the one left out.
- The console waits up to two minutes for an earlier check to finish, and the cabinet page says the diagnosis "usually takes
  under a minute, and up to two when something does not answer".

**Why the longer limit.**
- The wait already ends as soon as every read has answered (`waitFor`), so a healthy cabinet takes exactly as long as before.
  The limit only decides how much of a slow case is kept.
- The slow case is the one the diagnosis exists for: a sync cabinet that answers nothing. Worked out from the agent's limits
  (not measured), that costs:
  - about 21 s for the 10-request ping series;
  - 41 s for the four port series, each stopping after two silent tries (D1);
  - about 12 s for the trace towards it (four silent hops, three 1 s probes each);
  - plus the other reads.

  That is past one minute, so the port tests and the trace, the evidence that says where the path breaks, came back as "no
  answer within a minute". Two minutes covers it.
- Possibly related: the `troubleshooting.test.ts` failure at `e429b81` ran 62 s and lacked a finding. Not shown to be this.

**Why the cap on network tests.** The agent spec allows 10 network tests a minute and the agent refuses the 11th
(`RateLimiter.cs`). The plan could reach 11, so on such a cabinet one test was always refused. The spec sets the limit, so the
server stays inside it rather than the agent raising it. DNS servers are dropped first: Windows asks them in order, so a
fourth is asked only after three have failed, while each sync port is a service the sync application needs.

**Alternatives.**
- **Fewer tries once the sync ping gets no reply.** Rejected: all reads are issued together, so the server would have to wait
  for the ping first, which adds time in every case. ICMP silence also does not mean the ports are closed
  (`pathhealth-correlation.ts`), so the ports still need testing.
- **A limit worked out per plan.** Rejected: a fixed limit is easier to reason about and to show to people, and the early end
  already makes the normal case fast.
- **Raising the agent's limit.** Rejected: it is set by the spec and protects cabinets from being flooded.

**Cost.**
- In the slow case the person waits up to a minute longer, and sees every reading instead of "no answer".
- A cabinet with four DNS servers and four sync ports does not have its fourth DNS server tested.
- Two diagnoses on one cabinet within a minute still meet the agent's limit. The second's tests are refused, and the
  findings say so. Not changed here.

**Proof.**
- `network-module.test.ts`: every combination of 1 to 4 DNS servers and 0 to 5 ports stays within 10 tests, keeps every
  port up to four, and keeps the first DNS servers. With the cap removed, that test fails.
- The two-minute limit itself is not exercised by a test: that would need an agent that answers slowly for over a minute.

---

## D10. Audit appends run in their own transaction (2026-11-02)

**Decision.** Migration `0019_audit_append_atomic.sql` changes `audit_append` and `audit_append_many` so each runs in its own
transaction with `XACT_ABORT ON`. The bodies are otherwise unchanged. In `audit_append_many` the transaction opens after the
input checks, so refused input opens none.

**The bug it fixes.** This is a product bug, not only a test problem.
- When `audit()` is called outside a transaction (straight on the pool, as at least eight call sites do, for example
  `src/diagnose/cabinet.ts:70` when someone starts "Diagnose this cabinet"), each statement in the procedure commits on its
  own. The `UPDLOCK, HOLDLOCK` that is meant to serialize the chain then ends with the SELECT that takes it.
- Two calls can therefore read the same head and take the same sequence number. The duplicate-key error ends only that one
  statement, so the losing call still goes on to move the head.
- The head can then fall behind the log. From that point every append collides with an entry that is already there, and
  each audited action fails with a 500 until the head catches up.

**Evidence.**
- `troubleshooting.test.ts`, CI job 124775471652 at `b811d72`: "Diagnose this cabinet" got a 500, then every later sign-in
  in the file failed within one second. The app ran without a logger, so the error text was not recorded.
- Local reproduction with the test's fake clock 60 s behind the database's: the same burst (9 of 10 failed), **once**; two
  more runs with the same skew passed, so it is not a reliable reproduction. The `onError`
  hook added in #132 recorded `Violation of PRIMARY KEY constraint 'audit_log_pkey' ... duplicate key value is (27)` on
  POST /diagnose, then the same error on each sign-in. Why the clock skew made it appear in that file has **not been
  established**; the race does not need it.
- `test/audit-concurrency.test.ts` reproduces the race without any skew: rounds of 30 appends at once, single and batched,
  straight on the pool. **Measured** here (Linux host on 2 cores, `nproc` and the container's `cpu_count` agreeing;
  SQL Server 2022 CU27 in Docker): before the fix,
  231, 232 and 239 of 300 calls failed in three runs; after it, 3 of 3 runs passed with every append in place, sequence
  numbers 1 to N with no gaps, the head at the last entry, and the chain verifying.

**Alternatives.**
- **Wrap every caller in a transaction.** Rejected: there are 15 call sites that are, or may be, outside a transaction,
  and any future one would bring the bug back. Fixing it in the procedure covers every caller, present and future.
- **A SEQUENCE for the numbers.** Rejected: each entry's hash includes the previous entry's hash, so appends have to be
  serialized anyway. Unique numbers alone would still let two entries chain from the same predecessor.
- **Retry on a duplicate key in the app.** Rejected: by then the losing call has already moved the head, so a retry would
  not repair the chain.

**Cost.**
- An error inside an append now rolls back the caller's whole transaction (`XACT_ABORT`). Before, the error reached the
  app as an exception and the caller rolled back anyway, so behaviour only changes for a caller that caught and ignored an
  audit error. None does: the `catch` blocks near audit calls rethrow everything except their own refusals (checked with grep
  over `src/`).
- Appends made outside a transaction now hold the chain lock for the whole procedure instead of one statement. That
  serializes them, which is what the lock was always meant to do. The added wait has not been measured.

**Proof.**
- `audit-concurrency.test.ts`: two tests. The concurrency test above, and one that checks an append inside a caller's
  transaction still commits or rolls back with that transaction, and that refused input changes nothing.
- The existing database, audit and migration tests: 24 of 24 passed.
- Full server suite with the migration: 845 tests, 807 passed, 38 skipped, 0 failed, 604 s at `--test-concurrency=2`
  (**measured**, Linux host, 2 cores, 2026-11-02). The skips are unmet prerequisites, not failures: 23 need a built console,
  10 need `TEST_AGENT_DLL`, 5 need `pwsh`.
- `troubleshooting.test.ts` with the 60 s skew: 10 of 10 in two runs after the fix. That alone proves little, because the
  skew reproduced the burst only once in three runs before; the concurrency test is the proof.

**Relation to D3.** This race was found because the suite runs two files at a time. A serial run would have hidden it.

---

## D1. TCP test series: 5 seconds per connection, stop at a refusal or at two misses in a row (2026-11-01)

**Decision.** In a TCP series (`network.test` with `method: tcp` and `count` above 1, `NetworkTester.TcpSeriesAsync`):

- each connection gets 5 seconds, the same as the single TCP test (was 2 seconds);
- a refusal ends the series: the port is closed;
- two tries in a row with no answer (or unreachable) end the series;
- no try starts that could end past 80 seconds into the series;
- `statistics.sent` is the number of connections actually tried, not the number asked for.

**Why.** On the Windows CI runner a closed port was sometimes reported as "No answer ... within 2 seconds" instead of
"refused": the refusal came back inside 2 seconds on one run and not on another, on the same runner image (job 124714381133
failed, job 124722989775 passed). Why it was late, and how long Windows takes to report a refusal, have **not been
measured**. A fixed operating-system schedule would have been late on every run, not on one of two, so the cause is open.
A longer limit gives a late refusal more room to arrive; it is not a demonstrated bound (see Cost). A support person reading "no answer" looks for a firewall or a dead
link; "refused" means the sync application is not listening. Getting that word right is the point of the test.

Raising the limit alone would have made a port that never answers much slower, and the network diagnosis tests up to four
sync ports one after another inside a one-minute limit (`RUN_LIMIT_MS`, `server/src/diagnose/network.ts`). Reads still
running at the minute are reported as "no answer within a minute", so a slower series loses evidence in exactly the case it
is meant to explain (a firewalled sync cabinet). Stopping early keeps the series faster than before in both failure cases.

**Options compared** (a 5-try series, as the diagnosis asks for; times are **worked out** from the limits and the 300 ms gap
between tries, not measured):

| Option | Closed port | Port that never answers | Four silent ports | Room for a late refusal on Windows |
|---|---|---|---|---|
| Before: 2 s each, always 5 tries | up to 11.2 s | 11.2 s | 44.8 s | 2 s: sometimes not enough (one run of two) |
| 5 s each, always 5 tries | up to 26.2 s | 26.2 s | 104.8 s (past the 1-minute limit) | 5 s, not proven enough |
| 5 s each, stop at refusal only | one try (under 5 s) | 26.2 s | 104.8 s (past the 1-minute limit) | 5 s, not proven enough |
| **Chosen: 5 s each, stop at refusal or two misses in a row** | **one try (under 5 s)** | **10.3 s** | **41.2 s** | **5 s, not proven enough** |

Also considered and not taken:

- **A limit between 2 and 5 seconds (say 2.5).** How long Windows takes to report a refusal has not been measured, so any
  such number would be a guess.
- **A Windows socket option that stops the system resending the opening packet.** Not taken: it is Windows-only,
  cannot be tested here, and it changes what a try measures on a weak link (the resends are part of what a real connection
  from the sync application goes through). Whether it would affect late refusals at all is unknown, because their cause
  is unknown.
- **Stop at the first miss.** That is faster, but a weak link that loses one try would read as dead, and telling "dead"
  from "answers some of the time" is why the series exists.

**Why the 80-second budget.** The contract allows up to 20 tries. At 5 seconds a try, a weak link whose misses never come
two in a row could keep a 20-try series going for 105.7 s (worked out). That is past the agent's 90-second limit for the
whole operation (`OperationRunner.DefaultTimeout`), which would end it with no output at all. The budget stops the series
early and still returns the tries it made. Nothing in the product asks for more than 5 tries today (the diagnosis asks for
5, the watch link for 3), and 5 tries always fit inside it (26.2 s worst case).

**Cost.**

- **5 seconds is not a demonstrated bound.** The late refusal was intermittent, not a fixed delay, and its cause is not
  measured. If it can take longer than 5 seconds, a closed port on Windows can still read as "No answer", and the
  assertion that is now strict on every platform can fail on Windows again. Getting "refused" out of a closed port on
  Windows is the point of this change, so the next Windows runs are the evidence. What would measure it: time each
  refused connection on the Windows runner (a series against a closed loopback port, printing each try's duration and
  outcome) over many runs, and set the limit from that distribution.
- A weak link is reported as "not answering" when two tries in a row each fail within 5 seconds, even if a later try would
  have connected. Each try already includes the system's own resends of the opening packet, so this needs every packet of
  two tries to be lost.
- A link that dies part way through stops after two misses. The output still shows how many of the tries connected.
- A sync cabinet that is completely silent still takes the diagnosis past one minute: a 10-request ping series that gets no
  replies takes 20.9 s (worked out), and the four port series take 41.2 s, before the gateway and DNS tests. Before this
  change the same case took 20.9 + 44.8 s. Recorded as a follow-up; not fixed here.

**Contract.** `statistics` description in `network.test.schema.json` updated; the shape is unchanged (`sent` was already
1 to 20). The server already reads `sent` as "tries made" ("received of sent connected", `network-findings.ts`).

**Proof.**

- `HelperTests.A_tcp_series_counts_every_connection_and_tells_a_dead_port_from_a_weak_one` is strict again on every
  platform. It requires "refused" and one try for a closed port.
- `A_tcp_series_ends_at_a_refusal_or_at_two_misses_in_a_row_and_nowhere_else` checks the stop rule over six try
  sequences.
- Four mutants of the rule were each caught by a failing test: three misses instead of two, one miss, no stop at a
  refusal, and a count that does not reset.
- No test on Linux can fail for the 2 s to 5 s change itself: a refusal on loopback comes back at once, so the strict
  assertion passes with either limit there. That change is exercised only on Windows.
- `A_tcp_series_never_starts_a_try_that_could_end_past_its_budget_and_the_budget_ends_before_the_operation_limit` checks
  the budget's edge and that it stays under the operation limit; both budget mutants were caught. That the loop consults
  the budget is not covered by a test: it would need a real series of more than 80 seconds.
- Agent Core suite: 791 passed on Linux.
- **On Windows:** the strict test passed in "Core tests on Windows" at `e8cd887` (job 136864014813). One run, not a bound.

---

## D2. Check the SQL Server Express installer before running it on CI: yes, built when Actions resumes (2026-11-01)

**Decision.** Before the Windows CI job runs the SQL Server Express installer as administrator, check that it is the file
Microsoft published. Two checks:

- its Authenticode signature is valid and signed by Microsoft;
- its SHA-256 matches a value pinned in the repository.

**What it is for.** The installer arrives through a Chocolatey package (`deploy/ci/windows-sqlserver.ps1`) and runs with
administrator rights on the runner that builds and tests the agent. A swapped package or download would run there with full
control, and could change test results or what the job builds. The check stops a tampered installer before it runs. It is
the same rule the repository already follows for actions, images and packages: pinned, not trusted by name
([supply-chain.md](supply-chain.md)). It protects CI only; nothing on a cabinet or the server is affected.

**Why not now.**

- The pinned hash has to come from the real file. This container cannot reach download.microsoft.com or
  community.chocolatey.org, so I cannot fetch the file to hash it or read the package's own install script.
- Checking the file before it runs means downloading it in our script instead of letting Chocolatey do it. That changes
  how the install works, and only a CI run can prove the change. Actions is on hold.

Writing it now would put an unproven change into the one CI step that took the longest to get working.

**Alternatives.**

- **Signature check only.** It needs no stored hash, but any Microsoft-signed file would pass, including another version.
- **Hash only.** This breaks silently if Microsoft re-publishes the file.

Both together cover both cases.

**Status.** Decided, not built. Tracked as open in [09-open-decisions.md](../spec/09-open-decisions.md) until it is built and
proven on CI; first item when Actions resumes.

---

## D3. Server tests stay at `--test-concurrency=2` (2026-11-01)

**Decision.** Keep running the server suite two test files at a time (`server/package.json`).

**Why.**

- The production server handles many requests at once. Running two files together exposes the same kind of contention: two
  writers on one table, a connection pool running out, ordering assumptions. The open `troubleshooting.test.ts` burst
  (a 500 followed by sign-in failures within a second) was found this way. A serial run would hide it, not fix it.
- Time: the suite took 18.6 and 20.1 minutes at concurrency 2 on CI (**measured**, jobs 124747977897 and 124747966648). How
  much longer a serial run takes has **not been measured**; it is expected to be longer, because the files mostly wait on
  the database.

**Alternatives.**

- **Serial.** Rejected because it hides real contention bugs.
- **Higher concurrency.** Not tried. CI has one SQL Server, and more parallel files would mean more lock waits, so
  failures that come from the test setup, not from the product.

**Cost.** The two tests that are not yet root-caused (the troubleshooting burst and the console-setup confirm) can fail a
run until they are fixed. Both now report their cause when they fail (remaining-phases.md, since folded into the plan, D150).

---

## D4. Windows CI gets SQL Server from a pinned Chocolatey package (2026-11-01, PR #132)

*Replaced by D203 (2026-12-08): the job now installs SQL Server 2025 Express from Microsoft's own download, checking each file's
signature; the Chocolatey package was 2022, which `migrate` refuses.*

**Decision.** When the runner has no `SQLEXPRESS` instance (windows-2025 images carry none), install
`sql-server-express` version `2022.16.0.1000` with Chocolatey. Then set mixed-mode sign-in, TCP 1433 and sa
(`deploy/ci/windows-sqlserver.ps1`).

**Why.** The platform's database is SQL Server, so the Windows end-to-end and upgrade steps need a real one on the runner.
Chocolatey is already on the runner image, and pinning the version makes every run install the same build.

**Alternatives.**

- **A SQL Server container.** Windows runners do not run the Linux SQL Server image.
- **Downloading from Microsoft directly.** That is the shape D2 will take, once it can be proven on CI.

**Proof.** Run 41281942671 at `b811d72` was green on both jobs (**measured**).

---

## D5. CI approvals pass `--baseline capture` (PR #132)

**Decision.** The CI enrollment steps approve their cabinet with `--baseline capture`.

**Why.** Since 8c-1 an approval must say what happens to the cabinet's configuration baseline. A fresh CI database has no
baseline to attach, so capturing one from the cabinet itself is the only choice that needs nothing prepared. It also
exercises the capture path on real Windows.

**Proof.** Green at `b811d72`.

---

## D6. Server test step limit: 40 minutes (PR #132)

**Decision.** `timeout-minutes: 40` on the server suite step. The step prints the failing tests at the end.

**Why.** The suite took 18.6 and 20.1 minutes (**measured**, see D3); two earlier runs were cancelled at the old 15-minute
limit. 40 minutes is about twice the slowest measured run. That leaves room for a slow runner while still stopping a hang
within the hour.

---

## D7. Windows upgrade step limit: 75 minutes (PR #132)

**Decision.** `timeout-minutes: 75` on the M7 upgrade step.

**Why.** Each rollout waits for the cabinet's next check-in (5 minutes). The step took 33 minutes without the
failed-upgrade case (**measured**, 2026-11-01). With all four cases it took 41 minutes at `b811d72` (**measured**, run
41281942671). 75 minutes is about 1.8 times the full measured run.

---

## D8. Database setup waits up to 300 seconds per statement (PR #132)

**Decision.** `requestTimeout: 300_000` in `deploy/database-setup.mjs`.

**Why.** Creating the database grows its log to 1 GB, and SQL Server writes out the whole file. On a slow or busy disk that
takes longer than the driver's default 15 seconds, and setup then failed half done. 300 seconds is a ceiling that still
stops a real hang; it is not a measured duration. This is one-off setup, so a long wait costs nothing in normal running.

---

## D9. Result outbox: each pending result gets a strictly later write time (PR #132)

**Decision.** `ResultOutbox.StampPending` sets each pending result file's write time to the clock's time, or to 1 ms after
the previous stamp when the clock has not moved on.

**Why.** After a restart the agent sends pending results in the order of their write times. Two results written within the
file system's time resolution, or under a frozen clock, could come back out of order. A result put back in the queue also
kept its old delivery time, which would have sent it first. A file system that refuses the change leaves the time it had:
the result is still sent, only perhaps out of order.

**Alternative.** A sequence number in the file name. Rejected because it changes the on-disk format, and pending files from
an older agent would need migrating.

**Proof.** Frozen-clock and re-queue tests in the agent Core suite.

---

## D10. The code is what gets you into the platform, not a toll on each write (2026-11-13)

**Decision.** The operator command line signs in the way the console does: `platform-admin sign-in --as <username> --password <their password>
[--code <6 digits>]` establishes one session, kept in a file only that person can read (`~/.cabinet-cli/session`, mode 0600, overridable with
`CABINET_CLI_SESSION_FILE`), and every later command takes `--as <username>` alone. A per-command `--code` still works and is still checked
exactly as before. `sign-out` ends the session on the server as well as deleting the file. Removing the console's per-action step-up for writes
follows the same policy in its own change.

**Why.** The owner's instruction, 2026-11-13: all writes should not need the code; a code is what gets you into the platform. Until now every
write at the command line demanded a fresh one-use code, so a full sweep of one cabinet (38 reads, ~35 writes, 8 checks that need an Admin's
approved-programs list) would have needed roughly 70 codes from a person, and the platform's own testing depended on somebody sitting at an
authenticator.

**What still holds.** A person is named by their own credential, not by shell access. Both proofs are that person's; role checks are unchanged;
a session is the console's own session row, so it expires on the same idle and absolute windows, a locked account cannot act, an account with no
authenticator set up or one still holding a temporary password cannot sign in from the command line at all, `sign-out` deletes the session row,
and every authorisation is audited as `cli.authenticate` with `proof: "session"` or `"authenticator"`.

**Residual risk.** Whoever holds the file can act as that person until the session expires or is ended — the same exposure as a stolen browser
session. That is why the file is 0600, the session is as short-lived as a browser one, and every command it authorises is on the audit chain
with its proof named.

**Proof.** `server/test/cli-authority.test.ts`: a signed-in person's later command needs no code and is audited with `proof: "session"`; a
session cannot authorise a command for somebody else; the wrong password or the wrong code signs nobody in and leaves no file behind;
`sign-out` ends the session on the server, so a copy of the file is worth nothing; an account with no authenticator set up, and one still
holding a temporary password, cannot sign in. All six are red with `src/cli.ts` and `src/auth/cli-session.ts` reverted.

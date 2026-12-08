# Console permissions

`server/src/reference.ts` writes this file from the route files in `server/src/console-api`. Do not edit it by hand: run `npm run reference` in `server`. CI fails when this file and the code disagree.

Every check is made on the server; the console hides what a role cannot use, but that is never the protection. Roles rank Tier 1,
Tier 2, Admin, and a route open to a role is open to every role above it. A route open without signing in says what protects it
instead.

| Who may call it | Routes |
|---|---|
| Tier 1 | 133 |
| Tier 1, holding `runRollouts` | 8 |
| Tier 2 | 26 |
| Admin | 131 |
| Anyone signed in | 7 |
| a site installer's token, which expires and is used up | 1 |
| anyone: any other API path answers not found | 1 |
| anyone: says only whether the server is up | 1 |
| anyone: the console's own files, registered only when the console is built | 1 |
| anyone: this is the sign-in, limited per account and per address | 1 |

## Abilities

What an Admin can grant a person of any role, for every client or for named ones. An Admin holds every ability. Where the route
does not name one, the service behind a rollout, an action run, a package send or an approval checks it, for the clients the work
reaches.

| Ability | Shown as |
|---|---|
| `runRollouts` | Run rollouts |
| `configureCabinets` | Configure cabinets |
| `changeRoles` | Change roles and hand over sync |
| `sendPackages` | Send library packages |
| `runReadActions` | Run read actions |
| `runChangeActions` | Run change actions |
| `runHighActions` | Run high-risk actions |
| `runSqlReads` | Run SQL reads |
| `runSqlChanges` | Run SQL changes |
| `skipApprovalChange` | Run changes without approval |
| `skipApprovalHigh` | Run high-risk work without approval |

## Routes

| Method | Path | Who may call it | File |
|---|---|---|---|
| GET | `/*` | anyone: the console's own files, registered only when the console is built | server.ts |
| ALL | `/api/*` | anyone: any other API path answers not found | server.ts |
| POST | `/api/action-runs` | Tier 1 | action-run-routes.ts |
| GET | `/api/action-runs/:id` | Tier 1 | action-run-routes.ts |
| GET | `/api/actions` | Tier 1 | action-run-routes.ts |
| GET | `/api/admin/actions` | Admin | action-routes.ts |
| POST | `/api/admin/actions` | Admin | action-routes.ts |
| GET | `/api/admin/actions/:id` | Admin | action-routes.ts |
| POST | `/api/admin/actions/:id/decide` | Admin | action-routes.ts |
| POST | `/api/admin/actions/:id/retire` | Admin | action-routes.ts |
| GET | `/api/admin/actions/catalog` | Admin | action-routes.ts |
| GET | `/api/admin/agent-package` | Admin | setup-routes.ts |
| GET | `/api/admin/approved-apps` | Tier 1 | service-routes.ts |
| PUT | `/api/admin/approved-apps` | Admin | service-routes.ts |
| POST | `/api/admin/approved-apps/pending/discard` | Admin | service-routes.ts |
| POST | `/api/admin/approved-apps/signature` | Admin | service-routes.ts |
| GET | `/api/admin/approved-apps/to-sign` | Admin | service-routes.ts |
| GET | `/api/admin/audit` | Admin | manage-routes.ts |
| POST | `/api/admin/audit/verify` | Admin | manage-routes.ts |
| GET | `/api/admin/bootstrap-tokens` | Admin | admin-routes.ts |
| POST | `/api/admin/bootstrap-tokens` | Admin | admin-routes.ts |
| POST | `/api/admin/bootstrap-tokens/:id/revoke` | Admin | admin-routes.ts |
| PUT | `/api/admin/cabinets/:id/in-office` | Admin | upgrade-routes.ts |
| PUT | `/api/admin/cabinets/:id/name` | Admin | manage-routes.ts |
| POST | `/api/admin/cabinets/:id/revoke` | Admin | admin-routes.ts |
| PUT | `/api/admin/cabinets/:id/role` | Admin | manage-routes.ts |
| PUT | `/api/admin/cabinets/:id/sync-address` | Admin | manage-routes.ts |
| PUT | `/api/admin/cabinets/:id/sync-cabinet` | Admin | manage-routes.ts |
| GET | `/api/admin/clients` | Admin | manage-routes.ts |
| POST | `/api/admin/clients` | Admin | manage-routes.ts |
| PUT | `/api/admin/clients/:id` | Admin | manage-routes.ts |
| POST | `/api/admin/clients/:id/remove` | Admin | manage-routes.ts |
| POST | `/api/admin/clients/:id/writes` | Admin | write-routes.ts |
| PUT | `/api/admin/demo` | Admin | demo-routes.ts |
| GET | `/api/admin/disabled-services` | Tier 1 | service-routes.ts |
| PUT | `/api/admin/disabled-services` | Admin | service-routes.ts |
| GET | `/api/admin/disk-thresholds` | Tier 1 | disk-routes.ts |
| PUT | `/api/admin/disk-thresholds` | Admin | disk-routes.ts |
| POST | `/api/admin/enforcement/assemble` | Admin | service-routes.ts |
| PUT | `/api/admin/enforcement/mode` | Admin | enforcement-routes.ts |
| GET | `/api/admin/enforcement/standards` | Tier 1 | enforcement-routes.ts |
| GET | `/api/admin/enforcement/to-sign` | Admin | service-routes.ts |
| GET | `/api/admin/enrollments` | Admin | admin-routes.ts |
| POST | `/api/admin/enrollments/:id/approve` | Admin | admin-routes.ts |
| GET | `/api/admin/enrollments/:id/baseline` | Admin | admin-routes.ts |
| POST | `/api/admin/enrollments/:id/reject` | Admin | admin-routes.ts |
| GET | `/api/admin/enrollments/:id/site-policies` | Admin | admin-routes.ts |
| POST | `/api/admin/enrollments/approve-batch` | Admin | admin-routes.ts |
| GET | `/api/admin/firewall-policy` | Tier 1 | firewall-routes.ts |
| PUT | `/api/admin/firewall-policy` | Admin | firewall-routes.ts |
| GET | `/api/admin/fleet-safety` | Admin | manage-routes.ts |
| POST | `/api/admin/import` | Admin | manage-routes.ts |
| POST | `/api/admin/import/preview` | Admin | manage-routes.ts |
| POST | `/api/admin/installer` | Admin | setup-routes.ts |
| POST | `/api/admin/issue-types` | Admin | manage-routes.ts |
| PUT | `/api/admin/issue-types/:id` | Admin | manage-routes.ts |
| GET | `/api/admin/notification-routes` | Admin | manage-routes.ts |
| POST | `/api/admin/notification-routes` | Admin | manage-routes.ts |
| POST | `/api/admin/notification-routes/:id/remove` | Admin | manage-routes.ts |
| POST | `/api/admin/notification-routes/:id/test` | Admin | manage-routes.ts |
| GET | `/api/admin/online` | Admin | manage-routes.ts |
| POST | `/api/admin/package-rollouts` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| GET | `/api/admin/packages` | Admin | write-routes.ts |
| POST | `/api/admin/packages` | Admin | write-routes.ts |
| POST | `/api/admin/packages/:id/approve` | Admin | write-routes.ts |
| PUT | `/api/admin/packages/:id/content` | Admin | write-routes.ts |
| POST | `/api/admin/packages/:id/retire` | Admin | write-routes.ts |
| GET | `/api/admin/releases` | Admin | upgrade-routes.ts |
| POST | `/api/admin/releases` | Admin | upgrade-routes.ts |
| PUT | `/api/admin/releases/:version/package` | Admin | upgrade-routes.ts |
| GET | `/api/admin/rollouts` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| POST | `/api/admin/rollouts` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| GET | `/api/admin/rollouts/:id` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| POST | `/api/admin/rollouts/:id/pause` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| POST | `/api/admin/rollouts/:id/resume` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| POST | `/api/admin/rollouts/:id/stop` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| GET | `/api/admin/security-alerts` | Admin | manage-routes.ts |
| POST | `/api/admin/security-alerts/:id/resolve` | Admin | manage-routes.ts |
| GET | `/api/admin/security-alerts/summary` | Admin | manage-routes.ts |
| GET | `/api/admin/settings` | Admin | manage-routes.ts |
| PUT | `/api/admin/settings` | Admin | manage-routes.ts |
| GET | `/api/admin/setup` | Admin | setup-routes.ts |
| GET | `/api/admin/sign-ins` | Admin | manage-routes.ts |
| POST | `/api/admin/sites` | Admin | manage-routes.ts |
| PUT | `/api/admin/sites/:id` | Admin | manage-routes.ts |
| POST | `/api/admin/sites/:id/remove` | Admin | manage-routes.ts |
| GET | `/api/admin/suppressions` | Admin | manage-routes.ts |
| POST | `/api/admin/suppressions` | Admin | manage-routes.ts |
| POST | `/api/admin/suppressions/:id/renew` | Admin | manage-routes.ts |
| GET | `/api/admin/system-health` | Admin | manage-routes.ts |
| GET | `/api/admin/upgrade-candidates` | Tier 1, holding `runRollouts` | upgrade-routes.ts |
| GET | `/api/admin/users` | Admin | manage-routes.ts |
| POST | `/api/admin/users` | Admin | manage-routes.ts |
| PUT | `/api/admin/users/:id` | Admin | manage-routes.ts |
| GET | `/api/admin/users/:id/activity` | Admin | manage-routes.ts |
| POST | `/api/admin/users/:id/delete` | Admin | manage-routes.ts |
| GET | `/api/admin/users/:id/grants` | Admin | manage-routes.ts |
| PUT | `/api/admin/users/:id/grants` | Admin | manage-routes.ts |
| POST | `/api/admin/users/:id/reactivate` | Admin | manage-routes.ts |
| POST | `/api/admin/users/:id/reset-authenticator` | Admin | manage-routes.ts |
| POST | `/api/admin/users/:id/reset-password` | Admin | manage-routes.ts |
| POST | `/api/admin/users/:id/resume-writes` | Admin | manage-routes.ts |
| GET | `/api/admin/watched-services` | Tier 1 | service-routes.ts |
| PUT | `/api/admin/watched-services` | Admin | service-routes.ts |
| POST | `/api/admin/writes` | Admin | write-routes.ts |
| GET | `/api/alerts` | Tier 1 | alert-routes.ts |
| GET | `/api/alerts/:id` | Tier 1 | alert-routes.ts |
| POST | `/api/alerts/:id/claim` | Tier 1 | alert-routes.ts |
| POST | `/api/alerts/:id/resolve` | Tier 1 | alert-routes.ts |
| GET | `/api/alerts/offline` | Tier 1 | alert-routes.ts |
| GET | `/api/alerts/summary` | Tier 1 | alert-routes.ts |
| GET | `/api/approvals` | Tier 1 | approval-routes.ts |
| GET | `/api/approvals/:id` | Tier 1 | approval-routes.ts |
| POST | `/api/approvals/:id/decide` | Tier 2 | approval-routes.ts |
| POST | `/api/auth/confirm-password` | Tier 1 | auth-routes.ts |
| POST | `/api/auth/login` | anyone: this is the sign-in, limited per account and per address | auth-routes.ts |
| POST | `/api/auth/logout` | Anyone signed in | auth-routes.ts |
| GET | `/api/auth/me` | Anyone signed in | auth-routes.ts |
| POST | `/api/auth/password` | Anyone signed in | auth-routes.ts |
| GET | `/api/auth/sign-ins` | Anyone signed in | auth-routes.ts |
| POST | `/api/auth/step-up` | Tier 1 | auth-routes.ts |
| POST | `/api/auth/totp` | Anyone signed in | auth-routes.ts |
| GET | `/api/auth/totp/setup` | Anyone signed in | auth-routes.ts |
| POST | `/api/auth/totp/setup` | Anyone signed in | auth-routes.ts |
| POST | `/api/auth/tour-complete` | Tier 1 | auth-routes.ts |
| GET | `/api/baselines` | Tier 1 | baseline-routes.ts |
| GET | `/api/baselines/:id` | Tier 1 | baseline-routes.ts |
| POST | `/api/baselines/capture` | Tier 2 | baseline-routes.ts |
| POST | `/api/baselines/drafts` | Tier 2 | baseline-routes.ts |
| POST | `/api/baselines/import` | Tier 2 | baseline-routes.ts |
| GET | `/api/baselines/versions/:id` | Tier 1 | baseline-routes.ts |
| PUT | `/api/baselines/versions/:id` | Tier 2 | baseline-routes.ts |
| POST | `/api/baselines/versions/:id/approve` | Admin | baseline-routes.ts |
| POST | `/api/baselines/versions/:id/propose` | Tier 2 | baseline-routes.ts |
| POST | `/api/baselines/versions/:id/reject` | Admin | baseline-routes.ts |
| POST | `/api/baselines/versions/:id/withdraw` | Tier 2 | baseline-routes.ts |
| GET | `/api/bulk/firewall-policy` | Tier 1 | firewall-routes.ts |
| POST | `/api/bulk/firewall-policy` | Tier 1 | firewall-routes.ts |
| GET | `/api/cabinet-diagnoses/:id` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/cabinets/:id/action-runs` | Tier 1 | action-run-routes.ts |
| POST | `/api/cabinets/:id/app-control` | Tier 2 | control-routes.ts |
| GET | `/api/cabinets/:id/approved-apps` | Tier 1 | service-routes.ts |
| PUT | `/api/cabinets/:id/approved-apps` | Admin | service-routes.ts |
| POST | `/api/cabinets/:id/approved-apps/pending/discard` | Admin | service-routes.ts |
| POST | `/api/cabinets/:id/approved-apps/signature` | Admin | service-routes.ts |
| GET | `/api/cabinets/:id/approved-apps/to-sign` | Admin | service-routes.ts |
| GET | `/api/cabinets/:id/baseline` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/commands` | Tier 1 | fleet-routes.ts |
| POST | `/api/cabinets/:id/commands` | Tier 1 | fleet-routes.ts |
| GET | `/api/cabinets/:id/compare-healthy` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/condition` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/config` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/config-changes` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/config-history` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/crash-incident` | Tier 1 | crash-routes.ts |
| GET | `/api/cabinets/:id/crashes` | Tier 1 | crash-routes.ts |
| GET | `/api/cabinets/:id/diagnose` | Tier 1 | troubleshoot-routes.ts |
| POST | `/api/cabinets/:id/diagnose` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/cabinets/:id/diagnose/network` | Tier 1 | diagnose-routes.ts |
| POST | `/api/cabinets/:id/diagnose/network` | Tier 1 | diagnose-routes.ts |
| GET | `/api/cabinets/:id/disabled-services` | Tier 1 | service-routes.ts |
| PUT | `/api/cabinets/:id/disabled-services` | Tier 2 | service-routes.ts |
| GET | `/api/cabinets/:id/disk-thresholds` | Tier 1 | disk-routes.ts |
| PUT | `/api/cabinets/:id/disk-thresholds` | Admin | disk-routes.ts |
| GET | `/api/cabinets/:id/drift` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/enforcement` | Tier 1 | service-routes.ts |
| POST | `/api/cabinets/:id/enforcement/discard` | Admin | service-routes.ts |
| PUT | `/api/cabinets/:id/enforcement/mode` | Admin | enforcement-routes.ts |
| POST | `/api/cabinets/:id/enforcement/signature` | Admin | service-routes.ts |
| GET | `/api/cabinets/:id/events` | Tier 1 | alert-routes.ts |
| GET | `/api/cabinets/:id/evidence` | Tier 1 | crash-routes.ts |
| POST | `/api/cabinets/:id/evidence/encrypted` | Tier 1 | crash-routes.ts |
| GET | `/api/cabinets/:id/firewall-history` | Tier 1 | write-routes.ts |
| GET | `/api/cabinets/:id/firewall-policy` | Tier 1 | firewall-routes.ts |
| GET | `/api/cabinets/:id/health` | Tier 1 | reading-routes.ts |
| GET | `/api/cabinets/:id/incidents` | Tier 1 | incident-routes.ts |
| GET | `/api/cabinets/:id/incidents/:incidentId` | Tier 1 | incident-routes.ts |
| GET | `/api/cabinets/:id/notes` | Tier 1 | troubleshoot-routes.ts |
| POST | `/api/cabinets/:id/notes` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/cabinets/:id/readings` | Tier 1 | reading-routes.ts |
| GET | `/api/cabinets/:id/readings/:operation` | Tier 1 | reading-routes.ts |
| PUT | `/api/cabinets/:id/scanner` | Tier 2 | fleet-routes.ts |
| GET | `/api/cabinets/:id/scanner-history` | Tier 1 | crash-routes.ts |
| GET | `/api/cabinets/:id/setting-origins` | Tier 1 | fleet-routes.ts |
| GET | `/api/cabinets/:id/since-healthy` | Tier 1 | baseline-routes.ts |
| GET | `/api/cabinets/:id/summary` | Tier 1 | reading-routes.ts |
| GET | `/api/cabinets/:id/time` | Tier 1 | fleet-routes.ts |
| GET | `/api/cabinets/:id/timeline` | Tier 1 | crash-routes.ts |
| GET | `/api/cabinets/:id/usb-power` | Tier 1 | fleet-routes.ts |
| GET | `/api/cabinets/:id/watched-services` | Tier 1 | service-routes.ts |
| PUT | `/api/cabinets/:id/watched-services` | Tier 2 | service-routes.ts |
| GET | `/api/clients/:id/approved-apps` | Tier 1 | service-routes.ts |
| PUT | `/api/clients/:id/approved-apps` | Admin | service-routes.ts |
| POST | `/api/clients/:id/approved-apps/pending/discard` | Admin | service-routes.ts |
| POST | `/api/clients/:id/approved-apps/signature` | Admin | service-routes.ts |
| GET | `/api/clients/:id/approved-apps/to-sign` | Admin | service-routes.ts |
| PUT | `/api/clients/:id/clock-tolerance` | Tier 2 | fleet-routes.ts |
| GET | `/api/clients/:id/disabled-services` | Tier 1 | service-routes.ts |
| PUT | `/api/clients/:id/disabled-services` | Tier 2 | service-routes.ts |
| PUT | `/api/clients/:id/disk-thresholds` | Admin | disk-routes.ts |
| PUT | `/api/clients/:id/enforcement/mode` | Admin | enforcement-routes.ts |
| PUT | `/api/clients/:id/fingerprint-scanner` | Admin | service-routes.ts |
| GET | `/api/clients/:id/firewall-policy` | Tier 1 | firewall-routes.ts |
| PUT | `/api/clients/:id/firewall-policy` | Admin | firewall-routes.ts |
| PUT | `/api/clients/:id/scanner` | Tier 2 | fleet-routes.ts |
| PUT | `/api/clients/:id/sync-ports` | Admin | fleet-routes.ts |
| PUT | `/api/clients/:id/time-zone` | Tier 2 | fleet-routes.ts |
| GET | `/api/clients/:id/usb-power` | Tier 1 | fleet-routes.ts |
| PUT | `/api/clients/:id/usb-power` | Admin | fleet-routes.ts |
| GET | `/api/clients/:id/watched-services` | Tier 1 | service-routes.ts |
| PUT | `/api/clients/:id/watched-services` | Tier 2 | service-routes.ts |
| GET | `/api/commands/:id` | Tier 1 | fleet-routes.ts |
| GET | `/api/crash-signatures` | Tier 1 | crash-routes.ts |
| GET | `/api/crash-signatures/report` | Tier 1 | crash-routes.ts |
| GET | `/api/demo` | Tier 1 | demo-routes.ts |
| GET | `/api/demo/walkthrough` | Tier 1 | demo-routes.ts |
| POST | `/api/diagnose/network` | Tier 1 | diagnose-routes.ts |
| GET | `/api/diagnose/network/batches/:id` | Tier 1 | diagnose-routes.ts |
| GET | `/api/diagnoses/:id` | Tier 1 | diagnose-routes.ts |
| GET | `/api/events/:id` | Tier 1 | alert-routes.ts |
| GET | `/api/events/lookup` | Tier 1 | alert-routes.ts |
| GET | `/api/fleet-operations/cabinets` | Tier 1 | fleet-ops-routes.ts |
| GET | `/api/fleet-operations/jobs` | Tier 1 | fleet-ops-routes.ts |
| POST | `/api/fleet-operations/jobs` | Tier 1 | fleet-ops-routes.ts |
| GET | `/api/fleet-operations/jobs/:id` | Tier 1 | fleet-ops-routes.ts |
| POST | `/api/fleet-operations/jobs/:id/cancel` | Tier 1 | fleet-ops-routes.ts |
| POST | `/api/fleet-operations/preview` | Tier 1 | fleet-ops-routes.ts |
| GET | `/api/fleet-operations/sites` | Tier 1 | fleet-ops-routes.ts |
| GET | `/api/fleet-patterns` | Tier 1 | crash-routes.ts |
| GET | `/api/fleet-patterns/:id` | Tier 1 | crash-routes.ts |
| GET | `/api/fleet/cabinets/:id` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/clients` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/clients/:id` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/compatibility` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/differences` | Tier 1 | baseline-routes.ts |
| GET | `/api/fleet/differences/group` | Tier 1 | baseline-routes.ts |
| GET | `/api/fleet/first-cabinet` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/search` | Tier 1 | fleet-routes.ts |
| GET | `/api/fleet/sites/:id` | Tier 1 | fleet-routes.ts |
| GET | `/api/health` | anyone: says only whether the server is up | server.ts |
| GET | `/api/incidents/crashes` | Tier 1 | crash-routes.ts |
| GET | `/api/incidents/open` | Tier 1 | incident-routes.ts |
| GET | `/api/install/package` | a site installer's token, which expires and is used up | setup-routes.ts |
| GET | `/api/issues` | Tier 1 | alert-routes.ts |
| GET | `/api/issues/:id/resolutions` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/known-fixes` | Tier 1 | known-fix-routes.ts |
| POST | `/api/known-fixes` | Tier 1 | known-fix-routes.ts |
| POST | `/api/known-fixes/:id/approve` | Tier 1 | known-fix-routes.ts |
| POST | `/api/known-fixes/:id/reject` | Tier 1 | known-fix-routes.ts |
| POST | `/api/known-fixes/:id/remove` | Tier 2 | known-fix-routes.ts |
| GET | `/api/known-fixes/review` | Tier 1 | known-fix-routes.ts |
| GET | `/api/known-fixes/summary` | Tier 1 | known-fix-routes.ts |
| GET | `/api/me/abilities` | Tier 1 | manage-routes.ts |
| POST | `/api/notes/:id/redact` | Admin | troubleshoot-routes.ts |
| GET | `/api/packages` | Tier 1 | write-routes.ts |
| GET | `/api/readings/search` | Tier 1 | reading-routes.ts |
| GET | `/api/reports/activity` | Tier 1 | report-routes.ts |
| GET | `/api/rules` | Tier 1 | alert-routes.ts |
| POST | `/api/rules` | Tier 2 | alert-routes.ts |
| POST | `/api/rules/:id/approve` | Admin | alert-routes.ts |
| POST | `/api/rules/:id/disable` | Admin | alert-routes.ts |
| GET | `/api/rules/:id/history` | Tier 1 | alert-routes.ts |
| POST | `/api/rules/:id/reject` | Admin | alert-routes.ts |
| POST | `/api/rules/:id/rollback` | Admin | alert-routes.ts |
| POST | `/api/rules/preview` | Tier 2 | alert-routes.ts |
| GET | `/api/runbooks` | Tier 1 | troubleshoot-routes.ts |
| POST | `/api/runbooks` | Tier 2 | troubleshoot-routes.ts |
| POST | `/api/runbooks/:id/approve` | Admin | troubleshoot-routes.ts |
| POST | `/api/runbooks/:id/reject` | Admin | troubleshoot-routes.ts |
| POST | `/api/runbooks/:id/retire` | Admin | troubleshoot-routes.ts |
| GET | `/api/runbooks/overview` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/settings/clock-tolerance` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/clock-tolerance` | Admin | fleet-routes.ts |
| GET | `/api/settings/drawer-addresses` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/drawer-addresses` | Admin | fleet-routes.ts |
| GET | `/api/settings/scanner` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/scanner` | Admin | fleet-routes.ts |
| GET | `/api/settings/sync-ports` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/sync-ports` | Admin | fleet-routes.ts |
| GET | `/api/settings/time-zone` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/time-zone` | Admin | fleet-routes.ts |
| GET | `/api/settings/usb-power` | Tier 1 | fleet-routes.ts |
| PUT | `/api/settings/usb-power` | Admin | fleet-routes.ts |
| GET | `/api/sites/:id/approved-apps` | Tier 1 | service-routes.ts |
| PUT | `/api/sites/:id/approved-apps` | Admin | service-routes.ts |
| POST | `/api/sites/:id/approved-apps/pending/discard` | Admin | service-routes.ts |
| POST | `/api/sites/:id/approved-apps/signature` | Admin | service-routes.ts |
| GET | `/api/sites/:id/approved-apps/to-sign` | Admin | service-routes.ts |
| PUT | `/api/sites/:id/clock-tolerance` | Tier 2 | fleet-routes.ts |
| GET | `/api/sites/:id/disabled-services` | Tier 1 | service-routes.ts |
| PUT | `/api/sites/:id/disabled-services` | Tier 2 | service-routes.ts |
| PUT | `/api/sites/:id/disk-thresholds` | Admin | disk-routes.ts |
| PUT | `/api/sites/:id/enforcement/mode` | Admin | enforcement-routes.ts |
| GET | `/api/sites/:id/firewall-policy` | Tier 1 | firewall-routes.ts |
| PUT | `/api/sites/:id/firewall-policy` | Admin | firewall-routes.ts |
| PUT | `/api/sites/:id/network-baseline` | Tier 2 | fleet-routes.ts |
| PUT | `/api/sites/:id/scanner` | Tier 2 | fleet-routes.ts |
| GET | `/api/sites/:id/standards` | Tier 1 | fleet-routes.ts |
| POST | `/api/sites/:id/standards/apply` | Admin | fleet-routes.ts |
| PUT | `/api/sites/:id/sync` | Admin | fleet-routes.ts |
| PUT | `/api/sites/:id/time-zone` | Tier 2 | fleet-routes.ts |
| GET | `/api/sites/:id/usb-power` | Tier 1 | fleet-routes.ts |
| PUT | `/api/sites/:id/usb-power` | Admin | fleet-routes.ts |
| GET | `/api/sites/:id/watched-services` | Tier 1 | service-routes.ts |
| PUT | `/api/sites/:id/watched-services` | Tier 2 | service-routes.ts |
| GET | `/api/stream` | Tier 1 | server.ts |
| GET | `/api/trends/errors` | Tier 1 | troubleshoot-routes.ts |
| POST | `/api/trends/refresh` | Admin | troubleshoot-routes.ts |
| GET | `/api/triage` | Tier 1 | troubleshoot-routes.ts |
| GET | `/api/writes/status` | Tier 1 | write-routes.ts |

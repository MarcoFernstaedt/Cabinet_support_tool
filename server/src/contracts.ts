// Runtime validation against the shared JSON Schema contracts.
// Every agent and console input passes through one of these validators before
// any other code touches it (CLAUDE.md).
import { createAjv, readCatalog, ref } from "@mashura/cabinet-contracts/load";
import type {
  OpaqueSessionTransportFrame as SessionFrame,
  SessionOpen, PermissionGrant, SessionControl,
  BulkFirewallPolicy,
  BulkScope,
  CatalogEntry,
  ConfirmPassword,
  FirewallPolicy,
  WatchedServices,
  DisabledServices,
  EnforcementMode,
  EnforcementSign,
  EnforcementAssemble,
  DiskThresholds,
  DrawerAddresses,
  ApprovedApps,
  ApprovedListSign,
  AppControl,
  DemoMode,
  CrashQuery,
  CrashSignatureQuery,
  IncidentQuery,
  OpenIncidentsQuery,
  EvidenceExport,
  HealthQuery,
  SystemHealthQuery,
  DriveHealthReport,
  ReadingSearch,
  Command,
  CommandsResponse,
  EnrollRequest,
  EnrollResponse,
  EnrollStatus,
  Event,
  EventBatch,
  Heartbeat,
  OperationName,
  OperationTypes,
  RenewRequest,
  RenewResponse,
  Result,
  ServerAck,
  LoginRequest,
  CodeRequest,
  PasswordChange,
  StepUpRequest,
  CommandRequest,
  ScannerSettings,
  ApproveEnrollment,
  ApproveEnrollmentBaseline,
  StepUpOnly, InstallerRequest, InstallPackageQuery, ApproveEnrollmentBatch, SiteStandardsApply, FleetImport,
  HeartbeatResponse,
  UserCreate,
  UserReactivate,
  UsersQuery,
  UserUpdate,
  UserGrantsSet,
  ApprovalDecide,
  ActionDecide,
  ActionRun,
  ActionPropose,
  NameChange,
  NotificationRouteCreate,
  SiteCreate,
  CabinetRole,
  CabinetSyncCabinet,
  CabinetSyncAddress,
  UsbSuspendPolicy,
  ClientScanner,
  SiteTimeZone,
  ClockTolerance,
  SiteNetworkBaseline,
  NetworkDiagnosisStart,
  FleetJob,
  FleetPreview,
  FleetCabinetsQuery,
  SitePageQuery,
  IssueType,
  PlatformSettings,
  AuditFilter,
  SecurityAlertFilter,
  SignInFilter,
  SecurityAlertResolve,
  SuppressionCreate,
  SymptomMatch,
  RulePreview,
  RuleProposal,
  RuleRollback,
  AlertResolve,
  KnownFixCreate,
  KnownFixQuery,
  ActivityReportQuery,
  KnownFixReject,
  AlertFilter,
  EventLookup,
  FleetSearch,
  RuleFilter,
  PackageUpload,
  WritePause,
  UpgradeKeys,
  ApprovedList,
  ApprovedListKeys,
  ApprovedListSignature,
  EnforcementPolicy,
  EnforcementPolicySignature,
  UpgradeManifest,
  UpgradeSignature,
  UpgradeStatus,
  UpdateResponse,
  ReleaseCreate,
  PackageRolloutStart,
  RolloutStart,
  CabinetInOffice,
  SyncPorts,
  CaseNoteCreate,
  CaseNoteRedact,
  CaseNoteQuery,
  RunbookPropose,
  RunbookQuery,
  TriageQuery,
  ErrorTrendQuery,
  BaselineCapture,
  BaselineDecision,
  BaselineDraft,
  BaselineImport,
  BaselineUpdate,
  BaselinesQuery,
  CabinetHistoryQuery,
  ConfigUpload,
  FleetDifferencesQuery,
  FleetDifferenceGroupQuery,
  DiagnosticModule,
  CapabilityRegistry,
} from "@mashura/cabinet-contracts/types";

export type * from "@mashura/cabinet-contracts/types";

/** One validation problem: where it is and what rule failed. Never the submitted value. */
export interface ContractIssue {
  path: string;
  rule: string;
}

export class ContractError extends Error {
  readonly schema: string;
  readonly issues: readonly ContractIssue[];
  constructor(schema: string, issues: readonly ContractIssue[]) {
    super(`Input does not match ${schema}`);
    this.name = "ContractError";
    this.schema = schema;
    this.issues = issues;
  }
}

const ajv = createAjv();

export interface Validator<T> {
  /** Type guard: true when data matches the schema. */
  is(data: unknown): data is T;
  /** Returns the data typed, or throws ContractError. */
  parse(data: unknown): T;
}

function validator<T>(name: string, id: string): Validator<T> {
  const check = ajv.getSchema(id);
  if (!check) throw new Error(`Contract schema not found: ${id}`);
  return {
    is: (data: unknown): data is T => check(data) === true,
    parse(data: unknown): T {
      if (check(data) === true) return data as T;
      // Report locations and failed keywords only. Values could be secrets
      // (bootstrap tokens) or hostile payloads, so they are never echoed.
      const issues = (check.errors ?? []).slice(0, 20).map(e => ({ path: e.instancePath || "/", rule: e.keyword }));
      throw new ContractError(name, issues);
    },
  };
}

const envelope = (file: string) => ref(`envelopes/${file}.schema.json`);

export const envelopes = {
  sshTransportData: validator<{ data: string }>("ssh-transport-data", ref("envelopes/ssh-transport-data.schema.json")),
  sessionControl: validator<SessionControl>("session-control", envelope("session-control")),
  sessionFrame: validator<SessionFrame>("session-frame", envelope("session-frame")),
  command: validator<Command>("command", envelope("command")),
  result: validator<Result>("result", envelope("result")),
  event: validator<Event>("event", envelope("event")),
  eventBatch: validator<EventBatch>("event-batch", envelope("event-batch")),
  heartbeat: validator<Heartbeat>("heartbeat", envelope("heartbeat")),
  serverAck: validator<ServerAck>("server-ack", envelope("server-ack")),
  commandsResponse: validator<CommandsResponse>("commands-response", envelope("commands-response")),
  enrollRequest: validator<EnrollRequest>("enroll-request", envelope("enroll-request")),
  enrollResponse: validator<EnrollResponse>("enroll-response", envelope("enroll-response")),
  enrollStatus: validator<EnrollStatus>("enroll-status", envelope("enroll-status")),
  renewRequest: validator<RenewRequest>("renew-request", envelope("renew-request")),
  renewResponse: validator<RenewResponse>("renew-response", envelope("renew-response")),
  heartbeatResponse: validator<HeartbeatResponse>("heartbeat-response", envelope("heartbeat-response")),
  upgradeStatus: validator<UpgradeStatus>("upgrade-status", envelope("upgrade-status")),
  updateResponse: validator<UpdateResponse>("update-response", envelope("update-response")),
  configUpload: validator<ConfigUpload>("config-upload", envelope("config-upload")),
} as const;

/** The release files (docs/spec/07-upgrade-channel.md) and the keys they are checked against. */
export const releaseFiles = {
  manifest: validator<UpgradeManifest>("upgrade-manifest", ref("agent/upgrade-manifest.schema.json")),
  signature: validator<UpgradeSignature>("upgrade-signature", ref("agent/upgrade-signature.schema.json")),
  keys: validator<UpgradeKeys>("upgrade-keys", ref("agent/upgrade-keys.schema.json")),
} as const;

/** The signed approved list (docs/spec/09-open-decisions.md "Signing the approved list") and the keys it is checked against. */
export const approvedListFiles = {
  document: validator<ApprovedList>("approved-list", ref("agent/approved-list.schema.json")),
  signature: validator<ApprovedListSignature>("approved-list-signature", ref("agent/approved-list-signature.schema.json")),
  keys: validator<ApprovedListKeys>("approved-list-keys", ref("agent/approved-list-keys.schema.json")),
} as const;

/** The signed enforcement policy (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"), checked against the same list-signing keys as the approved list. */
export const enforcementPolicyFiles = {
  document: validator<EnforcementPolicy>("enforcement-policy", ref("agent/enforcement-policy.schema.json")),
  signature: validator<EnforcementPolicySignature>("enforcement-policy-signature", ref("agent/enforcement-policy-signature.schema.json")),
} as const;

/** Diagnostic modules (docs/spec/01-architecture.md "The diagnostic engine foundation"): server data, checked again by server/src/diagnose/module.ts. */
export const diagnosticFiles = {
  module: validator<DiagnosticModule>("diagnostic module", ref("diagnostics/module.schema.json")),
  registry: validator<CapabilityRegistry>("capability registry", ref("diagnostics/registry.schema.json")),
} as const;

/** Shared definitions checked on their own, such as a stored rule's match. */
export const commonDefs = {
  symptomMatch: validator<SymptomMatch>("symptomMatch", ref("common.schema.json", "symptomMatch")),
  /** An approved-applications list in the shape the heartbeat answer carries it: a stored list is checked against this before use. */
  approvedAppEntries: validator<unknown[]>("approvedAppEntries", ref("common.schema.json", "approvedAppEntries")),
} as const;

const consoleBody = (file: string) => ref(`console/${file}.schema.json`);

/** Console request bodies. */
export type { KnownFixCreate };

export const consoleBodies = {
  sessionOpen: validator<SessionOpen>("session-open", consoleBody("session-open")),
  permissionGrant: validator<PermissionGrant>("permission-grant", consoleBody("permission-grant")),
  sessionEnd: validator<{ reason: string }>("session-end", consoleBody("session-end")),
  login: validator<LoginRequest>("login-request", consoleBody("login-request")),
  code: validator<CodeRequest>("code-request", consoleBody("code-request")),
  passwordChange: validator<PasswordChange>("password-change", consoleBody("password-change")),
  stepUp: validator<StepUpRequest>("step-up-request", consoleBody("step-up-request")),
  confirmPassword: validator<ConfirmPassword>("confirm-password", consoleBody("confirm-password")),
  firewallPolicy: validator<FirewallPolicy>("firewall-policy", consoleBody("firewall-policy")),
  bulkFirewallPolicy: validator<BulkFirewallPolicy>("bulk-firewall-policy", consoleBody("bulk-firewall-policy")),
  bulkScope: validator<BulkScope>("bulk-scope", consoleBody("bulk-scope")),
  watchedServices: validator<WatchedServices>("watched-services", consoleBody("watched-services")),
  disabledServices: validator<DisabledServices>("disabled-services", consoleBody("disabled-services")),
  enforcementMode: validator<EnforcementMode>("enforcement-mode", consoleBody("enforcement-mode")),
  enforcementSign: validator<EnforcementSign>("enforcement-sign", consoleBody("enforcement-sign")),
  enforcementAssemble: validator<EnforcementAssemble>("enforcement-assemble", consoleBody("enforcement-assemble")),
  drawerAddresses: validator<DrawerAddresses>("drawer-addresses", consoleBody("drawer-addresses")),
  diskThresholds: validator<DiskThresholds>("disk-thresholds", consoleBody("disk-thresholds")),
  approvedApps: validator<ApprovedApps>("approved-apps", consoleBody("approved-apps")),
  approvedListSign: validator<ApprovedListSign>("approved-list-sign", consoleBody("approved-list-sign")),
  appControl: validator<AppControl>("app-control", consoleBody("app-control")),
  demoMode: validator<DemoMode>("demo-mode", consoleBody("demo-mode")),
  crashQuery: validator<CrashQuery>("crash-query", consoleBody("crash-query")),
  incidentQuery: validator<IncidentQuery>("incident-query", consoleBody("incident-query")),
  crashSignatureQuery: validator<CrashSignatureQuery>("crash-signature-query", consoleBody("crash-signature-query")),
  openIncidentsQuery: validator<OpenIncidentsQuery>("open-incidents-query", consoleBody("open-incidents-query")),
  evidenceExport: validator<EvidenceExport>("evidence-export", consoleBody("evidence-export")),
  readingSearch: validator<ReadingSearch>("reading-search", consoleBody("reading-search")),
  healthQuery: validator<HealthQuery>("health-query", consoleBody("health-query")),
  command: validator<CommandRequest>("command-request", consoleBody("command-request")),
  scanner: validator<ScannerSettings>("scanner-settings", consoleBody("scanner-settings")),
  approve: validator<ApproveEnrollment>("approve-enrollment", consoleBody("approve-enrollment")),
  approveBaseline: validator<ApproveEnrollmentBaseline>("approve-enrollment-baseline", consoleBody("approve-enrollment-baseline")),
  stepUpOnly: validator<StepUpOnly>("step-up-only", consoleBody("step-up-only")),
  installerRequest: validator<InstallerRequest>("installer-request", consoleBody("installer-request")),
  installPackageQuery: validator<InstallPackageQuery>("install-package-query", consoleBody("install-package-query")),
  approveBatch: validator<ApproveEnrollmentBatch>("approve-enrollment-batch", consoleBody("approve-enrollment-batch")),
  siteStandardsApply: validator<SiteStandardsApply>("site-standards-apply", consoleBody("site-standards-apply")),
  fleetImport: validator<FleetImport>("fleet-import", consoleBody("fleet-import")),
  rulePreview: validator<RulePreview>("rule-preview", consoleBody("rule-preview")),
  ruleProposal: validator<RuleProposal>("rule-proposal", consoleBody("rule-proposal")),
  ruleRollback: validator<RuleRollback>("rule-rollback", consoleBody("rule-rollback")),
  alertResolve: validator<AlertResolve>("alert-resolve", consoleBody("alert-resolve")),
  knownFixCreate: validator<KnownFixCreate>("known-fix-create", consoleBody("known-fix-create")),
  knownFixReject: validator<KnownFixReject>("known-fix-reject", consoleBody("known-fix-reject")),
  knownFixQuery: validator<KnownFixQuery>("known-fix-query", consoleBody("known-fix-query")),
  activityReportQuery: validator<ActivityReportQuery>("activity-report-query", consoleBody("activity-report-query")),
  alertFilter: validator<AlertFilter>("alert-filter", consoleBody("alert-filter")),
  eventLookup: validator<EventLookup>("event-lookup", consoleBody("event-lookup")),
  fleetSearch: validator<FleetSearch>("fleet-search", consoleBody("fleet-search")),
  ruleFilter: validator<RuleFilter>("rule-filter", consoleBody("rule-filter")),
  packageUpload: validator<PackageUpload>("package-upload", consoleBody("package-upload")),
  writePause: validator<WritePause>("write-pause", consoleBody("write-pause")),
  userCreate: validator<UserCreate>("user-create", consoleBody("user-create")),
  userReactivate: validator<UserReactivate>("user-reactivate", consoleBody("user-reactivate")),
  usersQuery: validator<UsersQuery>("users-query", consoleBody("users-query")),
  userUpdate: validator<UserUpdate>("user-update", consoleBody("user-update")),
  userGrantsSet: validator<UserGrantsSet>("user-grants-set", consoleBody("user-grants-set")),
  approvalDecide: validator<ApprovalDecide>("approval-decide", consoleBody("approval-decide")),
  actionPropose: validator<ActionPropose>("action-propose", consoleBody("action-propose")),
  actionDecide: validator<ActionDecide>("action-decide", consoleBody("action-decide")),
  actionRun: validator<ActionRun>("action-run", consoleBody("action-run")),
  nameChange: validator<NameChange>("name-change", consoleBody("name-change")),
  notificationRouteCreate: validator<NotificationRouteCreate>("notification-route-create", consoleBody("notification-route-create")),
  siteCreate: validator<SiteCreate>("site-create", consoleBody("site-create")),
  cabinetRole: validator<CabinetRole>("cabinet-role", consoleBody("cabinet-role")),
  cabinetSyncCabinet: validator<CabinetSyncCabinet>("cabinet-sync-cabinet", consoleBody("cabinet-sync-cabinet")),
  cabinetSyncAddress: validator<CabinetSyncAddress>("cabinet-sync-address", consoleBody("cabinet-sync-address")),
  usbSuspendPolicy: validator<UsbSuspendPolicy>("usb-suspend-policy", consoleBody("usb-suspend-policy")),
  clientScanner: validator<ClientScanner>("client-scanner", consoleBody("client-scanner")),
  siteTimeZone: validator<SiteTimeZone>("site-time-zone", consoleBody("site-time-zone")),
  clockTolerance: validator<ClockTolerance>("clock-tolerance", consoleBody("clock-tolerance")),
  siteNetworkBaseline: validator<SiteNetworkBaseline>("site-network-baseline", consoleBody("site-network-baseline")),
  networkDiagnosisStart: validator<NetworkDiagnosisStart>("network-diagnosis-start", consoleBody("network-diagnosis-start")),
  fleetJob: validator<FleetJob>("fleet-job", consoleBody("fleet-job")),
  fleetPreview: validator<FleetPreview>("fleet-preview", consoleBody("fleet-preview")),
  fleetCabinetsQuery: validator<FleetCabinetsQuery>("fleet-cabinets-query", consoleBody("fleet-cabinets-query")),
  sitePageQuery: validator<SitePageQuery>("site-page-query", consoleBody("site-page-query")),
  issueType: validator<IssueType>("issue-type", consoleBody("issue-type")),
  platformSettings: validator<PlatformSettings>("platform-settings", consoleBody("platform-settings")),
  auditFilter: validator<AuditFilter>("audit-filter", consoleBody("audit-filter")),
  systemHealthQuery: validator<SystemHealthQuery>("system-health-query", consoleBody("system-health-query")),
  securityAlertFilter: validator<SecurityAlertFilter>("security-alert-filter", consoleBody("security-alert-filter")),
  signInFilter: validator<SignInFilter>("sign-in-filter", consoleBody("sign-in-filter")),
  securityAlertResolve: validator<SecurityAlertResolve>("security-alert-resolve", consoleBody("security-alert-resolve")),
  suppressionCreate: validator<SuppressionCreate>("suppression-create", consoleBody("suppression-create")),
  releaseCreate: validator<ReleaseCreate>("release-create", consoleBody("release-create")),
  rolloutStart: validator<RolloutStart>("rollout-start", consoleBody("rollout-start")),
  packageRolloutStart: validator<PackageRolloutStart>("package-rollout-start", consoleBody("package-rollout-start")),
  cabinetInOffice: validator<CabinetInOffice>("cabinet-in-office", consoleBody("cabinet-in-office")),
  syncPorts: validator<SyncPorts>("sync-ports", consoleBody("sync-ports")),
  caseNoteCreate: validator<CaseNoteCreate>("case-note-create", consoleBody("case-note-create")),
  caseNoteRedact: validator<CaseNoteRedact>("case-note-redact", consoleBody("case-note-redact")),
  caseNoteQuery: validator<CaseNoteQuery>("case-note-query", consoleBody("case-note-query")),
  runbookPropose: validator<RunbookPropose>("runbook-propose", consoleBody("runbook-propose")),
  runbookQuery: validator<RunbookQuery>("runbook-query", consoleBody("runbook-query")),
  triageQuery: validator<TriageQuery>("triage-query", consoleBody("triage-query")),
  errorTrendQuery: validator<ErrorTrendQuery>("error-trend-query", consoleBody("error-trend-query")),
  baselineDraft: validator<BaselineDraft>("baseline-draft", consoleBody("baseline-draft")),
  baselineCapture: validator<BaselineCapture>("baseline-capture", consoleBody("baseline-capture")),
  baselineUpdate: validator<BaselineUpdate>("baseline-update", consoleBody("baseline-update")),
  baselineImport: validator<BaselineImport>("baseline-import", consoleBody("baseline-import")),
  baselineDecision: validator<BaselineDecision>("baseline-decision", consoleBody("baseline-decision")),
  baselinesQuery: validator<BaselinesQuery>("baselines-query", consoleBody("baselines-query")),
  cabinetHistoryQuery: validator<CabinetHistoryQuery>("cabinet-history-query", consoleBody("cabinet-history-query")),
  fleetDifferencesQuery: validator<FleetDifferencesQuery>("fleet-differences-query", consoleBody("fleet-differences-query")),
  fleetDifferenceGroupQuery: validator<FleetDifferenceGroupQuery>("fleet-difference-group-query", consoleBody("fleet-difference-group-query")),
} as const;

/** The compiled-in operation catalog, keyed by name. */
export const catalog: ReadonlyMap<OperationName, CatalogEntry> = new Map(
  readCatalog().operations.map(entry => [entry.name, entry]),
);

export function isOperationName(value: unknown): value is OperationName {
  return typeof value === "string" && catalog.has(value as OperationName);
}

type OperationValidators = {
  [O in OperationName]: { params: Validator<OperationTypes[O]["params"]>; output: Validator<OperationTypes[O]["output"]> };
};

export const operations = Object.fromEntries(
  [...catalog.keys()].map(name => [
    name,
    {
      params: validator(`${name} params`, ref(`operations/${name}.schema.json`, "params")),
      output: validator(`${name} output`, ref(`operations/${name}.schema.json`, "output")),
    },
  ]),
) as OperationValidators;

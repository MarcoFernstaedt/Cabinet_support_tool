import { ErrorBoundary } from "./components/ErrorBoundary";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { api, onSignedOut } from "./lib/api";
import { withBase } from "./lib/base";
import { CommandStream } from "./lib/commands";
import { WriteStatusProvider } from "./lib/writes";
import { Link, Router, match, useRouter } from "./lib/router";
import { SessionContext, atLeast, useSession, type Me } from "./lib/session";
import { Layout } from "./components/Layout";
import { WelcomeTour, startWelcomeTour } from "./components/WelcomeTour";
import { PasswordChange, SignIn, TotpSetup, TotpStep, type Stage } from "./pages/SignIn";
import { FleetHome } from "./pages/FleetHome";
import { DemoTour } from "./components/DemoTour";

const CabinetPage = lazy(() => import("./pages/cabinet/CabinetPage").then(m => ({ default: m.CabinetPage })));
const ClientPage = lazy(() => import("./pages/Fleet").then(m => ({ default: m.ClientPage })));
const SitePage = lazy(() => import("./pages/Fleet").then(m => ({ default: m.SitePage })));
const AdminHome = lazy(() => import("./pages/admin/Admin").then(m => ({ default: m.AdminHome })));
const InstallTokens = lazy(() => import("./pages/admin/Admin").then(m => ({ default: m.InstallTokens })));
const PendingCabinets = lazy(() => import("./pages/admin/Admin").then(m => ({ default: m.PendingCabinets })));
const ScannerDefault = lazy(() => import("./pages/admin/Admin").then(m => ({ default: m.ScannerDefault })));
const Setup = lazy(() => import("./pages/admin/Setup").then(m => ({ default: m.Setup })));
const Upgrades = lazy(() => import("./pages/admin/Upgrades").then(m => ({ default: m.Upgrades })));
const RolloutDetail = lazy(() => import("./pages/admin/Upgrades").then(m => ({ default: m.RolloutDetail })));
const FleetStandards = lazy(() => import("./pages/admin/FleetStandards").then(m => ({ default: m.FleetStandards })));
const ApprovedApps = lazy(() => import("./pages/admin/ApprovedApps").then(m => ({ default: m.ApprovedApps })));
const AuditLog = lazy(() => import("./pages/admin/Audit").then(m => ({ default: m.AuditLog })));
const OnlineNow = lazy(() => import("./pages/admin/Audit").then(m => ({ default: m.OnlineNow })));
const UserActivity = lazy(() => import("./pages/admin/Users").then(m => ({ default: m.UserActivity })));
const Users = lazy(() => import("./pages/admin/Users").then(m => ({ default: m.Users })));
const ClientsAndSites = lazy(() => import("./pages/admin/Organization").then(m => ({ default: m.ClientsAndSites })));
const IssueTypesAndSuppressions = lazy(() => import("./pages/admin/Organization").then(m => ({ default: m.IssueTypesAndSuppressions })));
const FleetSafety = lazy(() => import("./pages/admin/Safety").then(m => ({ default: m.FleetSafety })));
const PlatformSettings = lazy(() => import("./pages/admin/Safety").then(m => ({ default: m.PlatformSettings })));
const SecurityAlerts = lazy(() => import("./pages/admin/Safety").then(m => ({ default: m.SecurityAlerts })));
const SoftwareLibrary = lazy(() => import("./pages/admin/SoftwareLibrary").then(m => ({ default: m.SoftwareLibrary })));
const SystemHealth = lazy(() => import("./pages/admin/SystemHealth").then(m => ({ default: m.SystemHealth })));
const BaselineDetail = lazy(() => import("./pages/admin/Baselines").then(m => ({ default: m.BaselineDetail })));
const Baselines = lazy(() => import("./pages/admin/Baselines").then(m => ({ default: m.Baselines })));
const VersionReview = lazy(() => import("./pages/admin/Baselines").then(m => ({ default: m.VersionReview })));
const Actions = lazy(() => import("./pages/admin/Actions").then(m => ({ default: m.Actions })));
const ActionDetail = lazy(() => import("./pages/admin/Actions").then(m => ({ default: m.ActionDetail })));
const FleetDifferenceGroup = lazy(() => import("./pages/FleetDifferences").then(m => ({ default: m.FleetDifferenceGroup })));
const FleetDifferences = lazy(() => import("./pages/FleetDifferences").then(m => ({ default: m.FleetDifferences })));
const Account = lazy(() => import("./pages/Account").then(m => ({ default: m.Account })));
const FixQueue = lazy(() => import("./pages/Fixes").then(m => ({ default: m.FixQueue })));
const ApprovalQueue = lazy(() => import("./pages/Approvals").then(m => ({ default: m.ApprovalQueue })));
const ApprovalDetail = lazy(() => import("./pages/Approvals").then(m => ({ default: m.ApprovalDetail })));
const AlertsPage = lazy(() => import("./pages/alerts/Alerts").then(m => ({ default: m.AlertsPage })));
const IssuesPage = lazy(() => import("./pages/alerts/Issues").then(m => ({ default: m.IssuesPage })));
const TriagePage = lazy(() => import("./pages/Triage").then(m => ({ default: m.TriagePage })));
const IncidentsPage = lazy(() => import("./pages/Crashes").then(m => ({ default: m.IncidentsPage })));
const ReadingSearch = lazy(() => import("./pages/ReadingSearch").then(m => ({ default: m.ReadingSearch })));
const FleetJob = lazy(() => import("./pages/FleetOperations").then(m => ({ default: m.FleetJob })));
const FleetOperations = lazy(() => import("./pages/FleetOperations").then(m => ({ default: m.FleetOperations })));
const NetworkDiagnosisPage = lazy(() => import("./pages/NetworkDiagnosis").then(m => ({ default: m.NetworkDiagnosisPage })));
const DemoGuide = lazy(() => import("./pages/DemoGuide").then(m => ({ default: m.DemoGuide })));

export function App() {
  const [stage, setStage] = useState<Stage | "loading">("loading");
  const [me, setMe] = useState<Me | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ user: Me; stage: Stage }>("GET", "/api/auth/me");
      setMe(r.user);
      setStage(r.stage);
    } catch { setMe(null); setStage("signed_out"); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => onSignedOut(() => { setMe(null); setStage("signed_out"); }), []);

  const signOut = useCallback(async () => {
    try { await api("POST", "/api/auth/logout", {}); } catch { /* already signed out */ }
    setMe(null);
    setStage("signed_out");
    window.history.replaceState(null, "", withBase("/"));
  }, []);
  const advance = (s: Stage) => { if (s === "complete") void refresh(); else setStage(s); };

  if (stage === "loading") return <p className="muted center" role="status">Loading…</p>;
  if (stage === "signed_out") return <SignIn onStage={advance} />;
  if (stage === "totp") return <TotpStep onStage={advance} onCancel={() => void signOut()} />;
  if (stage === "totp_setup") return <TotpSetup required onStage={advance} onCancel={() => void signOut()} />;
  if (stage === "password_change") return <PasswordChange forced onStage={advance} onCancel={() => void signOut()} />;
  if (!me) return null;
  return (
    <SessionContext.Provider value={{ me, refresh, signOut }}>
      <Router>
        <CommandStream>
          <WriteStatusProvider>
            <Layout><RoutedPages onTour={startWelcomeTour} /></Layout>
            <DemoTour />
            <WelcomeTour />
          </WriteStatusProvider>
        </CommandStream>
      </Router>
    </SessionContext.Provider>
  );
}

/** Each page inside its own error boundary, reset when the path changes. */
function RoutedPages({ onTour }: { onTour: () => void }) {
  const { path } = useRouter();
  return <ErrorBoundary key={path.split("?")[0]}><Suspense fallback={<p className="muted center" role="status">Loading page…</p>}><Pages onTour={onTour} /></Suspense></ErrorBoundary>;
}

function Pages({ onTour }: { onTour: () => void }) {
  const { path } = useRouter();
  const { me } = useSession();
  let m: Record<string, string> | null;
  if ((m = match("/clients/:id", path))) return <ClientPage id={m.id!} />;
  if ((m = match("/sites/:id", path))) return <SitePage id={m.id!} />;
  if ((m = match("/cabinets/:id", path))) return <CabinetPage id={m.id!} section="overview" />;
  if ((m = match("/cabinets/:id/:section", path))) return <CabinetPage id={m.id!} section={m.section!} />;
  // Admin pages are for Admins: the server refuses their data to anyone else anyway, so another role sees a plain explanation instead of
  // half a page of refusals.
  if ((path === "/admin" || path.startsWith("/admin/") || path.startsWith("/admin?")) && !atLeast(me, "admin")) return <NotFound admin />;
  if (match("/admin", path)) return <AdminHome />;
  if (match("/admin/setup", path)) return <Setup />;
  if (match("/admin/pending", path)) return <PendingCabinets />;
  if (match("/admin/tokens", path)) return <InstallTokens />;
  if (match("/admin/scanner", path)) return <ScannerDefault />;
  if (match("/admin/fleet-standards", path)) return <FleetStandards />;
  if (match("/admin/approved-apps", path)) return <ApprovedApps />;
  if (match("/admin/audit", path)) return <AuditLog />;
  if (match("/admin/software", path)) return <SoftwareLibrary />;
  if (match("/admin/actions", path)) return <Actions />;
  if ((m = match("/admin/actions/:id", path))) return <ActionDetail key={m.id} id={m.id!} />;
  if (match("/admin/upgrades", path)) return <Upgrades />;
  if ((m = match("/admin/upgrades/:id", path))) return <RolloutDetail id={m.id!} />;
  if (match("/admin/users", path)) return <Users />;
  if ((m = match("/admin/users/:id", path))) return <UserActivity id={m.id!} />;
  if (match("/admin/online", path)) return <OnlineNow />;
  if (match("/admin/clients", path)) return <ClientsAndSites />;
  if (match("/admin/issues", path)) return <IssueTypesAndSuppressions />;
  if (match("/admin/safety", path)) return <FleetSafety />;
  if (match("/admin/security", path)) return <SecurityAlerts />;
  if (match("/admin/settings", path)) return <PlatformSettings />;
  if (match("/admin/health", path)) return <SystemHealth />;
  if (match("/admin/baselines", path)) return <Baselines />;
  if ((m = match("/admin/baselines/versions/:id", path))) return <VersionReview key={m.id} id={m.id!} />;
  if ((m = match("/admin/baselines/:id", path))) return <BaselineDetail key={m.id} id={m.id!} />;
  if (match("/account", path)) return <Account onTour={onTour} />;
  if (match("/fixes", path)) return <FixQueue />;
  if (match("/approvals", path)) return <ApprovalQueue />;
  if ((m = match("/approvals/:id", path))) return <ApprovalDetail key={m.id} id={m.id!} />;
  if (match("/alerts", path)) return <AlertsPage />;
  if (match("/issues", path)) return <IssuesPage />;
  if (match("/triage", path)) return <TriagePage />;
  if (match("/incidents", path)) return <IncidentsPage />;
  if (match("/search", path)) return <ReadingSearch />;
  if ((m = match("/network/diagnosis/:id", path))) return <NetworkDiagnosisPage key={m.id} id={m.id!} />;
  if (match("/fleet-differences", path)) return <FleetDifferences key={path} />;
  if (match("/fleet-differences/group", path)) return <FleetDifferenceGroup key={path} />;
  if (match("/fleet-operations", path)) return <FleetOperations key={path} />;
  if ((m = match("/fleet-operations/jobs/:id", path))) return <FleetJob id={m.id!} />;
  if (match("/demo", path)) return <DemoGuide />;
  if ((path.split("?")[0] ?? "/").replace(/\/+$/, "") === "") return <FleetHome />;
  return <NotFound />;
}

/** An address the console has no page for (or an Admin page opened by another role). */
function NotFound({ admin = false }: { admin?: boolean }) {
  return (
    <div className="page">
      <h1>{admin ? "Admin only" : "Page not found"}</h1>
      <p>{admin ? "This page is for Admins. Ask an Admin if you need something changed here." : "There is no page at this address. The link may be old, or mistyped."}</p>
      <p><Link to="/">Go to the fleet</Link></p>
    </div>
  );
}

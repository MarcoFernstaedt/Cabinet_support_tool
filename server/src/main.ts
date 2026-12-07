// Starts the agent API, the console API when configured, and the background jobs, or only the ones SERVER_ROLES names (F21.R3, D60), so
// the cabinets' ingest and the people's console can run, scale and restart apart. With AGENT_API_WORKERS > 1 the agent API runs in that
// many worker processes sharing its port (node:cluster), and this primary process runs the console and the background jobs only, so a
// 10,000-cabinet fleet is not limited to one event loop. Each process has its own pools, notification feed and presence flush.
import { scheduleDailyJobs } from "./services/maintenance.js";
import { OpsReporter } from "./services/ops-meter.js";
import { scheduleOpsChecks } from "./services/ops-health.js";
import { clusterNewCrashKinds } from "./services/crash-clusters.js";
import { scheduleTroubleshootingJobs } from "./services/error-trends.js";
import { expireRules, flushRuleHits } from "./services/rules.js";
import { loadConfig } from "./config.js";
import { processPlan } from "./roles.js";
import { createPool, errorInfo } from "./db/db.js";
import { NotificationFeed } from "./db/notifications.js";
import { CommandNotifier } from "./agent-api/notifier.js";
import { buildAgentApi } from "./agent-api/server.js";
import { Presence } from "./agent-api/presence.js";
import { agentApiTls, issuingKey } from "./runtime.js";
import { buildConsoleApi } from "./console-api/server.js";
import { ResultStream } from "./console-api/stream.js";
import { SecretBox } from "./auth/secrets.js";
import { checkOffline, fleetContact } from "./services/alerts.js";
import { checkSiteOutages } from "./services/site-outage.js";
import { sweepFleetPatterns } from "./services/fleet-patterns.js";
import { expireCommands } from "./services/commands.js";
import { checkExpiringCertificates } from "./services/cabinets.js";
import { TrustList } from "./packages/trust.js";
import { mkdirSync } from "node:fs";
import { ListSigningKeys } from "./services/approved-list-signing.js";
import { ReleaseKeys } from "./services/releases.js";
import { checkRollouts } from "./services/rollouts.js";
import { checkActionRuns } from "./services/action-runs.js";
import { sweepApprovals } from "./services/approvals.js";
import { DemoSimulator } from "./demo/demo.js";
import { checkQuietLoops } from "./services/crashes.js";
import { sweepCrashIncidents } from "./services/crash-incidents.js";
import { sweepHealth } from "./services/cabinet-health.js";
import { leased, takeLease } from "./services/job-lease.js";
import { runJobSteps, settleJobSteps } from "./services/job-runs.js";
import { deliverDue, pruneDeliveries, scanAlerts } from "./services/notify.js";
import { scheduleFleetRecovery } from "./services/fleet-jobs.js";
import { startDueReapplies } from "./services/replacement-reapply.js";
import { SshTransport } from "./services/ssh-transport.js";
import { SessionRelay } from "./agent-api/session-relay.js";
import { SessionLifecycle } from "./services/session-lifecycle.js";

import cluster from "node:cluster";
import { createHmac, randomBytes } from "node:crypto";
const config = loadConfig();
const workers = config.agentApi.workers;
// What this process runs (SERVER_ROLES; F21.R3, decision-log D60): the agent API, the console, the background jobs, or any of them.
const plan = processPlan(config.roles, workers, cluster.isPrimary);
const { servesAgents, runsConsole, runsJobs } = plan;

// Pools: the agent API's (and the notification feed that wakes its long polls), the console's, and the background jobs' (whose
// statements may run longer), so neither console work nor a job can take the connections the agents need.
const agentPool = servesAgents ? await createPool(config.databaseUrl, { max: config.database.agentPoolMax }) : null;
const consolePool = runsConsole ? await createPool(config.databaseUrl, { max: config.database.consolePoolMax }) : null;
const jobsPool = runsJobs ? await createPool(config.databaseUrl, { max: config.database.jobsPoolMax, min: 1, requestTimeoutMs: 120_000 }) : null;
// One poller of the notifications table per process that serves something; the command long poll and the consoles' live stream listen
// to it. A primary that only forks the agent API workers (SERVER_ROLES=agent, AGENT_API_WORKERS above 1) serves nothing, so it opens no
// pool, polls nothing and reports no counters: each worker reports its own.
const dbPool = agentPool ?? consolePool ?? jobsPool;
const feed = dbPool ? new NotificationFeed(dbPool) : null;
await feed?.start();
const key = await issuingKey(config);
mkdirSync(config.packages.dir, { recursive: true, mode: 0o700 });
const packages = { dir: config.packages.dir, maxBytes: config.packages.maxBytes, trust: TrustList.fromFolder(config.packages.trustDir) };
mkdirSync(config.releases.dir, { recursive: true, mode: 0o700 });
const releases = { dir: config.releases.dir, maxBytes: config.releases.maxBytes, keys: ReleaseKeys.fromFolder(config.releases.keysDir) };
let logError: (message: string) => void = message => console.error(message);

// ---- The agent API (in every worker, or in the only process) ---------------------------------------------------------------------
let app: Awaited<ReturnType<typeof buildAgentApi>> | null = null;
let notifier: CommandNotifier | null = null;
let presence: Presence | null = null;
const sshTransport = config.developmentSshTransport ? new SshTransport(consolePool!, console.error, !!config.developmentSshOpen) : undefined;
let sessionRelay: SessionRelay | undefined;
if (servesAgents) {
  notifier = new CommandNotifier(feed!);
  // Without this the long polls would fall back to re-checking the database every 5 s.
  await notifier.start();
  // Contact from long polls, written in one batched statement a minute.
  presence = new Presence(agentPool!, message => logError(message));
  presence.start();
  // Workers share one secret (from the primary), so a TLS session resumes in whichever worker the reconnect reaches.
  const secret = process.env.AGENT_TICKET_SECRET;
  const ticketKey = workers > 1 && secret ? (day: number) => createHmac("sha384", Buffer.from(secret, "hex")).update(`ticket:${day}`).digest() : undefined;
  const { newConnectionsPerSecond, requestsPerSecond, maxConnectionsPerSource } = config.agentApi.admission;
  let lifecycle: SessionLifecycle;
  sessionRelay = new SessionRelay((c, s, active) => lifecycle.authorize(c, s, active));
  const relay = sessionRelay;
  const stopSessionClosures = relay.watchClosures(feed!);
  lifecycle = new SessionLifecycle(agentPool!, (c, s) => relay.close(c, s));
  app = await buildAgentApi({ sessionRelay, sshTransport, pool: agentPool!, issuingKey: key, notifier, packages, releases, presence, tls: await agentApiTls(config, key), http2: config.agentApi.http2,
    ...(config.agentApi.longPollSeconds !== undefined ? { longPollMs: config.agentApi.longPollSeconds * 1000 } : {}),
    ...(ticketKey ? { ticketKey } : {}),
    admission: { newConnectionsPerSecond, newConnectionsBurst: newConnectionsPerSecond * 3, requestsPerSecond, requestsBurst: requestsPerSecond * 2, maxConnectionsPerSource,
      maxPendingAcquires: config.database.agentPoolMax } });
  app.addHook("onClose", async () => { stopSessionClosures(); });
  const agentLog = app.log;
  logError = message => agentLog.error(message);
  await app.listen({ host: config.agentApi.host, port: config.agentApi.port });
}

// ---- Operations counters: written from memory once a minute, with the pools' connection waits and the event loop's delay ----------------
// Every process (each worker, or the only process) reports its own; counts add up in the database.
const opsReporter = dbPool ? new OpsReporter({ pool: jobsPool ?? dbPool, log: message => logError(message),
  sampled: { ...(agentPool ? { agent: agentPool } : {}), ...(consolePool ? { console: consolePool } : {}) } }) : null;
opsReporter?.start();

// ---- The agent API workers (primary of a multi-process server) ------------------------------------------------------------------
let stopping = false;
if (plan.forksAgentWorkers) {
  const env = { AGENT_TICKET_SECRET: randomBytes(32).toString("hex") };
  const fork = (): void => { cluster.fork(env); };
  for (let i = 0; i < workers; i++) fork();
  // A worker that stops on its own is replaced (after a pause, so a crash loop does not spin).
  cluster.on("exit", (w, code, signal) => {
    if (stopping) return;
    logError(`agent API worker ${w.process.pid} stopped (${signal ?? code}); starting another`);
    setTimeout(fork, 2_000);
  });
}

// ---- The console (in the primary, or in the only process, when this process has the console role) ---------------------------------
let consoleApp: Awaited<ReturnType<typeof buildConsoleApi>> | null = null;
let stream: ResultStream | null = null;
if (runsConsole && config.console) {
  stream = new ResultStream(feed!, consolePool!);
  await stream.start();
  const sessionLifecycle = new SessionLifecycle(consolePool!, (c, s) => sessionRelay?.close(c, s));
  consoleApp = await buildConsoleApi({ sessionLifecycle, sshTransport, pool: consolePool!, secrets: new SecretBox(config.console.secretKey), issuingKey: key, origin: config.console.origin,
    stream, packages, releases, listKeys: ListSigningKeys.fromFolder(config.approvedListKeysDir), staticDir: config.console.staticDir, trustProxy: config.console.trustProxy, agentSetup: config.agentSetup });
  await consoleApp.listen({ host: config.console.host, port: config.console.port });
}

// ---- The background jobs (in the primary, or in the only process, when this process has the jobs role) ---------------------------
let stopServices = (): void => undefined;
if (runsJobs) {
  const jobs = jobsPool!;
  // Records expire even without another frame; each worker rechecks durable closure before releasing any buffered frame.
  const sessionLifecycle = new SessionLifecycle(jobs, () => undefined);
  const failed = (what: string) => (e: unknown): void => logError(`${what} failed: ${JSON.stringify(errorInfo(e))}`);

  // Cabinets past the offline alert threshold get a real alert; ones that are back resolve theirs. Not right after the server (or its
  // database) was away, though: every cabinet would look silent then (FleetContact holds those judgements until the fleet has reported again).
  // Contact includes long polls (Presence writes them each minute), so 1.1 agents heartbeating every 5 minutes stay online.
  fleetContact.start();
  let minutes = 0;
  // One writer per job across server instances (F21.R1, decision-log D49): each job runs only while this instance holds its lease. A
  // lease outlasts the job's interval, so its holder keeps it; another instance takes it over once a holder stops renewing.
  const lease = (name: string, ms: number) => () => takeLease(jobs, name, ms);
  // The steps run side by side; the run is recorded once all have settled, with the steps that failed (job-runs.ts, D194).
  const step = (name: string, p: Promise<unknown>) => [name, p.catch(e => { failed(name)(e); throw e; })] as const;
  const everyMinute = leased(jobs, "jobs.minute", 150_000, () => {
    const steps = [
      step("offline alert check", checkOffline(jobs)),
      step("site outage check", checkSiteOutages(jobs)),
      // The same problem at many sites at once is one fleet alert with a report (D22).
      step("fleet pattern check", sweepFleetPatterns(jobs)),
      step("session expiry", sessionLifecycle.expire()),
      step("command expiry", expireCommands(jobs)),
      step("rule expiry", expireRules(jobs)),
      step("rollout check", checkRollouts(jobs)),
      step("action run check", checkActionRuns(jobs)),
      step("approval sweep", sweepApprovals(jobs)),
      step("reboot loop and crash incident check", checkQuietLoops(jobs).then(() => sweepCrashIncidents(jobs))),
      // Health against the baselines: contact can lapse, and come back, with no event to trigger a judgement.
      step("health sweep", sweepHealth(jobs)),
    ];
    // Hourly: a new kind of blue screen on 2 or more cabinets is its own fleet pattern (F17, D52).
    if (minutes % 60 === 0) steps.push(step("new crash kind check", clusterNewCrashKinds(jobs)));
    // Hourly: a security alert a week before an active cabinet's unrenewed certificate expires.
    if (minutes++ % 60 === 0) steps.push(step("certificate expiry check", checkExpiringCertificates(jobs)));
    void settleJobSteps(jobs, "minute", steps, logError);
  });
  const offlineJob = setInterval(() => { void everyMinute().catch(failed("minute jobs lease")); }, 60_000);

  // Simulated cabinets answer only while an Admin has demo mode on (docs/platform/demo.md).
  const demo = new DemoSimulator(jobs, message => logError(message)).onlyWhile(() => takeLease(jobs, "jobs.demo", 15_000));
  demo.start();

  // Fleet jobs that were running when the server stopped carry on where they left off.
  const stopFleetRecovery = scheduleFleetRecovery(jobs, undefined, message => logError(message));
  // A replacement's settings are put back once its new agent reports; one that was running when the server stopped carries on.
  const reapply = leased(jobs, "jobs.reapply", 45_000, () => settleJobSteps(jobs, "reapply",
    [step("replacement re-apply", startDueReapplies(jobs, undefined, message => logError(message)))], logError));
  const reapplyJob = setInterval(() => { void reapply().catch(failed("replacement re-apply")); }, 15_000);

  // Alert notifications (D195): new and closed alerts become webhook deliveries, sent with retries. Routes are sealed with the
  // console's key, so a server without the console has none to send.
  const notifySecrets = config.console ? new SecretBox(config.console.secretKey) : null;
  const notify = leased(jobs, "jobs.notify", 90_000, () => runJobSteps(jobs, "notify", [
    ["alert scan", () => scanAlerts(jobs)],
    ["webhook deliveries", () => notifySecrets ? deliverDue(jobs, notifySecrets, { origin: config.console?.origin ?? null }) : Promise.resolve(0)],
    ["pruning old deliveries", () => pruneDeliveries(jobs)],
  ], logError));
  const notifyJob = setInterval(() => { void notify().catch(failed("notifications")); }, 30_000);

  // The daily audit chain check (a break raises a security alert) and retention.
  const stopDaily = scheduleDailyJobs(jobs, message => logError(message), { at: config.maintenanceAt,
    runIf: job => takeLease(jobs, `jobs.${job}`, job === "daily" ? 6 * 3_600_000 : 2 * 3_600_000) });
  // Database size, free disk, backup age and CA expiry: one open operations alert per kind, shown in the console (no outbound notification).
  const stopOpsChecks = scheduleOpsChecks(jobs, message => logError(message), { caCertificatePem: key.certificatePem, production: config.agentSetup.production === true }, 600_000, lease("jobs.ops-checks", 1_500_000));
  const stopTrends = scheduleTroubleshootingJobs(jobs, message => logError(message), { at: config.maintenanceAt, runIf: lease("jobs.error-trends", 6 * 3_600_000) });
  stopServices = () => { clearInterval(offlineJob); clearInterval(reapplyJob); clearInterval(notifyJob); stopFleetRecovery(); demo.stop(); stopDaily(); stopOpsChecks(); stopTrends(); };
}

// On shutdown every held poll is answered with a reconnectAfterMs spread over a minute, so the restart does not bring every
// cabinet back in the same second; the contact noted since the last minute is written before the pools close. The primary of a
// multi-process server stops its workers first and waits for them.
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => { void (async () => {
    stopping = true;
    stopServices();
    if (plan.forksAgentWorkers) {
      const alive = Object.values(cluster.workers ?? {}).filter((w): w is NonNullable<typeof w> => !!w);
      await Promise.all(alive.map(w => new Promise<void>(resolve => { w.once("exit", () => resolve()); w.process.kill(signal); })));
    }
    await flushRuleHits().catch(() => undefined);
    await opsReporter?.stop().catch(() => undefined);
    await sshTransport?.shutdown().catch(error => logError(`SSH transport close audit failed: ${JSON.stringify(errorInfo(error))}`));
    await app?.close(); await presence?.stop(); await consoleApp?.close(); await stream?.stop(); await notifier?.stop(); feed?.stop();
    await Promise.all([agentPool?.end(), consolePool?.end(), jobsPool?.end()]);
    process.exit(0);
  })(); });

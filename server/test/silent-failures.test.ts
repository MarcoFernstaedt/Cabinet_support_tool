import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { verifyAuditChain } from "../src/db/db.js";
import { JOBS, LATE_AFTER_INTERVALS, backupRunFacts, jobFacts, recordJobRun, runJobSteps, settleJobSteps, type JobName } from "../src/services/job-runs.js";
import { formatHealth, healthSummary, runOpsChecks } from "../src/services/ops-health.js";
import { createTestDatabase, asOwner, type TestDatabase } from "./database.js";
import { tempDir } from "./helpers.js";

let db: TestDatabase;
const quiet = { limitBytes: null, thresholds: { diskMinFreePercent: 0, diskMinFreeBytes: 0, backupMaxHours: 36 } };
const MIN = 60_000, HOUR = 3_600_000;
const names = Object.keys(JOBS) as JobName[];

const q = <R = any>(text: string, params: unknown[] = []) => db.app.query<R>(text, params);
const open = async (kind: string) => (await q<{ signature: string; title: string }>(
  "SELECT signature, title FROM security_alerts WHERE kind = $1 AND state = 'open' ORDER BY signature", [kind])).rows;
const allDone = async (at: number) => { for (const n of names) await recordJobRun(db.app, n, [], new Date(at)); };
const backupRun = (outcome: string, step: string | null, offBox: string, hoursAgo: number) => asOwner(db, k => k.query(
  "INSERT INTO backup_runs (finished_at, outcome, failed_step, off_box) VALUES (DATEADD(minute, -$4, SYSUTCDATETIME()), $1, $2, $3)", [outcome, step, offBox, Math.round(hoursAgo * 60)]));

test.before(async () => { db = await createTestDatabase(); });
test.after(async () => { await db.drop(); });

test("a job run is recorded as a success, or as a failure naming its steps; a failure after the last success is the one shown", async () => {
  const t0 = Date.now() - 10 * MIN;
  await recordJobRun(db.app, "hourly", [], new Date(t0));
  await recordJobRun(db.app, "hourly", ["notification pruning", "cabinet disk space check"], new Date(t0 + MIN));
  let hourly = (await jobFacts(db.app, t0 + 2 * MIN, 0)).find(j => j.name === "hourly")!;
  assert.equal(hourly.lastSuccessAt, new Date(t0).toISOString());
  assert.equal(hourly.failedStep, "notification pruning, cabinet disk space check");
  await recordJobRun(db.app, "hourly", [], new Date(t0 + 2 * MIN));
  hourly = (await jobFacts(db.app, t0 + 3 * MIN, 0)).find(j => j.name === "hourly")!;
  assert.equal(hourly.failedStep, null, "a success after the failure clears it from view");
  assert.equal(hourly.lastFailureAt, new Date(t0 + MIN).toISOString(), "the failure itself is kept");

  await recordJobRun(db.app, "daily", ["x".repeat(190), "it's \"quoted\"; DROP TABLE job_runs; --"]);
  const daily = (await q<{ failed_step: string }>("SELECT failed_step FROM job_runs WHERE name = 'daily'")).rows[0]!;
  assert.equal(daily.failed_step.length, 200, "cut to the column, never refused");
  assert.equal((await q("SELECT name FROM job_runs")).rows.length, 2);
});

test("a job's steps all run when one fails, and the run records which failed", async () => {
  const logged: string[] = [];
  const ran: string[] = [];
  const failed = await runJobSteps(db.app, "error-trends", [
    ["first", async () => { ran.push("first"); throw new Error("no"); }],
    ["second", async () => { ran.push("second"); }],
    ["third", () => Promise.reject(new Error("no"))],
  ], m => logged.push(m));
  assert.deepEqual(ran, ["first", "second"]);
  assert.deepEqual(failed, ["first", "third"]);
  assert.deepEqual(logged, ["first failed to run.", "third failed to run."]);
  assert.equal((await q<{ failed_step: string }>("SELECT failed_step FROM job_runs WHERE name = 'error-trends'")).rows[0]!.failed_step, "first, third");

  const side = await settleJobSteps(db.app, "minute", [["a", Promise.resolve()], ["b", Promise.reject(new Error("no"))], ["c", Promise.resolve()]], () => undefined);
  assert.deepEqual(side, ["b"]);
  assert.deepEqual(await settleJobSteps(db.app, "minute", [["a", Promise.resolve()]], () => undefined), []);
  const minute = (await jobFacts(db.app, Date.now(), 0)).find(j => j.name === "minute")!;
  assert.equal(minute.failedStep, null);
  assert.ok(minute.lastFailureAt && minute.lastSuccessAt);
});

test("a job is late only once it is three intervals past its due run, and not before this process has given it a chance", async () => {
  const t0 = Date.now();
  await allDone(t0);
  const at = (ms: number, startedAt = 0) => jobFacts(db.app, t0 + ms, startedAt);
  const minute = async (ms: number, startedAt = 0) => (await at(ms, startedAt)).find(j => j.name === "minute")!.lateMinutes;
  assert.equal(LATE_AFTER_INTERVALS, 3);
  assert.equal(await minute(4 * MIN), null, "due at one minute, three more is the limit");
  assert.equal(await minute(4 * MIN + 1_000), 3);
  assert.equal(await minute(10 * MIN, t0 + 8 * MIN), null, "the process started two minutes ago");
  assert.equal(await minute(13 * MIN, t0 + 8 * MIN), 4);
  const late = (await at(4 * HOUR + 1_000)).filter(j => j.lateMinutes !== null).map(j => j.name).sort();
  assert.deepEqual(late, ["conditions", "hourly", "minute", "notify", "ops-checks", "reapply"]);
  assert.deepEqual((await at(4 * 86_400_000 + 1_000)).filter(j => j.lateMinutes === null), []);
});

test("a late job raises one System health alert of its own, with the step that failed, and it closes when the job runs again", async () => {
  const t0 = Date.now();
  await allDone(t0);
  await recordJobRun(db.app, "minute", ["offline alert check", "command expiry"], new Date(t0 + 30_000));
  assert.ok(!(await runOpsChecks(db.app, { ...quiet, now: t0 + 50_000, jobsStartedAt: 0 })).includes("ops_job"));
  assert.deepEqual(await open("ops_job"), []);

  await recordJobRun(db.app, "notify", [], new Date(t0 + 7 * MIN));
  await recordJobRun(db.app, "conditions", [], new Date(t0 + 7 * MIN));
  const alarms = await runOpsChecks(db.app, { ...quiet, now: t0 + 7 * MIN, jobsStartedAt: 0 });
  assert.ok(alarms.includes("ops_job"));
  const raised = await open("ops_job");
  assert.deepEqual(raised.map(a => a.signature), ["ops_job:minute", "ops_job:reapply"]);
  assert.equal(raised[0]!.title, "The every-minute job (offline alerts, command expiry, rollouts) last succeeded 7 minutes ago (it runs every minute); the last run failed at: offline alert check, command expiry");
  assert.equal(raised[1]!.title, "The replacement re-apply job last succeeded 7 minutes ago (it runs every 15 seconds)");
  await runOpsChecks(db.app, { ...quiet, now: t0 + 8 * MIN, jobsStartedAt: 0 });
  assert.equal(await open("ops_job").then(a => a.length), 2, "one open alert per job, refreshed");

  await recordJobRun(db.app, "minute", [], new Date(t0 + 8 * MIN));
  await recordJobRun(db.app, "conditions", [], new Date(t0 + 8 * MIN));
  await runOpsChecks(db.app, { ...quiet, now: t0 + 8 * MIN + 1_000, jobsStartedAt: 0 });
  assert.deepEqual((await open("ops_job")).map(a => a.signature), ["ops_job:reapply"]);
  await allDone(t0 + 9 * MIN);
  await runOpsChecks(db.app, { ...quiet, now: t0 + 9 * MIN, jobsStartedAt: 0 });
  assert.deepEqual(await open("ops_job"), []);
  const resolved = (await q<{ n: number }>("SELECT COUNT(*) AS n FROM security_alerts WHERE kind = 'ops_job' AND state = 'resolved'")).rows[0]!;
  assert.equal(Number(resolved.n), 2);
  assert.equal((await verifyAuditChain(db.app)).ok, true);
});

test("a restart does not clear a late job's alert; only a run that succeeds does", async () => {
  const t0 = Date.now();
  await allDone(t0);
  await recordJobRun(db.app, "hourly", [], new Date(t0 - 5 * HOUR));
  await runOpsChecks(db.app, { ...quiet, now: t0, jobsStartedAt: 0 });
  assert.deepEqual((await open("ops_job")).map(a => a.signature), ["ops_job:hourly"]);
  assert.match((await open("ops_job"))[0]!.title, /^The hourly job \(notification pruning, cabinet disk space\) last succeeded 5 hours ago/);

  for (const later of [1_000, 10 * MIN]) {
    for (const n of names) if (n !== "hourly") await recordJobRun(db.app, n, [], new Date(t0 + later));
    assert.ok((await runOpsChecks(db.app, { ...quiet, now: t0 + later, jobsStartedAt: t0 })).every(k => k !== "ops_job"), "the new process raises nothing new");
  }
  assert.deepEqual((await open("ops_job")).map(a => a.signature), ["ops_job:hourly"], "and leaves the open alert alone");

  await allDone(t0 + 20 * MIN);
  await runOpsChecks(db.app, { ...quiet, now: t0 + 20 * MIN, jobsStartedAt: t0 });
  assert.deepEqual(await open("ops_job"), []);
});

test("the off-server copy: a failed run names its step, an unset target alerts only in production, an old run alerts, a good copy clears it", async () => {
  await allDone(Date.now());
  const check = (production = false) => runOpsChecks(db.app, { ...quiet, production, jobsStartedAt: 0 });
  assert.ok(!(await check(true)).includes("ops_backup_copy"), "nothing until backup.sh has recorded a run");
  assert.equal((await backupRunFacts(db.app)).last, null);

  await backupRun("failed", "copying to BACKUP_TARGET", "not_made", 1);
  assert.ok((await check()).includes("ops_backup_copy"));
  assert.match((await open("ops_backup_copy"))[0]!.title, /^The backup at \S+ failed while copying to BACKUP_TARGET$/);

  await backupRun("succeeded", null, "not_set", 0.5);
  assert.ok(!(await check()).includes("ops_backup_copy"), "a test or development install may keep its backups local");
  assert.deepEqual(await open("ops_backup_copy"), []);
  assert.ok((await check(true)).includes("ops_backup_copy"));
  assert.equal((await open("ops_backup_copy"))[0]!.title, "Backups never leave this server: BACKUP_TARGET is not set for deploy/backup.sh");

  await backupRun("succeeded", null, "copied", 0.1);
  assert.ok(!(await check(true)).includes("ops_backup_copy"));
  const facts = await backupRunFacts(db.app);
  assert.equal(facts.last?.offBox, "copied");
  assert.ok(facts.lastCopiedAt);

  await asOwner(db, k => k.query("UPDATE backup_runs SET finished_at = DATEADD(hour, -40, finished_at)"));
  assert.ok((await check(true)).includes("ops_backup_copy"));
  assert.match((await open("ops_backup_copy"))[0]!.title, /^No backup has run for 40 hours \(limit 36 hours\); the last off-server copy was \S+$/);
  await asOwner(db, k => k.query("DELETE FROM backup_runs"));
  await check(true);
  assert.deepEqual(await open("ops_backup_copy"), []);
});

test("the database refuses a backup run that does not add up, and the application's account may only read it", async () => {
  await assert.rejects(backupRun("failed", null, "not_made", 0), /backup_runs_step_check/, "a failure names its step");
  await assert.rejects(backupRun("succeeded", null, "not_made", 0), /backup_runs_step_check/, "a success made its copy or had no target");
  await assert.rejects(backupRun("succeeded", "a step", "copied", 0), /backup_runs_step_check/);
  await assert.rejects(backupRun("partly", null, "copied", 0), /backup_runs_outcome_check/);
  await assert.rejects(backupRun("succeeded", null, "emailed", 0), /backup_runs_off_box_check/);
  await assert.rejects(q("INSERT INTO backup_runs (outcome, off_box) VALUES ('succeeded', 'copied')"), /permission/i);
  await assert.rejects(q("DELETE FROM job_runs"), /permission/i);
});

test("System health and the status command show each job and the last backup run", async () => {
  const t0 = Date.now();
  await asOwner(db, k => k.query("DELETE FROM backup_runs; DELETE FROM job_runs"));
  await allDone(t0 - 5 * HOUR);
  await backupRun("failed", "checking backup key", "not_made", 2);
  const h = await healthSummary(db.app, { now: new Date(t0) });
  assert.deepEqual(h.jobs.map(j => j.name), names);
  assert.deepEqual(h.jobs.filter(j => j.lateMinutes !== null).map(j => j.name).sort(), ["conditions", "hourly", "minute", "notify", "ops-checks", "reapply"]);
  assert.equal(h.backup.lastRun?.outcome, "failed");
  assert.equal(h.backup.lastRun?.failedStep, "checking backup key");
  assert.equal(h.backup.lastCopiedAt, null);
  const text = formatHealth(h).join("\n");
  assert.match(text, /Backup runs {3}last \S+: FAILED while checking backup key; last off-server copy never/);
  assert.match(text, /\n {2}minute {9}\S+ +LATE \d+ minutes/);
  assert.match(text, /\n {2}daily {10}\S+\n/);
});

// ---- deploy/backup.sh, with a stand-in for docker that captures the statement it would send ------------------------------------------

const BACKUP_SH = resolve(import.meta.dirname, "../../../deploy/backup.sh");

function runBackup(edition: string, args: string[] = []): { status: number | null; stderr: string; statements: string[] } {
  const dir = tempDir();
  const sql = join(dir, "statements.txt");
  writeFileSync(sql, "");
  // Arguments after "compose -f F --env-file E": exec -T mssql sh -c SCRIPT sh [ARG]
  writeFileSync(join(dir, "docker"), `#!/bin/sh
shift 5
[ "$1" = exec ] || exit 0
case "$6" in
  *SERVERPROPERTY*) printf '%s\\n' "$STUB_EDITION" ;;
  *"-d cabinet"*) printf '%s\\n' "$8" >> "$STUB_SQL" ;;
esac
`);
  chmodSync(join(dir, "docker"), 0o755);
  const r = spawnSync("/bin/bash", [BACKUP_SH, ...args], { encoding: "utf8",
    env: { PATH: `${dir}:${process.env.PATH}`, BACKUP_LOG: join(dir, "backup.log"), BACKUP_DIR: join(dir, "backups"), STUB_EDITION: edition, STUB_SQL: sql } });
  return { status: r.status, stderr: r.stderr, statements: readFileSync(sql, "utf8").split("\n").filter(Boolean) };
}

test("backup.sh records a failed run with the step that failed, in a statement the database accepts", async () => {
  await asOwner(db, k => k.query("DELETE FROM backup_runs"));
  const unsupported = runBackup("Some Edition");
  assert.notEqual(unsupported.status, 0);
  assert.match(unsupported.stderr, /^Backup failed: unsupported or empty SQL Server edition; log: /);
  assert.equal(unsupported.statements.length, 1);
  for (const s of unsupported.statements) await asOwner(db, k => k.query(s));
  let last = (await backupRunFacts(db.app)).last!;
  assert.deepEqual([last.outcome, last.failedStep, last.offBox], ["failed", "unsupported or empty SQL Server edition", "not_made"]);

  if (!existsSync("/root/.cabinet-backup-key")) {
    const noKey = runBackup("Express Edition (64-bit)");
    assert.match(noKey.stderr, /^Backup failed: checking backup key; /);
    for (const s of noKey.statements) await asOwner(db, k => k.query(s));
    last = (await backupRunFacts(db.app)).last!;
    assert.equal(last.failedStep, "checking backup key");
  }

  const plan = runBackup("Developer Edition (64-bit)", ["--print-plan"]);
  assert.equal(plan.status, 0);
  assert.deepEqual(plan.statements, [], "printing the plan records nothing");
  const refused = runBackup("Developer Edition (64-bit)", ["--now"]);
  assert.notEqual(refused.status, 0);
  assert.deepEqual(refused.statements, []);
});

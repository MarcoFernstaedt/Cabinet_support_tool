// What the scheduled jobs and the nightly backup last did (plan-to-completion PR 6, decision-log D194). Each job writes when it finished
// and which of its steps failed; deploy/backup.sh writes one backup_runs row per run. The operations checks (ops-health.ts) read both, so
// a stopped job or a backup that never left the server becomes a System health alert instead of a line in a log nobody reads.
import type { Queryable } from "../db/db.js";

const DAY = 86_400_000;

/** The scheduled jobs and how often each is meant to run (main.ts, maintenance.ts, ops-health.ts, error-trends.ts). */
export const JOBS = {
  minute: { everyMs: 60_000, label: "every-minute job (offline alerts, command expiry, rollouts)" },
  reapply: { everyMs: 15_000, label: "replacement re-apply job" },
  conditions: { everyMs: 15_000, label: "firewall and time check of the cabinets their heartbeats marked" },
  notify: { everyMs: 30_000, label: "notification job (alert scan and webhook deliveries)" },
  "ops-checks": { everyMs: 600_000, label: "operations checks" },
  hourly: { everyMs: 3_600_000, label: "hourly job (notification pruning, cabinet disk space)" },
  daily: { everyMs: DAY, label: "nightly job (audit chain check, retention)" },
  "error-trends": { everyMs: DAY, label: "nightly error trends" },
} as const;
export type JobName = keyof typeof JOBS;

/** A job is late once it is three intervals past the run it was due for. */
export const LATE_AFTER_INTERVALS = 3;

/** When this process started its jobs: a job that has not run since is not late until it has had its chance. */
export const JOBS_STARTED_AT = Date.now();

/** Records one finished run of a job: a success when no step failed, otherwise the steps that did, in the order given. */
export async function recordJobRun(db: Queryable, name: JobName, failedSteps: readonly string[], at: Date = new Date()): Promise<void> {
  const failed = failedSteps.length ? failedSteps.join(", ").slice(0, 200) : null;
  await db.query(
    `MERGE job_runs WITH (HOLDLOCK) AS t USING (SELECT CAST($1 AS varchar(32)) AS name) AS s ON t.name = s.name
      WHEN MATCHED THEN UPDATE SET last_success_at = CASE WHEN $3 IS NULL THEN $2 ELSE t.last_success_at END,
        last_failure_at = CASE WHEN $3 IS NULL THEN t.last_failure_at ELSE $2 END, failed_step = ISNULL($3, t.failed_step)
      WHEN NOT MATCHED THEN INSERT (name, last_success_at, last_failure_at, failed_step)
        VALUES ($1, CASE WHEN $3 IS NULL THEN $2 END, CASE WHEN $3 IS NULL THEN NULL ELSE $2 END, $3);`, [name, at, failed]);
}

/**
 * Runs a job's steps one after another, each in its own catch, and records the run. A failed step is logged and does not stop the
 * steps after it. Returns the names of the steps that failed.
 */
export async function runJobSteps(db: Queryable, name: JobName, steps: readonly (readonly [string, () => Promise<unknown>])[], log: (message: string) => void): Promise<string[]> {
  const failed: string[] = [];
  for (const [step, run] of steps) await run().catch(() => { failed.push(step); log(`${step} failed to run.`); });
  await recordJobRun(db, name, failed).catch(() => log(`Recording the ${name} job's run failed.`));
  return failed;
}

/** Records a run of a job whose steps run side by side, once all of them have settled. */
export async function settleJobSteps(db: Queryable, name: JobName, steps: readonly (readonly [string, Promise<unknown>])[], log: (message: string) => void): Promise<string[]> {
  const results = await Promise.allSettled(steps.map(([, p]) => p));
  const failed = steps.filter((_, i) => results[i]!.status === "rejected").map(([step]) => step);
  await recordJobRun(db, name, failed).catch(() => log(`Recording the ${name} job's run failed.`));
  return failed;
}

export interface JobFacts {
  name: JobName; label: string; everyMs: number; lastSuccessAt: string | null; lastFailureAt: string | null; failedStep: string | null; lateMinutes: number | null;
  /** Late by its last success alone, before the evaluating process's start is allowed for. */
  lateBySuccess: boolean;
}

/**
 * Each job with its last success and failure. lateMinutes is how far past its due run a job is once it is late (three intervals past
 * the run it was due for, counted from its last success or from when the evaluating process started, whichever is later); null otherwise.
 */
export async function jobFacts(db: Queryable, now: number = Date.now(), startedAt: number = JOBS_STARTED_AT): Promise<JobFacts[]> {
  const rows = new Map((await db.query<{ name: string; last_success_at: Date | null; last_failure_at: Date | null; failed_step: string | null }>(
    "SELECT name, last_success_at, last_failure_at, failed_step FROM job_runs")).rows.map(r => [r.name, r]));
  return (Object.keys(JOBS) as JobName[]).map(name => {
    const { everyMs, label } = JOBS[name];
    const r = rows.get(name);
    const success = r?.last_success_at?.getTime() ?? 0;
    const overdue = now - (Math.max(success, startedAt) + everyMs);
    const failedLast = !!r?.last_failure_at && (!r.last_success_at || r.last_failure_at > r.last_success_at);
    return { name, label, everyMs, lastSuccessAt: r?.last_success_at?.toISOString() ?? null, lastFailureAt: r?.last_failure_at?.toISOString() ?? null,
      failedStep: failedLast ? r!.failed_step : null, lateMinutes: overdue > LATE_AFTER_INTERVALS * everyMs ? Math.round(overdue / 60_000) : null,
      lateBySuccess: now - (success + everyMs) > LATE_AFTER_INTERVALS * everyMs };
  });
}

export interface BackupRunFacts {
  /** The newest run backup.sh recorded, or null when it never has (backups taken some other way, or not at all). */
  last: { finishedAt: string; outcome: "succeeded" | "failed"; failedStep: string | null; offBox: "copied" | "not_set" | "not_made"; ageMinutes: number } | null;
  lastCopiedAt: string | null;
}

export async function backupRunFacts(db: Queryable, now: number = Date.now()): Promise<BackupRunFacts> {
  const last = (await db.query<{ finished_at: Date; outcome: "succeeded" | "failed"; failed_step: string | null; off_box: "copied" | "not_set" | "not_made" }>(
    "SELECT TOP (1) finished_at, outcome, failed_step, off_box FROM backup_runs ORDER BY finished_at DESC, id DESC")).rows[0];
  const copied = (await db.query<{ at: Date | null }>("SELECT MAX(finished_at) AS at FROM backup_runs WHERE off_box = 'copied'")).rows[0]?.at ?? null;
  return {
    last: last ? { finishedAt: last.finished_at.toISOString(), outcome: last.outcome, failedStep: last.failed_step, offBox: last.off_box,
      ageMinutes: Math.max(0, Math.round((now - last.finished_at.getTime()) / 60_000)) } : null,
    lastCopiedAt: copied ? copied.toISOString() : null,
  };
}

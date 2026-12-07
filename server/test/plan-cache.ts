// Reading SQL Server's plan cache from a test. The cache is the instance's, shared with every other test database: another file
// restoring, changing or dropping a database can empty it, or leave this database briefly "in transition" (error 952).
import type { Queryable } from "../src/db/db.js";

const IN_TRANSITION = 952;

/** Runs a statement as the database owner, again after a short wait while the database is in transition. */
export async function ownerStatement(owner: Queryable, text: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try { await owner.query(text); return; }
    catch (e) {
      if ((e as { number?: number }).number !== IN_TRANSITION || attempt >= 10) throw e;
      await new Promise(r => setTimeout(r, 500));
    }
  }
}

/**
 * The cached plans of this database whose statement text holds every fragment. `run` makes the statements run; it runs again when
 * the cache was emptied before the plans could be read.
 */
export async function cachedPlans(owner: Queryable, database: string, fragments: string[], run: () => Promise<unknown>): Promise<string[]> {
  const where = fragments.map((_, i) => `CHARINDEX($${i + 2}, st.text) > 0`).join(" AND ");
  for (let attempt = 1; ; attempt++) {
    await run();
    const plans = (await owner.query<{ p: string }>(
      `SELECT CAST(qp.query_plan AS nvarchar(max)) AS p FROM sys.dm_exec_query_stats qs CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) st
         CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle) qp
        WHERE ${where} AND CHARINDEX($1, CAST(qp.query_plan AS nvarchar(max))) > 0`, [`[${database}]`, ...fragments])).rows.map(r => r.p);
    if (plans.length > 0 || attempt >= 5) return plans;
  }
}

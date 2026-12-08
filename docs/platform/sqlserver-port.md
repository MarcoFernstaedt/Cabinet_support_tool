# Microsoft SQL Server: how the platform talks to its database

The platform database is **Microsoft SQL Server 2025** (the owner chose SQL Server in October 2026 and moved to 2025 on 2026-12-07, [D203](decision-log.md#d203-the-platform-moves-to-sql-server-2025-express-holds-50-gb-the-server-refuses-an-older-version-and-databases-run-at-compatibility-level-170-2026-12-08)). `server/migrations/0001_baseline.sql`
is the schema's baseline; later migrations add to it and are never edited once applied.

## The data layer (`server/src/db/db.ts`)

- `createPool(url)` returns a `Pool`. The URL is `sqlserver://user:password@host:1433/database?encrypt=true&trustServerCertificate=false`.
- `pool.query(sql, params)` and `tx.query(sql, params)` take `$1`, `$2` placeholders (turned into `@p1`, `@p2`) and return `{ rows, rowCount }`.
- `transaction(pool, async tx => …)` runs one transaction. A deadlock victim is run again (up to 3 times), so the function must change nothing outside the database.
- `lock(tx, name)` serializes a section by name until the transaction ends. It waits at most 5 s; a deadlock between named locks (`sp_getapplock` returns -3) is reported as a deadlock (`LockDeadlock`, number 1205), so `transaction()` runs the work again.
- `notify(tx, channel, payload)` writes a row to the `notifications` table; triggers do the same for new commands, command results and alert changes. Server processes poll the table (`src/db/notifications.ts`); each poll also re-reads a short window below the newest id it saw, because IDENTITY values can commit out of order, and the feed reports itself down after 3 failed polls.
- `isUniqueViolation(e)` and `isDeadlock(e)` recognise SQL Server's error numbers.
- `audit(tx, entry)` calls the `audit_append` procedure; `auditMany(tx, entries)` calls `audit_append_many`, which chains several entries in one call with the same hash. The application's role cannot write the audit tables itself.
- `verifyAuditChain(db, batch, from?)` checks the whole chain, or only what follows a checkpoint (`auditCheckpoint`, `advanceAuditCheckpoint`; the nightly check is incremental, the Sunday one whole).

What the layer does for the rest of the code, so the rest need not think about it:

- JavaScript values become fixed SQL types: strings `nvarchar`, integers `int` or `bigint`, numbers with a fraction `float`, booleans `bit`, `Date` `datetime2(3)`, `Buffer` `varbinary`, objects and arrays JSON text.
- GUIDs come back in lower case. Columns listed in `src/db/json-columns.ts` come back parsed (objects and arrays; `value` any JSON), whether `nvarchar` or `varchar`.
- `bigint` columns come back as strings; `int` as numbers.

## Schema conventions

| Kind of value | SQL Server type |
|---|---|
| Identifiers | `uniqueidentifier` (`DEFAULT NEWID()`) |
| Text | `nvarchar(n)`; indexed or constrained columns are bounded (at most 450), others `nvarchar(max)` |
| Times | `datetime2(3)`, always UTC (`SYSUTCDATETIME()`); the audit time is `datetime2(6)` |
| Flags | `bit` |
| JSON | `varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8` with `CHECK (ISJSON(col) = 1)` (UTF-8: half the bytes of `nvarchar`) |
| Lists | JSON array in `nvarchar(max)` |
| Bytes | `varbinary(n)` |
| Sequence numbers | `bigint IDENTITY` |
| Partial indexes | filtered index (no `OR`, no computed columns in the filter) |
| Pattern checks | `LIKE` pattern with a binary collation |

Reserved words used as column names must be bracketed in queries: `[key]` (issue_types, settings), and when in doubt `[at]`, `[match]`, `[before]`, `[after]`, `[value]`, `[user]`.

The database must use a case-insensitive collation (the SQL Server default `SQL_Latin1_General_CP1_CI_AS` is fine). Row versioning (`READ_COMMITTED_SNAPSHOT`) is switched on by the migrator so readers never block writers.

## Idioms the code relies on

- A statement with `OUTPUT` on a table that has triggers (`commands`, `alerts`) writes into a table variable:
  `DECLARE @o TABLE (…); … OUTPUT inserted.x INTO @o …; SELECT x FROM @o;`.
- An upsert is `MERGE t WITH (HOLDLOCK) USING (SELECT …) s ON … WHEN MATCHED THEN UPDATE … WHEN NOT MATCHED THEN INSERT …;`,
  ending in a semicolon; "insert unless present" is `IF NOT EXISTS (…) INSERT …`, or an insert that catches `isUniqueViolation`.
- A list parameter is a JSON array: `x IN (SELECT value FROM OPENJSON($1))`, cast to `uniqueidentifier` for GUID columns.
- A queue is taken with `WITH (UPDLOCK, ROWLOCK, READPAST)`; a named section with `lock(tx, name)`; a wake-up with
  `notify(tx, channel, payload)` and the notification poller.
- A flag is compared as `= 1` or `= 0`, and a flag in a select list is `CASE WHEN … THEN 1 ELSE 0 END`.
- SQL Server sorts NULL first ascending, so "nulls last" is `ORDER BY CASE WHEN x IS NULL THEN 1 ELSE 0 END, x DESC`.
- `LIKE` is case-insensitive under the database collation; search text escapes `[`, `%` and `_`.

## Query rules

Every query is parameterized (never build SQL from input; table and column names that vary come from a fixed list in code), the application's role has only the rights in the baseline migration, and the audit log is written only through `audit_append`.

## What is different on purpose

- The audit chain hashes UTF-16 text because SQL Server's `HASHBYTES` does (verification in `verifyAuditChain` matches).
- SQL Server has no `TRUNCATE` trigger. The audit table's owner could truncate it; the application's role cannot (it has no `ALTER`), and the hash chain would show the loss.
- The semantic version check on `agent_releases.version` is a looser `LIKE` pattern; the contract schema is the strict check and runs before anything reaches the database.

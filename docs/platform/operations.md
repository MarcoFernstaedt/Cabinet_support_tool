# Operations: what the platform records about itself

The platform counts its own health so the host admin can see trouble coming, with no outside service. **No email is ever sent.** The alerts show in the console, and go to the webhooks an Admin routes System health alerts to ([notifications](notifications.md)); an external uptime monitor can poll the `/health` address.

## What is collected, and where

| What | Where | How |
|---|---|---|
| Requests answered, requests turned away (503 and 429), other server errors (5xx) by route pattern and status, the class of unexpected errors (type name and SQL Server or driver code), agent certificate refusals by reason, retention run results | table `ops_counters` (hour, kind, code, count) | counted in memory by each server process, written in one batched statement a minute |
| Database connection wait (95th percentile of a second-by-second sample, highest of the hour), event-loop delay (95th percentile, highest of the hour) | `ops_counters`, kinds starting `g_` | same |
| Database size against the edition limit, log size, free disk on the volumes holding the database, age of the last full or differential backup, certificate authority expiry, next cabinet certificate to expire, when the audit chain was last verified, when retention last ran, online and offline cabinets | read live from SQL Server's catalog views, `msdb.dbo.backupset` and the platform tables when the page is opened or a check runs | nothing is stored |
| When each scheduled job last succeeded, when it last failed, and the steps that failed in its last failed run | table `job_runs` (one row per job) | written by the job at the end of each run |
| How each nightly backup ended: succeeded or the step that failed, and whether the copy reached `BACKUP_TARGET` | table `backup_runs` | written by `deploy/backup.sh`; it deletes its own rows after 90 days |
| Open operations alerts | `security_alerts` (kinds `ops_database`, `ops_disk`, `ops_backup`, `ops_backup_copy`, `ops_job`, `ops_notify`, `ops_errors`, `ops_shed`, `ops_migration`, `ops_ca`) | one open alert per kind, and per job for `ops_job` |
| Agent faults | `agent_status` events from the cabinet's agent: `check` and `code` fields only (`loop_restart` with the loop name and exception type, `renewal_failed` with `http_<status>` or `unreachable`, plus the existing event-queue losses and upgrade status) | at most once an hour per code; shown on the cabinet page with the other agent status events |

Counter rows carry no message text, no identifier (no cabinet, user, address or URL: routes are patterns such as `/agent/v1/events`) and no payload. A code is cut to 80 characters of letters, digits and `_ . : / -`; the meter refuses kinds it does not know and holds at most 300 different codes between writes.

## What is NOT collected

No file contents, screenshots or keystrokes; nothing from the cabinet application's database (the platform never connects to it); never the Windows Security log; no exception messages (only the exception's type name and a code); no request or response bodies; no names, addresses or identifiers in counters.

## Retention

`ops_counters` rows are kept 90 days and pruned by the nightly retention job. Operations alerts follow the security alert retention (they are kept until resolved, then with the other resolved alerts). Agent status events follow the event retention (90 days).

## Who can see it

Admins only: the **System health** page (Admin -> System health, `GET /api/admin/system-health`, no parameters, never cached, no secrets) and the open alerts on the Security alerts page. The host admin also has the command `platform-admin status`, which prints the same summary on the server.

## The alerts

| Alert | Raised when | Clears |
|---|---|---|
| `ops_database` | database data files reach 70% (and then 85%) of the edition limit (SQL Server 2025 Express: 50 GB, older Express 10 GB; no alert on editions without a limit). One alert; its title shows the level. | on its own, under 70% |
| `ops_disk` | free space on a volume holding the database is under 10% or 5 GB | on its own |
| `ops_backup` | the last full or differential backup is older than 36 hours, or none is recorded | on its own |
| `ops_backup_copy` | the last run `deploy/backup.sh` recorded failed (the title names the step), no run has been recorded for 36 hours, or, on a production install, the last run had no `BACKUP_TARGET`. Nothing until backup.sh has recorded a run. | on its own |
| `ops_job` | a scheduled job is three intervals past the run it was due for (the minute job, replacement re-apply, operations checks, the hourly and nightly jobs, error trends); one alert per job, naming the steps that failed | on its own, when the job finishes again |
| `ops_ca` | the certificate authority expires within 60 days | on its own |
| `ops_notify` | a notification route failed three deliveries in a row, or gave a message up ([notifications](notifications.md)); one per route | on its own, at the route's next successful delivery |
| `ops_errors` | 20 or more server errors and at least 2% of requests over 5 minutes | an Admin closes it |
| `ops_shed` | more than 5% of requests turned away in each of 10 minutes (each minute with at least 20 requests) | an Admin closes it |
| `ops_migration` | a database migration failed (raised by `platform-admin migrate` through `security.ts`, audited like the others; D110) | an Admin closes it |
| `audit_chain`, `certificate` | already existed: a broken audit chain; a cabinet certificate about to expire | as before |

The checks run every 10 minutes (and 30 seconds after start-up). Rates are judged per server process.

## Permissions the database account needs

The size guard works with the application's normal account (`sys.database_files`). Free disk and backup age need more, and show "unknown" without raising anything until the host admin grants them:

```sql
GRANT VIEW SERVER PERFORMANCE STATE TO [cabinet_app_login];   -- SQL Server 2022 and later: sys.dm_os_volume_stats
USE msdb; CREATE USER [cabinet_app_login] FOR LOGIN [cabinet_app_login]; GRANT SELECT ON dbo.backupset TO [cabinet_app_login];
```

## Upgrading SQL Server to 2025

The platform runs on SQL Server 2025 or later ([D203](decision-log.md#d203-the-platform-moves-to-sql-server-2025-express-holds-50-gb-the-server-refuses-an-older-version-and-databases-run-at-compatibility-level-170-2026-12-08)). On an older server, a new install stops
before it creates the database, and `migrate` stops before it changes an existing one; both say which version they found.

The upgrade cannot be undone in place: on its first start SQL Server 2025 upgrades the databases in its volume, and a 2022 server
cannot open them afterwards. Any update that brings the 2025 image does this, including the ordinary update in
[deploy](../../deploy/README.md) ("Update"), so read this section before updating past the release that moved to 2025.

To move an install of the compose kit (`cabinet-compose-local` in place of `docker compose` where `deploy/.env` is protected):

1. Take a backup and check it finished: `sudo deploy/backup.sh` (see [deploy](../../deploy/README.md)). Note the file it wrote in
   `/var/backups/cabinet`.
2. Note the revision you are on (`git rev-parse HEAD`). Its `deploy/compose.yaml` names the 2022 image; the way back needs both.
3. Update the repository, then from `deploy/` run `docker compose pull mssql` and `docker compose up -d mssql`. The server upgrades the
   database in the `cabinet_mssqldata` volume.
4. Start the platform as usual (`docker compose up -d --build`). `migrate` raises the database to compatibility level 170 and applies
   any new migrations. System health then shows the 50 GB limit for Express.

The way back, if 2025 has to be left: the upgraded volume is no use to a 2022 server, and the restore steps in
[deploy](../../deploy/README.md) run on the `mssql` service, which is 2025 until the old revision is back.

1. `docker compose down`, then keep the upgraded data aside rather than deleting it:
   `docker volume create cabinet_mssqldata_2025` and
   `docker run --rm -v cabinet_mssqldata:/from -v cabinet_mssqldata_2025:/to debian:bookworm-slim cp -a /from/. /to/`.
2. `docker volume rm cabinet_mssqldata`, and `git checkout` the revision from step 2 above.
3. `docker compose up -d --build`: SQL Server 2022 starts on an empty volume and the platform creates an empty database and a new
   `cabinet_app_login`.
4. Restore the backup from step 1 above with the restore steps in [deploy](../../deploy/README.md), but leave out the final
   `&& docker compose up -d`: the server stays stopped.
5. The restored database's user still points at the login of the old server, which the empty volume no longer has. Point it at the
   new one, as sa:
   `docker compose exec -T mssql sh -c '/opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -d cabinet -Q "ALTER USER [cabinet_app_login] WITH LOGIN = [cabinet_app_login]"'`
   (the same step [PORTABILITY](../../deploy/PORTABILITY.md) gives for a move).
6. `docker compose up -d`.

Everything written after the backup is lost on the way back; the copy in `cabinet_mssqldata_2025` still holds it, readable by a 2025
server only.

## Sizes

See "Database size" and "Events: 90 days within the Express limit" in [performance](performance.md). `ops_counters` is small: about 100 codes x 24 hours x 90 days, well under 20 MB.

-- No silent server failures (plan-to-completion PR 6). Each scheduled job writes when it last finished, and which of its steps failed;
-- the nightly backup script writes how each run ended and whether its copy reached the off-server target. The operations checks read
-- both and raise a System health alert for a late job, a failed backup run, a missing off-server copy, or a production install whose
-- backups never leave the server. One row per job; the backup script keeps its own rows to 90 days.
CREATE TABLE job_runs (
  [name] varchar(32) NOT NULL CONSTRAINT [job_runs_pkey] PRIMARY KEY,
  [last_success_at] datetime2(3) NULL,
  [last_failure_at] datetime2(3) NULL,
  [failed_step] varchar(200) NULL
);
GO
GRANT INSERT, SELECT, UPDATE ON job_runs TO cabinet_app;
GO

-- Written by deploy/backup.sh through sqlcmd inside the SQL Server container, so the server needs only to read it.
CREATE TABLE backup_runs (
  [id] bigint IDENTITY(1, 1) NOT NULL CONSTRAINT [backup_runs_pkey] PRIMARY KEY,
  [finished_at] datetime2(0) NOT NULL CONSTRAINT [backup_runs_finished_at_default] DEFAULT SYSUTCDATETIME(),
  [outcome] varchar(10) NOT NULL CONSTRAINT [backup_runs_outcome_check] CHECK ([outcome] IN ('succeeded', 'failed')),
  [failed_step] varchar(80) NULL,
  [off_box] varchar(10) NOT NULL CONSTRAINT [backup_runs_off_box_check] CHECK ([off_box] IN ('copied', 'not_set', 'not_made')),
  CONSTRAINT [backup_runs_step_check] CHECK (([outcome] = 'failed' AND [failed_step] IS NOT NULL) OR ([outcome] = 'succeeded' AND [failed_step] IS NULL AND [off_box] <> 'not_made'))
);
GO
CREATE INDEX [backup_runs_finished] ON backup_runs ([finished_at]);
GO
GRANT SELECT ON backup_runs TO cabinet_app;
GO

ALTER TABLE security_alerts DROP CONSTRAINT [security_alerts_kind_check];
GO
ALTER TABLE security_alerts ADD CONSTRAINT [security_alerts_kind_check] CHECK (kind IN ('write_volume', 'failed_logins', 'failed_step_ups', 'new_location', 'new_device',
  'audit_chain', 'agent_self_check', 'package_refused', 'signature_failure', 'certificate',
  'ops_database', 'ops_disk', 'ops_backup', 'ops_errors', 'ops_shed', 'ops_migration', 'ops_ca', 'ops_job', 'ops_backup_copy'));
GO

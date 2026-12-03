CREATE TABLE action_runs (
  [id] uniqueidentifier NOT NULL CONSTRAINT [action_runs_pkey] PRIMARY KEY,
  [action_id] uniqueidentifier NOT NULL CONSTRAINT [action_runs_action_fkey] REFERENCES actions([id]),
  [definition] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [action_runs_definition_check] CHECK (ISJSON([definition], OBJECT) = 1 AND LEN([definition]) <= 131072),
  [params] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [action_runs_params_check] CHECK (ISJSON([params], OBJECT) = 1 AND LEN([params]) <= 65536),
  [risk] nvarchar(8) NOT NULL CONSTRAINT [action_runs_risk_check] CHECK ([risk] IN ('read', 'change', 'high')),
  [state] nvarchar(12) NOT NULL CONSTRAINT [action_runs_state_check] CHECK ([state] IN ('running', 'succeeded', 'failed', 'stopped')),
  [started_by] uniqueidentifier NOT NULL CONSTRAINT [action_runs_started_by_fkey] REFERENCES users([id]),
  [started_at] datetime2(3) NOT NULL CONSTRAINT [action_runs_started_at_default] DEFAULT SYSUTCDATETIME(),
  [finished_at] datetime2(3) NULL,
  [message] nvarchar(500) NULL
);
GO
CREATE INDEX action_runs_state ON action_runs ([state], [started_at]);
GO
GRANT INSERT, SELECT, UPDATE, DELETE ON action_runs TO cabinet_app;
GO

CREATE TABLE action_run_targets (
  [run_id] uniqueidentifier NOT NULL,
  [cabinet_id] uniqueidentifier NOT NULL,
  [state] nvarchar(12) NOT NULL CONSTRAINT [action_run_targets_state_check] CHECK ([state] IN ('running', 'succeeded', 'failed', 'skipped')),
  [current_step] int NOT NULL CONSTRAINT [action_run_targets_current_step_default] DEFAULT 0,
  [steps] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [action_run_targets_steps_check] CHECK (ISJSON([steps], ARRAY) = 1 AND LEN([steps]) <= 131072),
  [command_id] uniqueidentifier NULL,
  [finished_at] datetime2(3) NULL,
  CONSTRAINT [action_run_targets_pkey] PRIMARY KEY ([run_id], [cabinet_id])
);
GO
ALTER TABLE action_run_targets ADD CONSTRAINT [action_run_targets_run_id_fkey] FOREIGN KEY ([run_id]) REFERENCES action_runs([id]);
GO
ALTER TABLE action_run_targets ADD CONSTRAINT [action_run_targets_cabinet_id_fkey] FOREIGN KEY ([cabinet_id]) REFERENCES cabinets([id]);
GO
CREATE INDEX action_run_targets_cabinet ON action_run_targets ([cabinet_id], [run_id]);
GO
GRANT INSERT, SELECT, UPDATE, DELETE ON action_run_targets TO cabinet_app;
GO

ALTER TABLE approval_requests DROP CONSTRAINT [approval_requests_kind_check];
GO
ALTER TABLE approval_requests ADD CONSTRAINT [approval_requests_kind_check] CHECK ([kind] IN ('rollout', 'packageRollout', 'actionRun'));
GO

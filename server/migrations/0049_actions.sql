CREATE TABLE actions (
  [id] uniqueidentifier NOT NULL CONSTRAINT [actions_pkey] PRIMARY KEY,
  [series_id] uniqueidentifier NOT NULL,
  [version] int NOT NULL CONSTRAINT [actions_version_check] CHECK ([version] >= 1),
  [name] nvarchar(80) NOT NULL,
  [description] nvarchar(500) NULL,
  [definition] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [actions_definition_check] CHECK (ISJSON([definition], OBJECT) = 1 AND LEN([definition]) <= 65536),
  [risk] nvarchar(8) NOT NULL CONSTRAINT [actions_risk_check] CHECK ([risk] IN ('read', 'change', 'high')),
  [state] nvarchar(12) NOT NULL CONSTRAINT [actions_state_check] CHECK ([state] IN ('proposed', 'signed', 'rejected', 'superseded', 'retired')),
  [proposed_by] uniqueidentifier NOT NULL CONSTRAINT [actions_proposed_by_fkey] REFERENCES users([id]),
  [proposed_at] datetime2(3) NOT NULL CONSTRAINT [actions_proposed_at_default] DEFAULT SYSUTCDATETIME(),
  [decided_by] uniqueidentifier NULL CONSTRAINT [actions_decided_by_fkey] REFERENCES users([id]),
  [decided_at] datetime2(3) NULL,
  [decision_reason] nvarchar(500) NULL,
  [retired_by] uniqueidentifier NULL CONSTRAINT [actions_retired_by_fkey] REFERENCES users([id]),
  [retired_at] datetime2(3) NULL,
  CONSTRAINT [actions_self_check] CHECK ([decided_by] IS NULL OR [decided_by] <> [proposed_by]),
  CONSTRAINT [actions_series_version] UNIQUE ([series_id], [version])
);
GO
CREATE UNIQUE INDEX actions_one_signed_per_series ON actions ([series_id]) WHERE [state] = 'signed';
GO
CREATE UNIQUE INDEX actions_signed_name ON actions ([name]) WHERE [state] = 'signed';
GO
CREATE INDEX actions_state ON actions ([state], [proposed_at]);
GO
GRANT INSERT, SELECT, UPDATE ON actions TO cabinet_app;
GO

CREATE TABLE approval_requests (
  [id] uniqueidentifier NOT NULL CONSTRAINT [approval_requests_pkey] PRIMARY KEY,
  [kind] nvarchar(32) NOT NULL CONSTRAINT [approval_requests_kind_check] CHECK ([kind] IN ('rollout', 'packageRollout')),
  [requested_by] uniqueidentifier NOT NULL CONSTRAINT [approval_requests_requested_by_fkey] REFERENCES users([id]),
  [request_body] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [approval_requests_body_check] CHECK (ISJSON([request_body]) = 1 AND LEN([request_body]) <= 65536),
  [digest] char(64) NOT NULL CONSTRAINT [approval_requests_digest_check] CHECK ([digest] NOT LIKE '%[^0-9a-f]%'),
  [risk] nvarchar(16) NOT NULL CONSTRAINT [approval_requests_risk_check] CHECK ([risk] IN ('change', 'high')),
  [summary] nvarchar(400) NOT NULL,
  [cabinet_count] int NOT NULL,
  [sync_count] int NOT NULL,
  [reason] nvarchar(500) NULL,
  [state] nvarchar(16) NOT NULL CONSTRAINT [approval_requests_state_check] CHECK ([state] IN ('pending', 'approved', 'denied', 'expired', 'stale', 'executed', 'failed')),
  [decided_by] uniqueidentifier NULL CONSTRAINT [approval_requests_decided_by_fkey] REFERENCES users([id]),
  [decision_reason] nvarchar(500) NULL,
  [decided_at] datetime2(3) NULL,
  [outcome] nvarchar(500) NULL,
  [result_id] uniqueidentifier NULL,
  [created_at] datetime2(3) NOT NULL CONSTRAINT [approval_requests_created_default] DEFAULT SYSUTCDATETIME(),
  [escalate_at] datetime2(3) NOT NULL,
  [escalated] bit NOT NULL CONSTRAINT [approval_requests_escalated_default] DEFAULT 0,
  [expires_at] datetime2(3) NOT NULL,
  CONSTRAINT [approval_requests_self_check] CHECK ([decided_by] IS NULL OR [decided_by] <> [requested_by])
);
GO
CREATE INDEX approval_requests_pending ON approval_requests ([expires_at]) WHERE [state] = 'pending';
GO
CREATE INDEX approval_requests_created ON approval_requests ([created_at]);
GO
GRANT INSERT, SELECT, UPDATE, DELETE ON approval_requests TO cabinet_app;
GO

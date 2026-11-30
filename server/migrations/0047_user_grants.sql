CREATE TABLE user_grants (
  [user_id] uniqueidentifier NOT NULL CONSTRAINT [user_grants_user_fkey] REFERENCES users([id]),
  [ability] nvarchar(32) NOT NULL CONSTRAINT [user_grants_ability_check] CHECK ([ability] IN ('runRollouts', 'configureCabinets', 'changeRoles',
    'sendPackages', 'runReadActions', 'runChangeActions', 'runHighActions', 'runSqlReads', 'runSqlChanges', 'skipApprovalChange', 'skipApprovalHigh')),
  [client_id] uniqueidentifier NULL CONSTRAINT [user_grants_client_fkey] REFERENCES clients([id]),
  [granted_by] uniqueidentifier NOT NULL CONSTRAINT [user_grants_granted_by_fkey] REFERENCES users([id]),
  [granted_at] datetime2(3) NOT NULL CONSTRAINT [user_grants_granted_default] DEFAULT SYSUTCDATETIME(),
  [client_key] AS ISNULL(CAST(CONVERT(nvarchar(36), [client_id]) AS nvarchar(36)), N'all') PERSISTED NOT NULL
);
GO
ALTER TABLE user_grants ADD CONSTRAINT [user_grants_pkey] PRIMARY KEY CLUSTERED ([user_id], [ability], [client_key]);
GO
GRANT INSERT, SELECT, DELETE ON user_grants TO cabinet_app;
GO

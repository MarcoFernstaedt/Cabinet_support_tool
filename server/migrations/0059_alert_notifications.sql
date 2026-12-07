-- Alert notifications (plan-to-completion PR 7, decision-log D195). An Admin adds a route: a webhook address (Microsoft Teams, Slack or
-- any endpoint) with what it receives. The address carries its own access token, so it is stored sealed (CONSOLE_SECRET_KEY) and shown
-- only as its host; each route has its own signing key, also sealed, for the HMAC the receiver can check. A minute's new and closed
-- alerts become deliveries, grouped by site, sent with retries; a route that keeps failing raises a System health alert.
CREATE TABLE notification_routes (
  [id] uniqueidentifier NOT NULL CONSTRAINT [notification_routes_pkey] PRIMARY KEY,
  [name] nvarchar(80) NOT NULL,
  [kind] varchar(8) NOT NULL CONSTRAINT [notification_routes_kind_check] CHECK ([kind] IN ('teams', 'slack', 'generic')),
  [url_sealed] varbinary(2200) NOT NULL,
  [url_host] nvarchar(253) NOT NULL,
  [signing_key_sealed] varbinary(128) NOT NULL,
  [client_id] uniqueidentifier NULL CONSTRAINT [notification_routes_client_fkey] REFERENCES clients([id]),
  [cabinet_alerts] bit NOT NULL,
  [digest] bit NOT NULL,
  [system_health] bit NOT NULL,
  [created_by] uniqueidentifier NOT NULL CONSTRAINT [notification_routes_created_by_fkey] REFERENCES users([id]),
  [created_at] datetime2(3) NOT NULL CONSTRAINT [notification_routes_created_at_default] DEFAULT SYSUTCDATETIME(),
  [removed_at] datetime2(3) NULL,
  [last_ok_at] datetime2(3) NULL,
  [last_error_at] datetime2(3) NULL,
  [last_error] varchar(40) NULL,
  [failures] int NOT NULL CONSTRAINT [notification_routes_failures_default] DEFAULT 0,
  CONSTRAINT [notification_routes_receives_check] CHECK ([cabinet_alerts] = 1 OR [digest] = 1 OR [system_health] = 1)
);
GO
CREATE UNIQUE INDEX [notification_routes_name] ON notification_routes ([name]) WHERE [removed_at] IS NULL;
GO

CREATE TABLE notification_deliveries (
  [id] bigint IDENTITY(1, 1) NOT NULL CONSTRAINT [notification_deliveries_pkey] PRIMARY KEY,
  [route_id] uniqueidentifier NOT NULL CONSTRAINT [notification_deliveries_route_fkey] REFERENCES notification_routes([id]),
  [kind] varchar(8) NOT NULL CONSTRAINT [notification_deliveries_kind_check] CHECK ([kind] IN ('opened', 'closed', 'digest', 'test')),
  [content] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [notification_deliveries_content_check] CHECK (ISJSON([content], OBJECT) = 1 AND LEN([content]) <= 262144),
  [created_at] datetime2(3) NOT NULL CONSTRAINT [notification_deliveries_created_at_default] DEFAULT SYSUTCDATETIME(),
  [attempts] int NOT NULL CONSTRAINT [notification_deliveries_attempts_default] DEFAULT 0,
  [next_attempt_at] datetime2(3) NOT NULL CONSTRAINT [notification_deliveries_next_default] DEFAULT SYSUTCDATETIME(),
  [sent_at] datetime2(3) NULL,
  [given_up_at] datetime2(3) NULL,
  [last_error] varchar(40) NULL
);
GO
CREATE INDEX [notification_deliveries_due] ON notification_deliveries ([next_attempt_at]) INCLUDE ([route_id]) WHERE [sent_at] IS NULL AND [given_up_at] IS NULL;
GO
CREATE INDEX [notification_deliveries_created] ON notification_deliveries ([created_at]);

-- The notify scan reads cabinet alerts opened or closed in a 30-second window, every 30 seconds.
CREATE INDEX [alerts_created] ON alerts ([created_at]) INCLUDE ([severity], [cabinet_id]) WITH (DATA_COMPRESSION = PAGE);
CREATE INDEX [alerts_resolved] ON alerts ([resolved_at]) INCLUDE ([severity], [cabinet_id]) WHERE [resolved_at] IS NOT NULL WITH (DATA_COMPRESSION = PAGE);
GO

-- How far the alert scan has read, and the last day a digest was made. One row.
CREATE TABLE notification_state (
  [id] int NOT NULL CONSTRAINT [notification_state_pkey] PRIMARY KEY CONSTRAINT [notification_state_one] CHECK ([id] = 1),
  [read_through] datetime2(3) NOT NULL,
  [digest_day] date NULL
);
GO
INSERT INTO notification_state (id, read_through) VALUES (1, SYSUTCDATETIME());
GO

GRANT INSERT, SELECT, UPDATE ON notification_routes TO cabinet_app;
GRANT DELETE, INSERT, SELECT, UPDATE ON notification_deliveries TO cabinet_app;
GRANT SELECT, UPDATE ON notification_state TO cabinet_app;
GO

ALTER TABLE security_alerts DROP CONSTRAINT [security_alerts_kind_check];
GO
ALTER TABLE security_alerts ADD CONSTRAINT [security_alerts_kind_check] CHECK (kind IN ('write_volume', 'failed_logins', 'failed_step_ups', 'new_location', 'new_device',
  'audit_chain', 'agent_self_check', 'package_refused', 'signature_failure', 'certificate',
  'ops_database', 'ops_disk', 'ops_backup', 'ops_errors', 'ops_shed', 'ops_migration', 'ops_ca', 'ops_job', 'ops_backup_copy', 'ops_notify'));
GO

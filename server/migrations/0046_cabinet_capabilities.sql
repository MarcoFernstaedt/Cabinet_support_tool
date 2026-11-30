CREATE TABLE cabinet_capabilities (
  [cabinet_id] uniqueidentifier NOT NULL CONSTRAINT [cabinet_capabilities_pkey] PRIMARY KEY
    CONSTRAINT [cabinet_capabilities_cabinet_fkey] REFERENCES cabinets([id]) ON DELETE CASCADE,
  [digest] char(64) NOT NULL CONSTRAINT [cabinet_capabilities_digest_check] CHECK ([digest] NOT LIKE '%[^0-9a-f]%'),
  [capabilities] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NOT NULL CONSTRAINT [cabinet_capabilities_json_check] CHECK (ISJSON([capabilities]) = 1 AND LEN([capabilities]) <= 16384),
  [agent_version] nvarchar(64) NOT NULL,
  [announced_digest] char(64) NULL CONSTRAINT [cabinet_capabilities_announced_check] CHECK ([announced_digest] NOT LIKE '%[^0-9a-f]%'),
  [announced_version] nvarchar(64) NULL,
  [reported_at] datetime2(3) NOT NULL CONSTRAINT [cabinet_capabilities_reported_default] DEFAULT SYSUTCDATETIME()
);
GO
GRANT INSERT, SELECT, UPDATE ON cabinet_capabilities TO cabinet_app;
GO

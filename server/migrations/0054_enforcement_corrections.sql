-- Recording the broker's corrections and the repeated-correction alert (fleet-management plan, PR 5; docs/spec/09-open-decisions.md
-- "Enforcement engine (§5.4)"). When the broker puts an enforced setting back it reports it as an event (kind enforcement); the server
-- records each correction here and raises an alert when one category keeps drifting on a cabinet, so an operator can find what keeps
-- changing it (a group policy, another tool, or something worse) and work with the client. The acked-revision columns let the console
-- see when a cabinet has not yet picked up a newly signed policy.
ALTER TABLE enforcement_policies ADD [acked_revision] char(64) NULL, [acked_at] datetime2(3) NULL;
GO
CREATE TABLE enforcement_corrections (
  [id] uniqueidentifier NOT NULL CONSTRAINT [enforcement_corrections_pkey] PRIMARY KEY CONSTRAINT [enforcement_corrections_id_default] DEFAULT NEWID(),
  [cabinet_id] uniqueidentifier NOT NULL CONSTRAINT [enforcement_corrections_cabinet_fkey] REFERENCES cabinets([id]),
  [category] nvarchar(32) NOT NULL CONSTRAINT [enforcement_corrections_category_check] CHECK ([category] IN ('services.watched', 'services.disabled', 'firewall.policy', 'usb.suspendOff')),
  [revision] char(64) NULL,
  [event_id] uniqueidentifier NULL,
  [at] datetime2(3) NOT NULL CONSTRAINT [enforcement_corrections_at_default] DEFAULT SYSUTCDATETIME()
);
GO
-- Counting a cabinet's recent corrections of one category, to decide the repeated-correction alert.
CREATE INDEX enforcement_corrections_recent ON enforcement_corrections ([cabinet_id], [category], [at]);
GO
GRANT INSERT, SELECT, DELETE ON enforcement_corrections TO cabinet_app;
GO

-- The repeated-correction alert: a cabinet whose broker keeps putting the same standard back.
INSERT INTO issue_types ([id], [key], [name], [severity], [description], [built_in], [scope]) VALUES
  (N'00000000-0000-4000-8000-000000000131', N'enforcement_repeated', N'A standard keeps being put back', N'minor', N'The cabinet''s agent has had to put the same enforced standard back several times in a short period: something on the cabinet keeps changing it (a group policy, another management tool, or a fault). The agent is holding the standard, but the repeated change is worth finding. Open the standard and the cabinet''s recent events to see what keeps changing it, then fix the source or agree the change with the client''s team.', 1, N'cabinet');
GO

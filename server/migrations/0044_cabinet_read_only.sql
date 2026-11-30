UPDATE cabinets SET [read_only] = 0 WHERE [read_only] IS NULL;
GO
IF NOT EXISTS (
  SELECT 1 FROM sys.default_constraints d
  JOIN sys.columns c ON c.object_id = d.parent_object_id AND c.column_id = d.parent_column_id
  WHERE c.object_id = OBJECT_ID(N'dbo.cabinets') AND c.name = N'read_only'
)
  ALTER TABLE cabinets ADD CONSTRAINT [cabinets_read_only_default] DEFAULT (0) FOR [read_only];
GO
IF EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID(N'dbo.cabinets') AND name = N'read_only' AND is_nullable = 1
)
  ALTER TABLE cabinets ALTER COLUMN [read_only] bit NOT NULL;
GO

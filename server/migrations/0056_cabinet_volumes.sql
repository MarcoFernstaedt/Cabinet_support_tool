-- Low disk space on every drive (plan-to-completion PR 1; owner's decision 2026-12-07: threshold alerts only, no trend). The agent now
-- sends each fixed drive's size and free space about once an hour; the latest reading per drive is kept here, replaced by the next one,
-- so the table holds one row per drive and never grows with time. The hourly check compares each drive with its thresholds and raises
-- one alert per drive. The system-drive forecast it replaces is retired; the check closes its open alerts (disk-space.ts).
CREATE TABLE cabinet_volumes (
  [cabinet_id] uniqueidentifier NOT NULL CONSTRAINT [cabinet_volumes_cabinet_fkey] REFERENCES cabinets([id]) ON DELETE CASCADE,
  [drive] nchar(2) NOT NULL CONSTRAINT [cabinet_volumes_drive_check] CHECK ([drive] LIKE N'[A-Z]:'),
  [size_bytes] bigint NOT NULL CONSTRAINT [cabinet_volumes_size_check] CHECK ([size_bytes] > 0),
  [free_bytes] bigint NOT NULL,
  [read_at] datetime2(3) NOT NULL CONSTRAINT [cabinet_volumes_read_at_default] DEFAULT SYSUTCDATETIME(),
  CONSTRAINT [cabinet_volumes_pkey] PRIMARY KEY ([cabinet_id], [drive]),
  CONSTRAINT [cabinet_volumes_free_check] CHECK ([free_bytes] >= 0 AND [free_bytes] <= [size_bytes])
);
GO
GRANT INSERT, SELECT, DELETE ON cabinet_volumes TO cabinet_app;
GO

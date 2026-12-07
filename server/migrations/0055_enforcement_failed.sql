-- Only a failed put-back raises an alert (owner's decision, 2026-12-07; docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").
-- 0054 raised an alert when one category was put back five times in a day. A setting the agent keeps putting back is the hold working,
-- so that alert goes: each enforcement event now says whether the put-back held (corrected) or not (failed: Windows refused it, or it
-- still reads back wrong), and only a failure raises the alert, which closes by itself when the category is next corrected. 0054 is
-- left as it was, since an applied migration never changes (D151).
ALTER TABLE enforcement_corrections ADD [outcome] nvarchar(16) NOT NULL
  CONSTRAINT [enforcement_corrections_outcome_default] DEFAULT N'corrected'
  CONSTRAINT [enforcement_corrections_outcome_check] CHECK ([outcome] IN ('corrected', 'failed'));
GO

-- The issue type 0054 added becomes the enforcement-failed alert; it keeps its id. An alert already open under the old meaning is closed,
-- since a repeated successful put-back is no longer something to act on.
UPDATE alerts SET state = 'resolved', resolved_at = SYSUTCDATETIME(),
  resolution = N'Closed: only a standard the agent cannot hold raises an alert now.'
  WHERE issue_type_id = N'00000000-0000-4000-8000-000000000131' AND state <> 'resolved';
GO
UPDATE issue_types SET [key] = N'enforcement_failed', [name] = N'A standard could not be held', [severity] = N'major',
  [description] = N'The cabinet''s agent tried to put an enforced standard back and could not: Windows refused the change, or it still reads back wrong afterwards (a group policy or another management tool that wins, for example). The cabinet is not in the state its signed policy requires. The agent keeps trying every 30 seconds and the alert closes by itself once it succeeds. Open the cabinet''s recent events to see which standard and why, then fix the source or agree the change with the client''s team.'
  WHERE [id] = N'00000000-0000-4000-8000-000000000131';
GO

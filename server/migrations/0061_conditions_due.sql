-- First contact is cheap (plan-to-completion PR 18, decision-log D206). A heartbeat that reports changed firewall profiles or time zone,
-- or a clock that is (or was) off, no longer judges the firewall and time alerts itself: it marks the cabinet, in the write it already
-- makes, and a job judges the marked cabinets a batch at a time. The filtered index keeps the job's look for marked cabinets a seek.
ALTER TABLE cabinets ADD [conditions_due] bit NOT NULL CONSTRAINT [cabinets_conditions_due_default] DEFAULT 0;
GO
CREATE INDEX [cabinets_conditions_due] ON cabinets ([id]) WHERE [conditions_due] = 1;
GO

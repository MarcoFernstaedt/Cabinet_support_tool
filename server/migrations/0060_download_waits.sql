-- Download slots (plan-to-completion PR 16, decision-log D204). The agent API streams at most a fixed number of package and release
-- downloads at once; a cabinet refused a slot is told when to come back. download_wait_until records that time on its rollout target, so
-- the rollout view shows the cabinet as waiting rather than failed, an upgrade's 30-minute outcome timeout counts from it, and a package
-- target sent back to wait is not offered again before it.
ALTER TABLE rollout_targets ADD [download_wait_until] datetime2(3) NULL;

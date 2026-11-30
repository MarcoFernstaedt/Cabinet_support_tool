-- D166. Store the named canaries as a JSON array and retain pilot_cabinet_id for readers of the first canary.
IF COL_LENGTH('rollouts', 'pilot_cabinet_id') IS NULL
  ALTER TABLE rollouts ADD pilot_cabinet_id UNIQUEIDENTIFIER NULL;
ALTER TABLE rollouts ADD pilot_cabinet_ids NVARCHAR(MAX) NULL;
GO

UPDATE r SET pilot_cabinet_id = t.cabinet_id
  FROM rollouts r JOIN rollout_targets t ON t.rollout_id = r.id AND t.batch = 1
 WHERE r.pilot_cabinet_id IS NULL;

UPDATE rollouts
   SET pilot_cabinet_ids = CONCAT(N'["', LOWER(CONVERT(nvarchar(36), pilot_cabinet_id)), N'"]')
 WHERE pilot_cabinet_id IS NOT NULL;

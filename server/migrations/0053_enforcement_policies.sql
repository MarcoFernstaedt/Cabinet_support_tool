-- The signed enforcement policy, per cabinet (fleet-management plan, PR 5; docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").
-- A cabinet's broker will put drifted settings back by itself, so the policy it obeys is Admin-signed, never server-signed: the server
-- resolves and writes each cabinet's exact bytes, an Admin signs them on their own computer, and the broker checks the signature against
-- keys compiled into the agent before it holds anything. The signing is per-cabinet, batch-signed in one offline ceremony (owner's
-- decision, 2026-12-05): the server stamps each changed cabinet's bytes as pending, the Admin signs the batch, and a verified signature
-- promotes pending to the policy in force. The policy in force stays until a new one is signed, so a fleet default moving does not reach
-- a cabinet until an Admin has signed it (the same second-person-in-the-loop guarantee as the signed approved list).
CREATE TABLE enforcement_policies (
  [cabinet_id] uniqueidentifier NOT NULL CONSTRAINT [enforcement_policies_pkey] PRIMARY KEY,
  -- The policy in force: the signed document the heartbeat delivers and the broker obeys. Null before the first policy is signed.
  [revision] char(64) NULL,
  [document] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NULL CONSTRAINT [enforcement_policies_document_check] CHECK ([document] IS NULL OR LEN([document]) <= 21848),
  [signature] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NULL CONSTRAINT [enforcement_policies_signature_check] CHECK ([signature] IS NULL OR (ISJSON([signature], OBJECT) = 1 AND LEN([signature]) <= 4096)),
  [signed_at] datetime2(3) NULL,
  [signed_by] uniqueidentifier NULL CONSTRAINT [enforcement_policies_signed_by_fkey] REFERENCES users([id]),
  -- A policy the server has assembled and stamped, awaiting an Admin signature. Null when the policy in force is current. The bytes are
  -- stored exactly as offered for signing, so the bytes the Admin signs are the bytes the upload verifies against.
  [pending_revision] char(64) NULL CONSTRAINT [enforcement_policies_pending_revision_check] CHECK ([pending_revision] IS NULL OR [pending_revision] LIKE '%[0-9a-f]%'),
  [pending_document] varchar(max) COLLATE Latin1_General_100_CI_AS_SC_UTF8 NULL CONSTRAINT [enforcement_policies_pending_document_check] CHECK ([pending_document] IS NULL OR LEN([pending_document]) <= 21848),
  [pending_at] datetime2(3) NULL,
  CONSTRAINT [enforcement_policies_cabinet_fkey] FOREIGN KEY ([cabinet_id]) REFERENCES cabinets([id])
);
GO
-- Finding the cabinets whose policy is awaiting a signature (the batch an Admin downloads to sign), cheaply and in a stable order.
CREATE INDEX enforcement_policies_pending ON enforcement_policies ([pending_at]) WHERE [pending_revision] IS NOT NULL;
GO
GRANT INSERT, SELECT, UPDATE, DELETE ON enforcement_policies TO cabinet_app;
GO

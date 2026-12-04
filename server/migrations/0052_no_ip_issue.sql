-- The no-IP alert (fleet-management plan, PR 2): a cabinet whose connected adapter is not being assigned a usable IPv4 address — DHCP
-- did not answer (a 169.254 self-assigned address) or a static address is missing — raises a tracked alert, so it shows in Alerts
-- instead of only inside a diagnosis. Observe-only; nothing changes on a cabinet. The drawer link is not counted (it is its own network).
INSERT INTO issue_types ([id], [key], [name], [severity], [description], [built_in], [scope]) VALUES
  (N'00000000-0000-4000-8000-000000000130', N'no_ip', N'Not being assigned an IP address', N'major', N'A connected network adapter has no usable IPv4 address: DHCP did not answer (Windows gave itself a 169.254 address), or a static address is missing. The cabinet cannot reach the network until it has an address. Open the network diagnosis for the adapter and the fix.', 1, N'fleet');
GO

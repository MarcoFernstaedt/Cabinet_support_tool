-- The drawer link alert (plan-to-completion PR 2): a cabinet whose drawer link is gone raises a major alert. The drawer reaches the
-- cabinet over an Ethernet adapter holding one of the fleet's drawer addresses (drawer-addresses.ts); when the network the cabinet
-- reports no longer has a connected adapter on a drawer network, and an earlier report did, the link was lost. Observe-only; nothing
-- changes on a cabinet. The alert closes on its own when the address is back.
INSERT INTO issue_types ([id], [key], [name], [severity], [description], [built_in], [scope]) VALUES
  (N'00000000-0000-4000-8000-000000000132', N'drawer_link_lost', N'Drawer link lost', N'major', N'No connected Ethernet adapter holds a drawer address any more, so the cabinet cannot reach its drawer. Usually the cable between the monitor and the drawer, or the adapter was disabled or lost its fixed address. The alert closes by itself once the address is back.', 1, N'fleet');
GO

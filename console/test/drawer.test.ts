// The drawer check against the console-managed address list (fleet-management plan, PR 1). The default list is 172.23.0.1/24; a cabinet
// whose Ethernet adapter holds one of the listed addresses is green, a drawer-network address with the wrong mask is a check, and anything
// else is a problem. Plus the link, status, IPv4, gateway, packet and firewall faults, and the editor's parser (hostile input included).
import test from "node:test";
import assert from "node:assert/strict";
import { analyseDrawer, drawerAddressParams, drawerText, findDrawerAdapter, inDrawerNetwork, parseDrawerAddresses, type DrawerAddress } from "../src/lib/drawer.ts";

const NET: DrawerAddress = { address: "172.23.0.1", prefixLength: 24 };
const NETS: DrawerAddress[] = [NET, { address: "172.24.5.1", prefixLength: 24 }];
const stats = (o: Partial<Record<string, number>> = {}) => ({ bytesReceived: 1000, bytesSent: 1000, receiveErrors: 0, sendErrors: 0, receiveDiscards: 0, sendDiscards: 0, ...o });
const adapter = (o: any = {}): any => ({
  interfaceIndex: 7, name: "Ethernet 2", description: "USB Ethernet", type: "ethernet", connected: true, linkSpeedBps: 100_000_000, macAddress: null,
  ipv4: { dhcp: false, addresses: [{ address: "172.23.0.1", prefixLength: 24 }], gateways: [] }, dns: { automatic: false, servers: [] }, dnsSuffix: null,
  details: { networkProfile: { name: "Unidentified network", category: "public" }, adminStatus: "up", statistics: stats() }, ...o });
const later = (a: any, s: object) => ({ ...a, details: { ...a.details, statistics: stats(s) } });
const off = [{ profile: "domain", enabled: false }, { profile: "private", enabled: false }, { profile: "public", enabled: false }];
const toneOf = (lines: { id: string; tone: string }[], id: string) => lines.find(l => l.id === id)?.tone;

test("addresses are matched by network, with no text parsing", () => {
  assert.equal(inDrawerNetwork("172.23.0.10", NET), true);
  assert.equal(inDrawerNetwork("176.20.2.10", NET), false);
  for (const bad of ["", "172.23.0", "172.23.0.999", "172.23.0.1.1", "a.b.c.d", "172.23.0.1 ", "０.0.0.0", "-1.0.0.0", "172.23.0.1e1"]) assert.equal(inDrawerNetwork(bad, NET), false, bad);
});

test("the drawer adapter is found by address or by the unidentified network, never Wi-Fi", () => {
  const office = adapter({ interfaceIndex: 3, name: "Ethernet", ipv4: { dhcp: true, addresses: [{ address: "10.0.0.5", prefixLength: 24 }], gateways: ["10.0.0.1"] }, details: { networkProfile: { name: "clinic", category: "private" } } });
  assert.equal(findDrawerAdapter([office, adapter()])?.interfaceIndex, 7);
  assert.equal(findDrawerAdapter([office, adapter({ ipv4: { dhcp: false, addresses: [{ address: "169.254.3.3", prefixLength: 16 }], gateways: [] } })])?.interfaceIndex, 7);
  assert.equal(findDrawerAdapter([office, adapter({ type: "wifi" })]), null);
  assert.equal(findDrawerAdapter([office]), null);
});

test("a healthy drawer link on the default address passes", () => {
  const a = analyseDrawer([adapter()], [later(adapter(), { bytesReceived: 5000, bytesSent: 3000 })], 5, off);
  assert.equal(a.tone, "ok", a.summary);
  assert.match(a.lines.find(l => l.id === "ip")!.text, /172\.23\.0\.1\/24, a drawer address/);
  assert.match(drawerText("Cab 1", a), /drawer check/);
});

test("the second listed address is also green", () => {
  const a = analyseDrawer([adapter({ ipv4: { dhcp: false, addresses: [{ address: "172.24.5.1", prefixLength: 24 }], gateways: [] } })], null, 0, off, NETS);
  assert.equal(toneOf(a.lines, "ip"), "ok");
});

test("a listed address is green even when another in-network address is listed first on the adapter", () => {
  // The adapter holds a non-listed in-network address first and a listed one second: every address is searched, so it is green.
  const a = analyseDrawer([adapter({ ipv4: { dhcp: false, addresses: [{ address: "172.23.0.9", prefixLength: 24 }, { address: "172.24.5.1", prefixLength: 24 }], gateways: [] } })], null, 0, off, NETS);
  assert.equal(toneOf(a.lines, "ip"), "ok");
  assert.match(a.lines.find(l => l.id === "ip")!.text, /172\.24\.5\.1\/24, a drawer address/);
});

test("the repair prefers the listed entry the cabinet is already on, not the first in that network", () => {
  const p = drawerAddressParams(7, NETS, [{ address: "172.24.5.1" }]);
  assert.deepEqual(p, { interfaceIndex: 7, mode: "static", address: "172.24.5.1", prefixLength: 24 });
  // Two entries on one network: the entry the adapter holds wins over the first of them, which is the case the old code got wrong.
  const sameNet: DrawerAddress[] = [{ address: "172.23.0.1", prefixLength: 24 }, { address: "172.23.0.2", prefixLength: 24 }];
  assert.deepEqual(drawerAddressParams(7, sameNet, [{ address: "172.23.0.2" }]),
    { interfaceIndex: 7, mode: "static", address: "172.23.0.2", prefixLength: 24 });
  // With no drawer address held, fall back to the fleet's primary (first listed).
  assert.equal(drawerAddressParams(7, NETS, [{ address: "169.254.1.1" }]).address, "172.23.0.1");
});

test("a missing drawer adapter is a problem", () => {
  const a = analyseDrawer([], null, 5, off);
  assert.equal(a.tone, "crit"); assert.equal(a.adapter, null);
});

test("each fault is named", () => {
  const an = (a: any, b: any, p = off) => analyseDrawer([a], b ? [b] : null, 5, p);
  assert.equal(toneOf(an(adapter({ connected: false }), null).lines, "status"), "crit");
  assert.equal(toneOf(an(adapter({ details: { adminStatus: "down", networkProfile: { name: "Unidentified network", category: "public" } } }), null).lines, "status"), "crit");
  // No DHCP lease (169.254.x.x) on the drawer link.
  assert.equal(toneOf(an(adapter({ ipv4: { dhcp: true, addresses: [{ address: "169.254.1.1", prefixLength: 16 }], gateways: [] } }), null).lines, "ip"), "crit");
  // On a drawer network but not a listed address: a check.
  assert.equal(toneOf(an(adapter({ ipv4: { dhcp: false, addresses: [{ address: "172.23.0.9", prefixLength: 24 }], gateways: [] } }), null).lines, "ip"), "warn");
  // The listed address with the wrong mask: named as a check.
  assert.match(an(adapter({ ipv4: { dhcp: false, addresses: [{ address: "172.23.0.1", prefixLength: 16 }], gateways: [] } }), null).lines.find(l => l.id === "ip")!.text, /uses a \/24 mask/);
  assert.equal(toneOf(an(adapter(), null).lines, "ip"), "ok");
  // On no drawer network at all: a problem.
  assert.equal(toneOf(an(adapter({ ipv4: { dhcp: false, addresses: [{ address: "192.168.1.5", prefixLength: 24 }], gateways: [] }, details: { networkProfile: { name: "Unidentified network", category: "public" } } }), null).lines, "ip"), "crit");
  // A gateway on the drawer link is a check.
  assert.equal(toneOf(an(adapter({ ipv4: { dhcp: false, addresses: [{ address: "172.23.0.1", prefixLength: 24 }], gateways: ["172.23.0.254"] } }), null).lines, "gateway"), "warn");
  assert.equal(toneOf(an(adapter(), later(adapter(), { receiveErrors: 3 })).lines, "packets"), "crit");
  assert.equal(toneOf(an(adapter(), later(adapter(), {})).lines, "packets"), "warn");
  assert.equal(toneOf(an(adapter(), later(adapter(), { bytesSent: 2000 })).lines, "packets"), "warn");
  assert.equal(toneOf(an(adapter(), later(adapter(), { bytesReceived: 10, bytesSent: 10 })).lines, "packets"), "info"); // counters reset
});

test("the firewall must be off on every profile", () => {
  const a = analyseDrawer([adapter()], null, 5, [{ profile: "domain", enabled: false }, { profile: "private", enabled: true }, { profile: "public", enabled: true }]);
  assert.deepEqual(a.profilesOn, ["private", "public"]);
  assert.equal(toneOf(a.lines, "firewall"), "crit");
  assert.equal(toneOf(analyseDrawer([adapter()], null, 5, null).lines, "firewall"), "info");
});

test("the drawer link is found by an unidentified network when it has no drawer address yet", () => {
  const apipa = adapter({ ipv4: { dhcp: true, addresses: [{ address: "169.254.10.7", prefixLength: 16 }], gateways: [] } });
  assert.equal(findDrawerAdapter([apipa], NETS)?.interfaceIndex, 7);
  assert.equal(toneOf(analyseDrawer([apipa], null, 0, off, NETS).lines, "ip"), "crit");
});

test("the editor's parser reads /prefix, a dotted mask and a bare address (defaulting to /24)", () => {
  const { list, valid } = parseDrawerAddresses("172.23.0.1/24\n172.24.5.1 255.255.255.0\n10.0.0.1");
  assert.equal(valid, true);
  assert.deepEqual(list, [{ address: "172.23.0.1", prefixLength: 24 }, { address: "172.24.5.1", prefixLength: 24 }, { address: "10.0.0.1", prefixLength: 24 }]);
});

test("the editor's parser rejects malformed, hostile, out-of-range and duplicate lines", () => {
  for (const bad of ["172.23.0.1; netsh", "999.0.0.1/24", "172.23.0.1/33", "172.23.0.1/0", "172.23.0.1 255.255.0.255", "172.23.0.1/24 extra", "not-an-ip"])
    assert.equal(parseDrawerAddresses(bad).valid, false, JSON.stringify(bad));
  assert.equal(parseDrawerAddresses("172.23.0.1/24\n172.23.0.1/24").valid, false, "duplicate");
  assert.equal(parseDrawerAddresses("").list.length, 0);
});

test("hostile adapter names and malformed addresses are handled, and copied out verbatim without parsing", () => {
  const hostile = adapter({ name: "Ethernet <b>2</b> & co", description: "USB\" & calc", ipv4: { dhcp: false, addresses: [{ address: "172.23.0.1\n", prefixLength: 24 }], gateways: [] } });
  const a = analyseDrawer([hostile], null, 0, off, NETS);
  // The trailing-newline address is not a valid drawer address (no text is trimmed or parsed into a match), so it is a problem.
  assert.equal(toneOf(a.lines, "ip"), "crit");
  // The adapter name reaches the ticket text as-is; nothing executes or is interpreted.
  assert.match(drawerText("Cab 1", a), /Ethernet <b>2<\/b> & co/);
});

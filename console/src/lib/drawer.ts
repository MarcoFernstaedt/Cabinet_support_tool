// The drawer check. A drawer reaches the cabinet over a spoofed Ethernet link from the monitor; Windows lists it as an adapter on an
// "Unidentified network" with a fixed address in one of the fleet's drawer networks. Plain comparisons of two network readings and the
// firewall state: no pattern matching of text.
//
// The drawer addresses are console-managed (fleet-management plan, PR 1): the owner's known primary is 172.23.0.1 (mask 255.255.255.0),
// and the list may hold a second and grow. A cabinet whose drawer adapter holds one of the listed addresses exactly is green. The list
// is fetched from GET /api/settings/drawer-addresses and passed in; DEFAULT_DRAWER_ADDRESSES is only the fallback before it loads.
import type { AdapterReading } from "../components/NetworkReadings";

export interface DrawerAddress { address: string; prefixLength: number }
/** The fallback before the console-managed list loads; mirrors server/src/diagnose/network-findings.ts. */
export const DEFAULT_DRAWER_ADDRESSES: DrawerAddress[] = [{ address: "172.23.0.1", prefixLength: 24 }];

export interface FirewallProfileReading { profile: string; enabled: boolean }
export type Tone = "ok" | "warn" | "crit" | "info";
export interface DrawerLine { id: string; tone: Tone; label: string; text: string }
export interface DrawerAnalysis { adapter: AdapterReading | null; lines: DrawerLine[]; tone: Tone; summary: string; profilesOn: string[] }

const octets = (a: string): number[] | null => {
  const p = a.split(".");
  if (p.length !== 4) return null;
  const n = p.map(x => (x !== "" && x.length <= 3 && [...x].every(c => c >= "0" && c <= "9") ? Number(x) : NaN));
  return n.every(x => x >= 0 && x <= 255) ? n : null;
};
const toInt = (o: number[]) => ((o[0]! * 2 ** 24) + (o[1]! << 16) + (o[2]! << 8) + o[3]!) >>> 0;

/** Whether `address` is on this drawer network (the entry's address and prefix). */
export function inDrawerNetwork(address: string, net: DrawerAddress): boolean {
  const a = octets(address), n = octets(net.address);
  if (!a || !n) return false;
  const bits = net.prefixLength;
  if (bits === 0) return true;
  const mask = bits >= 32 ? 0xffffffff : (~((2 ** (32 - bits)) - 1)) >>> 0;
  return ((toInt(a) & mask) >>> 0) === ((toInt(n) & mask) >>> 0);
}
/** Whether `address` is on any of the fleet's drawer networks. */
const inAnyDrawerNetwork = (address: string, nets: DrawerAddress[]): boolean => nets.some(n => inDrawerNetwork(address, n));

const isApipa = (a: string) => a.startsWith("169.254.");
const unidentified = (a: AdapterReading) => (a.details?.networkProfile?.name ?? "").trim().toLowerCase() === "unidentified network";

/** The adapter that is the drawer link: one with an address on a drawer network, else an Ethernet adapter on an unidentified network. */
export function findDrawerAdapter(adapters: AdapterReading[], nets: DrawerAddress[] = DEFAULT_DRAWER_ADDRESSES): AdapterReading | null {
  const eth = adapters.filter(a => a.type !== "wifi");
  return eth.find(a => a.ipv4.addresses.some(x => inAnyDrawerNetwork(x.address, nets))) ?? eth.find(unidentified) ?? null;
}

const mbit = (bps: number) => `${(bps / 1e6).toLocaleString("en-US")} Mbps`;
const n = (v: number) => v.toLocaleString("en-US");
const listText = (nets: DrawerAddress[]) => nets.map(x => `${x.address}/${x.prefixLength}`).join(" or ") || "(none set)";

/**
 * `first` and `second` are two network readings a few seconds apart (`seconds` between them). `profiles` is the firewall state; null when it could
 * not be read. `nets` is the fleet's drawer addresses (the console-managed list).
 */
export function analyseDrawer(first: AdapterReading[], second: AdapterReading[] | null, seconds: number, profiles: FirewallProfileReading[] | null, nets: DrawerAddress[] = DEFAULT_DRAWER_ADDRESSES): DrawerAnalysis {
  const found = findDrawerAdapter(first, nets);
  const lines: DrawerLine[] = [];
  const add = (id: string, tone: Tone, label: string, text: string) => lines.push({ id, tone, label, text });
  const net = listText(nets);
  if (!found) {
    add("adapter", "crit", "Drawer adapter", `No adapter is on an unidentified network or has a drawer address (${net}). Seen: ${first.map(a => a.name).join(", ") || "no adapters"}.`);
    add("hint", "info", "Next", "Check the Ethernet cable between the monitor and the drawer, then the adapter's status under Devices and drivers. A drawer adapter that is missing here is not enumerated by Windows.");
    return { adapter: null, lines, tone: "crit", summary: "The drawer link does not appear as an adapter.", profilesOn: [] };
  }
  const a = found;
  add("adapter", "ok", "Drawer adapter", `${a.name}${a.description ? ` (${a.description})` : ""} on ${a.details?.networkProfile?.name ?? "an unnamed network"}.`);

  const admin = a.details?.adminStatus;
  if (admin && admin !== "up") add("status", "crit", "Status", `The adapter is disabled (admin ${admin}). Enable it under Network.`);
  else if (!a.connected) add("status", "crit", "Status", "Disconnected: no link. Check the cable and the monitor's drawer port.");
  else add("status", "ok", "Status", a.linkSpeedBps ? `Connected at ${mbit(a.linkSpeedBps)}.` : "Connected.");

  const v4 = a.ipv4.addresses;
  if (v4.length === 0) add("ip", "crit", "IPv4", "No IPv4 address.");
  else if (v4.every(x => isApipa(x.address))) add("ip", "crit", "IPv4", `Only ${v4.map(x => x.address).join(", ")}: Windows gave itself an address because nothing answered DHCP. The drawer address was not set.`);
  else {
    // Search every address on the adapter, best first: an exact listed address and mask, then a listed address with the wrong mask,
    // then any address on a drawer network. An adapter can hold more than one address, so the first one in a drawer network is not
    // necessarily the drawer address.
    const exact = v4.find(x => nets.some(dn => dn.address === x.address && dn.prefixLength === x.prefixLength));
    const sameAddr = v4.find(x => nets.some(dn => dn.address === x.address));
    const inNet = v4.find(x => inAnyDrawerNetwork(x.address, nets));
    if (exact) add("ip", "ok", "IPv4", `${exact.address}/${exact.prefixLength}, a drawer address.`);
    else if (sameAddr) { const dn = nets.find(d => d.address === sameAddr.address)!; add("ip", "warn", "IPv4", `${sameAddr.address}/${sameAddr.prefixLength}: the drawer address ${dn.address} uses a /${dn.prefixLength} mask.`); }
    else if (inNet) add("ip", "warn", "IPv4", `${inNet.address}/${inNet.prefixLength} is on a drawer network but is not one of the drawer addresses (${net}).`);
    else add("ip", "crit", "IPv4", `${v4.map(x => `${x.address}/${x.prefixLength}`).join(", ")} is not a drawer address (${net}).`);
  }
  add("mode", a.ipv4.dhcp ? "warn" : "ok", "Addressing", a.ipv4.dhcp ? "DHCP. The drawer address is fixed; switch the adapter to a static address." : "Static.");
  add("gateway", a.ipv4.gateways.length ? "warn" : "ok", "Gateway", a.ipv4.gateways.length ? `${a.ipv4.gateways.join(", ")}. The drawer link has no router; a gateway here can pull traffic onto the wrong adapter.` : "None, as it should be.");

  // Packet information: counters now, and the change between the two readings.
  const s1 = a.details?.statistics ?? null;
  const b = second?.find(x => x.interfaceIndex === a.interfaceIndex) ?? null;
  const s2 = b?.details?.statistics ?? null;
  if (!s1) add("packets", "info", "Packets", "The cabinet did not report counters for this adapter.");
  else if (!s2 || seconds <= 0) add("packets", "info", "Packets", `${n(s1.bytesReceived)} bytes in, ${n(s1.bytesSent)} out; ${n(s1.receiveErrors)} receive and ${n(s1.sendErrors)} send errors, ${n(s1.receiveDiscards)} and ${n(s1.sendDiscards)} dropped (since boot).`);
  else {
    const din = s2.bytesReceived - s1.bytesReceived, dout = s2.bytesSent - s1.bytesSent;
    const derr = (s2.receiveErrors - s1.receiveErrors) + (s2.sendErrors - s1.sendErrors);
    const ddrop = (s2.receiveDiscards - s1.receiveDiscards) + (s2.sendDiscards - s1.sendDiscards);
    const text = `In ${seconds} s: ${n(Math.max(din, 0))} bytes in, ${n(Math.max(dout, 0))} out; ${n(Math.max(derr, 0))} errors, ${n(Math.max(ddrop, 0))} dropped. Since boot: ${n(s2.receiveErrors)} receive and ${n(s2.sendErrors)} send errors.`;
    if (din < 0 || dout < 0) add("packets", "info", "Packets", `The counters went backwards between readings (adapter reset). ${text}`);
    else if (derr > 0) add("packets", "crit", "Packets", `Errors are still increasing. ${text}`);
    else if (a.connected && din === 0 && dout === 0) add("packets", "warn", "Packets", `No traffic in either direction. ${text} The link is up but the drawer is not talking.`);
    else if (a.connected && dout > 0 && din === 0) add("packets", "warn", "Packets", `The cabinet sends but nothing comes back. ${text}`);
    else add("packets", ddrop > 0 ? "warn" : "ok", "Packets", text);
  }

  // Firewall: the drawer network is unidentified, so Windows treats it as Public unless set otherwise.
  const on = (profiles ?? []).filter(p => p.enabled).map(p => p.profile);
  if (profiles === null) add("firewall", "info", "Firewall", "The firewall state could not be read.");
  else if (on.length === 0) add("firewall", "ok", "Firewall", "Off on every profile.");
  else add("firewall", "crit", "Firewall", `On for ${on.join(", ")}. The drawer network is ${unidentified(a) ? "unidentified, which Windows treats as Public" : a.details?.networkProfile?.category ?? "unknown"}; the firewall must be off for the drawer to work.`);

  const order: Tone[] = ["ok", "info", "warn", "crit"];
  const tone = lines.reduce<Tone>((t, l) => (order.indexOf(l.tone) > order.indexOf(t) ? l.tone : t), "ok");
  const worst = lines.find(l => l.tone === "crit") ?? lines.find(l => l.tone === "warn");
  return { adapter: a, lines, tone, profilesOn: on, summary: worst ? `${worst.label}: ${worst.text}` : "The drawer link is connected, set correctly and passing traffic." };
}

/** Whether the drawer link's address, addressing or gateway is not as the drawer network needs it, so setting it by hand would help. */
export const needsDrawerAddress = (a: DrawerAnalysis): boolean =>
  a.adapter !== null && a.lines.some(l => (l.id === "ip" || l.id === "mode" || l.id === "gateway") && l.tone !== "ok");

/**
 * The network.setIp parameters that give the drawer link a drawer address with no gateway. The entry whose address the adapter already
 * holds is used first (so only the mask or gateway is corrected), then any entry whose network the adapter is on, then the fleet's
 * primary (first listed) drawer address. Nothing is typed by the user.
 */
export function drawerAddressParams(interfaceIndex: number, nets: DrawerAddress[] = DEFAULT_DRAWER_ADDRESSES, current: readonly { address: string }[] = []): { interfaceIndex: number; mode: "static"; address: string; prefixLength: number } {
  const sameAddr = nets.find(dn => current.some(x => x.address === dn.address));
  const onNet = nets.find(dn => current.some(x => inDrawerNetwork(x.address, dn)));
  const chosen = sameAddr ?? onNet ?? nets[0] ?? DEFAULT_DRAWER_ADDRESSES[0]!;
  return { interfaceIndex, mode: "static", address: chosen.address, prefixLength: chosen.prefixLength };
}

const IPV4 = /^(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])){3}$/;
/** A dotted netmask (255.255.255.0) as a prefix length, or null when it is not a valid contiguous mask. */
function maskToPrefix(m: string): number | null {
  const o = octets(m);
  if (!o) return null;
  const n = toInt(o);
  let bits = 0, seenZero = false;
  for (let i = 31; i >= 0; i--) { const set = (n >>> i) & 1; if (set) { if (seenZero) return null; bits++; } else seenZero = true; }
  return bits;
}
/**
 * Parses the drawer-address editor's text: one entry per line, "172.23.0.1/24" or "172.23.0.1 255.255.255.0" (a bare address is /24).
 * Returns the entries and whether every non-empty line parsed and the list is free of duplicates, so Save can be disabled on a bad line.
 */
export function parseDrawerAddresses(text: string): { list: DrawerAddress[]; valid: boolean } {
  const lines = text.split("\n").map(s => s.trim()).filter(Boolean);
  const list: DrawerAddress[] = [];
  let valid = true;
  for (const line of lines) {
    const parts = line.split(/[\s/]+/).filter(Boolean);
    const address = parts[0] ?? "";
    if (!IPV4.test(address)) { valid = false; continue; }
    let prefix = 24;
    if (parts[1] !== undefined) {
      if (/^\d+$/.test(parts[1])) prefix = Number(parts[1]);
      else { const p = maskToPrefix(parts[1]); if (p === null) { valid = false; continue; } prefix = p; }
    }
    if (parts.length > 2 || !Number.isInteger(prefix) || prefix < 1 || prefix > 32) { valid = false; continue; }
    list.push({ address, prefixLength: prefix });
  }
  if (new Set(list.map(e => `${e.address}/${e.prefixLength}`)).size !== list.length) valid = false;
  return { list, valid };
}

/** The result as plain text for a ticket. */
export function drawerText(cabinet: string, a: DrawerAnalysis): string {
  return [`${cabinet}: drawer check`, ...a.lines.map(l => `${l.label.padEnd(15, ".")} [${l.tone === "ok" ? "OK" : l.tone === "crit" ? "PROBLEM" : l.tone === "warn" ? "CHECK" : "INFO"}] ${l.text}`)].join("\n");
}

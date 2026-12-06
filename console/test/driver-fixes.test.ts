// Matching problem devices to the approved driver packages that fix them (fleet-management plan, PR 3).
// A device with an error code or no driver is offered the approved driver packages whose hardware IDs match it,
// case-insensitively; a healthy device, a non-driver package, a package with no hardware IDs, or no match offers nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { deviceNeedsDriver, driverFixes, driverPackagesForDevice } from "../src/lib/driver-fixes.ts";

const device = (o: Partial<{ instanceId: string; name: string; errorCode: number | null; driver: unknown | null; hardwareIds: string[] }> = {}) => ({
  instanceId: "PCI\\VEN_1234&DEV_5678\\3&1", name: "Some device", errorCode: null, driver: { name: "d", version: "1", provider: "p" }, hardwareIds: ["USB\\VID_1491&PID_0020"], ...o,
});
const pkg = (o: Partial<{ type: "driver" | "msi"; hardwareIds: string[] }> = {}) => ({ type: "driver" as const, hardwareIds: ["USB\\VID_1491&PID_0020"], ...o });

test("a device with an error code needs a driver, so does one with no driver bound", () => {
  assert.equal(deviceNeedsDriver({ errorCode: 28, driver: null }), true);
  assert.equal(deviceNeedsDriver({ errorCode: null, driver: null }), true);
  assert.equal(deviceNeedsDriver({ errorCode: 31, driver: { name: "x" } }), true);
  assert.equal(deviceNeedsDriver({ errorCode: null, driver: { name: "x" } }), false);
});

test("packages match a device by hardware ID, case-insensitively", () => {
  const d = device({ hardwareIds: ["usb\\vid_1491&pid_0020"] });
  const matched = pkg({ hardwareIds: ["USB\\VID_1491&PID_0020"] });
  const other = pkg({ hardwareIds: ["USB\\VID_0000&PID_0000"] });
  assert.deepEqual(driverPackagesForDevice(d, [matched, other]), [matched]);
});

test("the match tries every hardware ID on each side, not just the first", () => {
  // The device's model-specific ID (with revision) differs; the package lists the general ID second. An implementation that
  // compared only the first ID on each side would miss this real match.
  const d = device({ hardwareIds: ["USB\\VID_1234&PID_5678&REV_0100", "USB\\VID_1234&PID_5678"] });
  const general = pkg({ hardwareIds: ["USB\\VID_0000&PID_0000", "USB\\VID_1234&PID_5678"] });
  assert.deepEqual(driverPackagesForDevice(d, [general]), [general]);
  // No ID in common on either side is no match.
  const none = pkg({ hardwareIds: ["USB\\VID_AAAA&PID_BBBB", "USB\\VID_CCCC&PID_DDDD"] });
  assert.deepEqual(driverPackagesForDevice(d, [none]), []);
});

test("an MSI installer and a package that lists no hardware ID are never offered as a device's driver", () => {
  const d = device();
  const msi = pkg({ type: "msi" });
  const general = pkg({ hardwareIds: [] });
  assert.deepEqual(driverPackagesForDevice(d, [msi, general]), []);
});

test("driverFixes pairs only problem devices that have a matching package", () => {
  const broken = device({ instanceId: "A", errorCode: 28, driver: null, hardwareIds: ["USB\\VID_1491&PID_0020"] });
  const noDriver = device({ instanceId: "B", errorCode: null, driver: null, hardwareIds: ["USB\\VID_1491&PID_0020"] });
  const healthy = device({ instanceId: "C", errorCode: null, driver: { name: "ok" }, hardwareIds: ["USB\\VID_1491&PID_0020"] });
  const brokenNoMatch = device({ instanceId: "D", errorCode: 28, driver: null, hardwareIds: ["USB\\VID_9999&PID_9999"] });
  const packages = [pkg()];
  const fixes = driverFixes([broken, noDriver, healthy, brokenNoMatch], packages);
  assert.deepEqual(fixes.map(f => f.device.instanceId), ["A", "B"]);
  assert.deepEqual(fixes[0]!.packages, packages);
});

test("a device that reports no hardware IDs matches nothing, even broken", () => {
  const d = device({ errorCode: 28, driver: null, hardwareIds: [] });
  assert.deepEqual(driverFixes([d], [pkg()]), []);
});

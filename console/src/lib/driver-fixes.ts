// Matching a cabinet's problem devices to the approved driver packages that would fix them (fleet-management plan, PR 3).
// Pure functions, kept out of the component so the matching is unit-tested on its own. No file transfer and no new operation:
// the Devices and drivers tab only shortcuts the tech to the same approved package they would otherwise find in Software.

/** The device fields the matching needs (a subset of devices.list's output). */
export interface DeviceLike {
  instanceId: string;
  name: string;
  errorCode: number | null;
  driver: unknown | null;
  hardwareIds: string[];
}

/** The package fields the matching needs (a subset of LibraryPackage). */
export interface DriverPackageLike {
  type: "driver" | "msi";
  hardwareIds: string[];
}

/** A device Windows reports with an error code, or with no driver bound, is a candidate for a driver install. */
export function deviceNeedsDriver(d: Pick<DeviceLike, "errorCode" | "driver">): boolean {
  return d.errorCode !== null || d.driver === null;
}

/** The approved driver packages whose hardware IDs match this device. Case-insensitive; a package that lists no hardware ID never matches here. */
export function driverPackagesForDevice<P extends DriverPackageLike>(device: Pick<DeviceLike, "hardwareIds">, packages: readonly P[]): P[] {
  const ids = new Set(device.hardwareIds.map(h => h.toUpperCase()));
  if (ids.size === 0) return [];
  return packages.filter(p => p.type === "driver" && p.hardwareIds.length > 0 && p.hardwareIds.some(h => ids.has(h.toUpperCase())));
}

/** For each device that needs a driver and has at least one matching approved package, the device paired with those packages. */
export function driverFixes<D extends DeviceLike, P extends DriverPackageLike>(devices: readonly D[], packages: readonly P[]): { device: D; packages: P[] }[] {
  return devices
    .filter(deviceNeedsDriver)
    .map(device => ({ device, packages: driverPackagesForDevice(device, packages) }))
    .filter(r => r.packages.length > 0);
}

import type { AgentCapabilities } from "@mashura/cabinet-contracts/types";
import type { Queryable } from "../db/db.js";
import { configHash, type Item } from "./config-canonical.js";
import { Refused } from "./errors.js";
import { packageProducts } from "./packages.js";

export type { AgentCapabilities };

export const UNREPORTED_OPERATIONS: ReadonlySet<string> = new Set([
  "boot.history", "config.snapshot", "crash.list", "database.connectivity", "devices.list", "disk.folders", "disk.smart", "dns.cache",
  "driver.uninstall", "drivers.list", "eventlog.channels", "eventlog.get", "eventlog.query", "files.list", "firewall.applyPolicy",
  "firewall.restore", "firewall.setProfile", "firewall.setRule", "firewall.state", "network.config", "network.flushDns", "network.hosts",
  "network.listeners", "network.renewLease", "network.setDns", "network.setIp", "network.test", "network.trace", "package.install",
  "peripheral.status", "power.set", "power.status", "process.end", "processes.list", "reliability.list", "service.control",
  "service.setStartType", "services.list", "sessions.list", "shares.list", "software.list", "startup.list", "storage.health",
  "system.checkHealth", "system.hardware", "system.identity", "system.info", "system.performance", "system.restart", "system.security",
  "time.setZone", "time.status", "time.sync", "updates.status", "updates.uninstall", "usb.ports",
]);
export const UNREPORTED_PACKAGE_TYPES: ReadonlySet<string> = new Set(["driver", "msi"]);

export interface Requirement { operation: string; packageType?: string; packageId?: string; supportedProducts?: readonly string[] }

export function capabilityItems(c: AgentCapabilities): Item[] {
  return [
    { key: "architecture", values: { value: c.architecture } },
    { key: "os", values: { build: c.os.build, product: c.os.product, revision: c.os.revision } },
    ...c.operations.map(o => ({ key: `operation:${o}`, values: {} })),
    ...c.packageTypes.map(t => ({ key: `packageType:${t}`, values: {} })),
  ];
}

export const capabilityDigest = (c: AgentCapabilities): string => configHash(capabilityItems(c));

export function requirementOf(operation: string, params: unknown): Requirement {
  if (operation !== "package.install" || !params || typeof params !== "object") return { operation };
  const p = params as { packageType?: unknown; packageId?: unknown };
  return {
    operation,
    ...(typeof p.packageType === "string" ? { packageType: p.packageType } : {}),
    ...(typeof p.packageId === "string" ? { packageId: p.packageId } : {}),
  };
}

export function shortfall(report: AgentCapabilities | null, need: Requirement): string | null {
  const operations: ReadonlySet<string> = report ? new Set(report.operations) : UNREPORTED_OPERATIONS;
  const packageTypes: ReadonlySet<string> = report ? new Set(report.packageTypes) : UNREPORTED_PACKAGE_TYPES;
  const said = report ? "does not support" : "has not reported support for";
  if (!operations.has(need.operation)) return `its agent ${said} ${need.operation}`;
  if (need.packageType !== undefined && !packageTypes.has(need.packageType)) return `its agent ${said} ${need.packageType} packages`;
  // A package declares which client Windows it is for; the check only tells Windows 10 and 11 apart, the one distinction the
  // declaration is about. A cabinet reporting one of them that the package does not list is left out. A cabinet on Windows
  // Server or something else, or one that has not reported its Windows, has no client version to rule it out, so it is still
  // offered the package - never stranded.
  const product = report?.os.product;
  if (need.supportedProducts && (product === "windows10" || product === "windows11") && !need.supportedProducts.includes(product))
    return `its Windows (${product}) is not one this package supports (${need.supportedProducts.join(", ")})`;
  return null;
}

export async function noteCapabilities(db: Queryable, cabinetId: string, agentVersion: string, digest: string | undefined,
  report: AgentCapabilities | undefined): Promise<boolean> {
  if (digest === undefined) return false;
  if (report !== undefined && capabilityDigest(report) === digest) {
    await db.query(
      `MERGE cabinet_capabilities WITH (HOLDLOCK) AS t
       USING (SELECT CAST($1 AS uniqueidentifier) AS cabinet_id) AS s ON t.cabinet_id = s.cabinet_id
       WHEN MATCHED THEN UPDATE SET digest = $2, capabilities = $3, agent_version = $4, announced_digest = $2, announced_version = $4, reported_at = SYSUTCDATETIME()
       WHEN NOT MATCHED THEN INSERT (cabinet_id, digest, capabilities, agent_version, announced_digest, announced_version) VALUES ($1, $2, $3, $4, $2, $4);`,
      [cabinetId, digest, JSON.stringify(report), agentVersion]);
    return false;
  }
  const stored = (await db.query<{ digest: string; agent_version: string; announced_digest: string | null; announced_version: string | null }>(
    "SELECT digest, agent_version, announced_digest, announced_version FROM cabinet_capabilities WHERE cabinet_id = $1", [cabinetId])).rows[0];
  if (stored && (stored.announced_digest !== digest || stored.announced_version !== agentVersion))
    await db.query("UPDATE cabinet_capabilities SET announced_digest = $2, announced_version = $3 WHERE cabinet_id = $1", [cabinetId, digest, agentVersion]);
  return !(stored && stored.digest === digest && stored.agent_version === agentVersion);
}

export async function capabilitiesOf(db: Queryable, cabinetIds: readonly string[]): Promise<Map<string, AgentCapabilities | null>> {
  const out = new Map<string, AgentCapabilities | null>(cabinetIds.map(id => [id.toLowerCase(), null]));
  if (cabinetIds.length === 0) return out;
  const rows = (await db.query<{ cabinet_id: string; capabilities: AgentCapabilities }>(
    `SELECT LOWER(CONVERT(nvarchar(36), x.cabinet_id)) AS cabinet_id, x.capabilities
       FROM cabinet_capabilities x JOIN cabinets k ON k.id = x.cabinet_id
      WHERE x.digest = x.announced_digest
        AND x.agent_version COLLATE Latin1_General_100_BIN2 = x.announced_version COLLATE Latin1_General_100_BIN2
        AND x.agent_version COLLATE Latin1_General_100_BIN2 = k.agent_version COLLATE Latin1_General_100_BIN2
        AND x.cabinet_id IN (SELECT CAST([value] AS uniqueidentifier) FROM OPENJSON($1))`, [cabinetIds])).rows;
  for (const r of rows) out.set(r.cabinet_id, r.capabilities);
  return out;
}

export async function shortfalls(db: Queryable, cabinetIds: readonly string[], need: Requirement): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const [id, report] of await capabilitiesOf(db, cabinetIds)) {
    const reason = shortfall(report, need);
    if (reason) out.set(id, reason);
  }
  return out;
}

export async function unsupportedReason(db: Queryable, cabinetId: string, operation: string, params: unknown): Promise<string | null> {
  const need = requirementOf(operation, params);
  const products = need.packageId ? await packageProducts(db, need.packageId) : null;
  const enriched = products ? { ...need, supportedProducts: products } : need;
  const report = (await capabilitiesOf(db, [cabinetId])).get(cabinetId.toLowerCase()) ?? null;
  return shortfall(report, enriched);
}

export async function refuseUnsupported(db: Queryable, cabinetId: string, operation: string, params: unknown): Promise<void> {
  const reason = await unsupportedReason(db, cabinetId, operation, params);
  if (reason) throw new Refused("operation_unsupported", 409, `this cabinet cannot run it: ${reason}`);
}

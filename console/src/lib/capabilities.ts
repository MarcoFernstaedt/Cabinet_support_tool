import type { AgentCapabilities } from "@mashura/cabinet-contracts/types";
import { architectureLabel } from "./architecture.ts";

export type { AgentCapabilities };

const PRODUCT: Record<AgentCapabilities["os"]["product"], string> = {
  windows10: "Windows 10", windows11: "Windows 11", windowsServer: "Windows Server", other: "Windows",
};
const PACKAGE: Record<AgentCapabilities["packageTypes"][number], string> = { driver: "driver", msi: "MSI" };

export const NOT_REPORTED = "Not reported by this agent";

export function windowsLine(c: AgentCapabilities | null | undefined): string {
  if (!c) return NOT_REPORTED;
  return [`${PRODUCT[c.os.product]}, build ${c.os.build}.${c.os.revision}`, architectureLabel(c.architecture)].filter(Boolean).join(", ");
}

export function capabilityLine(c: AgentCapabilities | null | undefined): string {
  if (!c) return NOT_REPORTED;
  const packages = c.packageTypes.length ? `installs ${c.packageTypes.map(t => PACKAGE[t]).join(" and ")} packages` : "installs no packages";
  return `${c.operations.length} ${c.operations.length === 1 ? "operation" : "operations"}; ${packages}`;
}

export function notApplicableText(count: number): string {
  return `${count} ${count === 1 ? "cabinet is" : "cabinets are"} left out: ${count === 1 ? "its agent cannot" : "their agents cannot"} run this.`;
}

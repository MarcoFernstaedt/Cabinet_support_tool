import { createHash } from "node:crypto";

export function platformCa(pem: string): { bytes: Buffer; sha256: string; base64: string } {
  const bytes = Buffer.from(pem.replace(/\r\n/g, "\n").trim() + "\n", "utf8");
  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex").toUpperCase(),
    base64: bytes.toString("base64"),
  };
}

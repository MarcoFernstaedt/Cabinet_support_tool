import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

export const USAGE = `Opens an SSH session to one cabinet through the development SSH transport, runs ssh, and closes it.
Run it on the platform host: the transport's endpoint is on that host's loopback.

  node scripts/remote/cabinet-ssh.mjs --console <https://console origin> --user <console username> --cabinet <cabinet id>
       --ssh-user <cabinet account> [--identity <ssh key file>] [-- <command to run on the cabinet>]

The console password comes from CABINET_PASSWORD, or is asked for. The two authenticator codes (sign-in, then the step-up for
ssh.transport) are asked for, or computed from CABINET_TOTP_SECRET (the base32 secret) for an unattended account.
With --open (or CABINET_SSH_OPEN=1) the step-up is skipped, for a platform started with DEVELOPMENT_SSH_OPEN=1.
Without a command it opens an interactive session; with one it prints the command's output and exits with its status.`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCOUNT = /^[A-Za-z0-9._-]{1,64}$/;

export function base32Decode(text) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = text.toUpperCase().replace(/[\s=]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const i = alphabet.indexOf(ch);
    if (i < 0) throw new Error("CABINET_TOTP_SECRET is not base32");
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function totpCode(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const n = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

export function sshArgs({ port, sshUser, identity, cabinet, command }) {
  return ["-p", String(port), "-o", `HostKeyAlias=cabinet-${cabinet.toLowerCase()}`, ...(identity ? ["-i", identity] : []), "--", `${sshUser}@127.0.0.1`, ...command];
}

export function checkOptions(v) {
  if (!v.console || !/^https:\/\/[^/\s]+$/.test(v.console)) return "--console must be the console's https origin, with no path";
  if (!v.user || !ACCOUNT.test(v.user)) return "--user must be a console username";
  if (!v.cabinet || !UUID.test(v.cabinet)) return "--cabinet must be a cabinet id";
  if (!v["ssh-user"] || !ACCOUNT.test(v["ssh-user"])) return "--ssh-user must be the cabinet account";
  return null;
}

class Console {
  constructor(origin) { this.origin = origin; this.cookies = new Map(); }
  async call(method, path, body) {
    const r = await fetch(this.origin + path, {
      method, headers: { origin: this.origin, accept: "application/json", cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "), ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    for (const c of r.headers.getSetCookie()) { const [pair] = c.split(";"); const at = pair.indexOf("="); this.cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim()); }
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${data?.error ?? ""} ${data?.message ?? ""}`.trim());
    return data;
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, strict: true, options: {
    console: { type: "string" }, user: { type: "string" }, cabinet: { type: "string" }, "ssh-user": { type: "string" }, identity: { type: "string" }, open: { type: "boolean" }, help: { type: "boolean" } } });
  if (values.help) { console.log(USAGE); return 0; }
  const problem = checkOptions(values);
  if (problem) { console.error(`${problem}\n\n${USAGE}`); return 2; }
  const ask = async question => { const rl = createInterface({ input: process.stdin, output: process.stderr }); try { return (await rl.question(question)).trim(); } finally { rl.close(); } };
  const secret = process.env.CABINET_TOTP_SECRET ? base32Decode(process.env.CABINET_TOTP_SECRET) : null;
  let lastStep = -1;
  const nextCode = async label => {
    if (!secret) return ask(`${label} (a code you have not used yet): `);
    while (Math.floor(Date.now() / 30_000) <= lastStep) await new Promise(r => setTimeout(r, 1000));
    lastStep = Math.floor(Date.now() / 30_000);
    return totpCode(secret, lastStep);
  };
  const api = new Console(values.console);
  const password = process.env.CABINET_PASSWORD ?? await ask("Console password: ");
  const login = await api.call("POST", "/api/auth/login", { username: values.user, password });
  if (login?.stage === "totp") await api.call("POST", "/api/auth/totp", { code: await nextCode("Authenticator code to sign in") });
  const cabinet = values.cabinet.toLowerCase();
  const openBypass = values.open || process.env.CABINET_SSH_OPEN === "1";
  let transport = null;
  try {
    const body = openBypass ? {} : { stepUpToken: (await api.call("POST", "/api/auth/step-up",
      { code: await nextCode("Authenticator code for ssh.transport"), action: "ssh.transport", target: cabinet })).token };
    transport = await api.call("POST", `/api/cabinets/${cabinet}/ssh-transport`, body);
    const child = spawn("ssh", sshArgs({ port: transport.endpoint.port, sshUser: values["ssh-user"], identity: values.identity, cabinet, command: positionals }), { stdio: "inherit" });
    return await new Promise(resolve => child.on("close", code => resolve(code ?? 1)));
  } finally {
    if (transport) await api.call("DELETE", `/api/cabinets/${cabinet}/ssh-transport/${transport.transportId}`).catch(e => console.error(String(e)));
    await api.call("POST", "/api/auth/logout", {}).catch(() => undefined);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().then(code => process.exit(code), e => { console.error(String(e?.message ?? e)); process.exit(1); });

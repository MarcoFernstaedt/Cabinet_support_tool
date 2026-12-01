import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { base32, code, stepAt } from "../../server/dist/src/auth/totp.js";
import { base32Decode, checkOptions, sshArgs, totpCode } from "./cabinet-ssh.mjs";

test("the helper's authenticator codes are the server's, from the base32 secret an authenticator app is given", () => {
  for (let i = 0; i < 20; i++) {
    const secret = randomBytes(20), step = stepAt(Date.now()) + i;
    assert.deepEqual(base32Decode(base32(secret)), secret);
    assert.equal(totpCode(base32Decode(base32(secret).toLowerCase()), step), code(secret, step));
  }
  assert.throws(() => base32Decode("not!base32"), /not base32/);
});

test("ssh is given a fixed loopback destination, a per-cabinet host key, and the command after the destination", () => {
  const cabinet = "3F2504E0-4F89-41D3-9A0C-0305E82C3301";
  assert.deepEqual(sshArgs({ port: 19001, sshUser: "support", cabinet, command: ["-oProxyCommand=evil", "hostname"] }),
    ["-p", "19001", "-o", "HostKeyAlias=cabinet-3f2504e0-4f89-41d3-9a0c-0305e82c3301", "--", "support@127.0.0.1", "-oProxyCommand=evil", "hostname"],
    "a command that looks like an option stays part of the remote command");
  assert.deepEqual(sshArgs({ port: 19001, sshUser: "support", identity: "/k", cabinet, command: [] }).slice(4, 7), ["-i", "/k", "--"]);
});

test("the options are checked before anything is sent", () => {
  const good = { console: "https://console.test:8443", user: "ada.admin", cabinet: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", "ssh-user": "support" };
  assert.equal(checkOptions(good), null);
  for (const [k, v] of [["console", "http://console.test"], ["console", "https://console.test/api"], ["user", "ada admin"], ["cabinet", "../etc"],
    ["ssh-user", "root@elsewhere"], ["ssh-user", "-oProxyCommand=x"], ["cabinet", undefined]])
    assert.notEqual(checkOptions({ ...good, [k]: v }), null, `${k}=${v}`);
});

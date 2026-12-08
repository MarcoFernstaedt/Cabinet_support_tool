# Task: the platform CA the launcher writes must be the bytes the launcher hashes

Branch: `fix/platform-ca-bytes`, cut from `origin/main` at `9b45cf09`.
Repo: `/home/marco/cabinet_support_tool`.

## The defect, measured

On Windows the generated installer never gets past its platform-CA check, so no cabinet can be enrolled
from the console. `Install-CabinetAgent.ps1` line 283 refuses the file the launcher just wrote:

```
What happened : platform-ca.pem does not match the console
(its SHA-256 is 77DBFB83EE71DC1F2459E0267E2131CAD56518869C5F6A49870D2015748E9830).
Download it again from the console.
```

Measured on the real artefact — the launcher `Install-CabinetAgent.cmd` the console served
(9638 bytes, 139 CRLF, 0 lone LF):

- the PEM embedded in the script is CRLF-terminated (the whole launcher is CRLF, so the here-string
  carries CRLF into `$caPem`);
- `sha256(pem_as_embedded + "\n")` = `77DBFB83…9830` — exactly the value the installer rejected;
- `sha256(dev-issuing-ca.cert.pem)` (802 bytes, LF) = `E1ADEACBE59C2372F30D65855FBC8ADED2137651DFB6707890F79E92A0BAF792`
  — the value the same launcher declared and the value the server computes.

So the server declares the hash of the LF PEM while the script writes the CRLF PEM plus a newline. The
two can never agree on a Windows machine.

Producers, both with the same shape:

- `server/src/console-api/installer-launcher.ts` — `const caPem = … .replace(/\r\n/g, "\n").trim()` at
  line 66, the PEM as a here-string at lines 91-92, and
  `[IO.File]::WriteAllText($caFile, $caPem + "`n", (New-Object Text.ASCIIEncoding))` at line 145.
- `server/src/console-api/fleet-install-script.ts` — line 40, lines 65-66, and the same `WriteAllText`
  at line 152.

The declared hash comes from `server/src/console-api/setup-routes.ts:78` —
`createHash("sha256").update(o.issuingKey.certificatePem, "utf8")` — and `certificatePem` is the file
content from `server/src/pki/issuing.ts:35`, LF.

## The job

1. Define the platform CA's bytes once, in one exported helper (a new
   `server/src/console-api/platform-ca.ts` is the natural home), with this exact contract:

   - `bytes` = the PEM with CRLF folded to LF, trimmed, plus a single trailing `"\n"` — i.e. the exact
     bytes that belong in `platform-ca.pem` on the cabinet;
   - `sha256` = the SHA-256 of those bytes, uppercase hex;
   - `base64` = the base64 of those bytes.

   Nothing may compute a CA hash anywhere else. Both generators and the routes take all three from it,
   so the declared value and the written bytes cannot drift apart again.

2. In both generated scripts, stop embedding the PEM as text. Embed `base64` and write the file from it
   with `[IO.File]::WriteAllBytes($caFile, [Convert]::FromBase64String('<base64>'))`. Base64 carries no
   newlines, so the CRLF conversion the launcher relies on cannot reach the bytes. Remove the here-string
   and the `+ "`n"` in the same edit. Keep the emitted script ASCII-only and CRLF, and change nothing
   else about it.

3. `setup-routes.ts:78` (`caSha256()`) and any other place that declares, returns or displays a platform
   CA hash takes it from the same helper. `admin-routes.ts:105` returns `platformCaPem` with no hash —
   if a hash is needed there, it comes from the helper too. Check `console/src` for a hash it computes
   itself and repoint it if one exists.

4. Tests, added to the two existing files, asserting the property rather than a literal:

   - `server/test/installer-launcher.test.ts`: given a PEM supplied **with CRLF and no trailing newline**,
     the generated script contains no `-----BEGIN CERTIFICATE-----` at all, the base64 it embeds decodes
     to bytes whose SHA-256 equals the `-PlatformCaSha256` the same script passes, and that value equals
     the helper's `sha256`.
   - `server/test/fleet-install-script.test.ts`: the same three assertions for the fleet script.

   Do not edit any existing assertion or test name. Keep the tests inside the harness the file already
   uses.

## Rules this repo holds

- New code carries no comments at all, anywhere; do not strip comments that are already there.
- No new dependency of any kind, and nothing under `migrations/`.
- Stay server-side. Do not touch `agent/install/Install-CabinetAgent.ps1`: the check it performs is
  correct, the bytes it is handed are not. Do not touch `deploy/`.
- Do not commit, do not push, and write no log, report or scratch file inside the repository. Your final
  message is the report.

## Environment, verified

- `node --version` → `v22.23.2` (the container's; the host matches).
- `cd server && npx tsc -p tsconfig.json` — the repo's own build, run from `/home/marco/cabinet_support_tool/server`.
- The suite is plain `node --test` over `dist/test/*.test.js` after that build; there is no root
  `package.json` and no test runner to install.
- Most tests want a real SQL Server at `localhost:1433` and read it from
  `TEST_DATABASE_ADMIN_URL`. **Your sandbox cannot reach it** (`ECONNREFUSED`, loopback included) — say
  so in your report rather than treating it as a product failure. The database-backed runs are mine, on
  the host.

## Acceptance to run and paste

From `/home/marco/cabinet_support_tool/server`:

```bash
npx tsc -p tsconfig.json 2>&1 | tail -3
export TEST_DATABASE_ADMIN_URL="sqlserver://sa:CabinetTest!2026@localhost:1433/master?trustServerCertificate=true"
for f in installer-launcher installer-scripts fleet-install-script; do echo "== $f"; node --test dist/test/$f.test.js 2>&1 | grep -E '^# (tests|pass|fail)'; done
```

Baselines recorded on the host before this task, on this commit — the change must end with `# fail 0`
everywhere and counts no lower than these:

```
installer-launcher    # tests 11 # pass 11 # fail 0
installer-scripts     # tests 13 # pass 13 # fail 0
fleet-install-script  # tests  4 # pass  4 # fail 0
```

`npx tsc` must print nothing. If the database is unreachable from your sandbox, run the block without the
`export` and report which files could not reach the database; I will run it with the database and paste
the result.

## Not in this task

- No change to the installer's own PowerShell, the agent, the console UI design, or the CA generation.
- No new route, no new console page, no rewrite of either generated script.
- No re-hashing of the agent package, no change to how packages are served or verified.

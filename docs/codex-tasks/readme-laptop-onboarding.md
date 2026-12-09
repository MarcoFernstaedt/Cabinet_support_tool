# Task: make README.md the laptop onboarding guide a development team can follow

Repository: `MarcoFernstaedt/Cabinet_support_tool`. Read `README.md` first, then `docs/README.md`, `docs/CONVENTIONS.md`, `server/README.md`, `console/README.md`, `deploy/README.md`, `deploy/PORTABILITY.md` and `docs/deploy/public-internet.md` so nothing you write contradicts an existing document.

`README.md` already has one `## Run it locally` section, restored in commit `060a3886`. A developer who has never seen the project must be able to read it top to bottom, type the commands on a laptop, and end up with a working console and a login. Today the section is accurate but assumes the reader fills in gaps: it has no prerequisites table, no expected output per step, no Windows/PowerShell variant, no troubleshooting, and no reset. Fix exactly that. Do not invent product behaviour; every command must be one you verified exists in this repository (check `package.json` scripts, `deploy/database-setup.mjs`, `cli.js`, `.github/workflows/*.yml`).

## Job 1 — rewrite `## Run it locally` in `README.md`

Structure it as a numbered path a stranger can follow on macOS, Linux or Windows:

1. **What you need.** Table: Node 22 (the CI uses `node-version: '22'`), Docker Desktop or Docker Engine, OpenSSL 3, ~6 GB free RAM, ~5 GB disk, git. Give the one-line command to check each on bash and on PowerShell.
2. **Start SQL Server.** Keep the exact digest-pinned image already used in `README.md` and `deploy/compose.yaml`. State that the first pull is ~1.5 GB and that the container must report healthy before step 3, with the `sqlcmd` command to check.
3. **Build and migrate.** Keep the verified order: `(cd ../contracts && npm ci)` before `npm ci`, `database-setup.mjs create`, `npm run build`, `npm run admin -- migrate`, `APP_DB_PASSWORD` 24–128 letters and digits, `database-setup.mjs login`, then `DATABASE_URL`. Explain in one line each why the order matters (server build needs the contracts package; the create/login scripts need the server's own dependencies).
4. **Server settings.** Every environment variable the process needs to start: `DATABASE_URL`, `CONSOLE_SECRET_KEY`, `CONSOLE_ORIGIN`, `CONSOLE_PORT`, `DEV_PKI_DIR` (absolute path, generated on first start), `AGENT_API_HOSTNAMES`, `AGENT_API_PORT`. Say what happens if `CONSOLE_SECRET_KEY` is a placeholder (the server refuses to start) and how to make one (`openssl rand -base64 32`).
5. **Console.** `npm ci && npm run build` in `console/`, then `npm start` from `server/`.
6. **Check it works.** The exact URL to open, and the four curl checks with the response each must return: console document `200`, the hashed asset `200`, `/api/health` `200 {"status":"ok"}`, and a wrong-password login `401` (which proves the API is reachable and refusing as designed, not that anything is broken).
7. **First Admin.** The `npm run admin -- user add` invocation, and the note that first sign-in sets up an authenticator (stage `totp_setup`) before a session is issued.
8. **Reset or start over.** How to throw the database away and rebuild it from scratch.

Windows rule: `export NAME=value` is bash-only. Give a PowerShell block that sets the same variables with `$env:NAME = "value"` and say plainly that the two blocks are alternatives, not a sequence. Do not invent PowerShell-only paths for Docker or Node.

Also state at the top of the section how long it takes on a clean machine when Docker is already installed (a range, justified by what the steps actually do — image pull plus three `npm ci` runs) and that everything runs locally with no cloud account.

## Add `### Troubleshooting` under it

A short table of failures a laptop really produces, each with the fix, and only fixes that match this codebase:

- `port 1433 is already allocated` — another SQL Server or container holds it; `docker rm -f` the old container or map a different host port and change every URL.
- SQL Server container running but `sqlcmd` refuses the connection — it is still initialising; re-run the health check, it takes up to a minute on first boot.
- `APP_DB_PASSWORD` rejected — the login password must be 24–128 letters and digits, no symbols.
- `AGENT_API_PORT` in use — set `AGENT_API_PORT` to a free port; the console keeps talking to it through the server.
- `CONSOLE_SECRET_KEY` placeholder — the process exits; generate a real key.
- Console loads but every call fails — `CONSOLE_ORIGIN` does not match the browser origin exactly (scheme, host, port).
- Login returns `401 invalid_credentials` for every account — the database was never migrated, or `DATABASE_URL` points at a different database.
- First login asks for an authenticator — expected; the account is in `totp_setup` until one is enrolled.

## Job 2 — prove the section with a committed CI run

Add `.github/workflows/readme-local-run.yml`: a job that follows the README steps from a clean checkout on `ubuntu-latest`, with the same pinned SQL Server service container already used in `.github/workflows/platform-contracts.yml` (copy its `services:` block and health check verbatim; do not weaken it), and asserts each numbered step:

- `contracts` and `server` dependencies install, `npm run build` succeeds, migrations apply.
- `database-setup.mjs create` and `login` both exit 0.
- `npm start` answers `200` on the console document, `200` on the hashed asset it references, `200` on `/api/health`, `401` on a wrong-password login, and `npm run admin -- user add` creates a user that the login endpoint then reports as `totp_setup`.
- If any README step fails, the job fails.

Pin every action by the same commit digest style this repository already uses. Set `persist-credentials: false` on checkout. Use a CI-only throwaway password for `MSSQL_SA_PASSWORD` and say so in a comment. Keep the job self-contained: do not touch the existing red `contracts-server-agent` job.

In the README, add one line under the heading pointing at that workflow as the machine-checked version of the same steps.

## Rules

- Only `README.md` and the new workflow file. Do not change product code, migrations, `deploy/compose.yaml`, or any document already describing the public deployment.
- No secrets, no real passwords, no personal data in either file.
- Bash only in the README code blocks, plus the one PowerShell block you are asked to add.
- Keep the existing `## Run it locally` heading text and keep the public-deployment pointer that `060a3886` added.
- Do not reformat unrelated sections.

## Acceptance

Report, as your final message: the exact commands you ran to check your work, `git diff --stat`, confirmation that every command in the README exists in this repository (name the file and script you checked for each), and the YAML parse result for the new workflow. Do not commit.

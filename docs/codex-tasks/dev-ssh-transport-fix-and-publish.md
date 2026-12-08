# Task: make the development SSH transport survive off-network, and add the publish path

Branch `feat/remote-access-tunnel`, worktree `/home/marco/cabinet-tunnel`. Do not touch `main`. Do not
commit or push. Leave the changes in the working tree.

## Environment, verified (read this before you start)

- `dotnet` is **not on the default PATH**. Use `export PATH="$HOME/.dotnet:$PATH"` (SDK 10.0.402).
- Node 22 and `npm` are on the PATH. `server/node_modules` and `contracts/node_modules` are installed in
  this worktree; `npm --prefix server run build` is clean here.
- This is a **linked git worktree**: your sandbox cannot write the git index, so `git add`/`git commit`
  will fail. That is expected — resolve the code and stop; staging is mine.
- Your sandbox has **no network, no Docker socket, no localhost services, and no SSH out**. Therefore you
  cannot run this acceptance, and you must not try: it needs a real Windows cabinet, a SQL Server on
  `127.0.0.1:11433`, the Docker socket and a publicly reachable platform. **The live run is mine**; write
  in your report what you could not run.
- What you *can* run: `npm --prefix server run build`, `npx tsc --noEmit` in `server/` and `console/`,
  the repository's node test suites that need no database, and `dotnet build` for the agent projects.

## What I measured tonight on a real Windows cabinet (`deviceb`), and why this task exists

The branch's own acceptance harness, run with its off-network switch:

```
export PATH="$HOME/.dotnet:$PATH"
export TEST_DATABASE_ADMIN_URL=...    # SQL Server on 127.0.0.1:11433 (SA password URL-encoded)
export SHELL_DATABASE_CONTAINER=cab-test-402
export SHELL_SSH_USER=ferns SHELL_SSH_IDENTITY=/home/marco/.ssh/hp_deviceb_ed25519 SHELL_CABINET_SSH=deviceb
export SHELL_OFF_NETWORK=1 SHELL_PLATFORM_HOST=168.231.67.178 SHELL_PLATFORM_PORT=8443
cd /home/marco/cabinet-tunnel && node scripts/acceptance/session-shell-cabinet.mjs
```

Passed: acceptance directory, agent upload/extract, isolated database, platform PKI, platform CA upload,
cabinet enrollment, **public-path baseline agent connection asserted**, and
`POST /api/cabinets/<id>/ssh-transport` answering 400 then **200** with endpoint `127.0.0.1:19041`.

Failed at the first command sent through the transport:

```
stage: open SSH transport for Tailscale down
ssh: connect ... Connection closed by 127.0.0.1 port 19041          (twice)
Acceptance failed: TypeError ... at runTransportScript (scripts/acceptance/session-shell-cabinet.mjs:407)
```

Two facts that narrow it down:

1. The cabinet's own `OpenSSH/Operational` event log for that window shows **only** sessions from
   `100.119.218.113` (the harness's direct tailnet SSH for setup) — **no connection from `127.0.0.1` at
   all**. So the operator's socket was closed before anything was relayed to the cabinet's sshd.
2. The platform container's log shows the 400/200 pair and **nothing else** — the close reason is not
   logged anywhere, on either side.

## Suspect path (my read, verify it yourself — do not trust it)

`server/src/services/ssh-transport.ts`

- `Transport.listener` (line ~14) destroys any accepted socket while `!this.endpoint || this.socket ||
  this.closed` (lines 15-18). That is exactly the operator's symptom.
- `open()` calls `session.listener.listen({host, port: 0}, resolve)` **inside** the
  permission/step-up/audit transaction (lines ~68-74) but assigns `session.endpoint = endpoint` only
  after the transaction returns (line ~82), so the listener is accepting while `endpoint` is still
  unset.
- The agent's `claim` long-polls and is released by `onReady` when the operator's socket connects
  (lines ~92-110). If the agent's relay never becomes ready, or the claim and the socket race, the
  transport can be closed before a byte flows — destroying the operator's socket with no reason
  logged.

## The job

1. Find the real cause, with evidence, not a guess. Add the missing diagnostic first: whenever a
   transport is opened, claimed, connected, or closed, log the transport id, the cabinet and the
   reason. The next failed run must explain itself without a debugger.
2. Fix it so the operator's SSH connection through the transport survives the entire off-network
   window — including the cabinet's tailnet going down and the agent reconnecting over the public
   address. Keep every security property: loopback-only single-client endpoint, per-cabinet
   `ssh.transport` grant, step-up bound to the exact request body, no listener on the cabinet.
3. Cover the mechanism with tests that run **without** a database, a socket peer or the cabinet — pure
   unit tests over the transport's state machine, including the order in which `endpoint`, the listener
   and the claim become ready, and the close paths. If a case genuinely cannot be tested without the
   live rig, say so in the report instead of writing a test that only looks like it covers it.
4. Add the automated end-to-end tunnel lifecycle test that
   `docs/platform/plan-to-completion.md` item 5.1 (line ~988) still lists as not built: a scripted
   runner that fails loudly when this regresses. It may be a script the reviewer runs (`make`/`npm`
   target plus a shell entry point beside the existing `scripts/acceptance/` runners) rather than
   something CI can execute — but say in the report which parts only the reviewer can run.

## Second half: the development publish path (plan 5.1, item 96)

Today a development build of the agent has to be assembled by hand: `Publish-CabinetAgent.ps1` has no
SSH-transport switch, the release is not signed, and nothing places it where the console's installer or
the updater channel reads it. Build that path:

1. A supported switch on the publisher for the development SSH transport. The property is
   `DevelopmentSshTransport`, and it is refused together with `CabinetReleaseChannel=production` (see
   `agent/src/Cabinet.Agent.Core/Cabinet.Agent.Core.csproj`, the `CAB0003` guard) — so the switchable
   build is one command, and the production channel stays impossible to get wrong.
2. Sign and package the result with `agent/install/new-agent-release.py` (publisher CA at
   `~/cabinet-signing`, release key at `~/.cabinet-release`, `osslsigncode` at
   `~/.local/usr/bin/osslsigncode` — all outside your sandbox, so write the path and let me run it) and
   place it where the console's installer and the updater channel expect it.
3. One page a reviewer can follow end to end.

## Not in this task

- Do not change the recorded security model: the transport stays off unless both sides opt in, the
  endpoint stays loopback-only, and no cabinet-side listener is added.
- Do not widen permissions, do not add a bypass for step-up, do not touch `main`, do not edit the
  acceptance harness's assertions to make a run pass.
- Do not add migrations.

## Report

Your final message is the report: the root cause with the evidence line, the files changed, the exact
commands you ran and their results, what you could not run in your sandbox, and anything you found that
looks wrong but is out of scope.

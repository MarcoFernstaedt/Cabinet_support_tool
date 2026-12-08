# Publish and verify the development SSH transport

Run from the repository root on the signing host with .NET 10, PowerShell 7,
Python 3.11+, OpenSSL and osslsigncode 2.9. Use an isolated development
platform and cabinet. The signed development release uses the existing pinned
publisher and release keys, so keep its downloads and release store separate
from production.

## Build and sign

Choose an unused release version newer than the baseline on the test cabinet.
This example uses `0.1.1-dev.1` over `0.1.0`.

```bash
export PATH="$HOME/.dotnet:$PATH"
version=0.1.1-dev.1
minimum=0.1.0
export AGENT_DOWNLOAD_DIR="$PWD/.staging/dev-ssh/agent-download"
export RELEASE_DIR="$PWD/.staging/dev-ssh/release-store"

(
  set -e
  for arch in win-x64 win-x86; do
    pwsh -NoProfile -File agent/install/Publish-CabinetAgent.ps1 \
      -Output ".staging/dev-ssh/publish/$version/$arch" \
      -Architecture "$arch" -Version "$version" -DevelopmentSshTransport
    python3 agent/install/new-agent-release.py \
      --publish-dir ".staging/dev-ssh/publish/$version/$arch" --architecture "$arch" \
      --version "$version" --minimum-version "$minimum" \
      --out-dir ".staging/dev-ssh/releases/$version/$arch" \
      --signing-dir "$HOME/cabinet-signing" \
      --release-key "$HOME/.cabinet-release/release-key.pem" \
      --osslsigncode "$HOME/.local/usr/bin/osslsigncode" \
      --installer-dir "$AGENT_DOWNLOAD_DIR"
  done
)
```

The publisher refuses `-DevelopmentSshTransport -CabinetReleaseChannel production`
with `CAB0003`. The packer signs the publish directories in place and stages
`CabinetAgent-win-x64.zip` and `CabinetAgent-win-x86.zip` with SHA-256 sidecars.
Use fresh publish directories when repeating the signing step. The staged
download directory must be free of the unsigned-build marker.

## Serve the installer and register the update

Start the development platform with its usual database and TLS settings. Use
a single process serving both APIs, `NODE_ENV=development`,
`DEVELOPMENT_SSH_TRANSPORT=1`, and the
`AGENT_DOWNLOAD_DIR` and `RELEASE_DIR` above. Leave
`DEVELOPMENT_SSH_OPEN` and unsigned installer and upgrade options unset.
For a container, mount the staged download directory read-only and the release
store read-write, and use their container paths in the server and CLI.
The console setup page should list the signed downloads for both architectures.

From the same development environment as the server, verify and register each
updater release. Set `ADMIN` to the development administrator and supply a
fresh authenticator code for each registration.

```bash
npm --prefix server run build
(
  set -e
  for arch in win-x64 win-x86; do
    release=".staging/dev-ssh/releases/$version/$arch"
    architecture="windows-${arch#win-}"
    node server/scripts/check-agent-release.mjs "$release" "$architecture"
    read -rs -p "Fresh authenticator code for $architecture: " totp_code
    printf '\n'
    node server/dist/src/cli.js release add \
      --manifest "$release/manifest.json" --signature "$release/signature.json" \
      --package "$release/agent-$version.zip" --architecture "$architecture" --as "$ADMIN" --code "$totp_code"
  done
)
```

Each registration should show `ready`. Install the signed download from console
setup on a fresh test cabinet, or start a pilot rollout to an enrolled
development cabinet running an eligible baseline. For an x64 pilot, run the
following with the cabinet ID and a fresh authenticator code.

```bash
read -rs -p "Fresh rollout authenticator code: " totp_code
printf '\n'
node server/dist/src/cli.js rollout start "$version" --architecture windows-x64 \
  --pilot "$CABINET_ID" --as "$ADMIN" --code "$totp_code"
unset totp_code
read -r -p "Rollout ID printed above: " ROLLOUT_ID
node server/dist/src/cli.js rollout show "$ROLLOUT_ID"
node server/dist/src/cli.js cabinets
```

Check for a completed
rollout and the new version on the cabinet. On the writable development
cabinet, set `developmentSshTransportEnabled` to `true` in
`%ProgramData%\Mashura\CabinetAgent\agent-config.json` and restart
`CabinetAgentNetwork`. Grant `ssh.transport` on that cabinet to the test
operator. From the platform's network namespace, verify a command with fresh
step-up and the cabinet's verified SSH host key.

```bash
node scripts/remote/cabinet-ssh.mjs --console "$CONSOLE_ORIGIN" \
  --user "$OPERATOR" --cabinet "$CABINET_ID" \
  --ssh-user "$SHELL_SSH_USER" --identity "$SHELL_SSH_IDENTITY" -- whoami
```

## Run the lifecycle acceptance

On the host with Docker, isolated SQL Server and SSH access to the Windows test
cabinet, set `TEST_DATABASE_ADMIN_URL`, `SHELL_DATABASE_CONTAINER`,
`SHELL_CABINET_SSH`, `SHELL_SSH_USER`, `SHELL_SSH_IDENTITY` and
`SHELL_PLATFORM_HOST` (the public IPv4 address reachable from the cabinet).
Run `npm --prefix server run test:ssh-transport:lifecycle`. The runner forces
off-network mode on public port 8443. It enrolls a temporary agent built from
the worktree, opens SSH to take the tailnet down, forces a fresh public agent
connection, opens a second transport, verifies audit and listener teardown,
and retrieves the evidence after scheduled recovery. The harness uses a
temporary agent build. The installer and updater checks above exercise the
signed artifacts separately.

On failure, correlate `ssh.transport` platform events and the cabinet agent
log by transport and cabinet ID. A bridge rejection or a failed bridge dial
is reported by the harness alongside the listener, claim and relay events.

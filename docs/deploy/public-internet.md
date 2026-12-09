# Deploy on the public internet

This procedure starts the demo deployment on an empty Ubuntu 24.04 host, gives the console a trusted certificate for a public domain, and enrolls a Windows cabinet from an unrelated network. It uses the development issuing CA and unsigned agent package, so it is for a demo or pilot, not production cabinets. No tailnet or other private network is required.

The generic `deploy/compose.yaml` publishes Caddy on every interface at ports 80 and 443 and publishes the agent API directly at port 8443. Caddy terminates console TLS; Node terminates the agent API's mutual TLS.

## Prepare DNS and the provider firewall

Create an A record from `<console-domain>` to `<public-ip>`. Wait until this command, run anywhere, prints the host's public address:

```sh
getent ahostsv4 <console-domain>
```

At the hosting provider, allow inbound TCP traffic to these ports:

| Port | Why it is open |
| --- | --- |
| 80 | Caddy answers the ACME HTTP challenge and redirects HTTP to HTTPS. |
| 443 | Browsers reach the console over HTTPS. |
| 8443 | Cabinets reach the agent API directly so Node can terminate mutual TLS. |

The provider rule matters even when the host has no active firewall. Do not open SQL Server port 1433. If the host also runs a firewall, allow the same three TCP ports there.

## Install Docker and create the environment

Connect to the host, start a root shell, install the base tools and Docker, clone the repository and enter it:

```sh
sudo -i
apt-get update
apt-get install -y ca-certificates curl git openssl
curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
sh /tmp/get-docker.sh
git clone <repository-url> cabinet
cd cabinet
```

Create the deployment's `.env` file. `<operator-public-ip>/32` is the public address from which the operator's browser reaches the console; it keeps every other address at Caddy's 403 response. Add another space-separated public CIDR only when another operator network needs access.

```sh
cd deploy
umask 077
public_sql_owner_password="$(openssl rand -hex 24)Aa1"
public_sql_app_password="$(openssl rand -hex 24)Aa1"
public_console_secret="$(openssl rand -base64 32)"
cat > .env <<EOF
CONSOLE_SITE=<console-domain>
CONSOLE_TLS=acme
CONSOLE_ORIGIN=https://<console-domain>
CONSOLE_ALLOW_FROM=<operator-public-ip>/32
AGENT_API_HOSTNAMES=<console-domain>,<public-ip>,localhost
AGENT_PUBLIC_HOST=<public-ip>
AGENT_PUBLIC_PORT=8443
ACCEPT_EULA=Y
MSSQL_PID=Express
SQL_SA_PASSWORD=${public_sql_owner_password}
APP_DB_PASSWORD=${public_sql_app_password}
CONSOLE_SECRET_KEY=${public_console_secret}
EOF
chmod 600 .env
unset public_sql_owner_password public_sql_app_password public_console_secret
```

`CONSOLE_SITE` is the name Caddy serves. `CONSOLE_TLS=acme` selects a publicly trusted certificate and therefore needs ports 80 and 443 reachable. `CONSOLE_ORIGIN` is the exact browser origin accepted for state-changing requests. `CONSOLE_ALLOW_FROM` is the only console network allowlist and defaults to everyone when omitted. `AGENT_PUBLIC_HOST` and `AGENT_PUBLIC_PORT` are the address put into cabinet installers; that host must also occur in `AGENT_API_HOSTNAMES`, whose entries become the agent API certificate's names.

Check the resolved Compose configuration without printing the environment file, then build and start it:

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

The first build takes several minutes. `docker compose ps` must show `mssql`, `server` and `caddy` running and the one-shot `migrate` service exited successfully.

## Prove both public listeners

From a machine outside the host's network, prove that the console certificate and both public listeners work:

```sh
curl --fail --show-error https://<console-domain>/api/health
curl --fail --show-error --insecure https://<public-ip>:8443/health
```

Both commands print `{"status":"ok"}`. The second command uses `--insecure` because the demo agent API certificate is signed by the platform's own issuing CA; enrolled cabinets pin that CA instead of using the public web PKI. A timeout points to the provider firewall or another upstream filter. A 403 from the console means the address running the command is not in `CONSOLE_ALLOW_FROM`.

## Create and prepare the first Admin

On the host, from `deploy`, create the first Admin. This unauthenticated form works only while no active Admin exists:

```sh
docker compose exec server npm --prefix /opt/cabinet/server run admin -- user add --username <admin-username> --name "<admin-name>" --role admin
```

The command prints a temporary password once. Open `https://<console-domain>`, sign in, replace the temporary password and set up an authenticator. Then prove the account can authorize an operator command by creating a one-cabinet enrollment token:

```sh
docker compose exec server npm --prefix /opt/cabinet/server run admin -- token create --as <admin-username> --code <six-digit-authenticator-code>
```

The command prints a bootstrap token once and its seven-day expiry. Keep it out of shell history and save it only on the cabinet as described below.

## Carry the agent to an unrelated network

Still on the host, copy the 64-bit package and the platform CA certificate out of the containers and print the CA fingerprint. Use the 32-bit package name instead for 32-bit Windows.

```sh
docker compose cp server:/opt/cabinet/agent-download/CabinetAgent-win-x64.zip ./CabinetAgent-win-x64.zip
docker compose cp server:/var/lib/cabinet/pki/dev-issuing-ca.cert.pem ./platform-ca.pem
sha256sum ./platform-ca.pem
```

Transfer `CabinetAgent-win-x64.zip` and `platform-ca.pem` to a Windows 10 1607-or-later or Windows 11 machine on a network with no private route to the server. Unpack the zip. In an elevated Windows PowerShell, change to the folder containing the unpacked `CabinetAgent` folder and run:

```powershell
Read-Host -Prompt 'Bootstrap token' | Set-Content -NoNewline -Encoding ascii .\token.txt
.\CabinetAgent\install\Install-CabinetAgent.ps1 -PlatformServerHost <public-ip> -PlatformServerPort 8443 -PlatformCaFile .\platform-ca.pem -PlatformCaSha256 <64-character-SHA-256-from-sha256sum> -BootstrapTokenFile .\token.txt -AllowUnsigned
Get-Service CabinetAgentBroker,CabinetAgentNetwork
```

Paste the bootstrap token only at the prompt. The installer consumes and deletes `token.txt`. Both services must report `Running`. `-AllowUnsigned` is required for this demo image and is another reason not to use it on a production cabinet.

Back in the console, open **Pending cabinets**, approve the request and choose its client, site, name, role and baseline decision. The cabinet then receives its certificate on its next enrollment poll. On the host, the equivalent read-only proofs are:

```sh
docker compose exec server npm --prefix /opt/cabinet/server run admin -- pending
docker compose exec server npm --prefix /opt/cabinet/server run admin -- cabinets
```

The request moves from `pending` to the active cabinet list after approval. The cabinet needs only outbound access to `<public-ip>:8443`; no inbound cabinet port or private network is involved.

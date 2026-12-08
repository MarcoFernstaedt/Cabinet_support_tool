# Server configuration

`server/src/reference.ts` writes this file from `server/src/environment.ts`, the table `config.ts` takes its limits from. Do not edit it by hand: run `npm run reference` in `server`. CI fails when this file and the code disagree.

The server and its command line are configured only by environment variables. A value outside its range stops the process at start
with a message naming the variable. A secret lives in the environment or a secret store, never in a file in the repository.

| Variable | Read by | Default | Takes | Notes | What it sets |
|---|---|---|---|---|---|
| `DATABASE_URL` | server and cli |  | sqlserver:// URL | required, secret | The application's login to SQL Server. The error at start never repeats it. |
| `DATABASE_OWNER_URL` | cli |  | sqlserver:// URL | secret | The schema owner's login, used only by `migrate`. |
| `SERVER_ROLES` | server | `agent,console,jobs` | a comma-separated list of agent, console and jobs |  | What this process runs. A deployment can run the parts apart from the same build. |
| `NODE_ENV` | server and cli |  | production, or anything else |  | production refuses the test-only variables, the development issuing key and unsigned agent packages. |
| `AGENT_API_HOST` | server | `0.0.0.0` |  |  | The address the agent API listens on. |
| `AGENT_API_PORT` | server | `8443` | 1 to 65535 |  | The agent API's port. |
| `AGENT_API_HOSTNAMES` | server | `localhost` | a comma-separated list of names and addresses |  | The names and addresses an agent may dial. The development certificate covers exactly these. |
| `AGENT_API_HTTP2` | server | `true` | false turns it off |  | Whether HTTP/2 is offered beside HTTP/1.1 on the agent port. |
| `AGENT_API_WORKERS` | server | `1` | 1 to 16 |  | Processes serving the agent port. Use 2 or more on a 4-core server at 10,000 cabinets. |
| `AGENT_LONG_POLL_SECONDS` | server |  | 1 to 110 |  | How long a poll is held. Unset, it follows the platform's pacing setting (25 s by default). |
| `AGENT_NEW_CONNECTIONS_PER_SECOND` | server | `300` | 1 to 10000 |  | New agent connections admitted per second, with a burst of three times this. |
| `AGENT_REQUESTS_PER_SECOND` | server | `2000` | 10 to 100000 |  | Agent requests admitted per second, with a burst of twice this. |
| `AGENT_DOWNLOAD_SLOTS` | server | `16` | 1 to 1000 |  | Package and agent release downloads one agent API process streams at once. Past it a cabinet is told when to come back. |
| `AGENT_MAX_CONNECTIONS_PER_SOURCE` | server | `256` | 1 to 100000 |  | Open connections from one IPv4 address or IPv6 /64. Raise it only where many cabinets share one address. |
| `AGENT_DB_POOL_MAX` | server | `20` | 4 to 200 |  | Database connections for the agent API. |
| `CONSOLE_DB_POOL_MAX` | server | `10` | 4 to 100 |  | Database connections for the console API. |
| `JOBS_DB_POOL_MAX` | server | `4` | 1 to 50 |  | Database connections for the background jobs. |
| `AGENT_TLS_CERT_FILE` | server |  |  |  | The agent API's certificate. Unset, one is made from DEV_PKI_DIR's development authority, or the server stops. |
| `AGENT_TLS_KEY_FILE` | server |  |  |  | The key for AGENT_TLS_CERT_FILE. |
| `DEV_PKI_DIR` | server and cli |  |  |  | The development certificate authority: the issuing key and, without AGENT_TLS_CERT_FILE, the agent API's certificate. |
| `AGENT_PUBLIC_HOST` | server |  | a host name or IPv4 address |  | The address the setup page tells cabinets to dial. Unset, the first of AGENT_API_HOSTNAMES. |
| `AGENT_PUBLIC_PORT` | server |  | 1 to 65535 |  | The port the setup page tells cabinets to dial. Unset, AGENT_API_PORT. |
| `AGENT_DOWNLOAD_DIR` | server |  |  |  | The folder holding the agent package the setup page offers. |
| `AGENT_TICKET_SECRET` | internal |  |  | secret | Set by the primary for its agent API workers, so a TLS session resumes in whichever worker a reconnect reaches. |
| `PACKAGE_DIR` | server | `data/packages` |  |  | Where approved software-library packages are stored. |
| `PACKAGE_MAX_MB` | server | `500` | 1 to 2048 |  | The largest package accepted, in MB. |
| `RELEASE_DIR` | server | `data/releases` |  |  | The update store for signed agent releases. |
| `PACKAGE_TRUST_DIR` | server and cli |  |  | tests only, refused in production | Another trusted-publisher list. Production uses contracts/trust, the list the agent compiles in. |
| `UPGRADE_KEYS_DIR` | server and cli |  |  | tests only, refused in production | Other release keys. Production uses contracts/trust/upgrade, the keys the agent compiles in. |
| `APPROVED_LIST_KEYS_DIR` | server |  |  | tests only, refused in production | Other approved-list keys. Production uses contracts/trust/approved-list. |
| `MAINTENANCE_AT` | server | `02:30` | HH:MM, server local time |  | When the nightly audit check and retention run. |
| `CONSOLE_ORIGIN` | server |  | the console's origin, as the browser sends it |  | The console listener runs when this is set. |
| `CONSOLE_HOST` | server | `127.0.0.1` |  |  | The address the console listens on. |
| `CONSOLE_PORT` | server | `8080` | 1 to 65535 |  | The console's port. |
| `CONSOLE_SECRET_KEY` | server and cli |  |  | secret | Encrypts authenticator secrets. Required when the console runs, and by the command line's code checks. |
| `CONSOLE_STATIC_DIR` | server | `console/dist` |  |  | The built console the server serves. |
| `CONSOLE_TRUST_PROXY` | server |  | 1 to 5, or the proxies' addresses or ranges |  | Which proxy to believe about a client's address. Unset, none; never "any". |
| `CABINET_CLI_SESSION_FILE` | cli | `~/.cabinet-cli/session` |  |  | Where the command line keeps the session it signed in with. |

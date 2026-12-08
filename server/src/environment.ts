// Every environment variable the server and its command line read, with its default and the values it takes. config.ts takes the
// whole-number limits from here, docs/reference/server-configuration.md is written from this table, and a test fails when the code
// reads a variable that is not in it.

export interface Variable {
  name: string;
  /** Who reads it: the server, the command line, or the server's own worker processes (set by the primary, never by hand). */
  readBy: "server" | "cli" | "server and cli" | "internal";
  /** The value used when it is unset; undefined when it must be set or when unset means "off". */
  default?: string;
  /** Whole numbers only: the smallest and largest value accepted. Anything outside stops the server at start. */
  min?: number;
  max?: number;
  /** The values it takes, when they are not a whole-number range. */
  values?: string;
  /** Required: the process stops at start without it. */
  required?: boolean;
  /** Holds a secret: it lives in the environment or a secret store, never in a file in the repository. */
  secret?: boolean;
  /** Refused when NODE_ENV is production. */
  testsOnly?: boolean;
  what: string;
}

export const ENVIRONMENT: readonly Variable[] = [
  { name: "DATABASE_URL", readBy: "server and cli", required: true, secret: true, values: "sqlserver:// URL",
    what: "The application's login to SQL Server. The error at start never repeats it." },
  { name: "DATABASE_OWNER_URL", readBy: "cli", secret: true, values: "sqlserver:// URL",
    what: "The schema owner's login, used only by `migrate`." },
  { name: "SERVER_ROLES", readBy: "server", default: "agent,console,jobs", values: "a comma-separated list of agent, console and jobs",
    what: "What this process runs. A deployment can run the parts apart from the same build." },
  { name: "NODE_ENV", readBy: "server and cli", values: "production, or anything else",
    what: "production refuses the test-only variables, the development issuing key and unsigned agent packages." },
  { name: "AGENT_API_HOST", readBy: "server", default: "0.0.0.0", what: "The address the agent API listens on." },
  { name: "AGENT_API_PORT", readBy: "server", default: "8443", min: 1, max: 65535, what: "The agent API's port." },
  { name: "AGENT_API_HOSTNAMES", readBy: "server", default: "localhost", values: "a comma-separated list of names and addresses",
    what: "The names and addresses an agent may dial. The development certificate covers exactly these." },
  { name: "AGENT_API_HTTP2", readBy: "server", default: "true", values: "false turns it off",
    what: "Whether HTTP/2 is offered beside HTTP/1.1 on the agent port." },
  { name: "AGENT_API_WORKERS", readBy: "server", default: "1", min: 1, max: 16,
    what: "Processes serving the agent port. Use 2 or more on a 4-core server at 10,000 cabinets." },
  { name: "AGENT_LONG_POLL_SECONDS", readBy: "server", min: 1, max: 110,
    what: "How long a poll is held. Unset, it follows the platform's pacing setting (25 s by default)." },
  { name: "AGENT_NEW_CONNECTIONS_PER_SECOND", readBy: "server", default: "300", min: 1, max: 10_000,
    what: "New agent connections admitted per second, with a burst of three times this." },
  { name: "AGENT_REQUESTS_PER_SECOND", readBy: "server", default: "2000", min: 10, max: 100_000,
    what: "Agent requests admitted per second, with a burst of twice this." },
  { name: "AGENT_DOWNLOAD_SLOTS", readBy: "server", default: "16", min: 1, max: 1_000,
    what: "Package and agent release downloads one agent API process streams at once. Past it a cabinet is told when to come back." },
  { name: "AGENT_MAX_CONNECTIONS_PER_SOURCE", readBy: "server", default: "256", min: 1, max: 100_000,
    what: "Open connections from one IPv4 address or IPv6 /64. Raise it only where many cabinets share one address." },
  { name: "AGENT_DB_POOL_MAX", readBy: "server", default: "20", min: 4, max: 200, what: "Database connections for the agent API." },
  { name: "CONSOLE_DB_POOL_MAX", readBy: "server", default: "10", min: 4, max: 100, what: "Database connections for the console API." },
  { name: "JOBS_DB_POOL_MAX", readBy: "server", default: "4", min: 1, max: 50, what: "Database connections for the background jobs." },
  { name: "AGENT_TLS_CERT_FILE", readBy: "server", what: "The agent API's certificate. Unset, one is made from DEV_PKI_DIR's development authority, or the server stops." },
  { name: "AGENT_TLS_KEY_FILE", readBy: "server", what: "The key for AGENT_TLS_CERT_FILE." },
  { name: "DEV_PKI_DIR", readBy: "server and cli", what: "The development certificate authority: the issuing key and, without AGENT_TLS_CERT_FILE, the agent API's certificate." },
  { name: "AGENT_PUBLIC_HOST", readBy: "server", values: "a host name or IPv4 address",
    what: "The address the setup page tells cabinets to dial. Unset, the first of AGENT_API_HOSTNAMES." },
  { name: "AGENT_PUBLIC_PORT", readBy: "server", min: 1, max: 65535,
    what: "The port the setup page tells cabinets to dial. Unset, AGENT_API_PORT." },
  { name: "AGENT_DOWNLOAD_DIR", readBy: "server", what: "The folder holding the agent package the setup page offers." },
  { name: "AGENT_TICKET_SECRET", readBy: "internal", secret: true,
    what: "Set by the primary for its agent API workers, so a TLS session resumes in whichever worker a reconnect reaches." },
  { name: "PACKAGE_DIR", readBy: "server", default: "data/packages", what: "Where approved software-library packages are stored." },
  { name: "PACKAGE_MAX_MB", readBy: "server", default: "500", min: 1, max: 2048, what: "The largest package accepted, in MB." },
  { name: "RELEASE_DIR", readBy: "server", default: "data/releases", what: "The update store for signed agent releases." },
  { name: "PACKAGE_TRUST_DIR", readBy: "server and cli", testsOnly: true,
    what: "Another trusted-publisher list. Production uses contracts/trust, the list the agent compiles in." },
  { name: "UPGRADE_KEYS_DIR", readBy: "server and cli", testsOnly: true,
    what: "Other release keys. Production uses contracts/trust/upgrade, the keys the agent compiles in." },
  { name: "APPROVED_LIST_KEYS_DIR", readBy: "server", testsOnly: true,
    what: "Other approved-list keys. Production uses contracts/trust/approved-list." },
  { name: "MAINTENANCE_AT", readBy: "server", default: "02:30", values: "HH:MM, server local time",
    what: "When the nightly audit check and retention run." },
  { name: "CONSOLE_ORIGIN", readBy: "server", values: "the console's origin, as the browser sends it",
    what: "The console listener runs when this is set." },
  { name: "CONSOLE_HOST", readBy: "server", default: "127.0.0.1", what: "The address the console listens on." },
  { name: "CONSOLE_PORT", readBy: "server", default: "8080", min: 1, max: 65535, what: "The console's port." },
  { name: "CONSOLE_SECRET_KEY", readBy: "server and cli", secret: true,
    what: "Encrypts authenticator secrets. Required when the console runs, and by the command line's code checks." },
  { name: "CONSOLE_STATIC_DIR", readBy: "server", default: "console/dist", what: "The built console the server serves." },
  { name: "CONSOLE_TRUST_PROXY", readBy: "server", values: "1 to 5, or the proxies' addresses or ranges",
    what: "Which proxy to believe about a client's address. Unset, none; never \"any\"." },
  { name: "CABINET_CLI_SESSION_FILE", readBy: "cli", default: "~/.cabinet-cli/session",
    what: "Where the command line keeps the session it signed in with." },
];

export function variable(name: string): Variable {
  const v = ENVIRONMENT.find(e => e.name === name);
  if (!v) throw new Error(`${name} is not in the environment table (server/src/environment.ts).`);
  return v;
}

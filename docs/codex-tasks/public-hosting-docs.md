# Task: make the documentation match a public, no-Tailscale deployment

Revision 1. Scope: documentation, code comments and the repository's own consistency. No runtime behaviour change.

## Why this exists

The platform already runs without Tailscale: the generic `deploy/compose.yaml` publishes Caddy on 80 and 443 with a
public certificate (`CONSOLE_TLS=acme`) and the agent API on 8443 with Node terminating mutual TLS, so a cabinet on any
customer network can enrol with nothing but its own internet connection. Everything Tailscale-specific lives in
`deploy/examples/tailnet/`. The operator has been running the tailnet example, and the documentation does not make the
plain path obvious or complete, so the answer to "how do I run this on the open internet" is scattered across
`deploy/README.md`, `deploy/examples/tailnet/README.md`, `docs/spec/09-open-decisions.md` and the root README.

## Verified facts to build on (measured on the deployment host, not read from the source)

- The stock compose file publishes `0.0.0.0:80` and `0.0.0.0:443` for Caddy and `0.0.0.0:8443` for the agent API.
- The server's own certificate carries the public address among its names; `AGENT_PUBLIC_HOST` is the public IP today
  and `GET https://<public-ip>:8443/health` answers **200** from hosts outside any private network.
- `CONSOLE_TLS` takes `acme` (public domain, needs 80 and 443 reachable) or `internal` (an IP only, untrusted
  certificate). `CONSOLE_ALLOW_FROM` defaults to everyone and is the only thing that keeps the console off the open
  internet.
- The host running the deployment has no host firewall (`ufw` inactive) and its provider blocks every port except 22
  and 8443, which is why 80 and 443 must be opened by the operator at the provider, not with a local command.

## The job

1. **A public deployment guide.** Add `docs/deploy/public-internet.md`, linked from the root README and from
   `deploy/README.md`. It must be a copy-paste path from an empty host to a console on a real domain plus a cabinet
   enrolling from a network that knows nothing about a tailnet: the `.env` values (`CONSOLE_SITE`, `CONSOLE_TLS=acme`,
   `CONSOLE_ORIGIN`, `AGENT_PUBLIC_HOST`, `AGENT_PUBLIC_PORT`, `CONSOLE_ALLOW_FROM`), the DNS record, the ports that
   must be open at the provider and why (80 for the certificate challenge and the redirect, 443 for the console, 8443
   for cabinets), `docker compose up -d --build`, the first admin, an enrollment token, the agent install from a machine
   with no private network, and the commands that prove each step. Every environment variable and route it names must
   exist in the tree - read `deploy/compose.yaml`, `deploy/Caddyfile`, `server/src/config.ts` and the installer before
   writing a line of it.
2. **Say plainly what the tailnet example is for.** `deploy/README.md` and `deploy/examples/tailnet/README.md` must
   state, in one line each, that the tailnet path is an optional example for keeping the console off the public internet
   and that it is not required by the product.
3. **A doc-versus-code audit.** Walk every document under `docs/` and `deploy/` (and the root `README.md`) and check
   each command, flag, environment variable, route and default it names against the source. Fix the documents, not the
   code - unless the mismatch is a code comment that has drifted, which you may correct. List every mismatch you found
   and what you changed in the report, with `path:line`.
4. **The local-run path, proven against the source.** The root README's `Run it locally` section and
   `server/README.md`'s `Run it locally` section must name only commands that exist: check every `npm run` script
   against `package.json`, every CLI subcommand against the admin CLI's own command table, and every file path against
   the tree. Fix drift.
5. **Delete what is stale, do not archive it.** Superseded instructions ("until PR #403 lands", a pin that no longer
   exists, a second copy of the same run steps) go, with the surviving single copy made correct.

## Rules this task must not break

- Documentation, comments and links only. Do not change behaviour, routes, schemas, migrations, ports or defaults.
- No secret, token, password, host credential or private address goes into any document. Placeholders in angle brackets
  are correct where a value is the operator's own.
- One copy of each instruction. If the same steps exist twice, the survivor is the one the README links to.
- Follow the existing document style: sentence-case headings, plain English, no marketing, no bullet lists of features.
- Write no log, report or scratch file inside the repository. Your final message is the report.

## Acceptance

Run these and paste the exact output in your report.

```sh
# every npm script named anywhere in the docs exists
grep -rhoE 'npm run [a-z-]+' README.md server/README.md docs deploy --include='*.md' | sort -u | sed 's/npm run //' | while read s; do node -e "const p=require('./server/package.json');const c=require('./console/package.json');process.exit((p.scripts[s]||c.scripts[s])?0:1)" || echo "MISSING SCRIPT: $s"; done

# every file path the public guide names exists
grep -oE '(deploy|server|agent|console|docs)/[A-Za-z0-9._/-]+' docs/deploy/public-internet.md | sort -u | while read f; do [ -e "$f" ] || echo "MISSING PATH: $f"; done

# nothing outside the example claims the product needs a tailnet
grep -rn -iE 'tailscale|tailnet|ts\.net' --include='*.md' . | grep -v 'deploy/examples/tailnet' | grep -v 'docs/deploy/public-internet.md'
```

The last two commands are meant to print nothing but the tailnet mentions that legitimately explain the example.

## Report

Finish with: what you added and where, every mismatch you fixed with `path:line` and the wrong text, anything you could
not confirm, and the acceptance output above.

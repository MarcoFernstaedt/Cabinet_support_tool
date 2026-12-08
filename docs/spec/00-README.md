# Cabinet Diagnostics Platform: Build Specs

These files are the build specification for the cabinet diagnostics platform. They are written to be coded from directly, by you or by a coding agent.

## Order to go through them

Read them in number order. Files 01 and 02 give the shape and the security rules everything else follows; 03 through 07 are the
component specs, and 14, 15 and 16 cover areas specified later. 09 lists the questions still open, 10 the ones already answered, and
11 is the summary for your head of development.

The specs describe what the platform does. What is left to build is in
[../platform/plan-to-completion.md](../platform/plan-to-completion.md), and why each thing is as it is, decision by decision, is in
the [decision log](../platform/decision-log.md).

## Files

- [01-architecture.md](01-architecture.md): the components, request flow, cabinet roles, scope, the repository layout, and the
  designs code cites for its reasons (the 32-bit build, the diagnostic engine, network targets, the USB watch, the server side of a
  control request)
- [02-security-model.md](02-security-model.md): the threat model and every security control, in one place, including the
  confirmation levels
- [03-protocol.md](03-protocol.md): the contract between agent and server: message formats, polling, replay protection
- [04-agent-spec.md](04-agent-spec.md): the Windows service on each cabinet: its operations, monitors and enforcement
- [05-server-spec.md](05-server-spec.md): the Node server: agent API, console API, enrollment, alerts, the firewall policy,
  watched services, time, crashes, fleet operations, the troubleshooting workflow, audit log and the platform database
- [06-console-spec.md](06-console-spec.md): the React web console: navigation, views, alerts, admin screens, visual design
- [07-upgrade-channel.md](07-upgrade-channel.md): signed remote agent upgrades and staged rollout
- [09-open-decisions.md](09-open-decisions.md): questions still open, each with a recommended default
- [10-decided-questions.md](10-decided-questions.md): questions the owner has answered, as they were written
- [11-security-review-brief.md](11-security-review-brief.md): what the platform can and cannot do to a cabinet, worst cases,
  remaining risks and rollout gates, written for approval
- [14-emergency-access.md](14-emergency-access.md): the local console on the cabinet for when it cannot reach the platform (not
  built)
- [15-baselines-and-config.md](15-baselines-and-config.md): configuration baselines and snapshots, and how a cabinet's settings are
  compared against them
- [16-network-troubleshooting.md](16-network-troubleshooting.md): finding a network problem on one cabinet, several, or a whole
  site, and fixing it

## Stack

- Agent: C# on .NET 10 (moved from .NET 8 in October 2026, before .NET 8 support ended), running as a Windows service on Windows 10 and 11
- Server: Node.js 22 LTS with TypeScript and the Fastify framework
- Console: React with TypeScript, built with Vite, served as static files
- Contracts: JSON Schema files shared by all three, the single source of truth for every operation
- Platform database: Microsoft SQL Server 2022, holding the support team accounts, fleet records, alerts and activity logs. Not the cabinet application's database, which the platform never touches.

## Why Node instead of ASP.NET Core

Both are secure when used with discipline, so neither wins on security alone. ASP.NET Core's real advantages are mature built-in authentication and client-certificate handling, and sharing C# types with the agent. Node's real advantages are your existing fluency and one language across server and console. Security comes more from how well you know the framework than from the framework, so Node is the better pick here, with three conditions:

- Every route validates its input against a schema before any handler code runs. Fastify does this natively.
- Dependencies stay minimal, pinned by lockfile, and checked with npm audit on every build.
- The operation contracts live in shared JSON Schema files, so the agent and server cannot silently drift apart.

## Why plain React instead of Next.js

No genuine benefit here, and a real cost. Next.js earns its keep with search engine visibility and server rendering, and this is an internal console behind a login, so neither matters. Next.js also adds a second server-side runtime with its own attack surface; in 2025 its middleware had an authentication bypass flaw (CVE-2025-29927). A static React app talking to one API keeps the attack surface to a single server you control.

## Ground rules for whoever writes the code

- The agent executes only its operation catalog. Released platform file delivery uses signed packages from the approved library.
- The [dev-only SSH transport](02-security-model.md#development-ssh-transport) relays the Windows OpenSSH session governed by the cabinet’s SSH policy.
- External programs the agent calls are launched with argument arrays, never a composed command string.
- Every security decision is enforced on the server or the agent, never only in the console.
- Anything not specified here is a question, not a guess. Add it to 09-open-decisions.md.

## Requirements the owner added (27 October 2026)

These hold for all work and are checked in each pull request.

- **Troubleshoot without remoting in.** The support team must be able to diagnose a wide range of Windows problems from the console
  alone, including ones nobody has written a rule for yet. Remote screen control stays out of scope.
- **Drivers belong to their hardware.** Every driver the platform shows is shown on the device it drives (scanner, network adapter,
  storage controller, USB hub and so on), with its version, date, signer and provider, not only in a separate driver list.
- **Professional copy.** The console reads as a technical tool for a support team: short, precise and neutral, and not
  over-explained. This applies to every page, demo mode, the first-sign-in tour and the setup wizard.
- **The fingerprint scanner is a per-client choice at enrollment** ([05-server-spec.md](05-server-spec.md#fingerprint-scanner-per-client)).
- **Engineering standards.** Secure first, scalable, modular and reusable, and clean code that follows best practice. A change that
  does not meet these is not finished.

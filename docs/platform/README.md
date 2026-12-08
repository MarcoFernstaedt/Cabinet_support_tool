# Platform documents

The build specification is in [`../spec/`](../spec/00-README.md). These files are about the platform as it actually is:
how it is run, what was decided, and what is left.

## Read these first

- [plan-to-completion.md](plan-to-completion.md): **what is left**, item by item, with what proves each and its size. The one
  place the remaining work is counted.
- [architecture.md](architecture.md): the containers, components, deployment and trust boundaries, and sequence diagrams of the
  main flows.
- [docs/reference](../reference/operations.md): the agent's operations, the contracts, the server's environment variables and the
  console API's routes with the role each needs. Written from the code by `server/src/reference.ts`; CI fails when they differ.
- [testing.md](testing.md): each test suite, what it proves and how to run it, what CI runs, and the check that every console page has a
  browser test.
- [decision-log.md](decision-log.md): every choice made while building, with why, the alternatives and the cost. Newest first,
  with an index at the top.
- [fleet-install.md](fleet-install.md): installing the agent on a site's cabinets from a remote management tool.
- [operations.md](operations.md): how to run, deploy and support the live platform.
- [first-sign-in.md](first-sign-in.md): what a new account sees on the way in.
- [demo.md](demo.md): the demo fleet and how to drive it.

## Security

- [threat-model.md](threat-model.md): what the platform can and cannot do to a cabinet, and the worst cases.
- [security-review.md](security-review.md): the red-team review and the state of every finding.
- [encryption.md](encryption.md), [supply-chain.md](supply-chain.md), [data-classification.md](data-classification.md).
- [agent-release-signing.md](agent-release-signing.md): cutting a signed agent release with our own publisher root and the offline release key (D143).

## How it is built and run

- [sqlserver-port.md](sqlserver-port.md): the platform database on SQL Server 2022.
- [performance.md](performance.md): sizing and the load test.
- [windows-coverage-review.md](windows-coverage-review.md): what the platform reads on Windows, and what is missing.
- [cost.md](cost.md): what running this costs.
- [windows-acceptance-harness.md](windows-acceptance-harness.md): Windows shell acceptance constraints and reviewer commands.
- [live-test.md](live-test.md): the test to run on a real cabinet, and what the real-machine runs found: read-only on 2026-10-25,
  the write sweep and the 32-bit package on a 64-bit machine on 2026-11-13.

## Removed

Finished plans, reports and research were removed on 2026-11-25 (decision-log D150); git history keeps them. Their designs
that code still cites are in [architecture](../spec/01-architecture.md), from "The second Windows architecture (32-bit)" on.
Three applied migrations (`0007_architecture.sql`, `0008_release_architecture.sql`, `0017_incidents.sql`) still name them in a
comment, and some name `18-built-designs.md` §1 or §2 in `docs/spec`, a file retired since (D198). A migration's text is checksummed when it is applied, so it is
never edited: read those as the architecture sections "The second Windows architecture (32-bit)" and "The diagnostic engine
foundation".

The milestone and roadmap specs (08, 12, 13 and 17) and the built-designs spec (18) were retired on 2026-12-07 (decision-log D198):
what they described as built is in the component specs, what is still to do is in the
[plan to completion](plan-to-completion.md), and git history keeps their text. Answered questions moved from
[09-open-decisions.md](../spec/09-open-decisions.md) to [10-decided-questions.md](../spec/10-decided-questions.md).

Retired earlier: `hardening-and-roadmap.md` (now [security-review.md](security-review.md) and the plan), `remaining-phases.md`
(folded into the plan, D150) and `14-network-troubleshooting.md` (now
[`../spec/16-network-troubleshooting.md`](../spec/16-network-troubleshooting.md)).

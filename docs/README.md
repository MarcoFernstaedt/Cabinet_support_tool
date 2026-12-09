# Documentation index

Each entry says what the document covers and who should read it. The decision log and plan to completion are kept in the project vault.

## Platform

| Document | What it is and who it is for |
| --- | --- |
| [Platform documents](platform/README.md) | Index to operating and engineering guidance for maintainers. |
| [Architecture and flows](platform/architecture.md) | Deployment, trust boundaries and sequence diagrams for engineers and reviewers. |
| [Agent release signing](platform/agent-release-signing.md) | Signed-release procedure for release operators. |
| [Cost](platform/cost.md) | Hosting and operating cost model for owners and operators. |
| [Data classification](platform/data-classification.md) | Data classes, retention and handling rules for operators and security reviewers. |
| [Demo guide](platform/demo.md) | Demo fleet and walkthrough for presenters. |
| [Encryption](platform/encryption.md) | Protection in transit, at rest and in exports for engineers and reviewers. |
| [First sign-in](platform/first-sign-in.md) | New-account welcome flow for support leads and testers. |
| [Fleet install](platform/fleet-install.md) | Remote agent rollout procedure for fleet operators. |
| [Live test](platform/live-test.md) | Real-cabinet test procedure and results for agent engineers. |
| [Notifications](platform/notifications.md) | Alert delivery behavior for operators and console engineers. |
| [Operations](platform/operations.md) | Runtime records and support procedures for platform operators. |
| [Performance](platform/performance.md) | Capacity assumptions and load testing for operators and engineers. |
| [Security review](platform/security-review.md) | Review findings and dispositions for security reviewers. |
| [SQL Server port](platform/sqlserver-port.md) | Database integration choices for server and database engineers. |
| [Supply chain](platform/supply-chain.md) | Dependency, package and release controls for security and release engineers. |
| [Testing](platform/testing.md) | Test suites, CI and evidence expectations for contributors. |
| [Threat model](platform/threat-model.md) | Assets, boundaries and worst cases for engineers and reviewers. |
| [Windows coverage review](platform/windows-coverage-review.md) | Windows diagnostics coverage and gaps for agent engineers and product owners. |

## Specification

| Document | What it is and who it is for |
| --- | --- |
| [Build specs](spec/00-README.md) | Specification map and authority rules for all contributors. |
| [Architecture](spec/01-architecture.md) | System structure and boundaries for implementers. |
| [Security model](spec/02-security-model.md) | Required controls and invariants for implementers and reviewers. |
| [Protocol](spec/03-protocol.md) | Agent/server message protocol for agent, contract and server engineers. |
| [Agent specification](spec/04-agent-spec.md) | Windows agent behavior for agent engineers. |
| [Server specification](spec/05-server-spec.md) | APIs, database and services for server engineers. |
| [Console specification](spec/06-console-spec.md) | Support-console behavior and design for console engineers. |
| [Upgrade channel](spec/07-upgrade-channel.md) | Signed remote-upgrade rules for agent and release engineers. |
| [Open decisions](spec/09-open-decisions.md) | Unresolved product questions for the owner and implementers. |
| [Decided questions](spec/10-decided-questions.md) | Retained rationale cited by code and migrations for maintainers. |
| [Security review brief](spec/11-security-review-brief.md) | Review scope and checks for security reviewers. |
| [Emergency access](spec/14-emergency-access.md) | Offline break-glass behavior for security and operations teams. |
| [Baselines and configuration](spec/15-baselines-and-config.md) | Expected-state and snapshot behavior for server and console engineers. |
| [Network troubleshooting](spec/16-network-troubleshooting.md) | Diagnostic workflow for agent, server and console engineers. |

## Reference

| Document | What it is and who it is for |
| --- | --- |
| [Agent operations](reference/operations.md) | Generated operation catalog for integrators and engineers. |
| [Contracts](reference/contracts.md) | Generated schema reference for agent, server and console engineers. |
| [Server configuration](reference/server-configuration.md) | Generated environment-setting reference for operators. |
| [Console permissions](reference/console-permissions.md) | Generated route and role matrix for operators and reviewers. |

## Deployment

| Document | What it is and who it is for |
| --- | --- |
| [Public internet deployment](deploy/public-internet.md) | Production-facing network setup for deployment operators. |
| [Demo deployment](../deploy/README.md) | Single-VPS demo stack for operators and evaluators. |
| [Portability](../deploy/PORTABILITY.md) | Host migration and portability guidance for operators. |
| [Environment files](../deploy/env/README.md) | Safe environment configuration for deployment operators. |
| [Tailnet example](../deploy/examples/tailnet/README.md) | Optional Tailscale console front for network operators. |

## Repository and components

| Document | What it is and who it is for |
| --- | --- |
| [Repository README](../README.md) | Platform overview, local run and document map for new contributors. |
| [Working rules](../CLAUDE.md) | Repository-wide engineering rules for contributors and coding agents. |
| [Security policy](../SECURITY.md) | Vulnerability reporting and security expectations for users and researchers. |
| [Agent README](../agent/README.md) | Windows agent structure, build and test guidance for agent engineers. |
| [Console README](../console/README.md) | React console structure, build and test guidance for console engineers. |
| [Contracts README](../contracts/README.md) | Schema layout, generation and tests for contract maintainers. |
| [Server README](../server/README.md) | Server structure, setup and tests for server engineers. |

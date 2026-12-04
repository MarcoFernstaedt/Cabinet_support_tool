# Fleet management, 10x: desired state that holds

This is the plan to turn the platform from "diagnose and fix by hand" into a **desired-state fleet manager**: you declare
how a cabinet (or a role, site or client) is meant to be, and the fleet converges on it and **holds it**, even offline, until
you change the declaration. Troubleshooting stays — but only for the things desired state cannot prevent.

It takes the existing plan (`plan-to-completion.md`, §4–§12) and raises it against the best fleet tools in the field. It does
not throw anything away: most of the machinery already exists (layered baselines, the broker, the safety net, capability
reporting, signed packages, the alert engine). The 10x is in **making the declaration continuous and self-healing**, and in
**closing the loop on devices and drivers**.

The owner's direction that set this off (2026-12-04):

> "If firewall is set to disabled in the console, agents hold [it] unless the console gets different input — that goes for
> everything that it's reasonable for. Keep firewalls off, networks configured, drivers installed, detect devices in Device
> Manager and alert when not detected, install new drivers if possible, set satellite and sync cabinets to specific
> service configurations. Aid troubleshooting only for things we can't prevent."

This **supersedes** the earlier decision that "the platform never applies the firewall policy on its own" (plan §12,
`09-open-decisions.md`). The owner now wants continuous enforcement. The rest of this document is how to do that safely and
make it better than anything else on the market.

---

## 1. The one idea

**One declaration, three jobs, one loop.**

- **Declare** (console): the desired state of a thing — a firewall profile, a DNS server, a service's start type, an expected
  device and its driver — set at the level that makes sense (fleet, role, client, site or cabinet). Already how baselines,
  firewall policy, watched/disabled services, scanner IDs and sync settings work; we unify them under one "Standards" model.
- **Converge** (agent): the broker reads the resolved desired state and makes the cabinet match it — using only the fixed
  operation catalog, with the safety net underneath.
- **Hold** (agent): the broker keeps it matching. Drift is corrected within seconds, offline included, because the agent
  holds the last signed desired state on disk. The watcher already does this for *kept-running* services; we generalize it.
- **The loop** never stops: declare → converge → hold → (drift) → converge again. The console shows, per thing, **expected
  vs current vs holding**, and who last changed the declaration.

Everything below is an application of this one idea, plus the reactive layer for what it cannot prevent.

---

## 2. Why this beats the rest

The market splits into **RMM** (NinjaOne, Datto/Kaseya, ConnectWise, Atera), **MDM/config** (Microsoft Intune + PowerShell
DSC / Azure Automanage), **endpoint ops at scale** (Tanium, Automox), and **declarative config engines** (Ansible, Puppet,
Chef, SaltStack) with **osquery + Fleet** for read-only state. Each is strong at something and weak where a clinical cabinet
fleet needs strength:

| Capability | Best-in-class does | Where they fall short for cabinets | What we do better |
|---|---|---|---|
| Arbitrary remediation | RMMs run scripts/PowerShell as SYSTEM; DSC/Ansible run modules | A script is unbounded: the agent can do *anything*, so a stolen console or a bad script is catastrophic | **No scripts, ever.** A fixed, audited catalog of typed operations. The worst a compromised console can ask for is bounded and reversible. This is the core safety win and no RMM can match it. |
| Desired state + drift | DSC, Ansible, Puppet, Automox worklets reconcile to a target | Cloud-dependent, heavyweight agents; reconcile on a schedule (minutes–hours); weak offline; no clinical-safety notion | **Seconds-level hold, offline, by the broker**, on a tiny agent. A stopped clinical service is treated as an emergency, not a config item. |
| Privilege | Agents run as one SYSTEM process | One process with full rights on the network is the whole attack surface | **Split**: the network-facing process has no admin rights; privileged work goes through the broker, which opens no network. |
| Safety on risky change | Some do staged rollouts; few auto-revert a bad network change | A wrong DNS/IP change strands the endpoint; recovery needs a truck roll | **2-minute safety net** on every network/firewall write: the broker reverts if the server does not confirm, surviving reboot. |
| Driver/device management | Intune driver rings; RMMs push driver packages | Driver install is often "push a script"; device *absence* is rarely a first-class alert | **Expected-device model**: declare the devices a cabinet should have; alert the moment one is missing or errored; auto-install the matching **signed** driver package from the library. |
| Trust of change | Code signing optional; publishers broad | Supply-chain risk | **Signed-only**: every file reaches a cabinet as a hash-verified, signed package from a pinned trusted publisher, checked on the cabinet. |
| Inheritance | Intune/Ansible have groups/group_vars | Flat or clumsy precedence | **fleet → role → model → client → site → cabinet**, most-specific-wins, already built and tested, shown per setting with "where it came from" and Revert-the-right-level. |
| Blast radius | Rings, maintenance windows | Easy to fat-finger a fleet-wide change | Write pauses, hourly limits, two-person approval for risky, bulk caps, **sync-first ordering**, and clinical-aware windows. |

**Our unfair advantages, stated plainly:** (1) a fixed safe catalog instead of remote code; (2) privilege separation on the
endpoint; (3) a self-healing hold that works offline in seconds; (4) a reversible safety net for stranding changes; (5)
signed-only change; (6) clinical-safety as a first-class rule. A general RMM cannot adopt (1)–(2) without becoming us. That is
the moat.

---

## 3. The enforcement engine

### 3.1 Desired state is the layered baseline, extended

The configuration baseline already is a declarative, layered desired state: items with a `category`, `key`, `mode`
(`present` / `match` / `absent`) and an `expect`, resolved fleet→role→model→client→site→cabinet, most-specific item winning
(`baselines.ts`, `setting-origins.ts`). We make it the **single spine**:

- Firewall profile state, network baseline, service start types, power settings (USB suspend), time zone, **expected
  devices and their drivers**, and approved programs all express as baseline items (or feed the resolver the same way the
  watched/disabled service lists and the USB power policy already do).
- Each item carries an **enforcement tier** (§3.3) and whether it needs a restart or a window.
- The console's **Standards tab** (already lists firewall policy, watched services, baselines, scanner IDs, …) becomes the
  one place every desired value is seen with its source, its current reading, and its holding state.

### 3.2 The reconciler (agent, in the broker)

A single **reconcile loop** in the broker, built from today's watcher:

1. Read the resolved, **server-signed** desired state (delivered with the heartbeat answer; held on disk so it survives the
   server being unreachable, exactly like the monitor settings already are).
2. For each item: read current (existing read operations), compare, and if it differs and the item's tier allows, **converge**
   using the existing write operations (`firewall.setProfile`, `network.setDns`, `service.setStartType` + `service.control`,
   `power.set`, `package.install`, …) under the safety net.
3. Record the correction; repeated corrections on the same item raise an alert naming the item, the cabinet and what keeps
   changing it (the watcher already does this for services — generalized).
4. Honor holds: never act during a sync handover; never on a paused or read-only cabinet; respect restart windows.

This is not new risk surface: the reconciler can only call operations already in the catalog, already role- and
schema-checked, already behind the broker and the safety net. It is the *same* writes a human would click — issued by the
agent to hold the line.

### 3.3 Enforcement tiers — what holds automatically, what asks a human

Not everything is safe to auto-apply. The owner's "everything it's reasonable for" is encoded as a tier per item. **Recommended
default tiering (owner to confirm, §8):**

| Tier | Behavior | Settings |
|---|---|---|
| **Hold** (auto-converge, auto-correct, offline) | Agent makes and keeps it true, no human in the loop. Safe/reversible or clinical-critical. | Firewall profiles **off** (the owner's example); kept-running services; kept-disabled services; USB selective suspend off; time zone. |
| **Hold with safety net** | Auto-converge, but the 2-minute net reverts a change that cuts the cabinet off; a failed converge alerts and does not retry blindly. | Firewall rules; DNS server; gateway on a fixed-address site. |
| **Converge once, then alert on drift** | Applied when declared or on approval; later drift raises an alert and a one-click re-apply rather than silent re-push. | Static IP / address changes that could strand a cabinet; driver *replacement* on a working device. |
| **Propose only** | Never auto-applied; drift raises an alert with a proposed fix the human confirms (with a code where the ladder requires). | Anything that can strand or alter a cabinet and is not reversible by the net: whole-Windows changes, destructive driver removal. |

A clinical-safety override sits above all tiers: **a stopped service that must run is always put back**, because a dead
service is a clinical problem, not a config drift to debate. (Already the watcher's behavior.)

### 3.4 What this reuses vs. builds

- **Reuses:** baselines + resolver, the broker + safety net, capability reporting + preflight, signed heartbeat settings held
  on disk, the alert engine, the write pause/limits, the operation catalog, signed packages.
- **Builds:** the generalized reconcile loop (one engine, today many); the enforcement-tier field on baseline items; the
  server-signed desired-state record with a revision the agent acknowledges; the expected-device model and driver auto-install
  (§5); the Standards tab as the single desired-state surface; §5.4's handover hold (already specced, not built).

---

## 4. Firewall, network, services, drawer — held, not just shown

- **Firewall (the owner's example):** profiles off is a **Hold** item. The agent keeps all three profiles off (or whatever the
  policy says per role) and corrects drift within the reconcile interval. A rule set is **Hold with safety net**. This is the
  concrete reversal of "never apply on its own": now it applies and holds, with the net under risky rule changes.
- **Network — the client's, not ours; observe and alert, never enforce (owner, 2026-12-04):** our cabinets are **added into
  each client's existing network, run by the client's own IT team**. Clients use their own DNS, gateways and addressing, which
  differ client to client and site to site. So the platform does **not** impose a fleet-wide (or any) network standard and does
  **not** auto-change DNS, gateway or address. Network is **observe + alert + assist**: show each cabinet's real network, and
  **alert when a cabinet is not being assigned an IP** — a DHCP failure, an APIPA `169.254.x` self-address, or no address on an
  adapter that should have one. Cabinets have static addresses on some sites and DHCP on others; either way the platform reports
  and alerts, and the existing diagnosis proposes a human-confirmed fix when something is actually wrong. This is the one area
  the enforcement engine deliberately stays out of.
- **Drawer IP — a console-set list, green when matched (owner, 2026-12-04):** the cash drawer reaches the cabinet over a
  spoofed Ethernet link that Windows lists as an unidentified network with a fixed address. Today that address is a **constant**
  (`DRAWER_NETWORK = 172.20.1.0/24` in `console/src/lib/drawer.ts` and mirrored in `server/src/diagnose/network-findings.ts`).
  The owner's real values differ and there is more than one. This becomes a **console setting: a list of valid drawer addresses**,
  seeded with `172.23.0.1 / 255.255.255.0`, with a second added now and room for a third, fourth or more. A cabinet whose
  Ethernet adapter holds **any one of the listed drawer addresses is green**; the drawer check and its findings read the list
  instead of a constant. Fleet-wide, since a drawer address is the same kind of thing on every cabinet.
- **Services per role (satellite vs sync):** the kept-running and kept-disabled lists already express "on" and "off" per
  fleet/client/site/cabinet; the 10x adds **role level** (satellite vs sync profiles) and **the hold** — the reconciler keeps a
  kept-running service running and keeps a kept-disabled one stopped-and-disabled, with the **sync-cabinet safeguard** (never
  auto-disabled) and the **clinical override** (a must-run service is always put back). Example, declared once: *satellites keep
  SQL Server disabled; sync cabinets keep it running*. The elaborate signed-handover choreography of plan §5.4 is **not** built
  (the owner did not want that complexity, 2026-12-04); enforcement simply does not act on a cabinet whose role is mid-change.

---

## 5. Devices and drivers — close the loop

This is the biggest genuinely new area and where most tools are weakest.

### 5.1 Expected devices

Declare, per role / model / client / site / cabinet, the **devices a cabinet should have present and healthy** — by device
class and hardware-ID prefix (the scanner model already works this way). A satellite profile might require: a fingerprint
scanner (DigitalPersona VID), a cash drawer, a receipt printer, the NICs.

### 5.2 Detect and alert

The agent enumerates Device Manager (reads already exist for the scanner and USB) on the monitor cadence and reports each
expected device as **present-and-healthy / present-with-error (Code 10/28/43…) / missing**. A missing or errored expected
device raises an alert that names the device and the cabinet — the "alert when not detected" the owner asked for — with the
runbook step. Unexpected new devices are inventoried, not alarmed.

### 5.3 Install the driver — the "better way"

The owner's "install new drivers if possible, example input in software library or a better way": the better way is a
**device→driver map**. A library driver package declares the hardware IDs it serves. When an expected device is present but
has no working driver (or is missing its driver), the platform can **offer, or auto-install (by tier), the matching signed
driver package** — `package.install` already verifies hash + signature + trusted publisher on the cabinet, and `pnputil`
is already a broker-launched program with a class allow-list. So driver install is *not* a script; it is "find the signed
package whose declared IDs match this device, and install it the approved way." Tiering: a **missing** driver on a required
device → install (Hold-with-safety-net style, no silent replace of a working one); a driver **replacement** on a working
device → propose/approve. This gives Intune-style driver management without Intune's "push a script" risk.

**The cabinet Drivers tab (owner, 2026-12-04).** Beyond auto-install, the cabinet view gets a **Drivers tab**: it lists the
cabinet's devices with their driver status, flags any with a problem (missing, errored, unsigned), and offers **one-click
install** of the matching signed library package. So when the platform can detect the issue it fixes it; when it cannot, a
technician opens the tab and installs with one click — no typing, no script, no file transfer, just the approved `package.install`.

### 5.4 Why better than the field

Intune and RMMs push drivers but treat device *absence* as, at best, a report you go look for. We make "this cabinet is
missing a scanner" a **first-class, same-minute alert tied to the declared expectation**, and the fix a **signed** package
chosen by hardware-ID match — detection, alerting and remediation in one declared loop, on a fleet of 8,000, offline-resilient.

---

## 6. Role profiles: satellite and sync as named bundles

A **role profile** is a named baseline bundle: services on/off, firewall policy, network baseline, expected devices, power,
time. A cabinet gets its profile from its role, chosen at approval (already: role is set when a request is approved, with
what that role needs). Changing a cabinet's role swaps the bundle; the reconciler converges it. This is the satellite-vs-sync
configuration the owner wants, declared once per role, inherited by every cabinet, overridable per client/site/cabinet — with
the sync cabinet's special protections (never auto-disable, handover hold) built in.

---

## 7. Troubleshooting — only for the unpreventable

Desired state prevents the preventable. The reactive layer is for what it cannot:

- **Hardware faults:** failing drives (SMART early-warning, already built), WHEA/thermal, cable/switch-port physical-layer
  findings (built) — detect, alert, guide; a drive cannot be "declared healthy."
- **Transient/environmental:** network loss to the sync cabinet, DHCP exhaustion, a peripheral physically unplugged.
- **Human-in-the-loop fixes:** the live test, the diagnosis flows, known fixes (built) — kept, and now the *last* resort
  rather than the first, because the common misconfigurations are held, not re-diagnosed each shift.

The console makes the split visible: a cabinet's problems are either **drift the fleet is holding/healing** (transparent,
usually no human) or **a real-world fault that needs a person** (surfaced, with its runbook). That separation — "we prevented
this class; here's the residue that needs you" — is the experience no RMM delivers.

---

## 8. Decisions (owner, 2026-12-04) — settled

1. **Firewall auto-enforcement — YES.** Firewall profiles off is a **Hold** item: enforced and self-healed. The safety net
   stays under risky *rule* changes. Supersedes "never apply on its own."
2. **Enforce every setting to its optimal value — YES.** The default tier is **Hold**: the agent converges each setting to the
   declared/optimal value and keeps it there. The **only** exception is a change that could **irreversibly strand** a cabinet,
   which the safety net cannot undo — those stay **propose-only** (a human confirms), because auto-stranding helps no one.
   Concretely that short list is: a static-IP/address change (handled instead by the no-IP *alert*, decision 7), destructive
   driver removal, and whole-Windows changes. Everything else holds automatically.
3. **One central place, with levels — YES; network is excluded entirely.** Standards are set in one place: a **fleet default**,
   with **client, site and cabinet** overrides when needed, most-specific-wins (the existing resolver). **Network is not a
   managed standard at all** (owner, 2026-12-04): cabinets join each client's own network, run by the client's IT team, so DNS,
   gateway and addressing are the client's and vary by client/site. The platform observes network and alerts on a no-IP
   condition, but never standardizes or enforces it. (Drawer IP, decision 5, is separate — that is our hardware on a spoofed
   link, consistent fleet-wide.)
4. **Driver install — YES, two ways.** Auto-install the matching **signed** library package when a **missing/errored** driver on
   a device is detected; otherwise a technician installs with **one click** from the cabinet **Drivers tab**. A working device's
   driver is never silently replaced.
5. **Drawer IP — a console list, fleet-wide.** A list of valid drawer addresses (address + mask), seeded `172.23.0.1/255.255.255.0`
   plus a second, extensible to more. A cabinet whose Ethernet adapter holds any listed address is green.
6. **No-IP alert.** Cabinets have static and DHCP addresses; the platform does not change addresses. It **alerts** when a cabinet
   is not being assigned an IP (DHCP failure / APIPA / none).
7. **§5.4 handover complexity — dropped.** The owner did not want the signed role-policy / "stated age" / durable-handover
   choreography. Services enforce with the plain safeguards only: never auto-disable a sync cabinet, always put back a must-run
   (clinical) service, and do not act on a cabinet whose role is mid-change. The full choreography can be added later if wanted.

Still a small implementation choice, not needing the owner: the reconcile cadence (the existing 30–60s watcher tick) and the
drift-alert threshold (alert after repeated corrections, as the service watcher already does, so a flapping setting is one alert).

---

## 9. Build order — the PRs, in the order they'll be coded

All on `main`, each shippable on its own, behind the same gates every PR uses (contracts + server + Windows agent CI). The
open-PR budget is **5 at once**; these are worked in order, merging as CI passes, so only a few are ever open at a time.

**Wave 1 — the owner's concrete asks first (lowest risk → highest):**

- **PR 1 — Drawer IP standard.** Replace the hardcoded `172.20.1.0/24` constant with a **console-managed list** of drawer
  addresses (seed `172.23.0.1/255.255.255.0` + a second, extensible); the drawer check goes **green** when a cabinet adapter
  holds any listed address; `drawer.ts` and `network-findings.ts` read the list. *Contracts + server setting/route + console
  editor (Admin device defaults) + the drawer panel. Locally testable, no agent change.*
- **PR 2 — "Not getting an IP" alert.** A built-in issue type + detection: a cabinet with a DHCP failure, an APIPA `169.254`
  self-address, or no address on an adapter that should have one raises an alert; resolves when it gets a lease. *Server +
  alert engine, from the existing `network.config` reads. Mostly local; a small agent read only if one is missing.*
- **PR 3 — Drivers tab + install.** A **Drivers tab** on the cabinet view listing devices with driver status, flagging
  problems, and offering **one-click** signed install (`package.install`) of the matching library package by hardware-ID; plus
  detect-and-offer when a device has a driver error. *Server device→package match + console tab. Reuses package.install,
  pnputil, the trusted-publisher + class allow-list. Windows CI exercises the install path.*

**Wave 2 — the enforcement engine (the "hold"):**

- **PR 4 — Enforcement foundation (no agent behavior change).** Add the **enforcement-tier** field to baseline items (default
  **Hold**), the **server-signed desired-state record + revision** in the heartbeat answer, and the console showing each
  setting's **expected / current / holding / tier**. *Contracts + server + console, locally testable. The safe groundwork.*
- **PR 5 — Firewall + USB-power + services HOLD.** The broker **reconcile loop**: converge and hold firewall-profiles-off,
  USB-suspend-off, and kept-running/kept-disabled services — with the sync-cabinet safeguard, the clinical put-back, and the
  safety net under risky firewall-rule changes; drift correction + drift alert. *Agent (broker) + Windows CI; server/console
  show "holding".* **Delivers the firewall reversal end-to-end** and the satellite/sync service hold.

**Wave 3 — breadth (after Wave 1–2 merge):**

- **PR 6 — Expected devices.** Declare, per role/model, the devices a cabinet should have (hardware-ID prefixes, like the
  scanner); alert the moment a required device is missing or errored; this feeds PR 3's auto-install. (Network needs **no**
  enforcement PR — it is the client's, observed and alerted on by PR 2 only.)
- **PR 7 — Role profiles + the single Standards surface.** Satellite/sync bundles (services, firewall, power, devices) as named
  role baselines; one console place that shows every standard with its source and its holding state, and frames a cabinet's
  problems as "held/healing" vs "needs a person."

**Why this order:** PR 1–3 are your named asks and carry the least risk (console/server, reusing approved operations). PR 4 lays
the enforcement rails with no behavior change. PR 5 turns on the hold for the safe, already-approved settings — your firewall
example, live. PR 6–7 widen it. Each merges before the next few open, so the 5-slot budget is never exceeded. This fleet-management
work is **7 PRs**; it is the first stretch of the whole-project remainder planned in `remainder-plan.md`.

---

## 10. Non-negotiables this plan keeps

Every never-bend from `CLAUDE.md` holds, and this plan leans on them as features, not constraints:

- No shell, eval or generic run-path; the reconciler calls only the fixed catalog.
- Files reach a cabinet only as hash-/signature-/publisher-verified signed packages — drivers included.
- The network process never runs as admin; privileged converge-work is the broker's; the broker opens no network.
- Every input is schema-checked before anything touches it; permission checks are on the server and agent, never the console.
- The safety net reverts a stranding change; a sync cabinet is never auto-disabled; nothing acts during a handover.
- No secrets in the repo, logs or code; the platform never reads the cabinet application's database (except the owner-approved
  §6 SQL feature) or the Windows Security log.

Desired state makes the fleet boring on purpose: declared once, held forever, healed quietly, and loud only about the
real-world faults a person actually has to touch.

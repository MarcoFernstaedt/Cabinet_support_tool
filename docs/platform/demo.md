# Demo guide

How to show the platform to the support team: your real agent on your own Windows laptop, next to a simulated fleet that shows what the platform does at scale.

## Before the demo (once)

1. **Run the platform on the VPS.**
   - Follow [deploy/README.md](../../deploy/README.md). It takes about 15 minutes.
   - At the end you have the console at `https://<your domain>` and an Admin account with a temporary password.
2. **Sign in as the Admin.** Choose your own password and set up an authenticator app.
3. **Open Admin → Set up and demo.** It walks through four steps:
   1. **Add your support team.**
      - Each person gets a temporary password, shown once.
      - At first sign-in they choose their own password and set up an authenticator.
      - Roles:

        | Role | What it can do |
        |---|---|
        | Tier 1 | Diagnostics, plus the everyday fixes: the firewall policy, scanner checks and restarts. |
        | Tier 2 | Everything Tier 1 can, plus services, firewall rules and network settings. |
        | Admin | Everything Tier 2 can, plus enrolling cabinets and managing accounts. |
   2. **Install the agent on a computer.**
      - Download the agent, then press Create installer to get `Install-CabinetAgent.cmd` for one cabinet (it carries the address, the CA and a one-time token).
      - Put the installer next to the agent file on the laptop and double-click it.
   3. **Approve it.**
      - The laptop shows up on the same page within a minute.
      - Check its host name and serial number, file it under a client and site (for example "Mashura Office" / "Support desk"), and approve.
   4. **See it work.** Links to the laptop's event logs, services, fingerprint scanner checks, firewall and network.
4. **Turn demo mode on**, at the bottom of the same page.

## What demo mode is

Demo mode adds four made-up clients and 121 cabinets next to your real ones, so the Fleet page looks like a real fleet. Every client is named "Demo · …" and tagged **Demo**, every cabinet says "Demo: simulated cabinet", and a banner on every page says demo mode is on.

The made-up cabinets use the same server code as a real agent. They send heartbeats and events, their alerts come from the real alerts engine, and every answer they give is checked against the same output schema. Fixes work: starting the failing scanner service closes its alert, setting the drawer address or the time zone back is read back from the cabinet, and setting the site's DNS servers changes what the next network check sees. The offline cabinet never answers, so its commands stay queued, like a real offline cabinet.

Only an Admin can turn it on or off. Turning it off deletes every made-up client, site, cabinet, alert, event, command and the demo teammate. A network check that covered only simulated cabinets goes; one that also covered real cabinets keeps them and their results. A rule made while the demo was on for one of the demo's error sources is switched off, not deleted; a rule made before it stays as it is. Real cabinets and their history are never touched, and the audit log keeps who did it.

### The fleet

| Client | Sites |
|---|---|
| Riverside Veterinary Group | Upper East Side (8 cabinets), Midtown Manhattan (9), Phoenix Clinic (4), and three single-cabinet sites: San Diego Bay, San Diego Recovery Center, Tucson Walk-in |
| Lakeside Health | Chicago, Main Pharmacy (5, fixed addresses), Denver ICU (4) |
| Summit Animal Hospitals | Austin North (4), Dallas Uptown (4) |
| Harbor Pet Hospitals | Boston Harbor, Portland East, Providence, Hartford: 20 cabinets each |

Turned on, the fleet shows an ordinary Monday morning: 15 of the 121 cabinets have something open, 6 of them major, and nothing is fleet-wide. Every date follows today's date, the Windows update the cabinets installed is this month's, and every cabinet reports the agent version built from this repository, except three Hartford cabinets an agent rollout has not reached yet.

| Where | Cabinet | What is wrong | Severity |
|---|---|---|---|
| Portland East | Cabinet 08 | Drawer link lost: "Ethernet 2" no longer holds 172.23.0.1 since this morning. | Major |
| Denver | Step-down | Offline for six days: moved, and not back on the network. | Major |
| Boston Harbor | Cabinet 06 | Offline since last night. It shows as offline; the alert follows after 5 days, the platform's default. | |
| Phoenix | Boarding | The scanner service it must keep running will not start. | Major |
| Providence | Cabinet 13 | The firewall policy could not be held: a clinic group policy turns the domain profile back on. | Major |
| Denver, Hartford | Charting, Cabinet 04 | Low disk space: 7.4 GB free (a warning), and 1.6 GB free (major). | Minor, major |
| Austin | Isolation | Blue screens this week. | Minor |
| Midtown | Procedure Room | Scanner dropping off since a driver update. | Minor |
| Chicago | Oncology | A Windows update fails to install. | Minor |
| San Diego Recovery Center, Upper East Side | Recovery, ICU | The wrong time zone, and a clock 7 minutes fast. | Minor |
| Dallas | Uptown Sync, Exam 1, Exam 2 | Still on the old DNS servers: one site diagnosis, one bulk fix. | Minor |
| Denver | ICU Sync | Errors that wait to be mapped to an issue. | Minor |

That is all the demo fleet is: no staged stories and no scenario library. Tests that check a condition the ordinary day does not
have (the overnight crash, a network fault) set it on the cabinets they name, through code the console and the API cannot reach.

## The walkthrough

The walkthrough teaches the console on the ordinary day. Anyone signed in starts it from the banner, the Demo guide or Admin, Set up
and demo (**Start the walkthrough**). If demo mode is off, an Admin is asked for an authenticator code to turn it on first; anyone
else is told to ask an Admin. It is a panel at the side of the real console that goes through it one area at a time, about twenty
steps. **Next** opens each step's page and outlines what the step is about; you never type an address, and nothing has to be done to
go on. Every step is a real page, so try anything it points at: nothing it suggests can spoil a later step, and there is nothing to
reset.

1. **Finding problems.** The Fleet page, then Alerts, then Dallas Uptown, whose site diagnosis finds three cabinets on the old DNS
   servers and offers one fix for all three. One of them, diagnosed on its own.
2. **One cabinet at a time.** The drawer check on the cabinet whose drawer link lost its address, Procedure Room's scanner drops and
   the driver installed before them, the scanner service that will not start, the standard a clinic group policy keeps undoing, a wrong
   time zone, a low drive.
3. **What the platform learns.** Errors no rule knows yet, an event log, and the fix a made-up Tier 1 teammate (Priya) saved, waiting
   for approval.
4. **Across the fleet.** Incidents (none on an ordinary day) and Fleet operations.
5. **A real cabinet, last.** Install the agent on a Windows computer, approve it, run the live test, and read its network. Once a
   real cabinet is enrolled, even partway through, the walkthrough ends on its network page.

The panel can be moved to the other side, and "Focus" turns off the dimming around the outlined control. Writes to simulated cabinets
never count toward the hourly write limit.

### Known fixes

When a problem has no click-to-fix, a person solves it and clicks **Save what fixed this**. The platform keeps their note with the cabinet's role, agent version, time zone, firewall and network. The next time the same finding or the same issue type comes up on any cabinet, at any client or site, the fix appears beside it as a possible fix, with a list of what differs from the cabinet it was fixed on. An alert whose issue has fixes carries a "possible fix" mark in every alert list.

A member's fix waits for approval and only they can see it. An Admin, or a Tier 2 an Admin has allowed (Admin, Users, "Approves fixes"), approves it on the Fixes page. People who can approve skip the wait: they confirm in a dialog and it is logged under their name. Fixes don't expire. Tier 2 and up can remove one.

## Questions you may get

- **Is this live data?** Your laptop's is. The cabinets tagged Demo are simulated, but they answer through the same code and contracts as a real agent.
- **Can it run commands on a cabinet?** Only the fixed operations in its catalog, each with a role check on the server and again on the cabinet. There is no shell, no script runner and no general file transfer.
- **What does a cabinet need?** Outbound HTTPS to the server on port 8443 and nothing inbound.

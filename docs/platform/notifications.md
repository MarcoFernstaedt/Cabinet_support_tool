# Alert notifications

Alerts reach people outside the console through webhooks an Admin adds on **Admin -> Settings -> Alert notifications** (plan-to-completion
PR 7, decision-log D195). The platform sends no email.

## Routes

A route is a webhook address and what it receives:

| Kind | Address | Body |
|---|---|---|
| Microsoft Teams | a Workflows webhook ("When a Teams webhook request is received"); Teams' older connector webhooks are being retired | an Adaptive Card of plain text runs, with an "Open in the console" button |
| Slack | an incoming webhook | text, with `<`, `>` and `&` escaped so alert text cannot mention a channel or make a link |
| Any endpoint | any https address | the platform's own JSON: `version`, `sentAt`, `event` (`opened`, `closed`, `digest`, `test`), `title`, `lines`, `link`, and `alerts` or `counts` |

Each route chooses any of:

- **Major alerts, opened and closed.** One message per site for the alerts opened in the same scan, and one when they close. A site
  going dark is one message naming the site and its cabinets (at most 20 lines, the rest counted). A route can be limited to one client.
- **A daily digest of minor alerts.** After 07:00 UTC, the minor alerts opened in the last 24 hours, counted by title. The digest lists at
  most twenty titles and leaves the rest out. No digest on a day with none.
- **System health alerts** (backup, jobs, database size, disk, certificates, failing routes). Only on a route for every client.

Demo cabinets are never sent.

## The address

The address must be https, a public host name (not an IP address, not `.local` or `.internal`), with no user name or password, and every
address its host resolves to must be public: loopback, private, carrier-grade NAT, link-local (including the cloud metadata address)
and multicast addresses are refused, when the route is added and again before every delivery. Redirects are not followed.

The address carries its own access token, so it is stored encrypted with `CONSOLE_SECRET_KEY`, shown only as its host after saving, and
never written to a log or the audit log. Adding or removing a route needs an authenticator code; the code confirms the whole request,
address included.

## Signatures

Every delivery carries two headers:

- `X-Mashura-Timestamp`: the time it was sent, in Unix seconds;
- `X-Mashura-Signature`: `v1=` followed by the hex HMAC-SHA256 of `<timestamp>.<body>`, keyed with the route's signing key.

The signing key is shown once, when the route is added, as a base64url string. Decode it to its 32 raw bytes before using it as the HMAC
key. A receiver that checks it should also refuse a timestamp more than five minutes old. Teams and Slack do not check signatures; the
headers do them no harm.

## Delivery

The notify job runs every 30 seconds on the instance holding its lease. It reads the alerts opened and closed up to 30 seconds ago (so a
transaction still open when it looks is read next time), queues the messages, and sends what is due, oldest first, with a 10-second
timeout. A failure is retried after 1, 2, 4, 8 ... minutes (at most an hour apart), eight attempts in all, then given up. Three failures
in a row, or a message given up, raise one System health alert for the route (`ops_notify`), naming the route, its host and a short
error code (`http_500`, `timeout`, `network`, `redirect`, `refused_address`); the next delivery that succeeds closes it. Sent and
given-up deliveries are kept 30 days.

## What a message carries

Cabinet, site and client names, the alert's title and severity, and when it opened or closed. Never an address, a user, an event's
detail or anything from a cabinet beyond the alert's title.

Major alert and System health messages list up to twenty alerts. In JSON, `alerts` contains those entries and `omitted` counts the
alerts left out.

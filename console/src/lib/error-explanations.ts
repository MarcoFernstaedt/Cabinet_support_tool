// Turns any platform failure into words a non-engineer can act on: what happened, in plain words, and
// exactly what to do next (console/src/lib/error-explanations.ts).
//
// Pure and dependency-free: no React, no I/O. Every code the server can refuse with (server/src/services/errors.ts,
// `new Refused("<code>", ...)`) has its own entry here, so a refusal never lands on the generic text. HTTP statuses,
// network failures and the installer/script failures this project actually hit are covered the same way. When a
// failure is not recognised the raw text is handed back untouched — the console must never invent a cause.

/** What the caller has: an API code, an HTTP status, a raw message, or an Error. */
export type FailureInput = string | number | Error | Failure;

/** A failure flattened to the three things the explainer can use. */
export interface Failure {
  code?: string;
  status?: number;
  message: string;
}

/** What the console shows: a short title, the plain explanation, and the next step. */
export interface Explanation {
  title: string;
  detail: string;
  fix: string;
}

/** Shared wording for the two write-pause codes, which differ only in who is affected. */
const pausedWrites = (who: string): Explanation => ({
  title: "Changes are paused",
  detail: `Writing to cabinets is paused ${who}; nothing on the machine was changed.`,
  // Only an Admin resumes writes, for the platform, a client or an account (write-routes.ts, users.ts).
  fix: "Ask an Admin to resume writes, then repeat the action.",
});

const codeExplanations: Record<string, Explanation> = {
  frame_too_large: { title: "Session message too large", detail: "The session message exceeds the transport size limit.", fix: "Send less terminal input at once and try again." },
  empty_frame: { title: "Empty SSH message", detail: "The cabinet sent an SSH upload with no data.", fix: "If the connection keeps failing, tell Tier 2 which cabinet you were connecting to." },
  ssh_transport_busy: { title: "SSH transport busy", detail: "Another connection or transfer may be using the SSH transport, or the platform may be shutting down.", fix: "Wait a minute or close an unused SSH connection, then try again." },
  ssh_transport_unavailable: { title: "SSH transport unavailable", detail: "SSH requires a real cabinet with writes enabled and a running platform.", fix: "Wait a minute and try again. If it persists, ask Tier 2 to check the cabinet and platform." },
  relay_backpressure: { title: "Session queue full", detail: "The other end has not yet received the queued session messages.", fix: "Wait for the session to catch up before sending more input." },
  shell_unavailable: { title: "Shell unavailable", detail: "The development shell has been retired.", fix: "Use a diagnostic session to investigate the cabinet." },
  invalid_permission: { title: "Unknown permission", detail: "The grant does not name a supported operation.", fix: "Ask an Admin to choose a permission from the operation catalog." },
  invalid_scope: { title: "Invalid permission scope", detail: "The grant must name the fleet, a site or a cabinet.", fix: "Ask an Admin to correct the scope and try again." },
  invalid_session_record: { title: "Invalid session details", detail: "The session kind, reason or ending is not valid.", fix: "Enter a brief reason and use a supported session kind." },
  permission_required: { title: "Session permission required", detail: "You do not have a live grant covering this cabinet.", fix: "Ask an Admin to grant session access for this cabinet or its site." },
  session_capacity: { title: "Session limit reached", detail: "The fleet already has the maximum number of live sessions.", fix: "End an unused session or wait for one to finish." },
  session_live: { title: "Session already open", detail: "This cabinet already has a live diagnostic session.", fix: "End the existing session before opening another." },
  session_route_required: { title: "Use session opening", detail: "This operation requires the session access checks.", fix: "Open a session through the cabinet session action." },
  unknown_session: { title: "Session not found", detail: "This session does not belong to this cabinet or no longer exists.", fix: "Refresh the cabinet and open a new session if access is still needed." },

  // ---- accounts, sign-in and permissions ------------------------------------------------------------
  forbidden: {
    title: "Not permitted",
    detail: "Your role does not allow this action on this cabinet or page.",
    fix: "Ask your Admin for the role this needs, or Tier 2 if you believe you already have it.",
  },
  not_allowed: {
    title: "Not allowed in this state",
    detail: "The item's current state does not permit this action.",
    fix: "Reload the item to see its state; ask Tier 2 if the state looks wrong.",
  },
  read_only_cabinet: {
    title: "Cabinet is read-only",
    detail: "A running operation holds the lock, or the cabinet is set read-only on purpose.",
    fix: "Wait for the operation to finish; an Admin can clear a stuck lock.",
  },
  signed_out: {
    title: "Signed out",
    detail: "Your session ended, so the action was not carried out.",
    fix: "Sign in again and repeat the action.",
  },
  sign_in_incomplete: {
    title: "Sign-in did not finish",
    detail: "A step is still missing, such as the second factor.",
    fix: "Sign in again from the start and complete every step.",
  },
  // Only the operator command line raises it (server/src/auth/cli-session.ts, cli.ts), for an account that has not
  // finished signing in to the console.
  setup_required: {
    title: "Sign-in not finished",
    detail: "That account has not completed its console sign-in, so it cannot be used for this yet.",
    fix: "Finish that account's sign-in in the console, then repeat the action.",
  },
  step_up_required: {
    title: "Confirmation required",
    detail: "This action needs a fresh sign-in or a second factor.",
    fix: "Complete the confirmation prompt, then repeat the action.",
  },
  // Only the operator command line raises it (server/src/cli.ts, F3), when the server's settings lack the key that opens authenticator secrets.
  config: {
    title: "The server is not fully configured",
    detail: "A setting the server needs for this is missing, so nothing was changed.",
    fix: "Ask whoever runs the server to set CONSOLE_SECRET_KEY as in deploy/README.md, then try again.",
  },
  nothing_to_import: {
    title: "Nothing to import",
    detail: "Every client and site in the list already exists, so the import would create nothing.",
    fix: "Add the new sites to the list, or leave it: everything in it is already set up.",
  },
  duplicate_row: {
    title: "A site is listed twice",
    detail: "The list names the same site of the same client on two lines (capitals do not make a different name).",
    fix: "Remove one of the two lines and preview again.",
  },
  nothing_to_apply: {
    title: "Nothing to apply",
    detail: "None of the chosen standards has a value to apply: the site's cabinets do not report it yet, or the other site does not set it.",
    fix: "Choose other parts or another site, or set the standard by hand.",
  },
  not_this_site: {
    title: "Installed for another site",
    detail: "This cabinet was installed with a site installer made for a different site.",
    fix: "Approve it at the site its installer was made for, or reject it.",
  },
  not_this_role: {
    title: "Installed for another role",
    detail: "This cabinet's site installer is for cabinets of one role, and this approval chose another.",
    fix: "Approve it with the role its installer names, or reject it.",
  },
  totp_required: {
    title: "Second factor required",
    detail: "This account must enter an authenticator code to finish signing in.",
    fix: "Enter the current code from the authenticator app; if none is set up on the account, ask an Admin to reset it.",
  },
  weak_password: {
    title: "Password too weak",
    detail: "Too short or too easy to guess, so it was rejected.",
    fix: "Use at least 12 characters mixing words, numbers and symbols.",
  },
  username_invalid: {
    title: "Username not allowed",
    detail: "A username is 2 to 64 characters: lower-case letters, digits, dot, dash or underscore.",
    fix: "Change the username and create the account again.",
  },
  username_taken: {
    title: "Username taken",
    detail: "Another account already uses this name.",
    fix: "Pick a different username and save again.",
  },
  username_deleted: {
    title: "Account deleted",
    detail: "The user was removed and can no longer sign in or be changed.",
    fix: "Create a new account, or ask an Admin to restore one.",
  },
  not_yours: {
    title: "Belongs to someone else",
    detail: "Only items you own or are responsible for can be changed.",
    fix: "Ask the owner, or ask an Admin to transfer it to you.",
  },
  not_yourself: {
    title: "Not your own account",
    detail: "This action would remove your own access to the console.",
    fix: "Ask another Admin to make the change.",
  },
  same_person: {
    title: "Two different people required",
    detail: "The Admin who uploaded a package cannot also approve it.",
    fix: "Ask a second Admin to review and approve it.",
  },
  own_proposal: {
    title: "Cannot approve your own proposal",
    detail: "Approvals need a second person, so someone else has to decide this one.",
    fix: "Ask another Admin to review and approve it.",
  },
  last_admin: {
    title: "That is the last Admin",
    detail: "The platform needs at least one Admin at all times, so this account cannot be removed or demoted.",
    fix: "Make another account an Admin first, then change this one.",
  },
  demo_client: {
    title: "Demo console",
    detail: "This is the demonstration copy, where real cabinets are refused.",
    fix: "Sign in to the real console address to work with real cabinets.",
  },
  real_cabinet_in_demo_client: {
    title: "Demo only",
    detail: "The demo console may not control a real cabinet.",
    fix: "Use the real console address for real cabinets.",
  },
  writes_paused: pausedWrites("platform-wide"),
  writes_paused_for_you: pausedWrites("for your account"),

  // ---- enrollment, sites and cabinets ---------------------------------------------------------------
  enrollment_refused: {
    title: "Cabinet could not be enrolled",
    detail: "The platform refused the enrollment, so the machine is not registered.",
    fix: "Check the token has not expired and belongs to this site, then start enrollment again; ask Tier 2 if it repeats.",
  },
  certificate_refused: {
    title: "Certificate rejected",
    detail: "The platform did not accept the certificate the agent presented, so the connection is not trusted.",
    fix: "Enroll again with a fresh token; if it still fails, send this text to Tier 2.",
  },
  already_claimed: {
    title: "Someone else claimed it first",
    detail: "Another person claimed this alert a moment before you, so it is theirs to work on.",
    fix: "Reload the alert to see who has it and talk to them; an Admin can resolve it if they cannot.",
  },
  invalid_code: {
    title: "Code not recognised",
    detail: "The enrollment or one-time code did not match what the platform expected, or it has expired.",
    fix: "Copy the code again from the console without spaces, or request a new one and retry.",
  },
  setup_not_started: {
    title: "Setup has not started",
    detail: "This cabinet has no enrollment in progress.",
    fix: "Start a new enrollment from the site page and follow the install steps it shows.",
  },
  cabinet_offline: {
    title: "Cabinet is not connected",
    detail: "It has not checked in with the platform, so it cannot be given instructions.",
    fix: "Check the machine is switched on and its Cabinet Agent service is running, then try again.",
  },
  has_cabinets: {
    title: "Site still has cabinets",
    detail: "A site with cabinets attached cannot be removed.",
    fix: "Move or remove the cabinets first, then delete the site — an Admin can do this.",
  },
  too_many_cabinets: {
    title: "Too many cabinets for one site",
    detail: "The site has reached its limit, so this cabinet was not added.",
    fix: "Remove a cabinet from the site, or ask your Admin to raise the limit.",
  },
  one_site_only: {
    title: "One site per cabinet",
    detail: "This request placed the same cabinet in more than one site.",
    fix: "Pick a single site and try again.",
  },
  preview_changed: {
    title: "The plan changed since the preview",
    detail: "Something about the chosen cabinets changed after you previewed the job, so nothing was sent.",
    fix: "Preview the job again, check the new plan, then confirm it.",
  },
  bad_url: {
    title: "Webhook address refused",
    detail: "A webhook address must start with https://, use a public host name rather than an IP address, carry no user name or password, and resolve to a public address.",
    fix: "Copy the address again from Teams, Slack or the receiving service and paste it whole.",
  },
  bad_name: {
    title: "Route name refused",
    detail: "A route needs a name that fits within the 80-character limit. Some characters, such as emoji, take up two spaces in that limit.",
    fix: "Enter a name or shorten the one you entered.",
  },
  nothing_to_send: {
    title: "The route would send nothing",
    detail: "A route needs at least one kind of message: major alerts, the daily digest or System health alerts.",
    fix: "Tick at least one kind of message.",
  },
  system_health_fleet_only: {
    title: "System health is for every client",
    detail: "System health alerts are about the platform itself, not one client, so they go only to a route for every client.",
    fix: "Choose Every client, or untick System health alerts.",
  },
  name_taken: {
    title: "Name already in use",
    detail: "Another cabinet, site or group has this name.",
    fix: "Choose a different name and save again.",
  },
  invalid_address: {
    title: "Address not valid",
    detail: "The server address was not in a form the platform could use.",
    fix: "Enter just a host name or IP address, such as cab.example.com.",
  },
  choose_sync_cabinet: {
    title: "Choose the sync cabinet",
    detail: "This site has several sync cabinets, and a satellite reaches one of them.",
    fix: "Choose the sync cabinet this satellite reaches, and approve again.",
  },
  invalid_sync_cabinet: {
    title: "Not a sync cabinet at this site",
    detail: "A satellite can only reach an active sync cabinet at its own site.",
    fix: "Choose one of the site's sync cabinets, or approve a sync cabinet there first.",
  },
  sync_not_allowed: {
    title: "Only a satellite has a sync cabinet",
    detail: "A sync cabinet or a standalone cabinet does not reach another cabinet.",
    fix: "Leave the sync cabinet out, or approve this cabinet as a satellite.",
  },
  not_a_satellite: {
    title: "Not a satellite",
    detail: "Only an active satellite is assigned to a sync cabinet.",
    fix: "Change the cabinet's role to satellite first.",
  },
  scanner_for_existing_client: {
    title: "Client already exists",
    detail: "An existing client keeps its own fingerprint scanner setting; an approval does not change it.",
    fix: "Approve without the scanner choice, and change the setting on the client's page.",
  },
  approved_key_in_use: {
    title: "Name already used on the approved list",
    detail: "Another program is already approved under this name, and approving the scanner's service would replace it.",
    fix: "Remove or rename that entry on the approved list, or check the scanner's service key name.",
  },
  control_entry_not_approved: {
    title: "Not on the approved list",
    detail: "Only a service or program on this cabinet's approved-programs list can be controlled from the console.",
    fix: "Ask an Admin to add it under Admin > Approved programs: the cabinet's own list if it has one, else its site's, client's or the fleet's.",
  },
  control_entry_invalid: {
    title: "Not an approved-list entry",
    detail: "The request does not name an entry from the approved-programs list (an entry looks like app:<name>).",
    fix: "Reload the page and choose the program from the cabinet's list.",
  },
  control_action_unknown: {
    title: "Not a control action",
    detail: "A control request asks for start, stop, restart or end; this one asked for something else.",
    fix: "Reload the page and use one of the buttons shown.",
  },
  control_action_not_allowed: {
    title: "Action not available for this entry",
    detail: "This kind of entry does not take that action: a service is started, stopped or restarted; an application is ended.",
    fix: "Use an action the page offers for this entry.",
  },
  control_action_not_supported: {
    title: "Not built yet",
    detail: "Restarting an application is not built yet.",
    fix: "End the process, then start the program on the cabinet.",
  },
  control_pid_required: {
    title: "Process ID missing",
    detail: "Ending a process needs the process ID the cabinet reported, and this request carried none.",
    fix: "Refresh the process list and end the process from there.",
  },
  step_up_wrong_scope: {
    title: "Confirmation does not match",
    detail: "The code you entered was confirmed for another entry, action or cabinet, or it has expired or been used.",
    fix: "Repeat the action and enter a fresh code when asked.",
  },
  already_removed: {
    title: "Already removed",
    detail: "This note's text was already removed by someone else.",
    fix: "Reload the page to see the current notes.",
  },
  job_finished: {
    title: "Job already finished",
    detail: "The job has already finished, so there is nothing left to cancel.",
    fix: "Reload the page to see its results.",
  },
  control_process_not_approved: {
    title: "Program not approved for this process",
    detail: "The program the cabinet reports under that process ID is not on its approved-programs list, or is not the program the chosen entry approves (the ID may now belong to another program).",
    fix: "Refresh the process list and end the process from there. If its program should be controllable and is not on the list, ask an Admin to add it under Admin > Approved programs.",
  },
  control_process_unreported: {
    title: "Process not found",
    detail: "The cabinet's latest process list has no process with that ID and name; it may have ended or restarted.",
    fix: "Refresh the process list and try again.",
  },
  control_process_no_reading: {
    title: "No process list yet",
    detail: "This cabinet has never reported its processes, so the process cannot be checked against its approved list.",
    fix: "Open the Processes tab to read the list first, then try again.",
  },
  signing_off: {
    title: "List signing is not set up",
    detail: "No list-signing key is configured on this server, so approved-program lists are not signed.",
    fix: "Ask the server administrator to set up the list-signing keys; until then, lists take effect without a signature.",
  },
  conflict: {
    title: "Not waiting for a signature",
    detail: "That version of the list is not the one waiting for a signature; it may have been signed or replaced already.",
    fix: "Reload the page and sign the version it shows as waiting.",
  },
  architecture_mismatch: {
    title: "Wrong architecture",
    detail: "The package's programs are built for a different Windows architecture than the one chosen for this release.",
    fix: "Choose the architecture the package was built for, or upload the package built for this one.",
  },
  package_architecture_unknown: {
    title: "Architecture cannot be read",
    detail: "The package's programs could not be read to tell whether they are 64-bit or 32-bit.",
    fix: "Rebuild the release package with agent/install/New-AgentRelease.ps1 and upload it again.",
  },
  package_not_a_release: {
    title: "Not a release package",
    detail: "The upload is missing programs the updater installs; an installer bundle installs a cabinet but cannot be used to update one.",
    fix: "Build the release package with agent/install/New-AgentRelease.ps1 and upload that.",
  },
  site_required: {
    title: "Choose a site",
    detail: "A fleet install script runs on many cabinets, so it is made only for a site installer, bounded by a number of cabinets and days.",
    fix: "Tick \"One installer for several cabinets of one site\", choose the site, then create the script.",
  },
  install_token_refused: {
    title: "Site installer no longer valid",
    detail: "The site installer this script was made from has expired, been used up or been stopped.",
    fix: "Create a new fleet install script for the site.",
  },
  setup_incomplete: {
    title: "Server setup incomplete",
    detail: "This server's settings cannot produce an installer yet (for example, no agent host or port is set).",
    fix: "Ask the server administrator to finish the agent setup settings, then try again.",
  },
  bad_request: {
    title: "Not a supported architecture",
    detail: "The installer can be made for windows-x64 or windows-x86 only.",
    fix: "Choose one of the two and try again.",
  },
  not_a_sync_cabinet: {
    title: "Not a sync cabinet",
    detail: "Only an active sync cabinet has an address its satellites reach.",
    fix: "Change the cabinet's role to sync first.",
  },
  invalid_ports: {
    title: "Sync ports not valid",
    detail: "A port is a whole number from 1 to 65535, listed once, and a site can have only a few.",
    fix: "Remove the duplicate or out-of-range ports and save again.",
  },

  // ---- requests, approvals and issues --------------------------------------------------------------
  already_pending: {
    title: "Request already waiting",
    detail: "The same request is already waiting for an answer.",
    fix: "Wait for an Admin or Tier 2 to answer the request that is open.",
  },
  not_pending: {
    title: "Not waiting for an answer",
    detail: "The request was already answered or withdrawn, so it cannot be approved or denied now.",
    fix: "Reload the requests list to see what is still open.",
  },
  already_resolved: {
    title: "Issue already closed",
    detail: "Someone has already marked this issue as resolved.",
    fix: "Reload the page to see its current state, and open a new issue if the problem is still there.",
  },
  already_renewed: {
    title: "Already renewed",
    detail: "The cabinet's certificate was renewed recently and does not need renewing yet.",
    fix: "Nothing to do now; renew when the console shows the renewal is due.",
  },
  renew_too_early: {
    title: "Too early to renew",
    detail: "The certificate still has enough life left, so renewal is not needed yet.",
    fix: "Nothing to do now; renew when the console shows it is due.",
  },
  not_approved: {
    title: "Not approved",
    detail: "This item still needs an approval before it can be used.",
    fix: "Ask an Admin to approve it, then try again.",
  },
  package_not_approved: {
    title: "Package not approved",
    detail: "The package has not been signed off, so cabinets will not accept it.",
    fix: "Ask an Admin to approve it, then roll it out.",
  },
  wrong_stage: {
    title: "Step out of order",
    detail: "The item is at a different stage, so this action does not apply yet.",
    fix: "Reload to see the current stage and use the action it offers.",
  },
  wrong_category: {
    title: "Wrong category",
    detail: "The item does not match the category it was put in.",
    fix: "Change the category, or move the item to the right one.",
  },
  bad_item: {
    title: "Invalid entry",
    detail: "The console sent an entry that the server could not read.",
    fix: "Reload the page and try again; if it happens again, copy this text to Tier 2.",
  },
  duplicate_item: {
    title: "Added twice",
    detail: "The same entry is already in the list.",
    fix: "Remove the duplicate, or edit the entry that is already there.",
  },
  duplicate_key: {
    title: "Name already used",
    detail: "Another entry in this list has the same name.",
    fix: "Choose a different name and save again.",
  },
  too_many_items: {
    title: "Too many entries",
    detail: "The list is longer than the platform will accept in one request.",
    fix: "Remove some entries, or split the change into smaller batches.",
  },
  too_many_notes: {
    title: "Note limit reached",
    detail: "This issue has reached its limit for notes.",
    fix: "Add the new information to an existing note, or open a follow-up issue.",
  },
  too_many_proposals: {
    title: "Too many open proposals",
    detail: "There is a limit on proposals waiting for a decision, so this one was not raised.",
    fix: "Wait for the open ones to be decided, or withdraw one first.",
  },
  fix_not_for_this_issue: {
    title: "Fix belongs to another issue",
    detail: "The suggested fix was written for a different problem, so it was not applied.",
    fix: "Reload the issue and use the fix shown on it; ask Tier 2 if it is unclear which one fits.",
  },
  no_approved_baseline: {
    title: "No approved baseline yet",
    detail: "Nothing is approved as this cabinet's expected state, so there is nothing to compare against.",
    fix: "Ask an Admin to approve a baseline from a known-good reading of this cabinet.",
  },
  site_policies_for_existing_site: {
    title: "Site already exists",
    detail: "An existing site keeps its own firewall policy and time zone; an approval does not change them.",
    fix: "Approve without the site's policies, and change them on the site's page.",
  },
  invalid_tolerance: {
    title: "Clock tolerance out of range",
    detail: "A clock tolerance is a whole number of seconds from 10 to 120. Above 120, a cabinet would refuse commands before its clock alert opened.",
    fix: "Enter 10 to 120 seconds, or leave it empty to use the level above.",
  },
  not_replaceable: {
    title: "That cabinet cannot be replaced",
    detail: "Only an active cabinet can be replaced; this one has been replaced or removed already.",
    fix: "Choose another cabinet it replaces, or approve it as a new cabinet.",
  },
  replacement_elsewhere: {
    title: "The cabinet is at another site",
    detail: "A replacement goes to the site of the cabinet it replaces.",
    fix: "Approve it at that cabinet's client and site.",
  },
  replacement_role_differs: {
    title: "The roles differ",
    detail: "A replacement has the same role as the cabinet it replaces (sync, satellite or standalone).",
    fix: "Choose that cabinet's role for the replacement.",
  },
  site_has_baseline: {
    title: "The site has its own baseline",
    detail: "This site already has an approved baseline of its own, and it applies to the cabinet.",
    fix: "Choose \"Use the baseline in force\" instead of attaching another.",
  },
  no_configuration: {
    title: "Nothing set up yet",
    detail: "The configuration this action needs has not been created.",
    fix: "Create or import the configuration first; ask Tier 2 if you expected one to exist.",
  },
  not_a_draft: {
    title: "No longer a draft",
    detail: "The item has already been sent for approval, so it can no longer be edited as a draft.",
    fix: "Withdraw it first, or create a new draft.",
  },
  stale_base: {
    title: "Changed by someone else",
    detail: "The item was edited after you opened it, so saving would overwrite their change.",
    fix: "Reload to get the latest version and reapply your edit.",
  },
  rule_impossible: {
    title: "Rule can never match",
    detail: "The conditions contradict each other, so no reading would ever satisfy them.",
    fix: "Remove one of the conflicting conditions and save again.",
  },
  rule_too_broad: {
    title: "Rule is too broad",
    detail: "It would match far more than intended, which could hide real problems.",
    fix: "Add a more specific condition, such as a name or a file path.",
  },

  // ---- jobs, commands and searches -----------------------------------------------------------------
  job_exists: {
    title: "Job already running",
    detail: "A job for this cabinet and this action already exists, so a second one was not started.",
    fix: "Watch the existing job in the Jobs list instead of starting another.",
  },
  busy: {
    title: "Platform busy",
    detail: "Another job is running that blocks this one right now.",
    fix: "Wait a minute and try again; if it keeps happening, tell Tier 2 which action you were doing.",
  },
  unavailable: {
    title: "Platform unavailable",
    detail: "The server is restarting or a dependency is down, so the action did not run.",
    fix: "Wait a minute and try again; if it lasts longer, tell Tier 2.",
  },
  rate_limited: {
    title: "Too many requests",
    detail: "The platform is limiting how often this can be done, so nothing was changed.",
    fix: "Wait a minute and try again.",
  },
  unknown_command: {
    title: "Command not known",
    detail: "The platform does not recognise the command name, which usually means the agent is older than the server.",
    fix: "Update the Cabinet Agent to the current version, then try again.",
  },
  unknown_operation: {
    title: "Operation not known",
    detail: "The agent asked for something the platform does not offer, which usually means the two versions differ.",
    fix: "Update the Cabinet Agent to match the server, then try again.",
  },
  unknown_keyword: {
    title: "Word not recognised",
    detail: "The search or filter used a keyword the platform does not support.",
    fix: "Remove that word, or pick one from the suggestions shown.",
  },
  usage: {
    title: "Incomplete request",
    detail: "A required value was left out, so nothing was done.",
    fix: "Fill in the missing field shown and try again.",
  },
  invalid_request: {
    title: "Request not understood",
    detail: "The server could not read what the console sent, which usually means the console and server versions differ.",
    fix: "Reload the console; if it repeats, tell Tier 2 the console version in the footer.",
  },
  invalid_params: {
    title: "Settings not valid",
    detail: "One or more values sent with this request were missing or out of range.",
    fix: "Check the highlighted fields and try again.",
  },
  invalid_json: {
    title: "Message not readable",
    detail: "The data sent was not in the format the server expects.",
    fix: "Reload the page and repeat the action; if it repeats, copy this text to Tier 2.",
  },
  invalid_window: {
    title: "Time window not valid",
    detail: "The start or end time is missing, in the wrong order, or further back than the platform keeps.",
    fix: "Pick a start earlier than the end, inside the allowed range, and try again.",
  },
  invalid_output: {
    title: "Result not readable",
    detail: "A command finished but returned data in a shape the platform did not expect.",
    fix: "Run the action again; if it repeats, copy this text to Tier 2.",
  },
  invalid_result: {
    title: "Unusable result from the cabinet",
    detail: "The answer from the cabinet did not match the format the platform expects.",
    fix: "Run the action again; if it keeps happening, tell Tier 2.",
  },
  invalid_runbook: {
    title: "Fix instructions not valid",
    detail: "The runbook for this issue is malformed, so it cannot be offered safely.",
    fix: "Tell Tier 2 which issue you opened, and do not run the steps by hand.",
  },
  invalid_manifest: {
    title: "Package list not valid",
    detail: "The list of files inside the package is malformed, so the package cannot be trusted.",
    fix: "Rebuild the package with the release tool; if you did not build it, tell Tier 2.",
  },
  no_file_paths: {
    title: "No file paths given",
    detail: "This check needs at least one path to look at, and none were sent.",
    fix: "Add at least one path and run the check again.",
  },
  not_searchable: {
    title: "Not searchable yet",
    detail: "The item is not ready for search, which usually means it is still being prepared.",
    fix: "Wait a moment and search again.",
  },
  not_found: {
    title: "Not found",
    detail: "The item was removed, renamed, or belongs to a different site.",
    fix: "Reload the list and pick it again from what is shown.",
  },
  not_deleted: {
    title: "Not deleted",
    detail: "The item is still present, so the delete did not take effect.",
    fix: "Reload and try again; if it is still there, tell Tier 2.",
  },
  not_paused: {
    title: "Not paused",
    detail: "This action assumes a paused state that the item is not in.",
    fix: "Reload to see the current state, and use the action that matches it.",
  },
  not_live: {
    title: "Not live yet",
    detail: "The change exists but has not been switched on for the cabinet.",
    fix: "Publish or roll it out first, then try again.",
  },
  not_uploading: {
    title: "No upload in progress",
    detail: "The cabinet is not currently receiving a package, so this step does not apply.",
    fix: "Start the upload again from the cabinet page.",
  },
  not_awaiting_package: {
    title: "Cabinet is not waiting for a package",
    detail: "The cabinet is in a different state, so the upload step does not apply.",
    fix: "Reload the cabinet page to see its current state.",
  },
  result_not_expected: {
    title: "Unexpected result",
    detail: "The cabinet replied to a job the platform was not waiting for.",
    fix: "Tell Tier 2; the agent may be running a job left over from an earlier version.",
  },
  result_over_cap: {
    title: "Result too big",
    detail: "The cabinet's output is larger than the platform will store, so it was not saved.",
    fix: "Make the command print less; ask Tier 2 if you cannot change it.",
  },
  query_timeout: {
    title: "Search took too long",
    detail: "The database stopped the query before it could finish.",
    fix: "Narrow the search with a filter or a shorter time range and try again.",
  },
  query_too_slow: {
    title: "Search too heavy",
    detail: "The request would have to scan too much data, so the platform refused it.",
    fix: "Add filters or a shorter time range to make the search smaller.",
  },
  search_too_slow: {
    title: "Search too slow",
    detail: "The platform stopped it before it could return results.",
    fix: "Use fewer words, or a narrower time range.",
  },
  too_large: {
    title: "Too large",
    detail: "The upload or request is bigger than the platform accepts.",
    fix: "Split it into smaller parts or reduce the file size, then try again.",
  },

  // ---- releases and rollouts -----------------------------------------------------------------------
  hash_mismatch: {
    title: "Package does not match what was published",
    detail: "The downloaded file's fingerprint differs from the one the platform recorded, so it may be damaged or altered.",
    fix: "Download the package again without changing it; if the mismatch persists, stop and tell Tier 2.",
  },
  signature_invalid: {
    title: "Package signature not valid",
    detail: "The signature does not match the package, so it may have been altered or built with an unknown key.",
    fix: "Do not install it; download the package again and tell Tier 2 if it still fails.",
  },
  release_changed: {
    title: "Release changed while you were working",
    detail: "Someone published a newer version, so your change was not saved over it.",
    fix: "Reload and reapply your change to the current version.",
  },
  release_not_ready: {
    title: "Release not ready",
    detail: "The package is still uploading or being checked, or it has not been approved yet.",
    fix: "Wait for it to finish and try again; the release page shows its state.",
  },
  version_exists: {
    title: "Version already exists",
    detail: "A package with the same version number was already published.",
    fix: "Bump the version number and publish again.",
  },
  version_not_newer: {
    title: "Version not newer",
    detail: "Cabinets only upgrade to a higher version than the one they already run.",
    fix: "Publish a higher version number.",
  },
  rollout_active: {
    title: "Rollout already running",
    detail: "Only one rollout can run at a time, so this one was not started.",
    fix: "Wait for the current rollout to finish, or pause it first.",
  },
  pilot_not_eligible: {
    title: "A canary cannot take part",
    detail: "One of the canaries is not active, or cannot take this release or package. The message names it.",
    fix: "Pick a different canary, or bring that cabinet up to the required version.",
  },
  pilot_outside_target: {
    title: "A canary is not in the rollout",
    detail: "One of the canaries is not one of the cabinets this rollout is for (its client, site or chosen cabinets). The message names it.",
    fix: "Pick canaries inside the target, or widen the target to include them.",
  },
  invalid_action: {
    title: "A step does not fit",
    detail: "A step of the action does not fit its operation, uses a parameter that does not fit, or uses an operation an action may not use. The message says which parameter or which step is at fault.",
    fix: "Change that step or parameter and send it again.",
  },
  invalid_values: {
    title: "A value does not fit",
    detail: "One of the values filled in for the action does not match the parameter it is for. The message names the parameter.",
    fix: "Correct that value and run it again.",
  },
  not_newest: {
    title: "A newer version is already signed",
    detail: "Another version of this action, with a higher number, is already signed, so signing this older one would take its place.",
    fix: "Reject this waiting version; the newer signed one stays in force.",
  },
  not_signed: {
    title: "The action is not signed",
    detail: "Only a signed or a retired action can be given a new version, and only a signed one can be retired. It may have been replaced meanwhile.",
    fix: "Reload the action and build the new version from its newest signed or retired one.",
  },
  canary_behind_sync: {
    title: "A satellite canary needs its sync cabinet",
    detail: "A satellite goes only after its sync cabinet, and this satellite's sync cabinet is in the rollout but not among the canaries.",
    fix: "Add the sync cabinet as a canary too, or pick a different canary.",
  },
  grant_listed_twice: {
    title: "An ability is listed twice for the same client",
    detail: "The list of abilities names the same ability for the same client more than once, so nothing was changed.",
    fix: "Reload the person's page and save the abilities again.",
  },
  approval_closed: {
    title: "This request is already decided",
    detail: "Someone approved or denied it, it lapsed, or the cabinets it would reach changed, so it cannot be decided again.",
    fix: "Open the request to see what happened. If the work is still wanted, the person asks again.",
  },
  approval_not_yet: {
    title: "A Tier 2 decides this first",
    detail: "An approval request goes to Admins only when no Tier 2 has decided it within 5 minutes.",
    fix: "Leave it to a Tier 2 for now, or come back once it has been passed to Admins.",
  },
  ability_required: {
    title: "This needs an ability you have not been granted",
    detail: "Your role alone does not allow it, and an Admin has not granted you the ability for every client it reaches.",
    fix: "Ask an Admin to grant the ability (Admin › Users › your name), for the clients you need.",
  },
  operation_unsupported: {
    title: "This cabinet's agent cannot do that",
    detail: "The agent on this cabinet reported what it can run, and this is not on its list, so nothing was sent.",
    fix: "Upgrade the cabinet's agent, or leave this cabinet out.",
  },
  target_not_found: {
    title: "A chosen cabinet is not active",
    detail: "At least one of the chosen cabinets does not exist or has been removed, so the rollout was not started.",
    fix: "Refresh the list and choose again from the active cabinets.",
  },
  rename_not_allowed: {
    title: "Cannot be renamed",
    detail: "The platform reserves this name, or the item is locked by another change.",
    fix: "Choose a different name; ask Tier 2 if the lock is unexpected.",
  },
};

/** Every platform refusal code this module explains, sorted. */
export const PLATFORM_CODES: readonly string[] = Object.freeze(Object.keys(codeExplanations).sort());

const knownCodes = new Set(PLATFORM_CODES);

/** HTTP statuses the console can receive, including the gateway errors a proxy adds. */
const statusExplanations: Record<number, Explanation> = {
  400: {
    title: "Server did not understand the request",
    detail: "Something the console sent did not match what the server expects.",
    fix: "Reload the page and try again; if it repeats, tell Tier 2.",
  },
  401: {
    title: "Not signed in",
    detail: "The server did not recognise your session, so nothing was changed.",
    fix: "Sign in again and repeat the action.",
  },
  403: {
    title: "Not permitted",
    detail: "Your account is not allowed to do this on this cabinet or page.",
    fix: "Ask your Admin for the role this needs, or Tier 2 if you believe you already have it.",
  },
  404: {
    title: "Page or item not found",
    detail: "It was removed or renamed, or it belongs to a different site.",
    fix: "Go back to the list and open it from there.",
  },
  409: {
    title: "Changed by someone else first",
    detail: "The item was updated after you opened it, so your change was not saved.",
    fix: "Reload to see the latest version, then reapply your change.",
  },
  413: {
    title: "Upload too big",
    detail: "The file is larger than the platform accepts in one go.",
    fix: "Reduce the file size or split it into smaller parts, then upload again.",
  },
  429: {
    title: "Too many requests",
    detail: "The platform is limiting how often this can be done, so nothing was changed.",
    fix: "Wait a minute and try again.",
  },
  500: {
    title: "Server internal error",
    detail: "Something went wrong inside the platform, not on your machine.",
    fix: "Try once more; if it keeps failing, copy this text to Tier 2.",
  },
  502: {
    title: "Server behind the console did not answer properly",
    detail: "A part of the platform is down or restarting, so the action could not run.",
    fix: "Wait a minute and try again; if it lasts, tell Tier 2.",
  },
  503: {
    title: "Platform unavailable",
    detail: "The server is restarting or under maintenance, so the action did not run.",
    fix: "Wait a few minutes and try again; if it lasts, tell Tier 2.",
  },
  504: {
    title: "Server took too long to answer",
    detail: "The platform gave up waiting, so it is not known whether the action was carried out.",
    fix: "Wait a minute, reload the page to check the result, and only then try again.",
  },
};

/**
 * Failures seen before any server answers, plus the installer failures this project actually hit.
 * Order matters: the most specific wording wins, so the installer rules are checked first.
 */
const messageRules: ReadonlyArray<{ pattern: RegExp; explanation: Explanation }> = [
  // ---- installer failures (Install-CabinetAgent.cmd, run on the built-in Windows PowerShell 5.1) ---------------------------------
  {
    // The installer is plain ASCII PowerShell 5.1; a parse error means the file was edited or re-saved, not a PowerShell version problem.
    pattern: /unexpected token|missing closing '\}'|parsererror|assignment expression.*not valid|expression or statement is incomplete/i,
    explanation: {
      title: "Installer file damaged",
      detail: "Windows PowerShell could not parse the installer, which happens when the file is opened and re-saved or altered in transit.",
      fix: "Create a new installer in Admin → Setup and run it without opening it.",
    },
  },
  {
    pattern: /running scripts is disabled|execution policy|executionpolicy|unauthorizedaccess.*\.ps1|\.ps1.*cannot be loaded/i,
    explanation: {
      title: "Script execution policy",
      detail: "Windows refused to run a PowerShell file directly.",
      fix: "Run Install-CabinetAgent.cmd, not a .ps1 file; it applies -ExecutionPolicy Bypass for that run only.",
    },
  },
  {
    pattern: /is not recognized as the name of a cmdlet|is not recognized as an internal or external command|commandnotfoundexception|the term '[^']+' is not recognized/i,
    explanation: {
      title: "File not found",
      detail: "A file the installer needs was not found in its folder.",
      fix: "Keep Install-CabinetAgent.cmd in the same folder as the agent files and run it from that folder.",
    },
  },
  {
    // Old Windows with TLS 1.2 off: the agent cannot reach the server.
    pattern: /could not create ssl\/tls secure channel|secure channel|tls ?1\.[0-9]|ssl\/tls|the underlying connection was closed.*(unexpected|tls)|tls.*(disabled|not enabled|not supported)/i,
    explanation: {
      title: "TLS 1.2 not available",
      detail: "Windows on this machine does not enable TLS 1.2, which the platform requires.",
      fix: "Enable TLS 1.2 (Internet Options → Advanced), install pending Windows updates, then run Install-CabinetAgent.cmd again.",
    },
  },
  {
    // Agent installed and running, but its outbound connection is blocked or the address is wrong.
    pattern: /10061|10060|no route to host|(agent|service|cabinet).{0,60}(cannot|can't|unable to|failed to).{0,30}(reach|connect)|(cannot|can't|unable to) (reach|connect to) (the )?(platform|server)/i,
    explanation: {
      title: "The agent is installed but cannot reach the server",
      detail: "The service is running but its outbound connection is refused or times out: a network path problem, not an install problem.",
      fix: "Allow outbound traffic to the server address and agent port through the firewall and any proxy; do not reinstall.",
    },
  },

  // ---- network-level failures --------------------------------------------------------------------
  {
    pattern: /failed to fetch|fetch failed|networkerror|network error|load failed|network request failed/i,
    explanation: {
      title: "Cannot reach the server",
      detail: "Your browser could not open a connection to the platform at all.",
      fix: "Check you are on the office network or VPN, then reload; if other sites also fail, the network is down.",
    },
  },
  {
    pattern: /econnrefused|connection refused|connect econnrefused/i,
    explanation: {
      title: "Server refused the connection",
      detail: "Something answered at that address but is not the platform, or the platform is not running.",
      fix: "Check the address and port, then try again; tell Tier 2 if the platform should be running.",
    },
  },
  {
    pattern: /enotfound|eai_again|getaddrinfo|name or service not known|nodename nor servname|dns/i,
    explanation: {
      title: "That server name could not be found",
      detail: "The name in the address does not resolve, which usually means a typo or no access to the internal network.",
      fix: "Check the spelling of the address and that you are on the office network or VPN, then reload.",
    },
  },
  {
    pattern: /abort|etimedout|timed? ?out|timeout|took too long/i,
    explanation: {
      title: "The server did not answer in time",
      detail: "The request was stopped before the platform replied, so the action may or may not have happened.",
      fix: "Reload the page to see the current state, then try again; if it keeps timing out, tell Tier 2.",
    },
  },
  {
    pattern: /certificate|self.signed|cert_|unable_to_verify|err_tls|ssl|tls handshake|hostname mismatch/i,
    explanation: {
      title: "Secure connection not trusted",
      detail: "The certificate the server presented is not the one this computer expects, so the browser stopped the connection.",
      fix: "Check the address is exactly the one you were given; if it is, send this text to Tier 2 — do not click through the warning.",
    },
  },
];

const generic = (raw: string): Explanation => ({
  title: "Request failed",
  detail: raw,
  fix: "Copy this text to your Tier 2 contact.",
});

/**
 * The three fields as one line, for alerts and form problems, with anything the caller
 * knows about the request appended: which fields a contract check refused, and the
 * server's own reason for a refusal that carries one.
 */
export function formatExplanation(explanation: Explanation, extra: { issues?: string[]; reason?: string } = {}): string {
  const { issues = [], reason = "" } = extra;
  return [
    `${explanation.title}.`,
    explanation.detail,
    issues.length ? `Check: ${issues.join(", ")}.` : "",
    reason && !explanation.detail.includes(reason) ? reason : "",
    explanation.fix,
  ].filter(Boolean).join(" ");
}

/**
 * Flattens whatever the caller has into `{ code?, status?, message }`.
 * A single word is read as a code only when the platform uses it; anything else is kept as the message
 * so that `"ECONNREFUSED"` still reaches the network rules instead of dying as an unknown code.
 */
export function normaliseFailure(input: FailureInput): Failure {
  if (typeof input === "number") {
    return { status: Number.isFinite(input) ? input : undefined, message: "" };
  }
  if (typeof input === "string") {
    const text = input.trim();
    return knownCodes.has(text) ? { code: text, message: "" } : { message: text };
  }
  if (input instanceof Error) {
    const carried = (input as Error & { code?: unknown; status?: unknown });
    const code = typeof carried.code === "string" ? carried.code.trim() : "";
    const status = typeof carried.status === "number" ? carried.status : undefined;
    const message = input.message || "";
    // An aborted request is a network failure with no code of its own.
    if (!code && input.name === "AbortError") return { code: "abort", status, message };
    return {
      ...(code && knownCodes.has(code) ? { code } : {}),
      ...(status !== undefined ? { status } : {}),
      message: code && !knownCodes.has(code) ? `${code}: ${message}` : message,
    };
  }
  if (input && typeof input === "object") {
    const { code, status, message } = input as Failure;
    const text = typeof message === "string" ? message.trim() : "";
    return {
      ...(typeof code === "string" && knownCodes.has(code.trim()) ? { code: code.trim() } : {}),
      ...(typeof status === "number" && Number.isFinite(status) ? { status } : {}),
      message: text,
    };
  }
  return { message: "" };
}

/**
 * The one thing the console calls: a failure in, three plain-language fields out.
 * Platform code first, then the specific message rules, then the HTTP status, then the neutral fallback
 * that hands the raw text back untouched.
 */
export function explainFailure(input: FailureInput): Explanation {
  const failure = normaliseFailure(input);

  if (failure.code && codeExplanations[failure.code]) return codeExplanations[failure.code]!;

  const message = failure.message;
  if (message) {
    for (const rule of messageRules) {
      if (rule.pattern.test(message)) return rule.explanation;
    }
  }

  if (failure.status !== undefined) {
    const byStatus = statusExplanations[failure.status];
    if (byStatus) return byStatus;
    return generic(message || `The server answered with status ${failure.status}.`);
  }

  if (message) return generic(message);
  return generic("No further detail was reported.");
}

/** One cabinet a batch approval did not approve (F6.R2). */
export type BatchOutcome =
  | { requestId: string; cabinet: string; outcome: "approved"; cabinetId: string }
  | { requestId: string; cabinet: string; outcome: "refused"; error: string; reason?: string };

/**
 * What the "Approve several at once" panel says about a cabinet the server did not approve: the refusal's own reason, the sentence
 * written for the person, when it has one; otherwise the explanation of its code, as everywhere else. The server's message for a refusal
 * is for its logs and never reaches the screen (review of #188).
 */
export function refusalText(o: { error: string; reason?: string }): string {
  return o.reason ?? formatExplanation(explainFailure({ code: o.error, message: "" }));
}

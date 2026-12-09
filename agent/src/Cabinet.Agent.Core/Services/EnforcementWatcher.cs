using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Writes;

namespace Cabinet.Agent.Core.Services;

/// <summary>
/// The broker's enforcement put-back (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). Every tick it reads the held
/// policy — resolved from the last signed document the broker verified, so it keeps enforcing even while the server is unreachable —
/// and puts back any enforced standard that has drifted: a kept-disabled service re-disabled (and stopped), the firewall profiles set
/// as the policy says, and USB selective suspend forced off or on. Keeping the watched services running is the existing
/// <see cref="ServiceWatcher"/>'s job and is not repeated here. Each put-back is read back to check it held, and recorded in the
/// <see cref="EnforcementJournal"/> as corrected or failed, from which the network service reports it; the revision held is recorded
/// there too, for the heartbeat acknowledgement. Only a failure raises an alert on the server (owner's decision, 2026-12-07): a setting
/// the agent keeps putting back is the hold working.
///
/// The broker only verifies and applies: all the trusted resolution (which level wins, the conflict and sync-cabinet safeguards) was
/// done on the server and is fixed in the signed document. The one guard kept here is the compiled-in refused list — the agent's own
/// services and remote-access services are never disabled, whatever a policy says — so a bad or forged policy can never turn the
/// cabinet off or lock an administrator out.
/// </summary>
public sealed class EnforcementWatcher(
    IServicePlatform services, IFirewallControl firewall, IUsbSuspend usb,
    Func<HeldPolicy> policy, EnforcementJournal journal, Func<bool> readOnly, TimeProvider clock, Action<string> log)
{
    public static readonly TimeSpan CheckEvery = TimeSpan.FromSeconds(30);

    /// <summary>One look at every held standard; called every 30 seconds by the broker, and once at start-up.</summary>
    public void Tick()
    {
        HeldPolicy held;
        try { held = policy(); }
        catch (Exception e) { log($"Enforcement: the held policy could not be read ({e.GetType().Name}); nothing enforced this time."); return; }

        journal.SetHeld(held.Revision);
        if (held.Revision is not { } revision) return; // nothing is held

        // A read-only cabinet rejects every write (docs/spec/04-agent-spec.md), so nothing is put back there and nothing is recorded: the
        // broker returns before it compares anything, so no correction or failure is journalled and no alert can be raised. The
        // revision held is still acknowledged, and the hold resumes the moment read-only is turned off. The console still shows what the
        // cabinet reports of its own state where it already does (its firewall profiles, and the services and power reads).
        bool readOnlyNow;
        try { readOnlyNow = readOnly(); }
        catch (Exception e) { log($"Enforcement: read-only could not be read ({e.GetType().Name}); nothing enforced this time."); return; }
        if (readOnlyNow) return;

        DateTimeOffset now = clock.GetUtcNow();
        // A category the policy no longer holds has nothing out of policy, so a failure recorded under an earlier revision closes.
        Record("services.disabled", revision, now, Worst(held.KeepDisabled.Select(name => Run("services.disabled", name, found => EnsureDisabled(name, now, found)))));
        Record("firewall.policy", revision, now, held.Firewall is { } want ? Run("firewall.policy", null, found => EnsureFirewall(want, found)) : new Result(Outcome.Held));
        Record("usb.suspendOff", revision, now, held.UsbSuspendOff is { } off ? Run("usb.suspendOff", null, found => EnsureUsb(off, found)) : new Result(Outcome.Held));
    }

    /// <summary>
    /// What one standard's check found, worst last: it was already as the policy says; it was put back and reads back right; it cannot be
    /// told yet (unreadable, or a stop still finishing); or it could not be put back.
    /// </summary>
    private enum Outcome { Held, Corrected, Unknown, Failed }

    private readonly record struct Result(Outcome Outcome, string? Found = null);

    private sealed class Observation
    {
        public string? Found { get; set; }
    }

    /// <summary>A category's outcome from its standards' (one per kept-disabled service): the worst of them, so one service still out of policy is never hidden by another put back.</summary>
    private static Result Worst(IEnumerable<Result> outcomes) => outcomes.Aggregate(new Result(Outcome.Held), (a, o) => o.Outcome > a.Outcome ? o : a);

    /// <summary>How long a stop may stay pending before the service counts as not held.</summary>
    public static readonly TimeSpan StopGrace = TimeSpan.FromMinutes(2);

    /// <summary>Services whose stop was still pending, and since when; only <see cref="Tick"/> touches it, and ticks never overlap.</summary>
    private readonly record struct PendingStop(DateTimeOffset Since, string? Found);
    private readonly Dictionary<string, PendingStop> _stopPending = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Runs one standard's put-back. Windows refusing it, or any other error, is a failure; one standard failing never stops the rest.</summary>
    private Result Run(string category, string? detail, Func<Observation, Outcome> act)
    {
        string what = detail is null ? category : $"{category} ({detail})";
        var observation = new Observation();
        try
        {
            Outcome outcome = act(observation);
            if (outcome == Outcome.Failed) log($"Enforcement {what}: put back, but it still reads back wrong; will try again.");
            return new Result(outcome, observation.Found);
        }
        catch (ServiceControlException e)
        {
            log($"Enforcement {what}: Windows refused the change (error {e.Code}); will try again.");
            return new Result(Outcome.Failed, observation.Found);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            log($"Enforcement {what}: {e.GetType().Name}: {OperationRunner.Truncate(e.Message)}");
            return new Result(Outcome.Failed, observation.Found);
        }
    }

    /// <summary>
    /// Records a category's outcome once per tick. A correction or failure is recorded as such; a standard found held while its latest
    /// record is a failure is recorded as corrected, so the alert closes however it came back into policy. Unknown records nothing, so it
    /// never claims a standard is held.
    /// </summary>
    private void Record(string category, string revision, DateTimeOffset now, Result result)
    {
        switch (result.Outcome)
        {
            case Outcome.Failed: journal.Append(category, revision, now, failed: true, found: result.Found); break;
            case Outcome.Corrected: journal.Append(category, revision, now, found: result.Found); break;
            case Outcome.Held when journal.LastFailed(category): journal.Append(category, revision, now); break;
        }
    }

    /// <summary>
    /// Keeps a service disabled: its start type set to Disabled and, if it is running, stopped. The refused list is never touched, and a
    /// service that is not installed has nothing to hold. A stop still pending is looked at again on later ticks, and counts as not held
    /// once it has been pending for <see cref="StopGrace"/>.
    /// </summary>
    private Outcome EnsureDisabled(string name, DateTimeOffset now, Observation observation)
    {
        if (ServiceRules.IsRefused(name)) return Outcome.Held;
        string? key = services.KeyName(name);
        if (key is null || ServiceRules.IsRefused(key)) return Outcome.Held;
        if (services.Query(key) is not { } facts) return Outcome.Held;
        bool acted = false;
        if (facts.StartType != ServiceStartType.Disabled || facts.State is ServiceState.Running or ServiceState.StartPending or ServiceState.ContinuePending or ServiceState.Paused or ServiceState.PausePending)
            observation.Found = $"service={key};startType={facts.StartType}";
        if (facts.StartType != ServiceStartType.Disabled)
        {
            services.SetStartType(key, ServiceStartType.Disabled);
            acted = true;
            log($"Enforcement: set the start type of {name} to disabled.");
        }
        if (facts.State is ServiceState.Running or ServiceState.StartPending or ServiceState.ContinuePending or ServiceState.Paused or ServiceState.PausePending)
        {
            services.Stop(key);
            acted = true;
            log($"Enforcement: stopped {name} to keep it disabled.");
        }
        if ((acted ? services.Query(key) : facts) is not { StartType: ServiceStartType.Disabled, State: var state }) return Outcome.Failed;
        switch (state)
        {
            case ServiceState.Stopped:
                // A stop that was pending and has now finished is the put-back holding.
                bool wasPending = _stopPending.Remove(key, out PendingStop finished);
                if (wasPending) observation.Found = finished.Found;
                return wasPending || acted ? Outcome.Corrected : Outcome.Held;
            case ServiceState.StopPending:
                if (!_stopPending.TryGetValue(key, out PendingStop pending)) _stopPending[key] = pending = new PendingStop(now, observation.Found);
                observation.Found = pending.Found;
                if (now - pending.Since < StopGrace) return Outcome.Unknown;
                log($"Enforcement: {name} has been stopping for {(int)(now - pending.Since).TotalSeconds} s.");
                return Outcome.Failed;
            default:
                _stopPending.Remove(key);
                return Outcome.Failed;
        }
    }

    /// <summary>Sets each firewall profile on or off as the policy says, keeping its default actions. One correction covers the whole change.</summary>
    private Outcome EnsureFirewall(FirewallProfileSwitches want, Observation observation)
    {
        IReadOnlyList<FirewallProfileState> profiles = firewall.Read().Profiles;
        IReadOnlyList<FirewallProfileState> wrong = profiles.Where(p => p.Enabled != want.For(p.Profile)).ToList();
        if (wrong.Count == 0) return Outcome.Held;
        observation.Found = string.Join(',', wrong.Select(p => $"{p.Profile.ToString().ToLowerInvariant()}={(p.Enabled ? "on" : "off")}"));
        foreach (FirewallProfileState p in wrong)
        {
            bool wanted = want.For(p.Profile);
            firewall.SetProfile(p.Profile, wanted, p.DefaultInbound, p.DefaultOutbound);
            log($"Enforcement: turned the {p.Profile} firewall profile {(wanted ? "on" : "off")}.");
        }
        return firewall.Read().Profiles.All(p => p.Enabled == want.For(p.Profile)) ? Outcome.Corrected : Outcome.Failed;
    }

    /// <summary>
    /// Forces USB selective suspend off or on. It acts only when the current state can be read and differs, so an unreadable setting never
    /// thrashes; unreadable before or after the write is unknown, never reported as held.
    /// </summary>
    private Outcome EnsureUsb(bool off, Observation observation)
    {
        if (usb.SuspendOff() is not { } current) return Outcome.Unknown;
        if (current == off) return Outcome.Held;
        observation.Found = $"suspendOff={current.ToString().ToLowerInvariant()}";
        usb.SetSuspendOff(off);
        log($"Enforcement: set USB selective suspend {(off ? "off" : "on")}.");
        return usb.SuspendOff() switch { { } now when now == off => Outcome.Corrected, null => Outcome.Unknown, _ => Outcome.Failed };
    }
}

using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Writes;

namespace Cabinet.Agent.Core.Services;

/// <summary>
/// The broker's enforcement put-back (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). Every tick it reads the held
/// policy — resolved from the last signed document the broker verified, so it keeps enforcing even while the server is unreachable —
/// and puts back any enforced standard that has drifted: a kept-disabled service re-disabled (and stopped), the firewall profiles set
/// as the policy says, and USB selective suspend forced off or on. Keeping the watched services running is the existing
/// <see cref="ServiceWatcher"/>'s job and is not repeated here. Each put-back is recorded in the <see cref="EnforcementJournal"/>, from
/// which the network service reports it; the revision held is recorded there too, for the heartbeat acknowledgement.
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
        // broker returns before it compares anything, so no correction is journalled and no repeated-correction alert can be raised. The
        // revision held is still acknowledged, and the hold resumes the moment read-only is turned off. The console still shows what the
        // cabinet reports of its own state where it already does (its firewall profiles, and the services and power reads).
        bool readOnlyNow;
        try { readOnlyNow = readOnly(); }
        catch (Exception e) { log($"Enforcement: read-only could not be read ({e.GetType().Name}); nothing enforced this time."); return; }
        if (readOnlyNow) return;

        DateTimeOffset now = clock.GetUtcNow();
        foreach (string name in held.KeepDisabled)
            Correct("services.disabled", revision, now, () => EnsureDisabled(name), name);
        if (held.Firewall is { } want)
            Correct("firewall.policy", revision, now, () => EnsureFirewall(want), null);
        if (held.UsbSuspendOff is { } off)
            Correct("usb.suspendOff", revision, now, () => EnsureUsb(off), null);
    }

    /// <summary>Runs one category's put-back and, if it changed something, records the correction. One category failing never stops the rest.</summary>
    private void Correct(string category, string revision, DateTimeOffset now, Func<bool> act, string? detail)
    {
        try
        {
            if (act()) journal.Append(category, revision, now);
        }
        catch (ServiceControlException e)
        {
            log($"Enforcement {category}{(detail is null ? "" : $" ({detail})")}: Windows refused the change (error {e.Code}); will try again.");
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            log($"Enforcement {category}: {e.GetType().Name}: {OperationRunner.Truncate(e.Message)}");
        }
    }

    /// <summary>Keeps a service disabled: its start type set to Disabled and, if it is running, stopped. The refused list is never touched.</summary>
    private bool EnsureDisabled(string name)
    {
        if (ServiceRules.IsRefused(name)) return false;
        string? key = services.KeyName(name);
        if (key is null || ServiceRules.IsRefused(key)) return false;
        if (services.Query(key) is not { } facts) return false;
        bool acted = false;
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
        return acted;
    }

    /// <summary>Sets each firewall profile on or off as the policy says, keeping its default actions. One correction covers the whole change.</summary>
    private bool EnsureFirewall(FirewallProfileSwitches want)
    {
        bool acted = false;
        foreach (FirewallProfileState p in firewall.Read().Profiles)
        {
            bool wanted = want.For(p.Profile);
            if (p.Enabled != wanted)
            {
                firewall.SetProfile(p.Profile, wanted, p.DefaultInbound, p.DefaultOutbound);
                acted = true;
                log($"Enforcement: turned the {p.Profile} firewall profile {(wanted ? "on" : "off")}.");
            }
        }
        return acted;
    }

    /// <summary>Forces USB selective suspend off or on. It acts only when the current state can be read and differs, so an unreadable setting never thrashes.</summary>
    private bool EnsureUsb(bool off)
    {
        if (usb.SuspendOff() is not { } current || current == off) return false;
        usb.SetSuspendOff(off);
        log($"Enforcement: set USB selective suspend {(off ? "off" : "on")}.");
        return true;
    }
}

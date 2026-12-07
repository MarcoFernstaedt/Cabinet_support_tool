using Cabinet.Agent.Core.Monitoring;

namespace Cabinet.Agent.Core.Services;

/// <summary>One put-back the broker made, as the network service reads it to report a correction (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)").</summary>
public readonly record struct EnforcementCorrection(long Seq, string Category, string Revision, DateTimeOffset At, bool Failed = false);

/// <summary>
/// The broker's record of the enforcement policy it is holding and the corrections it has made, kept in a file in the broker's own
/// folder (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). The broker writes it; the network service reads it — the same
/// one-way channel as the firewall journal (<see cref="Cabinet.Agent.Core.Writes.FirewallStore"/>), because the broker never opens a
/// network connection. The network service reports the held revision in the heartbeat (the acknowledgement) and turns each new
/// correction into an event. Nothing here is trusted as instruction: the broker only ever enforces what the signed policy says.
/// </summary>
public sealed class EnforcementJournal(StateFile<EnforcementJournal.Log> store)
{
    /// <summary>The most corrections kept; older ones drop off once reported, so this only bounds the file.</summary>
    public const int Keep = 200;

    public sealed class Entry
    {
        public long Seq { get; set; }
        public string Category { get; set; } = "";
        public string Revision { get; set; } = "";
        public DateTimeOffset At { get; set; }
        /// <summary>True when the put-back was refused or did not hold; false (and absent in older files) for a correction that held.</summary>
        public bool Failed { get; set; }
    }

    public sealed class Log
    {
        /// <summary>The next sequence number to hand out; corrections are ordered by it, never by their timestamp. One-based, so 0 is "nothing reported yet".</summary>
        public long Next { get; set; } = 1;
        /// <summary>The revision the broker is holding now, or null when it holds nothing.</summary>
        public string? HeldRevision { get; set; }
        public List<Entry> Items { get; set; } = [];
    }

    private readonly object _gate = new();

    /// <summary>The revision the broker is holding now (the network service's acknowledgement), or null when none is held or the file cannot be read.</summary>
    public string? HeldRevision
    {
        get { lock (_gate) return store.Load().HeldRevision; }
    }

    /// <summary>Broker: records the revision now held; writes only when it changed, so a steady policy never rewrites the file.</summary>
    public void SetHeld(string? revision)
    {
        lock (_gate)
        {
            Log log = store.Load();
            if (log.HeldRevision == revision) return;
            log.HeldRevision = revision;
            store.Save(log);
        }
    }

    /// <summary>
    /// At most one correction, and one failure, per category is recorded in this long. The broker still puts a drifted standard back on every check; this
    /// only bounds what is reported, because something fighting the policy (a group policy, another tool) would otherwise turn a check
    /// every 30 seconds into thousands of events a day per cabinet against the server's 10 GB SQL Server Express ceiling. An hour still
    /// reports a standard that cannot be held within the hour, and every hour after while it still fails.
    /// </summary>
    public static readonly TimeSpan ReportEvery = TimeSpan.FromHours(1);

    /// <summary>
    /// Broker: records one correction or failure, oldest entries dropping off beyond <see cref="Keep"/>; nothing is recorded when the same
    /// category with the same outcome was recorded less than <see cref="ReportEvery"/> before (or after, if the clock went back by less than that). Returns whether it was recorded.
    /// </summary>
    public bool Append(string category, string revision, DateTimeOffset at, bool failed = false)
    {
        lock (_gate)
        {
            Log log = store.Load();
            if (log.Items.Any(i => i.Category == category && i.Failed == failed && (at - i.At).Duration() < ReportEvery)) return false;
            log.Items.Add(new Entry { Seq = log.Next++, Category = category, Revision = revision, At = at, Failed = failed });
            if (log.Items.Count > Keep) log.Items.RemoveRange(0, log.Items.Count - Keep);
            store.Save(log);
            return true;
        }
    }

    /// <summary>Network service: the corrections with a sequence number greater than <paramref name="afterSeq"/>, oldest first.</summary>
    public IReadOnlyList<EnforcementCorrection> Since(long afterSeq)
    {
        lock (_gate)
            return store.Load().Items.Where(i => i.Seq > afterSeq).OrderBy(i => i.Seq)
                .Select(i => new EnforcementCorrection(i.Seq, i.Category, i.Revision, i.At, i.Failed)).ToList();
    }
}

using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Configuration;
using Cabinet.Agent.Core.Helpers;

namespace Cabinet.Agent.Core.Monitoring;

/// <summary>Where the monitors read from. Each source is optional; a missing one turns that monitor off.</summary>
public sealed class MonitorSources
{
    public Func<CancellationToken, Task<IReadOnlyList<DeviceFacts>>>? Devices { get; init; }
    public Func<CancellationToken, Task<DiskSmartOutput>>? Drives { get; init; }
    public Func<CancellationToken, Task<FirewallStateOutput>>? Firewall { get; init; }
    /// <summary>The allowed logs present on this cabinet.</summary>
    public Func<CancellationToken, Task<IReadOnlyList<string>>>? Logs { get; init; }
    public Func<EventlogQueryParams, CancellationToken, Task<EventlogQueryOutput>>? Query { get; init; }
    /// <summary>The platform command whose change left the firewall with this fingerprint (from the broker's journal).</summary>
    public Func<string, Guid?>? PlatformFirewallChange { get; init; }
    /// <summary>
    /// The broker's service watcher: hands it the list of services to keep running (null: only asks) and returns their status.
    /// The broker does the restarting; this side only reports what changed.
    /// </summary>
    public Func<IReadOnlyList<string>?, CancellationToken, Task<IReadOnlyList<WatchedServiceStatus>>>? Watch { get; init; }
    /// <summary>
    /// The broker's enforcement corrections (§5.4): given the last sequence number this side reported, the put-backs the broker has
    /// made since, oldest first. The broker does the enforcing and records them; this side only turns each one into an event.
    /// </summary>
    public Func<long, IReadOnlyList<Services.EnforcementCorrection>>? EnforcementCorrections { get; init; }
    /// <summary>The configuration collector (docs/spec/15-baselines-and-config.md): every category, from the same read operations a technician would run.</summary>
    public Func<CancellationToken, Task<ConfigSnapshotOutput>>? Config { get; init; }
    /// <summary>The network category alone, for the look that follows a network change (<see cref="MonitorHost.NetworkChanged"/>).</summary>
    public Func<CancellationToken, Task<ConfigSnapshotOutput>>? NetworkConfig { get; init; }
    /// <summary>crash.list, for the new-dump monitor.</summary>
    public Func<CancellationToken, Task<CrashListOutput>>? Dumps { get; init; }
    /// <summary>boot.history over the last two days, for the short-uptime monitor.</summary>
    public Func<CancellationToken, Task<BootHistoryOutput>>? Boots { get; init; }
}

public sealed class MonitorIntervals
{
    public TimeSpan Scanner { get; init; } = TimeSpan.FromSeconds(60);
    public TimeSpan EventLogs { get; init; } = TimeSpan.FromMinutes(2);
    public TimeSpan FirstEventLogLook { get; init; } = TimeSpan.FromSeconds(30);
    public TimeSpan FirewallLog { get; init; } = TimeSpan.FromSeconds(60);
    public TimeSpan FirewallFull { get; init; } = TimeSpan.FromMinutes(5);
    public TimeSpan Drives { get; init; } = TimeSpan.FromDays(1);
    public TimeSpan FirstDriveCheck { get; init; } = TimeSpan.FromMinutes(10);
    public TimeSpan WatchedServices { get; init; } = TimeSpan.FromSeconds(60);
    /// <summary>How often the configuration is collected; only categories that changed are sent (and every category once a day).</summary>
    public TimeSpan Config { get; init; } = TimeSpan.FromMinutes(15);
    public TimeSpan FirstConfigLook { get; init; } = TimeSpan.FromSeconds(90);
    /// <summary>
    /// After Windows reports a network change, the network is looked at once it has been quiet this long, so a link that drops and
    /// comes back within it reports nothing.
    /// </summary>
    public TimeSpan NetworkSettle { get; init; } = TimeSpan.FromSeconds(60);
    /// <summary>The least time between two looks that follow network changes, so a site-wide blip cannot become a burst of uploads.</summary>
    public TimeSpan NetworkLookGap { get; init; } = TimeSpan.FromMinutes(5);
    /// <summary>New crash dumps and short uptimes. The first look comes soon after start, when a crash that just happened is most useful.</summary>
    public TimeSpan Crashes { get; init; } = TimeSpan.FromMinutes(5);
    public TimeSpan FirstCrashLook { get; init; } = TimeSpan.FromSeconds(60);
}

/// <summary>
/// Runs the background monitors (docs/spec/04-agent-spec.md) and puts what they find
/// in the event queue. Monitors only read: none of them can change the cabinet, and
/// none takes instructions from the server beyond the data in <see cref="MonitorSettings"/>.
/// </summary>
public sealed class MonitorHost(MonitorSources sources, MonitorSettings settings, EventQueue queue, string? stateDir, TimeProvider clock,
    Action<string> log, MonitorIntervals? intervals = null, ConfigQueue? configQueue = null)
{
    private readonly MonitorIntervals _every = intervals ?? new MonitorIntervals();
    private readonly ScannerWatch _scanner = new();
    private readonly SemaphoreSlim _firewallNow = new(0, 1);
    private readonly SemaphoreSlim _networkChanged = new(0, 1);

    private volatile FirewallProfileSwitches? _firewallProfiles;

    /// <summary>Each firewall profile on or off as the watcher last saw it; null until it has looked once. Sent with every heartbeat.</summary>
    public FirewallProfileSwitches? FirewallProfiles => _firewallProfiles;
    /// <summary>Called when the firewall profile switches differ from the last ones read (not on the first read), whoever changed them.</summary>
    public Action? FirewallProfilesChanged { get; set; }

    private readonly object _drivesGate = new();
    private IReadOnlyList<DriveSmart>? _drivesToSend;

    /// <summary>The drives as the daily check last saw them, until a heartbeat that carried them has been accepted (<see cref="DrivesSent"/>).</summary>
    public IReadOnlyList<DriveSmart>? PeekDriveSnapshot()
    {
        lock (_drivesGate) return _drivesToSend;
    }

    /// <summary>The server accepted a heartbeat that carried this report: it is not sent again. A newer report that arrived meanwhile is kept.</summary>
    public void DrivesSent(IReadOnlyList<DriveSmart> sent)
    {
        lock (_drivesGate) if (ReferenceEquals(_drivesToSend, sent)) _drivesToSend = null;
    }

    /// <summary>Looks at the firewall now instead of waiting (after a platform change, so it is attributed promptly).</summary>
    public void FirewallNow()
    {
        try { if (_firewallNow.CurrentCount == 0) _firewallNow.Release(); } catch (SemaphoreFullException) { }
    }

    /// <summary>Windows reported a network change: the network is looked at again once it settles (see <see cref="MonitorIntervals.NetworkSettle"/>).</summary>
    public void NetworkChanged()
    {
        try { if (_networkChanged.CurrentCount == 0) _networkChanged.Release(); } catch (SemaphoreFullException) { }
    }

    private string? State(string name) => stateDir is null ? null : Path.Combine(stateDir, name);

    public Task RunAsync(CancellationToken token)
    {
        var loops = new List<Task>();
        if (sources.Devices is not null) loops.Add(Loop("scanner", _every.Scanner, TimeSpan.Zero, ScannerOnceAsync, token));
        if (sources.Logs is not null && sources.Query is not null)
        {
            var watch = new EventLogWatch(new StateFile<EventLogWatch.State>(State("eventlog-bookmarks.json")), sources.Query);
            loops.Add(Loop("event logs", _every.EventLogs, _every.FirstEventLogLook, t => EventLogsOnceAsync(watch, t), token));
            var changes = new ChangeWatch(new StateFile<EventLogWatch.State>(State("change-bookmarks.json")), sources.Query);
            loops.Add(Loop("system changes", _every.EventLogs, _every.FirstEventLogLook, t => ChangesOnceAsync(changes, t), token));
        }
        if (sources.Firewall is not null)
        {
            var watch = new FirewallWatch(new StateFile<FirewallWatch.State>(State("firewall-state.json")), sources.PlatformFirewallChange);
            loops.Add(FirewallLoopAsync(watch, token));
            if (sources.Query is not null)
            {
                var changes = new EventLogWatchForIds(new StateFile<EventLogWatch.State>(State("firewall-log-bookmark.json")), sources.Query);
                loops.Add(Loop("firewall log", _every.FirewallLog, TimeSpan.FromSeconds(20), async t =>
                {
                    if (await changes.AnyNewAsync(FirewallWatch.FirewallLog, FirewallWatch.ChangeEventIds, clock.GetUtcNow(), t).ConfigureAwait(false))
                        _firewallNow.Release();
                }, token));
            }
        }
        if (sources.Drives is not null)
        {
            var watch = new DriveWatch(new StateFile<DriveWatch.State>(State("drive-health.json")));
            loops.Add(Loop("drive health", _every.Drives, _every.FirstDriveCheck, t => DrivesOnceAsync(watch, t), token));
        }
        if (sources.Watch is not null)
        {
            var reporter = new Services.ServiceWatchReporter(new StateFile<Services.ServiceWatchReporter.Seen>(State("service-watch-reported.json")), clock);
            loops.Add(Loop("watched services", _every.WatchedServices, TimeSpan.FromSeconds(5), t => WatchedServicesOnceAsync(reporter, t), token));
        }
        if (sources.EnforcementCorrections is not null)
        {
            var store = new StateFile<EnforcementReported>(State("enforcement-reported.json"));
            loops.Add(Loop("enforcement corrections", _every.WatchedServices, TimeSpan.FromSeconds(7), t => { EnforcementCorrectionsOnce(store); return Task.CompletedTask; }, token));
        }
        if (sources.Config is not null && configQueue is not null)
        {
            var watch = new ConfigWatch(new StateFile<ConfigWatch.State>(State("config-state.json")), configQueue, clock, log);
            // A snapshot the server refused is looked at again next time instead of being taken as sent.
            configQueue.Discarded += watch.Forget;
            // Cabinets do not all look at the same moment: the first look is spread over a minute.
            TimeSpan first = _every.FirstConfigLook + TimeSpan.FromMilliseconds(Random.Shared.Next(0, (int)Math.Max(1, Math.Min(60_000, _every.Config.TotalMilliseconds / 4))));
            loops.Add(Loop("configuration", _every.Config, first, async t =>
            {
                int queued = watch.Observe(await sources.Config(t).ConfigureAwait(false));
                if (queued > 0) log($"Configuration: {queued} categor{(queued == 1 ? "y" : "ies")} queued for the server.");
            }, token));
            if (sources.NetworkConfig is not null) loops.Add(NetworkChangeLoopAsync(watch, sources.NetworkConfig, token));
        }
        if (sources.Dumps is not null)
        {
            var watch = new DumpWatch(new StateFile<DumpWatch.State>(State("crash-dumps-seen.json")));
            loops.Add(Loop("crash dumps", _every.Crashes, _every.FirstCrashLook, t => DumpsOnceAsync(watch, t), token));
        }
        if (sources.Boots is not null)
        {
            var watch = new UptimeWatch(new StateFile<UptimeWatch.State>(State("short-uptime.json")));
            loops.Add(Loop("short uptimes", _every.Crashes, _every.FirstCrashLook, t => BootsOnceAsync(watch, t), token));
        }
        settings.Changed += () => log("New scanner settings from the console; the scanner watcher uses them from its next look.");
        return Task.WhenAll(loops);
    }

    private IReadOnlyList<string>? _watchSent;

    /// <summary>
    /// Hands the broker the watch list when it changed (and every look while the broker has not confirmed it), then turns
    /// what the broker reports into service events.
    /// </summary>
    public async Task WatchedServicesOnceAsync(Services.ServiceWatchReporter reporter, CancellationToken token)
    {
        IReadOnlyList<string> wanted = settings.WatchedServices;
        bool send = _watchSent is null || !_watchSent.SequenceEqual(wanted, StringComparer.OrdinalIgnoreCase);
        var statuses = await sources.Watch!(send ? wanted : null, token).ConfigureAwait(false);
        if (send) _watchSent = wanted;
        foreach (var e in reporter.Observe(statuses))
        {
            log($"Watched service {e.Detail!.Fields!["service"]}: {e.Detail.Fields["change"]}.");
            Add(e);
        }
    }

    /// <summary>
    /// Turns each new broker enforcement put-back into a correction event (§5.4), keeping the last sequence number reported so a
    /// restart never sends the same one twice. The event id is derived from the correction, so the queue drops a duplicate anyway.
    /// </summary>
    public void EnforcementCorrectionsOnce(StateFile<EnforcementReported> store)
    {
        EnforcementReported seen = store.Load();
        long last = seen.LastSeq;
        bool any = false;
        foreach (Services.EnforcementCorrection c in sources.EnforcementCorrections!(last))
        {
            var fields = new Dictionary<string, string>
            {
                ["category"] = c.Category, ["revision"] = c.Revision, ["outcome"] = c.Failed ? "failed" : "corrected",
            };
            Add(new AgentEvent
            {
                EventId = EventIds.For($"enforcement|{c.Category}|{c.Revision}|{c.Seq}"),
                Kind = EventKind.Enforcement, OccurredAt = c.At, SeverityHint = c.Failed ? SeverityHint.Major : SeverityHint.Minor,
                Detail = new EventDetail
                {
                    Message = c.Failed ? $"The agent could not put back an enforced standard ({c.Category})." : $"The agent put back an enforced standard ({c.Category}).",
                    Fields = fields,
                },
            });
            log($"Enforcement: {(c.Failed ? "could not put back" : "put back")} {c.Category} (revision {EventText.ShortText(c.Revision, 12)}).");
            if (c.Seq > seen.LastSeq) { seen.LastSeq = c.Seq; any = true; }
        }
        if (any) store.Save(seen);
    }

    /// <summary>One drive check: the warnings go to the queue, and the whole report is kept for the next heartbeat to send once.</summary>
    public async Task DrivesOnceAsync(DriveWatch watch, CancellationToken token)
    {
        var output = await sources.Drives!(token).ConfigureAwait(false);
        lock (_drivesGate) _drivesToSend = output.Drives.Take(32).ToList();
        foreach (var e in watch.Check(output, clock.GetUtcNow())) Add(e);
    }

    /// <summary>One look for new crash dumps, for tests and the harness.</summary>
    public async Task DumpsOnceAsync(DumpWatch watch, CancellationToken token)
    {
        foreach (var e in watch.Check(await sources.Dumps!(token).ConfigureAwait(false), clock.GetUtcNow()))
        {
            log($"New crash dump: {e.Detail.Fields!["dump"]}.");
            Add(e);
        }
    }

    /// <summary>One look for short uptimes, for tests and the harness.</summary>
    public async Task BootsOnceAsync(UptimeWatch watch, CancellationToken token)
    {
        foreach (var e in watch.Check(await sources.Boots!(token).ConfigureAwait(false), clock.GetUtcNow()))
        {
            log($"Short uptime: {e.Detail.Fields!["ranSeconds"]} seconds before the start at {e.Detail.Fields["startedAt"]}.");
            Add(e);
        }
    }

    /// <summary>One look at the scanner, for tests and the harness.</summary>
    public async Task ScannerOnceAsync(CancellationToken token)
    {
        // A client that uses no scanner: nothing is looked for, so nothing is reported about one.
        if (!settings.ScannerWatched) return;
        var devices = await sources.Devices!(token).ConfigureAwait(false);
        if (_scanner.Observe(settings.ScannerHardwareIds, devices, clock.GetUtcNow()) is { } e)
        {
            log($"Fingerprint scanner: {e.Device!.State.ToString().ToLowerInvariant()}.");
            Add(e);
        }
    }

    /// <summary>One look for system changes (updates, drivers, services, software, boots), for tests and the harness.</summary>
    public async Task ChangesOnceAsync(ChangeWatch watch, CancellationToken token)
    {
        foreach (string name in new[] { "System", "Application" })
        {
            try { foreach (var e in await watch.CheckAsync(name, clock.GetUtcNow(), token).ConfigureAwait(false)) Add(e); }
            catch (Exception ex) when (ex is not OperationCanceledException) { log($"Could not read system changes from {name}: {ex.GetType().Name}."); }
        }
    }

    private async Task EventLogsOnceAsync(EventLogWatch watch, CancellationToken token)
    {
        foreach (string name in await sources.Logs!(token).ConfigureAwait(false))
        {
            try { foreach (var e in await watch.CheckAsync(name, clock.GetUtcNow(), token).ConfigureAwait(false)) Add(e); }
            catch (OperationFailedException) { } // a log that cannot be read now is tried again next time
        }
    }

    private async Task FirewallLoopAsync(FirewallWatch watch, CancellationToken token)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(10), clock, token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
        while (!token.IsCancellationRequested)
        {
            try
            {
                FirewallStateOutput state = await sources.Firewall!(token).ConfigureAwait(false);
                var switches = new FirewallProfileSwitches
                {
                    Domain = state.Profiles.Any(p => p.Profile == FirewallProfile.Domain && p.Enabled),
                    Private = state.Profiles.Any(p => p.Profile == FirewallProfile.Private && p.Enabled),
                    Public = state.Profiles.Any(p => p.Profile == FirewallProfile.Public && p.Enabled),
                };
                FirewallProfileSwitches? before = _firewallProfiles;
                _firewallProfiles = switches;
                if (before is not null && before != switches) FirewallProfilesChanged?.Invoke();
                if (watch.Check(state, clock.GetUtcNow()) is { } e)
                {
                    log(e.CommandId is { } cmd ? $"The firewall configuration changed through the platform (command {cmd})." : "The firewall configuration changed outside the platform.");
                    Add(e);
                }
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
            catch (Exception e) { log($"Monitor firewall: {e.GetType().Name}: {OperationRunner.Truncate(e.Message)}"); }
            try { await _firewallNow.WaitAsync(_every.FirewallFull, token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
        }
    }

    /// <summary>
    /// One network look per settled change: waits for a change, then until the network has been quiet for the settle time, then looks
    /// (only a changed network is queued, as on the regular look), then keeps the gap before the next. A change during the gap is
    /// looked at when it ends.
    /// </summary>
    private async Task NetworkChangeLoopAsync(ConfigWatch watch, Func<CancellationToken, Task<ConfigSnapshotOutput>> network, CancellationToken token)
    {
        while (!token.IsCancellationRequested)
        {
            try
            {
                await _networkChanged.WaitAsync(token).ConfigureAwait(false);
                while (await _networkChanged.WaitAsync(_every.NetworkSettle, token).ConfigureAwait(false)) { }
            }
            catch (OperationCanceledException) { return; }
            try
            {
                if (watch.Observe(await network(token).ConfigureAwait(false)) > 0) log("Configuration: the network changed and was queued for the server.");
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
            catch (Exception e) { log($"Monitor network change: {e.GetType().Name}: {OperationRunner.Truncate(e.Message)}"); }
            try { await Task.Delay(_every.NetworkLookGap, clock, token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
        }
    }

    private void Add(AgentEvent e)
    {
        if (!queue.Enqueue(e) && e.Kind != EventKind.Error) log($"A {e.Kind} event did not match its contract and was not queued.");
    }

    private async Task Loop(string name, TimeSpan every, TimeSpan first, Func<CancellationToken, Task> once, CancellationToken token)
    {
        try { await Task.Delay(first, clock, token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
        bool failing = false;
        while (!token.IsCancellationRequested)
        {
            try
            {
                await once(token).ConfigureAwait(false);
                failing = false;
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
            catch (Exception e)
            {
                // A monitor that fails keeps trying; it is reported once, not on every attempt.
                if (!failing) log($"Monitor {name}: {e.GetType().Name}: {OperationRunner.Truncate(e.Message)}");
                failing = true;
            }
            try { await Task.Delay(every, clock, token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
        }
    }
}

/// <summary>What the enforcement-correction reporter has already turned into events, so a restart never reports a put-back twice.</summary>
public sealed class EnforcementReported
{
    public long LastSeq { get; set; }
}

/// <summary>Whether a log has new entries with given event IDs since the last look (any level).</summary>
public sealed class EventLogWatchForIds(StateFile<EventLogWatch.State> store, Func<EventlogQueryParams, CancellationToken, Task<EventlogQueryOutput>> query)
{
    public async Task<bool> AnyNewAsync(string log, IReadOnlyList<int> ids, DateTimeOffset now, CancellationToken token)
    {
        var state = store.Load();
        state.Logs.TryGetValue(log, out var mark);
        var output = await query(new EventlogQueryParams
        {
            Log = log, EventIds = ids, From = mark is null ? now : mark.Time - TimeSpan.FromMinutes(5), PageSize = 20,
        }, token).ConfigureAwait(false);
        var newer = output.Entries.Where(e => mark is null || e.RecordId > mark.RecordId).ToList();
        if (newer.Count > 0 || mark is null)
        {
            state.Logs[log] = newer.Count > 0
                ? new EventLogWatch.Bookmark { RecordId = newer.Max(e => e.RecordId), Time = newer.Max(e => e.Time) }
                : new EventLogWatch.Bookmark { RecordId = 0, Time = now };
            store.Save(state);
        }
        return newer.Count > 0 && mark is not null;
    }
}

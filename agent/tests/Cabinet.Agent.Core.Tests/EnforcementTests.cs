using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Monitoring;
using Cabinet.Agent.Core.Services;
using Cabinet.Agent.Core.Writes;

namespace Cabinet.Agent.Core.Tests;

/// <summary>A USB selective-suspend control in memory: the test sets what it reads and sees what the watcher set.</summary>
public sealed class FakeUsb : IUsbSuspend
{
    /// <summary>What a read returns: true = off on both sources, false = on, null = cannot be read.</summary>
    public bool? Current;
    public List<bool> Sets { get; } = [];
    public bool? SuspendOff() => Current;
    /// <summary>Like a power policy that wins: the call succeeds, the setting reads back unchanged.</summary>
    public bool IgnoreSet;
    /// <summary>Like a power source that stops answering: the call succeeds, then the setting cannot be read.</summary>
    public bool UnreadableAfterSet;
    public void SetSuspendOff(bool off) { Sets.Add(off); if (UnreadableAfterSet) Current = null; else if (!IgnoreSet) Current = off; }
}

/// <summary>Signs enforcement policies with a throwaway list-signing key, the way the Admin ceremony does.</summary>
public sealed class EnforcementSigner : IDisposable
{
    public ECDsa Key { get; } = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    public string KeyId => Convert.ToHexString(SHA256.HashData(Key.ExportSubjectPublicKeyInfo())).ToLowerInvariant();

    public EnforcementPolicyTrust Trust => new(new ApprovedListKeys
    {
        Version = 1,
        Keys = [new ApprovedListKey { KeyId = KeyId, Name = "Test", PublicKey = Convert.ToBase64String(Key.ExportSubjectPublicKeyInfo()) }],
    });

    public EnforcementPolicySignature Sign(byte[] bytes, ECDsa? by = null) => new()
    {
        KeyId = KeyId, Algorithm = EnforcementPolicyTrust.Algorithm,
        Signature = Convert.ToBase64String((by ?? Key).SignData(bytes, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence)),
    };

    public SignedEnforcementPolicy Signed(byte[] bytes, ECDsa? by = null) => new() { Document = Convert.ToBase64String(bytes), Signature = Sign(bytes, by) };

    public void Dispose() => Key.Dispose();
}

/// <summary>
/// The enforcement engine's agent half (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"): the Admin-signed policy's
/// check before the broker obeys, resolving it to only the held standards with the safeguards, the broker's put-back of each
/// enforced category, and the journal the network service reads for the acknowledgement and the correction events.
/// </summary>
public class EnforcementTests
{
    private const string Rev = "9b74c9897bac770ffc029102a200c5de1cb9d5f6b2f3d2b2f5e8a1c0d3e4f5a6";
    private const string OtherCabinet = "11111111-2222-4333-8444-555555555555";

    private static byte[] Document(Guid cabinet, string role, bool sync, string revision, object[] items, string[]? conflicts = null, string issuedAt = "2026-10-06T12:00:00.000Z") =>
        Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new
        {
            product = "mashura-enforcement-policy", cabinetId = cabinet, role, syncCabinet = sync, revision,
            issuedAt, items, conflicts = conflicts ?? [],
        }, ContractJson.Options));

    private static object Disabled(params string[] names) => new { category = "services.disabled", mode = "hold", desired = names };
    private static object Watched(params string[] names) => new { category = "services.watched", mode = "hold", desired = names };
    private static object FirewallAllOff() => new { category = "firewall.policy", mode = "hold", desired = new { domain = false, @private = false, @public = false } };
    private static object UsbOff() => new { category = "usb.suspendOff", mode = "hold", desired = true };

    private static string WriteAnswer(TempDir dir, SignedEnforcementPolicy? signed)
    {
        string file = Path.Combine(dir.Path, "monitor-settings.json");
        new MonitorSettings(file).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signed });
        return file;
    }

    // ---- The signature check (mirrors the server's, and the agent's stricter parse) ----------------------------------

    [Fact]
    public void A_validly_signed_policy_opens_and_is_read_whole()
    {
        using var signer = new EnforcementSigner();
        byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("DisabledSvc"), UsbOff()]);
        EnforcementPolicyTrust.Refusal r = signer.Trust.Open(doc, signer.Sign(doc), out EnforcementPolicyDocument? opened, out string problem);
        Assert.True(r == EnforcementPolicyTrust.Refusal.None, problem);
        Assert.Equal(Fixtures.Cabinet, opened!.CabinetId);
        Assert.Equal(Rev, opened.Revision);
        Assert.Equal(2, opened.Items.Count);
    }

    [Fact]
    public void A_document_that_is_not_an_enforcement_policy_is_refused_even_with_a_good_signature()
    {
        using var signer = new EnforcementSigner();
        // The product of the approved list, validly signed with a list key: refused, so a signature can never be replayed across document kinds.
        byte[] notPolicy = Encoding.UTF8.GetBytes("""{"product":"mashura-approved-list","level":"fleet","scopeId":null,"version":1,"issuedAt":"2026-10-06T12:00:00Z","entries":[]}""");
        Assert.Equal(EnforcementPolicyTrust.Refusal.Document, signer.Trust.Open(notPolicy, signer.Sign(notPolicy), out EnforcementPolicyDocument? opened, out _));
        Assert.Null(opened);
    }

    [Fact]
    public void Hostile_signatures_sizes_and_keys_are_refused_before_the_document_is_read()
    {
        using var signer = new EnforcementSigner();
        byte[] doc = Document(Fixtures.Cabinet, "standalone", false, Rev, []);
        EnforcementPolicySignature good = signer.Sign(doc);
        Assert.Equal(EnforcementPolicyTrust.Refusal.None, signer.Trust.Open(doc, good, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Signature, signer.Trust.Open(doc, good with { Algorithm = "rsa-pss-sha256" }, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Signature, signer.Trust.Open(doc, good with { Signature = "not base64!" }, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Signature, signer.Trust.Open(doc, good with { Signature = Convert.ToBase64String(new byte[8]) }, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Key, signer.Trust.Open(doc, good with { KeyId = new string('0', 64) }, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Document, signer.Trust.Open([], good, out _, out _));
        Assert.Equal(EnforcementPolicyTrust.Refusal.Document, signer.Trust.Open(new byte[EnforcementPolicyTrust.MostBytes + 1], good, out _, out _));
        // A policy signed with a key this agent does not hold for lists is refused.
        using var other = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        Assert.Equal(EnforcementPolicyTrust.Refusal.Signature, signer.Trust.Open(doc, signer.Sign(doc, other), out _, out _));
    }

    // ---- Reading the held policy from the persisted heartbeat answer (the offline hold) ------------------------------

    [Fact]
    public void A_signed_policy_for_this_cabinet_is_held_and_resolved()
    {
        using var dir = new TempDir();
        using var signer = new EnforcementSigner();
        byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("DisabledSvc"), FirewallAllOff(), UsbOff()]);
        var file = new EnforcementPolicyFile(WriteAnswer(dir, signer.Signed(doc)), dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust);
        HeldPolicy held = file.Current;
        Assert.Equal(Rev, held.Revision);
        Assert.Equal(["DisabledSvc"], held.KeepDisabled);
        Assert.NotNull(held.Firewall);
        Assert.False(held.Firewall!.Public);
        Assert.Equal(true, held.UsbSuspendOff);
    }

    [Fact]
    public void A_policy_for_another_cabinet_an_unsigned_one_or_a_bad_signature_holds_nothing()
    {
        using var signer = new EnforcementSigner();
        byte[] mine = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("DisabledSvc")]);
        byte[] other = Document(Guid.Parse(OtherCabinet), "satellite", false, Rev, [Disabled("DisabledSvc")]);
        using (var dir = new TempDir())
            Assert.Null(new EnforcementPolicyFile(WriteAnswer(dir, signer.Signed(other)), dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);
        using (var dir = new TempDir())
            Assert.Null(new EnforcementPolicyFile(WriteAnswer(dir, null), dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);
        using (var dir = new TempDir())
        {
            using var wrongKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            Assert.Null(new EnforcementPolicyFile(WriteAnswer(dir, signer.Signed(mine, wrongKey)), dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);
        }
        // A build with no list key verifies nothing and so holds nothing.
        using (var dir = new TempDir())
            Assert.Null(new EnforcementPolicyFile(WriteAnswer(dir, signer.Signed(mine)), dir.File("held.json"), Fixtures.Cabinet, _ => { },
                new EnforcementPolicyTrust(new ApprovedListKeys { Version = 1, Keys = [] })).Current.Revision);
    }

    [Fact]
    public void An_answer_that_drops_the_enforcement_field_never_lifts_the_hold()
    {
        using var dir = new TempDir();
        using var signer = new EnforcementSigner();
        string answer = Path.Combine(dir.Path, "monitor-settings.json");
        string store = dir.File("held.json");
        byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("DisabledSvc")]);
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signer.Signed(doc) });
        Assert.Equal(Rev, new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);

        // The untrusted network service rewrites the answer with no enforcement field: the broker keeps holding its stored policy.
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = null });
        Assert.Equal(Rev, new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);
    }

    [Fact]
    public void An_older_issued_document_never_replaces_a_newer_held_one()
    {
        using var dir = new TempDir();
        using var signer = new EnforcementSigner();
        string answer = Path.Combine(dir.Path, "monitor-settings.json");
        string store = dir.File("held.json");
        const string newRev = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        byte[] newer = Document(Fixtures.Cabinet, "satellite", false, newRev, [Disabled("NewSvc")], issuedAt: "2026-10-06T12:00:00.000Z");
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signer.Signed(newer) });
        var file = new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust);
        Assert.Equal(newRev, file.Current.Revision);

        // The untrusted network service replays an older-issued document: it verifies, but the broker refuses to go back to it.
        byte[] older = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("OldSvc")], issuedAt: "2026-10-05T12:00:00.000Z");
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signer.Signed(older) });
        Assert.Equal(newRev, file.Current.Revision);
        Assert.Equal(["NewSvc"], file.Current.KeepDisabled);
    }

    [Fact]
    public void The_stored_hold_survives_a_restart_with_no_answer_file()
    {
        using var dir = new TempDir();
        using var signer = new EnforcementSigner();
        string answer = Path.Combine(dir.Path, "monitor-settings.json");
        string store = dir.File("held.json");
        byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Disabled("DisabledSvc")]);
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signer.Signed(doc) });
        Assert.Equal(Rev, new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);

        // A fresh broker with the answer file gone still holds, from its own stored copy.
        File.Delete(answer);
        Assert.Equal(Rev, new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.Revision);
    }

    [Fact]
    public void The_held_watched_list_survives_save_and_reload()
    {
        using var dir = new TempDir();
        using var signer = new EnforcementSigner();
        string answer = Path.Combine(dir.Path, "monitor-settings.json");
        string store = dir.File("held.json");
        byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Watched("BioScanSvc")]);
        new MonitorSettings(answer).Apply(new HeartbeatResponse { ServerTime = Fixtures.Start, Scanner = new HeartbeatScanner { HardwareIds = null }, Enforcement = signer.Signed(doc) });
        Assert.Equal(["BioScanSvc"], new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.KeepRunning);

        File.Delete(answer);
        Assert.Equal(["BioScanSvc"], new EnforcementPolicyFile(answer, store, Fixtures.Cabinet, _ => { }, signer.Trust).Current.KeepRunning);
    }

    [Fact]
    public void The_service_watcher_uses_the_signed_list_and_ignores_the_unsigned_list()
    {
        using var signer = new EnforcementSigner();
        using (var dir = new TempDir())
        {
            string answer = Path.Combine(dir.Path, "monitor-settings.json");
            byte[] doc = Document(Fixtures.Cabinet, "satellite", false, Rev, [Watched("BioScanSvc")]);
            new MonitorSettings(answer).Apply(new HeartbeatResponse
            {
                ServerTime = Fixtures.Start,
                Scanner = new HeartbeatScanner { HardwareIds = null },
                WatchedServices = new HeartbeatWatchedServices { Names = ["NoSuchSvc"] },
                Enforcement = signer.Signed(doc),
            });
            var policy = new EnforcementPolicyFile(answer, dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust);
            var services = new FakeServices();
            services.Services["BioScanSvc"] = (ServiceState.Stopped, ServiceStartType.Automatic);
            var watcher = new ServiceWatcher(services, new StateFile<ServiceWatcher.Saved>(null), new ManualClock(Fixtures.Start), _ => { })
            {
                Approved = () => ApprovedLists.Scanner(),
                Policy = () => policy.Current,
            };
            watcher.Tick();
            Assert.Equal(["start BioScanSvc"], services.Calls);
            Assert.Equal(["BioScanSvc"], watcher.Status().Select(s => s.Name));
        }

        using (var dir = new TempDir())
        {
            string answer = Path.Combine(dir.Path, "monitor-settings.json");
            new MonitorSettings(answer).Apply(new HeartbeatResponse
            {
                ServerTime = Fixtures.Start,
                Scanner = new HeartbeatScanner { HardwareIds = null },
                WatchedServices = new HeartbeatWatchedServices { Names = ["BioScanSvc"] },
            });
            var policy = new EnforcementPolicyFile(answer, dir.File("held.json"), Fixtures.Cabinet, _ => { }, signer.Trust);
            var services = new FakeServices();
            services.Services["BioScanSvc"] = (ServiceState.Stopped, ServiceStartType.Automatic);
            var watcher = new ServiceWatcher(services, new StateFile<ServiceWatcher.Saved>(null), new ManualClock(Fixtures.Start), _ => { })
            {
                Approved = () => ApprovedLists.Scanner(),
                Policy = () => policy.Current,
            };
            watcher.Tick();
            Assert.Empty(services.Calls);
            Assert.Empty(watcher.Status());
        }
    }

    // ---- Resolving a verified document to what the broker holds ------------------------------------------------------

    private static EnforcementItem Item(string category, EnforcementMode mode, object desired) =>
        new() { Category = category, Mode = mode, Desired = JsonSerializer.SerializeToElement(desired, ContractJson.Options) };

    private static EnforcementPolicyDocument Policy(bool sync, IReadOnlyList<EnforcementItem> items, IReadOnlyList<string>? conflicts = null) => new()
    {
        Product = EnforcementPolicyTrust.Product, CabinetId = Fixtures.Cabinet, Role = sync ? "sync" : "satellite",
        SyncCabinet = sync, Revision = Rev, IssuedAt = Fixtures.Start, Items = items, Conflicts = conflicts ?? [],
    };

    [Fact]
    public void Only_hold_items_are_held_and_an_observe_item_is_not()
    {
        HeldPolicy held = EnforcementPolicyFile.Resolve(Policy(false,
        [
            Item("services.disabled", EnforcementMode.Hold, new[] { "DisabledSvc" }),
            Item("services.watched", EnforcementMode.Observe, new[] { "ObservedSvc" }),
            Item("usb.suspendOff", EnforcementMode.Observe, true),
        ]));
        Assert.Equal(["DisabledSvc"], held.KeepDisabled);
        Assert.Null(held.UsbSuspendOff);         // observe-only, never held
    }

    [Fact]
    public void Services_watched_is_held_for_the_service_watcher()
    {
        // services.watched is always kept running by the service watcher, not this engine, so a Hold item for it holds nothing here.
        HeldPolicy held = EnforcementPolicyFile.Resolve(Policy(false, [Item("services.watched", EnforcementMode.Hold, new[] { "RunMe" })]));
        Assert.Equal(Rev, held.Revision);        // the policy is held
        Assert.Empty(held.KeepDisabled);         // but services.watched puts nothing in the broker's hold
        Assert.Equal(["RunMe"], held.KeepRunning);
        Assert.Null(held.Firewall);
        Assert.Null(held.UsbSuspendOff);
    }

    [Fact]
    public void A_sync_cabinet_never_holds_a_kept_disabled_list_and_a_conflict_is_dropped()
    {
        HeldPolicy sync = EnforcementPolicyFile.Resolve(Policy(true, [Item("services.disabled", EnforcementMode.Hold, new[] { "SqlSvc" })]));
        Assert.Empty(sync.KeepDisabled);         // the sync-cabinet safeguard

        // A service named in conflicts (it is both kept running and kept disabled) is never put in the kept-disabled list.
        HeldPolicy conflicted = EnforcementPolicyFile.Resolve(Policy(false,
        [
            Item("services.disabled", EnforcementMode.Hold, new[] { "SharedSvc", "DisableMe" }),
        ], conflicts: ["SharedSvc"]));
        Assert.Equal(["DisableMe"], conflicted.KeepDisabled);
    }

    [Fact]
    public void A_name_in_both_service_lists_is_held_neither_way()
    {
        HeldPolicy held = EnforcementPolicyFile.Resolve(Policy(false,
        [
            Item("services.disabled", EnforcementMode.Hold, new[] { "SharedSvc", "DisableMe" }),
            Item("services.watched", EnforcementMode.Hold, new[] { "SharedSvc", "DeclaredConflictSvc", "RunMe" }),
        ], conflicts: ["DeclaredConflictSvc"]));
        Assert.Equal(["DisableMe"], held.KeepDisabled);
        Assert.Equal(["RunMe"], held.KeepRunning);
    }

    [Fact]
    public void A_sync_cabinet_holds_watched_services_but_not_disabled_services()
    {
        HeldPolicy held = EnforcementPolicyFile.Resolve(Policy(true,
        [
            Item("services.disabled", EnforcementMode.Hold, new[] { "SqlSvc" }),
            Item("services.watched", EnforcementMode.Hold, new[] { "BioScanSvc" }),
        ]));
        Assert.Empty(held.KeepDisabled);
        Assert.Equal(["BioScanSvc"], held.KeepRunning);
    }

    [Fact]
    public void A_malformed_desired_value_drops_that_one_standard_not_the_whole_policy()
    {
        HeldPolicy held = EnforcementPolicyFile.Resolve(Policy(false,
        [
            Item("firewall.policy", EnforcementMode.Hold, "not an object"),
            Item("usb.suspendOff", EnforcementMode.Hold, true),
        ]));
        Assert.Null(held.Firewall);              // the bad one is dropped
        Assert.Equal(true, held.UsbSuspendOff);  // the good one still holds
    }

    // ---- The broker's put-back (with fakes) --------------------------------------------------------------------------

    private static EnforcementWatcher Watcher(FakeServices services, FakeFirewall firewall, FakeUsb usb, HeldPolicy held, EnforcementJournal journal, ManualClock clock, bool readOnly = false) =>
        new(services, firewall, usb, () => held, journal, () => readOnly, clock, _ => { });

    [Fact]
    public void A_kept_disabled_service_is_disabled_and_stopped_then_left_alone()
    {
        var services = new FakeServices();
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["BioScanSvc"] }, journal, clock);

        watcher.Tick();
        Assert.Equal(ServiceStartType.Disabled, services.Services["BioScanSvc"].Start);
        Assert.Equal(ServiceState.Stopped, services.Services["BioScanSvc"].State);
        Assert.Contains("starttype BioScanSvc Disabled", services.Calls);
        Assert.Contains("stop BioScanSvc", services.Calls);
        EnforcementCorrection one = Assert.Single(journal.Since(-1));
        Assert.Equal("services.disabled", one.Category);
        Assert.Equal(Rev, one.Revision);
        Assert.Equal("service=BioScanSvc;startType=Automatic", one.Found);
        Assert.Equal(Rev, journal.HeldRevision);

        // No drift now: a second tick changes nothing and records no new correction.
        services.Calls.Clear();
        watcher.Tick();
        Assert.Empty(services.Calls);
        Assert.Single(journal.Since(-1));
    }

    [Fact]
    public void The_refused_services_are_never_disabled_whatever_the_policy_says()
    {
        var services = new FakeServices();
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        // The agent's own network service and a remote-access service: both are compiled-in refused.
        Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["CabinetAgentNetwork", "TermService"] }, journal, new ManualClock(Fixtures.Start)).Tick();
        Assert.Empty(services.Calls);
        Assert.Empty(journal.Since(-1));
        Assert.Equal(ServiceState.Running, services.Services["CabinetAgentNetwork"].State);
    }

    [Fact]
    public void A_drifted_firewall_is_set_as_the_policy_says_once()
    {
        var firewall = new FakeFirewall(); // every profile starts enabled
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var watcher = Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, new ManualClock(Fixtures.Start));

        watcher.Tick();
        Assert.All(firewall.Profiles.Values, p => Assert.False(p.Enabled));
        EnforcementCorrection correction = Assert.Single(journal.Since(-1));
        Assert.Equal("firewall.policy", correction.Category);
        Assert.Equal("domain=on,private=on,public=on", correction.Found);

        watcher.Tick(); // no drift: no second correction
        Assert.Single(journal.Since(-1));
    }

    [Fact]
    public void Usb_selective_suspend_is_forced_off_only_when_it_can_be_read_and_differs()
    {
        var usb = new FakeUsb { Current = false };     // on now; policy wants it off
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var watcher = Watcher(new FakeServices(), new FakeFirewall(), usb,
            new HeldPolicy { Revision = Rev, UsbSuspendOff = true }, journal, new ManualClock(Fixtures.Start));

        watcher.Tick();
        Assert.Equal([true], usb.Sets);
        EnforcementCorrection correction = Assert.Single(journal.Since(-1));
        Assert.Equal("usb.suspendOff", correction.Category);
        Assert.Equal("suspendOff=false", correction.Found);

        watcher.Tick();                                 // already off: nothing more
        Assert.Single(usb.Sets);

        usb.Current = null;                             // unreadable: never thrash
        watcher.Tick();
        Assert.Single(usb.Sets);
    }

    [Fact]
    public void A_read_only_cabinet_puts_nothing_back_but_still_reports_the_held_revision()
    {
        var services = new FakeServices();
        var firewall = new FakeFirewall();
        var usb = new FakeUsb { Current = false };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(services, firewall, usb, new HeldPolicy
        {
            Revision = Rev, KeepDisabled = ["BioScanSvc"],
            Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false }, UsbSuspendOff = true,
        }, journal, new ManualClock(Fixtures.Start), readOnly: true).Tick();

        // Read-only rejects every write, so nothing is put back and no correction is recorded...
        Assert.Empty(services.Calls);
        Assert.Empty(usb.Sets);
        Assert.All(firewall.Profiles.Values, p => Assert.True(p.Enabled));
        Assert.Empty(journal.Since(-1));
        // ...but the revision the broker holds is still reported for the heartbeat acknowledgement.
        Assert.Equal(Rev, journal.HeldRevision);
    }

    [Fact]
    public void Nothing_is_held_when_the_revision_is_null()
    {
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var services = new FakeServices();
        Watcher(services, new FakeFirewall(), new FakeUsb(), HeldPolicy.None, journal, new ManualClock(Fixtures.Start)).Tick();
        Assert.Empty(services.Calls);
        Assert.Empty(journal.Since(-1));
        Assert.Null(journal.HeldRevision);
    }

    [Fact]
    public void Several_categories_drifting_in_one_tick_each_record_a_correction()
    {
        var services = new FakeServices();
        var firewall = new FakeFirewall();
        var usb = new FakeUsb { Current = false };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(services, firewall, usb, new HeldPolicy
        {
            Revision = Rev, KeepDisabled = ["BioScanSvc", "DisabledSvc"],
            Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false }, UsbSuspendOff = true,
        }, journal, new ManualClock(Fixtures.Start)).Tick();
        // BioScanSvc was running (one correction); DisabledSvc was already disabled+stopped (none); firewall and usb one each.
        var categories = journal.Since(-1).Select(c => c.Category).OrderBy(c => c).ToList();
        Assert.Equal(["firewall.policy", "services.disabled", "usb.suspendOff"], categories);
    }

    // ---- The journal the network service reads -----------------------------------------------------------------------

    [Fact]
    public void The_journal_hands_out_corrections_in_order_and_only_the_new_ones()
    {
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        journal.Append("firewall.policy", Rev, Fixtures.Start);
        journal.Append("usb.suspendOff", Rev, Fixtures.Start);
        IReadOnlyList<EnforcementCorrection> all = journal.Since(0);
        Assert.Equal(["firewall.policy", "usb.suspendOff"], all.Select(c => c.Category));
        Assert.Equal([1, 2], all.Select(c => c.Seq));
        Assert.Equal(["usb.suspendOff"], journal.Since(1).Select(c => c.Category)); // only after the first
        Assert.Empty(journal.Since(2));
    }

    [Fact]
    public void The_journal_found_value_survives_save_and_reload_and_older_entries_have_none()
    {
        using var dir = new TempDir();
        string path = dir.File("enforcement.json");
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(path));
        journal.Append("firewall.policy", Rev, Fixtures.Start, found: "domain=on");
        journal.Append("usb.suspendOff", Rev, Fixtures.Start);

        var reloaded = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(path));
        Assert.Equal(["domain=on", null], reloaded.Since(0).Select(c => c.Found));
    }

    [Fact]
    public void Something_fighting_the_policy_is_put_back_every_check_but_reported_once_an_hour_per_category()
    {
        var firewall = new FakeFirewall(); // every profile starts enabled; the policy wants them off
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, clock);

        // A group policy turns the firewall back on before every check for 59 minutes: each check puts it back, one correction is reported.
        for (int i = 0; i < 119; i++)
        {
            foreach (var k in firewall.Profiles.Keys.ToList()) firewall.Profiles[k] = firewall.Profiles[k] with { Enabled = true };
            watcher.Tick();
            Assert.All(firewall.Profiles.Values, p => Assert.False(p.Enabled));
            clock.Advance(EnforcementWatcher.CheckEvery);
        }
        Assert.Single(journal.Since(-1));

        // An hour after the first, the next put-back is reported again.
        clock.Advance(TimeSpan.FromMinutes(1));
        foreach (var k in firewall.Profiles.Keys.ToList()) firewall.Profiles[k] = firewall.Profiles[k] with { Enabled = true };
        watcher.Tick();
        Assert.Equal(2, journal.Since(-1).Count);
        Assert.All(journal.Since(-1), c => Assert.Equal("domain=on,private=on,public=on", c.Found));
    }

    [Fact]
    public void The_journal_reports_each_category_on_its_own_and_survives_the_clock_going_back()
    {
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Assert.True(journal.Append("firewall.policy", Rev, Fixtures.Start));
        Assert.True(journal.Append("usb.suspendOff", Rev, Fixtures.Start));                       // another category is not held back
        Assert.False(journal.Append("firewall.policy", Rev, Fixtures.Start.AddMinutes(59)));
        Assert.False(journal.Append("firewall.policy", Rev, Fixtures.Start.AddMinutes(-30)));      // a small step back is still inside the hour
        Assert.True(journal.Append("firewall.policy", Rev, Fixtures.Start.AddDays(-1)));          // a clock set a day back is not stuck for a day
        Assert.True(journal.Append("firewall.policy", Rev, Fixtures.Start.AddHours(1)));
        Assert.Equal(4, journal.Since(-1).Count);
    }

    [Fact]
    public void A_put_back_windows_refuses_is_recorded_as_a_failure()
    {
        var firewall = new FakeFirewall { ProfileFails = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, new ManualClock(Fixtures.Start)).Tick();
        EnforcementCorrection one = Assert.Single(journal.Since(-1));
        Assert.Equal("firewall.policy", one.Category);
        Assert.True(one.Failed);
    }

    [Fact]
    public void A_put_back_that_reads_back_wrong_is_a_failure_and_one_that_holds_again_is_reported_at_once()
    {
        var firewall = new FakeFirewall { ProfileIgnored = true }; // a group policy wins
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, clock);

        watcher.Tick();
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick(); // still failing: not reported twice inside the hour
        Assert.True(Assert.Single(journal.Since(-1)).Failed);

        // The group policy is removed: the next put-back holds and is reported straight away, so the server can close its alert.
        firewall.ProfileIgnored = false;
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.Equal([true, false], journal.Since(-1).Select(c => c.Failed));
    }

    [Fact]
    public void A_service_that_will_not_stay_disabled_is_a_failure()
    {
        var services = new FakeServices();
        services.IgnoreStartType = true;
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["BioScanSvc"] }, journal, new ManualClock(Fixtures.Start)).Tick();
        Assert.True(Assert.Single(journal.Since(-1)).Failed);
    }

    [Fact]
    public void Usb_suspend_that_reads_back_unchanged_is_a_failure()
    {
        var usb = new FakeUsb { Current = false, IgnoreSet = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(new FakeServices(), new FakeFirewall(), usb, new HeldPolicy { Revision = Rev, UsbSuspendOff = true }, journal, new ManualClock(Fixtures.Start)).Tick();
        Assert.True(Assert.Single(journal.Since(-1)).Failed);
    }

    [Fact]
    public void A_change_of_outcome_is_recorded_at_once_whatever_was_recorded_earlier_in_the_hour()
    {
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        DateTimeOffset t = Fixtures.Start;
        Assert.True(journal.Append("firewall.policy", Rev, t));                              // corrected
        Assert.True(journal.Append("firewall.policy", Rev, t.AddMinutes(5), failed: true));  // failed: the alert opens
        Assert.True(journal.Append("firewall.policy", Rev, t.AddMinutes(10)));               // held again: the alert must close
        Assert.True(journal.Append("firewall.policy", Rev, t.AddMinutes(15), failed: true)); // and open again
        Assert.False(journal.Append("firewall.policy", Rev, t.AddMinutes(20), failed: true)); // the same outcome waits out the hour
        Assert.Equal([false, true, false, true], journal.Since(-1).Select(c => c.Failed));
        Assert.True(journal.LastFailed("firewall.policy"));
        Assert.False(journal.LastFailed("usb.suspendOff"));
    }

    [Fact]
    public void A_correction_after_a_failure_inside_the_hour_reaches_the_server()
    {
        var firewall = new FakeFirewall();
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, clock);

        watcher.Tick();                                   // 10:00 drifted, put back, held
        clock.Advance(TimeSpan.FromMinutes(5));
        foreach (var k in firewall.Profiles.Keys.ToList()) firewall.Profiles[k] = firewall.Profiles[k] with { Enabled = true };
        firewall.ProfileIgnored = true;
        watcher.Tick();                                   // 10:05 turned back on and the put-back does not hold
        clock.Advance(TimeSpan.FromMinutes(5));
        firewall.ProfileIgnored = false;
        watcher.Tick();                                   // 10:10 the put-back holds again
        Assert.Equal([false, true, false], journal.Since(-1).Select(c => c.Failed));
    }

    [Fact]
    public void A_standard_found_held_after_a_failure_is_reported_as_corrected_however_it_came_back()
    {
        var firewall = new FakeFirewall { ProfileIgnored = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(new FakeServices(), firewall, new FakeUsb(),
            new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } }, journal, clock);

        watcher.Tick();
        Assert.True(Assert.Single(journal.Since(-1)).Failed);
        // Someone else turns the profiles off: nothing is put back, but the standard holds and the failure must not stay open.
        foreach (var k in firewall.Profiles.Keys.ToList()) firewall.Profiles[k] = firewall.Profiles[k] with { Enabled = false };
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.Equal([true, false], journal.Since(-1).Select(c => c.Failed));
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();                                   // held and already reported: nothing more
        Assert.Equal(2, journal.Since(-1).Count);
    }

    [Fact]
    public void One_kept_disabled_service_put_back_never_hides_another_that_failed_in_the_same_check()
    {
        var services = new FakeServices();
        services.Services["Spooler"] = (ServiceState.Running, ServiceStartType.Automatic);
        services.StartTypeIgnored.Add("BioScanSvc");
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["BioScanSvc", "Spooler"] }, journal, clock);

        watcher.Tick();
        Assert.Equal(ServiceStartType.Disabled, services.Services["Spooler"].Start);
        Assert.True(Assert.Single(journal.Since(-1)).Failed);  // one outcome for the category, and it is the failure

        services.StartTypeIgnored.Clear();
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.Equal([true, false], journal.Since(-1).Select(c => c.Failed));
    }

    [Fact]
    public void A_stop_that_hangs_is_looked_at_again_and_counts_as_not_held_after_the_grace()
    {
        var services = new FakeServices { StopHangs = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["BioScanSvc"] }, journal, clock);

        watcher.Tick();
        Assert.Equal(ServiceState.StopPending, services.Services["BioScanSvc"].State);
        Assert.Empty(journal.Since(-1));                  // not yet known: not claimed as held, not yet a failure
        clock.Advance(TimeSpan.FromMinutes(1));
        watcher.Tick();
        Assert.Empty(journal.Since(-1));
        clock.Advance(EnforcementWatcher.StopGrace);
        watcher.Tick();
        Assert.True(Assert.Single(journal.Since(-1)).Failed);

        // The stop finally completes: the put-back held.
        services.Services["BioScanSvc"] = services.Services["BioScanSvc"] with { State = ServiceState.Stopped };
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.Equal([true, false], journal.Since(-1).Select(c => c.Failed));
    }

    [Fact]
    public void A_stop_that_finishes_on_a_later_check_is_reported_as_corrected()
    {
        var services = new FakeServices { StopHangs = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var watcher = Watcher(services, new FakeFirewall(), new FakeUsb(),
            new HeldPolicy { Revision = Rev, KeepDisabled = ["BioScanSvc"] }, journal, clock);

        watcher.Tick();
        services.Services["BioScanSvc"] = services.Services["BioScanSvc"] with { State = ServiceState.Stopped };
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.False(Assert.Single(journal.Since(-1)).Failed);
    }

    [Fact]
    public void A_failure_under_a_standard_the_new_policy_no_longer_holds_is_closed()
    {
        var firewall = new FakeFirewall { ProfileIgnored = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        var clock = new ManualClock(Fixtures.Start);
        var held = new HeldPolicy { Revision = Rev, Firewall = new FirewallProfileSwitches { Domain = false, Private = false, Public = false } };
        var watcher = new EnforcementWatcher(new FakeServices(), firewall, new FakeUsb(), () => held, journal, () => false, clock, _ => { });

        watcher.Tick();
        Assert.True(Assert.Single(journal.Since(-1)).Failed);
        held = new HeldPolicy { Revision = Rev }; // the firewall is no longer enforced
        clock.Advance(EnforcementWatcher.CheckEvery);
        watcher.Tick();
        Assert.Equal([true, false], journal.Since(-1).Select(c => c.Failed));
    }

    [Fact]
    public void Usb_suspend_that_cannot_be_read_after_the_write_is_never_reported_as_held()
    {
        var usb = new FakeUsb { Current = false, UnreadableAfterSet = true };
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(null));
        Watcher(new FakeServices(), new FakeFirewall(), usb, new HeldPolicy { Revision = Rev, UsbSuspendOff = true }, journal, new ManualClock(Fixtures.Start)).Tick();
        Assert.Equal([true], usb.Sets);
        Assert.Empty(journal.Since(-1));
    }

    // ---- The network service turning corrections into events ---------------------------------------------------------

    [Fact]
    public void Each_new_correction_becomes_one_enforcement_event_and_is_not_reported_twice()
    {
        using var dir = new TempDir();
        var journal = new EnforcementJournal(new StateFile<EnforcementJournal.Log>(dir.File("enforcement.json")));
        journal.Append("services.disabled", Rev, Fixtures.Start, found: "service=BioScanSvc;startType=Automatic");
        journal.Append("firewall.policy", Rev, Fixtures.Start);

        var queue = new EventQueue(dir.File("events.jsonl"));
        var host = new MonitorHost(new MonitorSources { EnforcementCorrections = journal.Since }, new MonitorSettings(null), queue, dir.Path, new ManualClock(Fixtures.Start), _ => { });
        var store = new StateFile<EnforcementReported>(dir.File("enf-reported.json"));

        host.EnforcementCorrectionsOnce(store);
        Assert.Equal(2, queue.Count);
        var first = JsonSerializer.Deserialize<AgentEvent>(queue.Peek()[0].Json, ContractJson.Options)!;
        Assert.Equal(EventKind.Enforcement, first.Kind);
        Assert.Equal("services.disabled", first.Detail.Fields!["category"]);
        Assert.Equal(Rev, first.Detail.Fields!["revision"]);
        Assert.Equal("corrected", first.Detail.Fields!["outcome"]);
        Assert.Equal("service=BioScanSvc;startType=Automatic", first.Detail.Fields!["found"]);
        Assert.Equal(SeverityHint.Minor, first.SeverityHint);

        // Looking again with nothing new reports nothing (the sequence high-water mark was saved).
        host.EnforcementCorrectionsOnce(store);
        Assert.Equal(2, queue.Count);

        // A new correction is reported; the old ones are not resent.
        journal.Append("usb.suspendOff", Rev, Fixtures.Start);
        host.EnforcementCorrectionsOnce(store);
        Assert.Equal(3, queue.Count);

        // A failure is reported as one, and as major.
        journal.Append("usb.suspendOff", Rev, Fixtures.Start, failed: true);
        host.EnforcementCorrectionsOnce(store);
        Assert.Equal(4, queue.Count);
        var failed = JsonSerializer.Deserialize<AgentEvent>(queue.Peek()[3].Json, ContractJson.Options)!;
        Assert.Equal("failed", failed.Detail.Fields!["outcome"]);
        Assert.Equal(SeverityHint.Major, failed.SeverityHint);
    }
}

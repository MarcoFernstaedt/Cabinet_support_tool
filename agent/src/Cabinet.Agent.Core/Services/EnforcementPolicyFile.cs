using System.Text.Json;
using Cabinet.Agent.Contracts;

namespace Cabinet.Agent.Core.Services;

/// <summary>
/// The enforcement policy the broker is holding (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). Only the standards whose
/// mode is Hold are actionable; the sync-cabinet safeguard drops any kept-disabled list on a sync cabinet, and a service that is both
/// kept running and kept disabled (a conflict) is enforced neither way. The watched list is carried here too, because it is the only
/// authority the service watcher starts from; this engine never writes it. An observe-only standard is reportable drift, never put back.
/// </summary>
public sealed record HeldPolicy
{
    public static readonly HeldPolicy None = new() { Revision = null };

    /// <summary>The revision the broker is holding, acknowledged to the server; null when nothing is held.</summary>
    public required string? Revision { get; init; }
    /// <summary>Services kept disabled (Hold), minus any in conflict; always empty on a sync cabinet. Empty when none is held.</summary>
    public IReadOnlyList<string> KeepDisabled { get; init; } = [];
    public IReadOnlyList<string> KeepRunning { get; init; } = [];
    /// <summary>The firewall profiles to hold on/off (Hold), or null when the firewall policy is not held.</summary>
    public FirewallProfileSwitches? Firewall { get; init; }
    /// <summary>True/false to hold USB selective suspend off/on (Hold), or null when it is not held.</summary>
    public bool? UsbSuspendOff { get; init; }
}

/// <summary>
/// The enforcement policy in force on the broker. The hold lives in the broker's own folder, never in the file the network service
/// writes: the broker keeps the last document it verified and holds it until a <em>different, newer</em> verified document replaces it.
/// So the untrusted network service can neither lift a signed standard by sending a heartbeat answer without the enforcement field, nor
/// put an older signed document back over a newer one — the broker ignores a document whose issuedAt is not strictly newer than the one
/// it holds. The broker reads with no network, so it keeps enforcing the stored policy even while the server is unreachable (the offline
/// hold), and across a restart. A policy that is not signed, whose signature does not verify, or that is for another cabinet, is never
/// taken; an agent built with no list key holds nothing. The same reading and limits as <see cref="ApprovedAppsFile"/>.
/// </summary>
public sealed class EnforcementPolicyFile
{
    /// <summary>The largest settings file the broker reads; anything larger holds nothing and is not read at all.</summary>
    public const int MostBytes = 256 * 1024;

    private readonly string? _answerFile;
    private readonly string? _store;
    private readonly Guid _cabinetId;
    private readonly Action<string> _log;
    private readonly EnforcementPolicyTrust _trust;
    private readonly object _gate = new();
    private Held? _held;
    private bool _storeLoaded;
    private (bool Exists, long Length, DateTime Written)? _answerRead;

    /// <summary>What the broker holds now: the verified signed envelope, its document (for the issuedAt floor), and the resolved standards.</summary>
    private sealed record Held(SignedEnforcementPolicy Signed, EnforcementPolicyDocument Doc, HeldPolicy Resolved);

    /// <param name="answerFile">The heartbeat answer the network service keeps, or null when the broker has none.</param>
    /// <param name="store">The broker's own copy of the held document, in a folder only SYSTEM and administrators can write; null in tests that pass none.</param>
    /// <param name="cabinetId">This cabinet's id; a policy issued for another cabinet is never held.</param>
    /// <param name="trust">The list-signing keys; the ones compiled into this agent unless a test names others.</param>
    public EnforcementPolicyFile(string? answerFile, string? store, Guid cabinetId, Action<string> log, EnforcementPolicyTrust? trust = null)
    {
        _answerFile = answerFile;
        _store = store;
        _cabinetId = cabinetId;
        _log = log;
        _trust = trust ?? EnforcementPolicyTrust.Compiled;
    }

    /// <summary>The policy in force now: the broker's stored hold, advanced to a newer verified document when the network service has delivered one.</summary>
    public HeldPolicy Current
    {
        get { lock (_gate) { EnsureStoreLoaded(); TakeNewerFromAnswer(); return _held?.Resolved ?? HeldPolicy.None; } }
    }

    /// <summary>Loads the broker's stored hold once, re-verifying its signature; a missing or bad store simply holds nothing until a document arrives.</summary>
    private void EnsureStoreLoaded()
    {
        if (_storeLoaded) return;
        _storeLoaded = true;
        if (_store is null || !_trust.HasKeys) return;
        try
        {
            var info = new FileInfo(_store);
            if (!info.Exists) return;
            if (info.Length > MostBytes) { _log($"{_store} is over the {MostBytes} byte limit; the stored enforcement hold is ignored."); return; }
            byte[]? bytes = ReadCapped(_store);
            if (bytes is null) { _log($"{_store} grew past the {MostBytes} byte limit while it was read; the stored enforcement hold is ignored."); return; }
            SignedEnforcementPolicy? signed;
            try { signed = JsonSerializer.Deserialize<SignedEnforcementPolicy>(bytes, ContractJson.Options); }
            catch (JsonException) { _log($"{_store} is not a signed enforcement policy; the stored hold is ignored."); return; }
            if (signed is null) return;
            _held = Verify(signed, "the stored enforcement hold");
            if (_held is { } h) _log($"Enforcement: holding the stored policy, revision {h.Doc.Revision[..Math.Min(16, h.Doc.Revision.Length)]}.");
        }
        catch (Exception e)
        {
            _log($"The stored enforcement hold could not be read ({e.GetType().Name}); nothing is held from it.");
        }
    }

    /// <summary>Advances the hold to the document in the network service's answer file, but only when it verifies and is strictly newer than the one held.</summary>
    private void TakeNewerFromAnswer()
    {
        if (_answerFile is null || !_trust.HasKeys) return;
        try
        {
            var info = new FileInfo(_answerFile);
            (bool, long, DateTime) seen = info.Exists ? (true, info.Length, info.LastWriteTimeUtc) : (false, -1L, DateTime.MinValue);
            if (seen == _answerRead) return;
            _answerRead = seen;
            if (!info.Exists) return;                                   // the answer file going away never drops the hold
            if (info.Length > MostBytes) { _log($"{_answerFile} is over the {MostBytes} byte limit; the held policy is unchanged."); return; }
            byte[]? bytes = ReadCapped(_answerFile);
            if (bytes is null) { _log($"{_answerFile} grew past the {MostBytes} byte limit while it was read; the held policy is unchanged."); return; }
            if (!StrictJson.TryParse(bytes, MostBytes, out JsonDocument? document)) { _log($"{_answerFile} is not JSON; the held policy is unchanged."); return; }
            using (document)
            {
                if (!ContractSchemas.Instance.IsValid(ContractSchemas.Envelope("heartbeat-response"), document!.RootElement))
                { _log($"{_answerFile} is not a heartbeat answer; the held policy is unchanged."); return; }
                SignedEnforcementPolicy? signed = document.RootElement.Deserialize<HeartbeatResponse>(ContractJson.Options)!.Enforcement;
                if (signed is null) return;                             // no signed policy delivered: the stored hold stays in force
                Held? candidate = Verify(signed, "the delivered enforcement policy");
                if (candidate is null) return;                          // unverifiable or for another cabinet: the held policy is unchanged
                if (_held is { } held && candidate.Doc.IssuedAt <= held.Doc.IssuedAt)
                {
                    if (candidate.Doc.Revision != held.Doc.Revision)
                        _log($"The delivered enforcement policy (issued {candidate.Doc.IssuedAt:o}) is not newer than the one held (issued {held.Doc.IssuedAt:o}); it is ignored.");
                    return;
                }
                _held = candidate;
                Persist(signed);
                _log($"Enforcement: now holding revision {candidate.Doc.Revision[..Math.Min(16, candidate.Doc.Revision.Length)]} (issued {candidate.Doc.IssuedAt:o}).");
            }
        }
        catch (Exception e)
        {
            _answerRead = null; // read again next time rather than remember a file that could not be read
            _log($"The delivered enforcement policy could not be read ({e.GetType().Name}); the held policy is unchanged.");
        }
    }

    /// <summary>Checks a signed envelope against the compiled-in keys and this cabinet's id, and resolves it; null when it is not ours to hold.</summary>
    private Held? Verify(SignedEnforcementPolicy signed, string what)
    {
        byte[] bytes;
        try { bytes = Convert.FromBase64String(signed.Document); }
        catch (FormatException) { _log($"{what} is not base64; it is not held."); return null; }
        EnforcementPolicyTrust.Refusal refusal = _trust.Open(bytes, signed.Signature, out EnforcementPolicyDocument? policy, out string problem);
        if (refusal != EnforcementPolicyTrust.Refusal.None || policy is null) { _log($"{what} was refused: {problem} It is not held."); return null; }
        if (policy.CabinetId != _cabinetId) { _log($"{what} is for another cabinet; it is not held."); return null; }
        return new Held(signed, policy, Resolve(policy));
    }

    /// <summary>Writes the broker's own copy of the held document, so the hold survives a restart and does not depend on the network service's file.</summary>
    private void Persist(SignedEnforcementPolicy signed)
    {
        if (_store is null) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_store)!);
            byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(signed, ContractJson.Options);
            string temp = _store + ".tmp";
            File.WriteAllBytes(temp, bytes);
            File.Move(temp, _store, overwrite: true);
        }
        catch (Exception e)
        {
            _log($"The held enforcement policy could not be stored ({e.GetType().Name}); it is held in memory until the next delivery.");
        }
    }

    /// <summary>
    /// What the broker holds, from a verified policy: the Hold items only, with the sync-cabinet and conflict safeguards applied. Keeping
    /// watched services running is the service watcher's job, so services.watched is read but not held here. A malformed desired value for
    /// a category drops that one standard rather than the whole policy.
    /// </summary>
    internal static HeldPolicy Resolve(EnforcementPolicyDocument policy)
    {
        var conflicts = new HashSet<string>(policy.Conflicts, StringComparer.OrdinalIgnoreCase);
        IReadOnlyList<string> keepDisabled = [];
        IReadOnlyList<string> keepRunning = [];
        FirewallProfileSwitches? firewall = null;
        bool? usb = null;
        foreach (EnforcementItem item in policy.Items)
        {
            if (item.Mode != EnforcementMode.Hold) continue; // observe-only: reported elsewhere, never put back
            switch (item.Category)
            {
                case "services.disabled":
                    // The safeguard: never a kept-disabled list on a sync cabinet.
                    keepDisabled = policy.SyncCabinet ? [] : ServiceNames(item.Desired).Where(n => !conflicts.Contains(n)).ToList();
                    break;
                case "services.watched":
                    keepRunning = ServiceNames(item.Desired).Where(n => !conflicts.Contains(n)).ToList();
                    break;
                case "firewall.policy":
                    firewall = Firewall(item.Desired);
                    break;
                case "usb.suspendOff":
                    usb = item.Desired.ValueKind == JsonValueKind.True ? true : item.Desired.ValueKind == JsonValueKind.False ? false : null;
                    break;
            }
        }
        var both = new HashSet<string>(keepDisabled, StringComparer.OrdinalIgnoreCase);
        both.IntersectWith(keepRunning);
        if (both.Count > 0)
        {
            keepDisabled = keepDisabled.Where(n => !both.Contains(n)).ToList();
            keepRunning = keepRunning.Where(n => !both.Contains(n)).ToList();
        }
        return new HeldPolicy { Revision = policy.Revision, KeepDisabled = keepDisabled, KeepRunning = keepRunning, Firewall = firewall, UsbSuspendOff = usb };
    }

    private static IReadOnlyList<string> ServiceNames(JsonElement desired)
    {
        if (desired.ValueKind != JsonValueKind.Array) return [];
        var names = new List<string>();
        foreach (JsonElement e in desired.EnumerateArray()) if (e.ValueKind == JsonValueKind.String && e.GetString() is { Length: > 0 } s) names.Add(s);
        return names;
    }

    private static FirewallProfileSwitches? Firewall(JsonElement desired)
    {
        if (desired.ValueKind != JsonValueKind.Object) return null;
        try { return desired.Deserialize<FirewallProfileSwitches>(ContractJson.Options); }
        catch (JsonException) { return null; }
    }

    private static byte[]? ReadCapped(string path)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var buffer = new byte[MostBytes + 1];
        int total = 0, n;
        while (total < buffer.Length && (n = stream.Read(buffer, total, buffer.Length - total)) > 0) total += n;
        return total > MostBytes ? null : buffer.AsSpan(0, total).ToArray();
    }
}

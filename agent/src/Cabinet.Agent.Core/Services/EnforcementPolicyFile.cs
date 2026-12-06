using System.Text.Json;
using Cabinet.Agent.Contracts;

namespace Cabinet.Agent.Core.Services;

/// <summary>
/// The enforcement policy in force, resolved from the signed document the network service keeps in the heartbeat-answer file
/// (docs/spec/09-open-decisions.md "Enforcement engine (§5.4)"). Only the standards whose mode is Hold are actionable; the
/// sync-cabinet safeguard drops any kept-disabled list on a sync cabinet, and a service that is both kept running and kept disabled
/// (a conflict) is enforced neither way. An observe-only standard is carried as reportable drift, never put back.
/// </summary>
public sealed record HeldPolicy
{
    public static readonly HeldPolicy None = new() { Revision = null };

    /// <summary>The revision the broker is holding, acknowledged to the server; null when nothing is held.</summary>
    public required string? Revision { get; init; }
    /// <summary>Services kept running (Hold), minus any in conflict. Empty when none is held.</summary>
    public IReadOnlyList<string> KeepRunning { get; init; } = [];
    /// <summary>Services kept disabled (Hold), minus any in conflict; always empty on a sync cabinet. Empty when none is held.</summary>
    public IReadOnlyList<string> KeepDisabled { get; init; } = [];
    /// <summary>The firewall profiles to hold on/off (Hold), or null when the firewall policy is not held.</summary>
    public FirewallProfileSwitches? Firewall { get; init; }
    /// <summary>True/false to hold USB selective suspend off/on (Hold), or null when it is not held.</summary>
    public bool? UsbSuspendOff { get; init; }
}

/// <summary>
/// Reads the enforcement policy from the heartbeat-answer file the network service keeps (the same file the approved list is read
/// from), verifies its signature against the list-signing keys compiled into this agent, and resolves what the broker holds. The
/// broker reads this with no network, so it keeps enforcing from the last signed policy even while the server is unreachable (the
/// offline hold). A policy that is not signed, whose signature does not verify, or that is for another cabinet, holds nothing. An
/// agent built with no list key holds nothing. The same reading and limits as <see cref="ApprovedAppsFile"/>.
/// </summary>
public sealed class EnforcementPolicyFile
{
    /// <summary>The largest settings file the broker reads; anything larger holds nothing and is not read at all.</summary>
    public const int MostBytes = 256 * 1024;

    private readonly string? _file;
    private readonly Guid _cabinetId;
    private readonly Action<string> _log;
    private readonly EnforcementPolicyTrust _trust;
    private readonly object _gate = new();
    private HeldPolicy _current = HeldPolicy.None;
    private (bool Exists, long Length, DateTime Written)? _read;

    /// <param name="file">The heartbeat answer the network service keeps, or null when the broker has none.</param>
    /// <param name="cabinetId">This cabinet's id; a policy issued for another cabinet is never held.</param>
    /// <param name="trust">The list-signing keys; the ones compiled into this agent unless a test names others.</param>
    public EnforcementPolicyFile(string? file, Guid cabinetId, Action<string> log, EnforcementPolicyTrust? trust = null)
    {
        _file = file;
        _cabinetId = cabinetId;
        _log = log;
        _trust = trust ?? EnforcementPolicyTrust.Compiled;
    }

    /// <summary>The policy in force now.</summary>
    public HeldPolicy Current
    {
        get { lock (_gate) { Refresh(); return _current; } }
    }

    private void Refresh()
    {
        if (_file is null) { _current = HeldPolicy.None; return; }
        try
        {
            var info = new FileInfo(_file);
            (bool, long, DateTime) seen = info.Exists ? (true, info.Length, info.LastWriteTimeUtc) : (false, -1L, DateTime.MinValue);
            if (seen == _read) return;
            _read = seen;
            _current = HeldPolicy.None; // whatever happens below, the policy read before is gone
            if (!info.Exists) { _log($"{_file} is not there; no enforcement policy is held."); return; }
            if (info.Length > MostBytes) { _log($"{_file} is {info.Length} bytes, over the {MostBytes} byte limit; no enforcement policy is held."); return; }
            byte[]? bytes = ReadCapped(_file);
            if (bytes is null) { _log($"{_file} grew past the {MostBytes} byte limit while it was read; no enforcement policy is held."); return; }
            if (!StrictJson.TryParse(bytes, MostBytes, out JsonDocument? document)) { _log($"{_file} is not JSON; no enforcement policy is held."); return; }
            using (document)
            {
                if (!ContractSchemas.Instance.IsValid(ContractSchemas.Envelope("heartbeat-response"), document!.RootElement))
                { _log($"{_file} is not a heartbeat answer; no enforcement policy is held."); return; }
                var answer = document.RootElement.Deserialize<HeartbeatResponse>(ContractJson.Options)!;
                if (!_trust.HasKeys) { _log("This agent has no list-signing key; no enforcement policy is held."); return; }
                _current = FromSigned(answer.Enforcement);
            }
        }
        catch (Exception e)
        {
            _current = HeldPolicy.None;
            _read = null; // read again next time rather than remember a file that could not be read
            _log($"The enforcement policy could not be read ({e.GetType().Name}); no enforcement policy is held.");
        }
    }

    private HeldPolicy FromSigned(SignedEnforcementPolicy? signed)
    {
        if (signed is null) { _log("No enforcement policy is signed; nothing is held until an Admin signs it."); return HeldPolicy.None; }
        byte[] bytes;
        try { bytes = Convert.FromBase64String(signed.Document); }
        catch (FormatException) { _log("The signed enforcement policy is not base64; nothing is held."); return HeldPolicy.None; }
        EnforcementPolicyTrust.Refusal refusal = _trust.Open(bytes, signed.Signature, out EnforcementPolicyDocument? policy, out string problem);
        if (refusal != EnforcementPolicyTrust.Refusal.None || policy is null) { _log($"The enforcement policy was refused: {problem} Nothing is held."); return HeldPolicy.None; }
        if (policy.CabinetId != _cabinetId) { _log("The signed enforcement policy is for another cabinet; nothing is held."); return HeldPolicy.None; }
        return Resolve(policy);
    }

    /// <summary>
    /// What the broker holds, from a verified policy: the Hold items only, with the sync-cabinet and conflict safeguards applied.
    /// A malformed desired value for a category drops that one standard rather than the whole policy.
    /// </summary>
    internal static HeldPolicy Resolve(EnforcementPolicyDocument policy)
    {
        var conflicts = new HashSet<string>(policy.Conflicts, StringComparer.OrdinalIgnoreCase);
        IReadOnlyList<string> keepRunning = [], keepDisabled = [];
        FirewallProfileSwitches? firewall = null;
        bool? usb = null;
        foreach (EnforcementItem item in policy.Items)
        {
            if (item.Mode != EnforcementMode.Hold) continue; // observe-only: reported elsewhere, never put back
            switch (item.Category)
            {
                case "services.watched":
                    keepRunning = ServiceNames(item.Desired).Where(n => !conflicts.Contains(n)).ToList();
                    break;
                case "services.disabled":
                    // The safeguard: never a kept-disabled list on a sync cabinet.
                    keepDisabled = policy.SyncCabinet ? [] : ServiceNames(item.Desired).Where(n => !conflicts.Contains(n)).ToList();
                    break;
                case "firewall.policy":
                    firewall = Firewall(item.Desired);
                    break;
                case "usb.suspendOff":
                    usb = item.Desired.ValueKind == JsonValueKind.True ? true : item.Desired.ValueKind == JsonValueKind.False ? false : null;
                    break;
            }
        }
        return new HeldPolicy { Revision = policy.Revision, KeepRunning = keepRunning, KeepDisabled = keepDisabled, Firewall = firewall, UsbSuspendOff = usb };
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

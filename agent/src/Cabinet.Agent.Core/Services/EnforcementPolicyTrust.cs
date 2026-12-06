using System.Security.Cryptography;
using System.Text.Json;
using Cabinet.Agent.Contracts;

namespace Cabinet.Agent.Core.Services;

/// <summary>
/// The check an Admin-signed enforcement policy must pass before the broker holds any of it (docs/spec/09-open-decisions.md
/// "Enforcement engine (§5.4)"). The same keys and ceremony as the approved list (<see cref="ApprovedListTrust"/>): the policy a
/// broker obeys is Admin-signed, never server-signed, so a compromised server cannot mint privileged auto-actions (stopping services,
/// reopening firewall profiles) on clinical cabinets. The same check as the server's (server/src/services/enforcement-document.ts).
///
/// The signature is checked over the document's exact bytes before a byte of the document is read; only then is it parsed, strictly,
/// and held to its contract. The keys are the list-signing keys compiled into this agent; the document's product field keeps an
/// enforcement signature from ever being mistaken for an approved list. A build with no key does not check policy signatures yet, and
/// so enforces nothing.
/// </summary>
public sealed class EnforcementPolicyTrust : IDisposable
{
    public const string Algorithm = "ecdsa-p256-sha256";
    public const string Product = "mashura-enforcement-policy";
    /// <summary>The largest signed document accepted: four standards with at most 16 service names each fit in well under this.</summary>
    public const int MostBytes = 16 * 1024;

    private readonly Dictionary<string, ECDsa> _keys = new(StringComparer.Ordinal);

    private static readonly Lazy<EnforcementPolicyTrust> CompiledTrust = new(() =>
    {
        // The same compiled-in list-signing keys as the approved list: one ceremony, one trust root.
        using Stream s = typeof(EnforcementPolicyTrust).Assembly.GetManifestResourceStream("approved-list/approved-list-keys.json")
            ?? throw new InvalidOperationException("approved-list/approved-list-keys.json is not compiled into the agent.");
        return Parse(new StreamReader(s).ReadToEnd());
    });

    /// <summary>The keys compiled into this agent (shared with the approved list).</summary>
    public static EnforcementPolicyTrust Compiled => CompiledTrust.Value;

    /// <summary>A trust file's text (approved-list-keys.json). Tests, and the build's own copy through <see cref="Compiled"/>.</summary>
    public static EnforcementPolicyTrust Parse(string json)
    {
        using (JsonDocument doc = JsonDocument.Parse(json))
            if (!ContractSchemas.Instance.IsValid(ContractSchemas.Local("approved-list-keys"), doc.RootElement))
                throw new InvalidOperationException("The list-signing keys do not match their contract.");
        return new EnforcementPolicyTrust(JsonSerializer.Deserialize<ApprovedListKeys>(json, ContractJson.Options)!);
    }

    public EnforcementPolicyTrust(ApprovedListKeys list)
    {
        foreach (ApprovedListKey k in list.Keys)
        {
            byte[] spki = Convert.FromBase64String(k.PublicKey);
            if (Convert.ToHexString(SHA256.HashData(spki)).ToLowerInvariant() != k.KeyId)
                throw new InvalidOperationException($"List-signing key {k.Name}: its keyId is not the hash of the key.");
            var key = ECDsa.Create();
            key.ImportSubjectPublicKeyInfo(spki, out _);
            if (key.KeySize != 256 || key.ExportParameters(false).Curve.Oid.Value != ECCurve.NamedCurves.nistP256.Oid.Value)
                throw new InvalidOperationException($"List-signing key {k.Name} is not a P-256 key.");
            _keys[k.KeyId] = key;
        }
    }

    /// <summary>Whether this build checks policy signatures at all. With no key it does not, and holds nothing.</summary>
    public bool HasKeys => _keys.Count > 0;

    /// <summary>Why a signed policy was refused: the key is not one this agent holds, the signature does not verify, or the signed bytes are not an enforcement policy.</summary>
    public enum Refusal { None, Key, Signature, Document }

    /// <summary>
    /// Opens a signed policy: the signature over <paramref name="document"/>'s exact bytes first, then the document itself.
    /// <paramref name="opened"/> is set only when every check passed.
    /// </summary>
    public Refusal Open(ReadOnlySpan<byte> document, EnforcementPolicySignature signature, out EnforcementPolicyDocument? opened, out string problem)
    {
        opened = null;
        problem = "";
        if (document.Length == 0 || document.Length > MostBytes) { problem = $"The signed policy is empty or larger than {MostBytes} bytes."; return Refusal.Document; }
        if (signature.Algorithm != Algorithm) { problem = $"The signature uses {signature.Algorithm}, not {Algorithm}."; return Refusal.Signature; }
        if (!_keys.TryGetValue(signature.KeyId, out ECDsa? key)) { problem = "The policy is signed with a key this agent does not hold."; return Refusal.Key; }
        byte[] sig;
        try { sig = Convert.FromBase64String(signature.Signature); }
        catch (FormatException) { problem = "The signature is not base64."; return Refusal.Signature; }
        bool good;
        try { good = key.VerifyData(document, sig, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence); }
        catch (CryptographicException) { good = false; }
        if (!good) { problem = "The policy's signature does not verify against the agent's list-signing key."; return Refusal.Signature; }

        // Signed: now, and only now, the document is read. Strictly, then against its contract.
        if (!StrictJson.TryParse(document.ToArray(), MostBytes, out JsonDocument? parsed)) { problem = "The signed policy is not JSON."; return Refusal.Document; }
        using (parsed)
        {
            if (!ContractSchemas.Instance.IsValid(ContractSchemas.Local("enforcement-policy"), parsed!.RootElement))
            { problem = "The signed policy does not match its contract."; return Refusal.Document; }
            var policy = parsed.RootElement.Deserialize<EnforcementPolicyDocument>(ContractJson.Options)!;
            if (policy.Product != Product) { problem = "The signed document is not an enforcement policy."; return Refusal.Document; }
            opened = policy;
        }
        return Refusal.None;
    }

    public void Dispose()
    {
        foreach (ECDsa k in _keys.Values) k.Dispose();
    }
}

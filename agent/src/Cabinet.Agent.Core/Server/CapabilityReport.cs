using System.Text.Json;
using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Configuration;

namespace Cabinet.Agent.Core.Server;

public static class CapabilityReport
{
    public const int FirstWindows11Build = 22000;

    public static string ProductFor(int build, bool server) =>
        server ? "windowsServer" : build >= FirstWindows11Build ? "windows11" : build > 0 ? "windows10" : "other";

    public static AgentCapabilities Build(IEnumerable<string> operations, IEnumerable<PackageType> packageTypes, AgentOs os, string architecture) => new()
    {
        Operations = operations.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray(),
        PackageTypes = packageTypes.Distinct().Order().ToArray(),
        Os = os,
        Architecture = architecture,
    };

    public static string Name(PackageType type) => JsonNamingPolicy.SnakeCaseLower.ConvertName(type.ToString());

    public static IReadOnlyList<ConfigItem> Items(AgentCapabilities c) =>
    [
        new() { Key = "architecture", Values = new Dictionary<string, object?> { ["value"] = c.Architecture } },
        new() { Key = "os", Values = new Dictionary<string, object?> { ["build"] = c.Os.Build, ["product"] = c.Os.Product, ["revision"] = c.Os.Revision } },
        .. c.Operations.Select(o => new ConfigItem { Key = "operation:" + o, Values = new Dictionary<string, object?>() }),
        .. c.PackageTypes.Select(t => new ConfigItem { Key = "packageType:" + Name(t), Values = new Dictionary<string, object?>() }),
    ];

    public static string Digest(AgentCapabilities c) => ConfigCanonical.Hash(Items(c));
}

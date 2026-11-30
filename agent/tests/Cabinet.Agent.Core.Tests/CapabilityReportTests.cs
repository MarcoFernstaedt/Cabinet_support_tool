using Cabinet.Agent.Core.Server;

namespace Cabinet.Agent.Core.Tests;

public class CapabilityReportTests
{
    [Fact]
    public void The_digest_matches_the_vectors_the_server_checks_too()
    {
        using JsonDocument doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(Fixtures.ContractsDir(), "vectors", "capability-digest-vectors.json")));
        int count = 0;
        foreach (JsonElement vector in doc.RootElement.GetProperty("vectors").EnumerateArray())
        {
            AgentCapabilities report = vector.GetProperty("capabilities").Deserialize<AgentCapabilities>(ContractJson.Options)!;
            Assert.Equal(vector.GetProperty("digest").GetString(), CapabilityReport.Digest(report));
            count++;
        }
        Assert.True(count >= 4);
    }

    [Fact]
    public void A_report_is_sorted_and_without_repeats_so_its_digest_never_depends_on_registration_order()
    {
        var os = new AgentOs { Product = "windows10", Build = 19045, Revision = 5131 };
        AgentCapabilities a = CapabilityReport.Build([Catalog.TimeSync, Catalog.SystemInfo, Catalog.SystemInfo], [PackageType.Msi, PackageType.Driver], os, AgentArchitecture.X86);
        AgentCapabilities b = CapabilityReport.Build([Catalog.SystemInfo, Catalog.TimeSync], [PackageType.Driver, PackageType.Msi], os, AgentArchitecture.X86);
        Assert.Equal([Catalog.SystemInfo, Catalog.TimeSync], a.Operations);
        Assert.Equal(CapabilityReport.Digest(a), CapabilityReport.Digest(b));
        Assert.NotEqual(CapabilityReport.Digest(a), CapabilityReport.Digest(a with { Os = os with { Revision = 5132 } }));
    }

    [Theory]
    [InlineData(19045, false, "windows10")]
    [InlineData(21999, false, "windows10")]
    [InlineData(22000, false, "windows11")]
    [InlineData(26100, false, "windows11")]
    [InlineData(20348, true, "windowsServer")]
    [InlineData(0, false, "other")]
    public void Windows_10_and_11_are_told_apart_by_build_and_a_server_installation_is_named_as_one(int build, bool server, string product) =>
        Assert.Equal(product, CapabilityReport.ProductFor(build, server));
}

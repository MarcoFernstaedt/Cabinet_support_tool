using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;
using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Packages;
using Cabinet.Agent.Core.Server;
using Cabinet.Agent.Core.Upgrades;
using Xunit;

namespace Cabinet.Agent.Core.Tests;

/// <summary>A cabinet the platform server has no download slot for waits; it does not fail.</summary>
public sealed class DownloadSlotTests : IDisposable
{
    private static readonly X509Certificate2 Ca = SelfSigned();
    private readonly string _dir = Directory.CreateTempSubdirectory("slots-").FullName;

    private static X509Certificate2 SelfSigned()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        return new CertificateRequest("CN=Test CA", key, HashAlgorithmName.SHA256).CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
    }

    public void Dispose() { try { Directory.Delete(_dir, recursive: true); } catch (IOException) { } }

    private static AgentApiClient Client(FakeServer server) => new(new Uri("https://platform.test:8443"), Ca, null, server.Handler);

    private static Task<HttpResponseMessage> Busy(TimeSpan wait) => Task.FromResult(FakeServer.Status(HttpStatusCode.ServiceUnavailable, wait));

    [Fact]
    public async Task A_package_install_refused_a_slot_fails_as_busy_and_never_reaches_the_broker()
    {
        var server = new FakeServer { Download = (_, _) => Busy(TimeSpan.FromSeconds(90)) };
        using var api = Client(server);
        var packages = new PackageDownloads(Path.Combine(_dir, "downloads")) { Client = api };
        int brokerCalls = 0;
        var registry = new OperationRegistry();
        packages.Register(registry, (_, raw, _) => { brokerCalls++; return Task.FromResult(raw); });
        Assert.True(registry.TryGet(Catalog.PackageInstall, out var install));
        using var doc = JsonDocument.Parse("""{"packageId":"4c1b2a3d-9e8f-4a7b-b6c5-d4e3f2a1b0c9","packageType":"driver","sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}""");
        var e = await Assert.ThrowsAsync<OperationFailedException>(() => install(doc.RootElement, CancellationToken.None));
        Assert.Equal("busy", e.Code);
        Assert.Contains("90 seconds", e.Message);
        Assert.Equal(0, brokerCalls);
    }

    [Fact]
    public async Task An_upgrade_refused_a_slot_reports_nothing_and_asks_again_only_after_the_wait()
    {
        var clock = new ManualClock(Fixtures.Start);
        int downloads = 0, brokerCalls = 0;
        var server = new FakeServer
        {
            Update = (_, _) => Task.FromResult(FakeServer.Json(File.ReadAllText(Path.Combine(ContractsRoot(), "examples", "envelopes", "update-response", "valid", "release.json")).Replace("\"0.2.0\"", "\"0.9.0\""))),
            Download = (_, _) => { downloads++; return Busy(TimeSpan.FromSeconds(120)); },
        };
        using var api = Client(server);
        var coordinator = new UpgradeCoordinator(Path.Combine(_dir, "downloads"), "0.4.0", new UpgradeJournalStore(Path.Combine(_dir, "journal.json")),
            Path.Combine(_dir, "check-in.json"), Path.Combine(_dir, "reported"), (_, _) => { brokerCalls++; return Task.FromResult<(bool, ResultError?)>((true, null)); },
            null, clock, _ => { });
        var offer = new HeartbeatResponse { ServerTime = clock.Now, Scanner = new HeartbeatScanner { HardwareIds = null }, Upgrade = new UpgradeOffer { Version = "0.9.0" } };

        await coordinator.AfterHeartbeatAsync(api, offer, CancellationToken.None);
        await coordinator.Current;
        Assert.Equal(1, downloads);
        Assert.Equal(0, brokerCalls);
        Assert.DoesNotContain(server.Requests, r => r.Path == "/agent/v1/upgrade-status");

        clock.Advance(TimeSpan.FromSeconds(119));
        await coordinator.AfterHeartbeatAsync(api, offer, CancellationToken.None);
        await coordinator.Current;
        Assert.Equal(1, downloads);

        clock.Advance(TimeSpan.FromSeconds(2));
        await coordinator.AfterHeartbeatAsync(api, offer, CancellationToken.None);
        await coordinator.Current;
        Assert.Equal(2, downloads);
        Assert.DoesNotContain(server.Requests, r => r.Path == "/agent/v1/upgrade-status");
    }

    private static string ContractsRoot()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
            if (Directory.Exists(Path.Combine(d.FullName, "contracts", "examples"))) return Path.Combine(d.FullName, "contracts");
        throw new DirectoryNotFoundException("contracts");
    }
}

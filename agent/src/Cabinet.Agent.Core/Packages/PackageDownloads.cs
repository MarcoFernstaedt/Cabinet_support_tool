using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Server;

namespace Cabinet.Agent.Core.Packages;

/// <summary>
/// The network process's half of package.install: download the approved package from the platform
/// server into the network service's own downloads folder, then hand the command to the broker,
/// which copies it into its staging folder and checks it. The network process checks nothing that
/// matters here; every check that counts runs in the broker on its own copy.
/// </summary>
public sealed class PackageDownloads(string downloads)
{
    /// <summary>The connection to the server while online; set by <see cref="AgentConnection"/>.</summary>
    public AgentApiClient? Client { get; set; }

    public void Register(OperationRegistry registry, Func<string, System.Text.Json.JsonElement, CancellationToken, Task<System.Text.Json.JsonElement>> broker) =>
        registry.RegisterRaw(Catalog.PackageInstall, async (raw, token) =>
        {
            var p = System.Text.Json.JsonSerializer.Deserialize<PackageInstallParams>(raw, ContractJson.Options)!;
            AgentApiClient client = Client ?? throw new OperationFailedException("unavailable", "The platform server is not connected.");
            Directory.CreateDirectory(downloads); // the broker creates it on a cabinet; harmless when it exists
            string path = PackageInstaller.DownloadPath(downloads, p.PackageId);
            try
            {
                try { await client.DownloadPackageAsync(p.PackageId, path, PackageInstaller.MaxPackageBytes, token).ConfigureAwait(false); }
                catch (AgentApiException e) when (e.Code == "busy")
                {
                    // Nothing was changed: the server offers the install again once the wait it gave is over, and the part kept so far is resumed.
                    string again = e.RetryAfter is { } wait ? $" in {(int)wait.TotalSeconds} seconds" : " later";
                    throw new OperationFailedException("busy", $"The platform server had no download slot free; it will send the install again{again}.");
                }
                catch (AgentApiException e) { throw new OperationFailedException("unavailable", e.Message); }
                return await broker(Catalog.PackageInstall, raw, token).ConfigureAwait(false);
            }
            finally { TryDelete(path); } // the broker has its own copy by now (or never will), so the download is never kept
        });

    /// <summary>Removes downloads, and parts of downloads, a crash or restart left behind. Called when the network service starts.</summary>
    public void Sweep()
    {
        try
        {
            if (!Directory.Exists(downloads)) return;
            foreach (string pattern in new[] { "*.pkg", "*.pkg.part", "*.pkg.part.tag" })
                foreach (string f in Directory.EnumerateFiles(downloads, pattern)) TryDelete(f);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    private static void TryDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}

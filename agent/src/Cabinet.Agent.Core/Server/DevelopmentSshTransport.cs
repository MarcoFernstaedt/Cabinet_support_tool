#if DEVELOPMENT_SSH_TRANSPORT
using System.Net;
using System.Net.Sockets;
using System.Text.Json;
using Cabinet.Agent.Contracts;

namespace Cabinet.Agent.Core.Server;

internal static class DevelopmentSshTransport
{
    private const string Path = "/agent/v1/ssh-transport";
    private const int ChunkBytes = 16_384;
    // The claim long-polls on the server, so the agent does not poll on a fixed interval. These guard only the degenerate cases:
    // a claim that answers "nothing" at once (an older server or an error path) must not hot-loop, and a failed claim or relay
    // (a server restart, a transient network error) backs off before trying again so the dev tunnel keeps offering itself.
    private static readonly TimeSpan IdleGuard = TimeSpan.FromSeconds(1);
    private static readonly TimeSpan ErrorBackoff = TimeSpan.FromSeconds(2);

    internal static async Task RunAsync(AgentApiClient api, AgentConfig config, Guid cabinetId, Action<string> log, CancellationToken token)
    {
        if (config.DevelopmentSshTransportEnabled is not true || config.ReadOnlyMode)
            await Task.Delay(Timeout.InfiniteTimeSpan, token).ConfigureAwait(false);

        string? lastClaimFailure = null;
        while (!token.IsCancellationRequested)
        {
            Guid? transportId = null;
            try
            {
                DateTime started = DateTime.UtcNow;
                var claim = await api.SshTransportRequestAsync(HttpMethod.Post, Path + "/claim", null, "ssh-transport-claim", token).ConfigureAwait(false);
                lastClaimFailure = null;
                var id = claim.GetProperty("transportId");
                if (id.ValueKind != JsonValueKind.Null)
                {
                    transportId = id.GetGuid();
                    log($"SSH transport {transportId} cabinet {cabinetId} claimed (operator_socket_ready).");
                    await RelayAsync(api, transportId.Value, cabinetId, log, token).ConfigureAwait(false);
                }
                else if (DateTime.UtcNow - started < IdleGuard)
                    await Task.Delay(IdleGuard, token).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
            catch (Exception e)
            {
                string reason = e switch
                {
                    AgentApiException apiError => apiError.Code,
                    SocketException socketError => socketError.SocketErrorCode.ToString(),
                    _ => e.GetType().Name,
                };
                if (transportId is not null || reason != lastClaimFailure)
                    log($"SSH transport {transportId?.ToString() ?? "(pending)"} cabinet {cabinetId} failed ({reason}).");
                if (transportId is null) lastClaimFailure = reason;
                await Task.Delay(ErrorBackoff, token).ConfigureAwait(false);
            }
        }
    }

    private static async Task RelayAsync(AgentApiClient api, Guid transportId, Guid cabinetId, Action<string> log, CancellationToken token)
    {
        string path = $"{Path}/{transportId:D}";
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(token);
        using var ssh = new TcpClient(AddressFamily.InterNetwork) { NoDelay = true };
        string reason = "relay_failed";
        try
        {
            await ssh.ConnectAsync(IPAddress.Loopback, 22, stop.Token).ConfigureAwait(false);
            log($"SSH transport {transportId} cabinet {cabinetId} connected (cabinet_loopback).");
            using NetworkStream socket = ssh.GetStream();
            Task upload = UploadAsync(api, path + "/data", socket, stop.Token);
            Task download = DownloadAsync(api, path + "/receive", socket, stop.Token);
            await Task.WhenAny(upload, download).ConfigureAwait(false);
            await stop.CancelAsync().ConfigureAwait(false);
            try { await Task.WhenAll(upload, download).ConfigureAwait(false); }
            catch (OperationCanceledException) when (stop.IsCancellationRequested && !token.IsCancellationRequested) { }
            reason = "relay_ended";
        }
        catch (AgentApiException e) when (e.Status == HttpStatusCode.NotFound) { reason = "platform_closed"; }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { reason = "agent_cancelled"; throw; }
        finally
        {
            log($"SSH transport {transportId} cabinet {cabinetId} closed ({reason}).");
            ssh.Dispose();
            using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(3));
            try { await api.SshTransportRequestAsync(HttpMethod.Delete, path, null, "server-ack", cleanup.Token).ConfigureAwait(false); }
            catch (AgentApiException) { } // The platform also closes on lease expiry if the link is gone.
            catch (OperationCanceledException) when (cleanup.IsCancellationRequested) { }
        }
    }

    private static async Task UploadAsync(AgentApiClient api, string path, NetworkStream socket, CancellationToken token)
    {
        byte[] buffer = new byte[ChunkBytes];
        while (true)
        {
            int count = await socket.ReadAsync(buffer.AsMemory(), token).ConfigureAwait(false);
            if (count == 0) return;
            await api.SshTransportRequestAsync(HttpMethod.Post, path, Convert.ToBase64String(buffer, 0, count), "server-ack", token).ConfigureAwait(false);
        }
    }

    private static async Task DownloadAsync(AgentApiClient api, string path, NetworkStream socket, CancellationToken token)
    {
        byte[] buffer = new byte[ChunkBytes];
        while (!token.IsCancellationRequested)
        {
            var frame = await api.SshTransportRequestAsync(HttpMethod.Post, path, null, "ssh-transport-data", token).ConfigureAwait(false);
            string? data = frame.GetProperty("data").GetString();
            if (data is null || !Convert.TryFromBase64String(data, buffer, out int count))
                throw new IOException("Invalid SSH transport frame.");
            if (count > 0) await socket.WriteAsync(buffer.AsMemory(0, count), token).ConfigureAwait(false);
        }
    }
}
#endif

using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using Cabinet.Agent.Core.Server;
using Xunit;

namespace Cabinet.Agent.Core.Tests;

public sealed class DownloadResumeTests : IDisposable
{
    private static readonly X509Certificate2 Ca = SelfSigned();
    private static readonly byte[] File1 = RandomNumberGenerator.GetBytes(300_000);
    private static readonly byte[] Junk = RandomNumberGenerator.GetBytes(250_000);
    private readonly string _dir = Directory.CreateTempSubdirectory("download-").FullName;
    private readonly List<(RangeHeaderValue? Range, RangeConditionHeaderValue? IfRange)> _asked = [];

    private static X509Certificate2 SelfSigned()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        return new CertificateRequest("CN=Test CA", key, HashAlgorithmName.SHA256).CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
    }

    public void Dispose() { try { Directory.Delete(_dir, recursive: true); } catch (IOException) { } }

    private string Destination => Path.Combine(_dir, "p.pkg");

    private AgentApiClient Client(FakeServer server) =>
        new(new Uri("https://platform.test:8443"), Ca, null, server.Handler) { DownloadRetryDelay = TimeSpan.FromMilliseconds(10) };

    private Task Download(AgentApiClient api, long max = 1_000_000) => api.DownloadPackageAsync(Guid.Parse("0f8fad5b-d9cb-469f-a165-70867728950e"), Destination, max, CancellationToken.None);

    /// <summary>The platform's answer: the whole file, or the rest of it when Range and a matching If-Range ask, cut off after <paramref name="cutAfter"/> bytes.</summary>
    private Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> Serve(byte[] file, string tag, Func<int, long?>? cutAfter = null, bool weak = false)
    {
        int call = 0;
        return (request, _) =>
        {
            call++;
            _asked.Add((request.Headers.Range, request.Headers.IfRange));
            long from = 0;
            if (request.Headers.Range?.Ranges.SingleOrDefault() is { From: { } f, To: null } && request.Headers.IfRange?.EntityTag?.Tag == $"\"{tag}\"" && f < file.Length)
                from = f;
            byte[] rest = file[(int)from..];
            long? cut = cutAfter?.Invoke(call);
            var response = new HttpResponseMessage(from > 0 ? HttpStatusCode.PartialContent : HttpStatusCode.OK)
            {
                Content = new StreamContent(new CutStream(rest, cut ?? long.MaxValue)),
            };
            response.Content.Headers.ContentLength = rest.Length;
            if (from > 0) response.Content.Headers.ContentRange = new ContentRangeHeaderValue(from, file.Length - 1, file.Length);
            response.Headers.ETag = new EntityTagHeaderValue($"\"{tag}\"", weak);
            return Task.FromResult(response);
        };
    }

    [Fact]
    public async Task A_download_cut_off_part_way_is_asked_for_again_from_where_it_stopped_and_arrives_whole()
    {
        var server = new FakeServer { Download = Serve(File1, "v1", call => call == 1 ? 120_000 : null) };
        using var api = Client(server);
        await Download(api);
        Assert.Equal(File1, File.ReadAllBytes(Destination));
        Assert.Equal(2, _asked.Count);
        Assert.Null(_asked[0].Range);
        Assert.True(_asked[1].Range!.Ranges.Single().From >= 81_920, "the second request starts where the kept part ends");
        Assert.Equal("\"v1\"", _asked[1].IfRange!.EntityTag!.Tag);
        Assert.False(File.Exists(Destination + ".part"));
        Assert.False(File.Exists(Destination + ".part.tag"));
    }

    [Fact]
    public async Task A_file_that_changed_in_between_is_sent_whole_and_never_spliced()
    {
        byte[] file2 = RandomNumberGenerator.GetBytes(250_000);
        var server = new FakeServer { Download = Serve(File1, "v1", _ => 100_000) };
        using var api = Client(server);
        await Assert.ThrowsAsync<AgentApiException>(() => Download(api));
        Assert.True(File.Exists(Destination + ".part"));
        server.Download = Serve(file2, "v2");
        await Download(api);
        Assert.Equal(file2, File.ReadAllBytes(Destination));
    }

    [Fact]
    public async Task No_free_slot_is_thrown_as_busy_with_the_wait_and_the_kept_part_is_resumed_next_time()
    {
        var server = new FakeServer { Download = Serve(File1, "v1", call => call <= 3 ? 90_000 : null) };
        using var api = Client(server);
        await Assert.ThrowsAsync<AgentApiException>(() => Download(api));
        long kept = new FileInfo(Destination + ".part").Length;
        server.Download = (_, _) => Task.FromResult(FakeServer.Status(HttpStatusCode.ServiceUnavailable, TimeSpan.FromSeconds(120)));
        var busy = await Assert.ThrowsAsync<AgentApiException>(() => Download(api));
        Assert.Equal("busy", busy.Code);
        Assert.Equal(TimeSpan.FromSeconds(120), busy.RetryAfter);
        Assert.Equal(kept, new FileInfo(Destination + ".part").Length);
        _asked.Clear();
        server.Download = Serve(File1, "v1");
        await Download(api);
        Assert.Equal(kept, _asked.Single().Range!.Ranges.Single().From);
        Assert.Equal(File1, File.ReadAllBytes(Destination));
    }

    [Theory]
    [InlineData("not a tag")]
    [InlineData("W/\"v1\"")]
    [InlineData("\"v1\"\r\nX-Injected: 1")]
    [InlineData("")]
    public async Task A_kept_part_with_a_broken_or_weak_tag_is_not_resumed(string tag)
    {
        File.WriteAllBytes(Destination + ".part", File1[..50_000]);
        File.WriteAllText(Destination + ".part.tag", tag);
        var server = new FakeServer { Download = Serve(File1, "v1") };
        using var api = Client(server);
        await Download(api);
        Assert.Null(_asked.Single().Range);
        Assert.Equal(File1, File.ReadAllBytes(Destination));
    }

    [Fact]
    public async Task A_weak_tag_from_the_server_is_not_kept_so_a_cut_off_starts_again()
    {
        var server = new FakeServer { Download = Serve(File1, "v1", call => call == 1 ? 100_000 : null, weak: true) };
        using var api = Client(server);
        await Download(api);
        Assert.All(_asked, a => Assert.Null(a.Range));
        Assert.Equal(File1, File.ReadAllBytes(Destination));
    }

    [Theory]
    [InlineData(5, 299_999, 300_000)]   // does not start where the kept part ends
    [InlineData(-1, 299_998, 300_000)]  // does not run to the end
    [InlineData(-1, 1_999_999, 2_000_000)] // larger than allowed
    public async Task A_partial_answer_that_does_not_follow_on_is_discarded_and_the_file_fetched_again(long startShift, long end, long total)
    {
        File.WriteAllBytes(Destination + ".part", File1[..50_000]);
        File.WriteAllText(Destination + ".part.tag", "\"v1\"");
        int call = 0;
        var whole = Serve(File1, "v1");
        var server = new FakeServer
        {
            Download = (request, token) =>
            {
                if (++call > 1) return whole(request, token);
                _asked.Add((request.Headers.Range, request.Headers.IfRange));
                long start = startShift < 0 ? 50_000 : 50_000 + startShift;
                // Not the rest of the file: appended to the kept part, it would make a file that is not File1.
                var response = new HttpResponseMessage(HttpStatusCode.PartialContent) { Content = new ByteArrayContent(Junk) };
                response.Content.Headers.ContentRange = new ContentRangeHeaderValue(start, end, total);
                response.Headers.ETag = new EntityTagHeaderValue("\"v1\"");
                return Task.FromResult(response);
            },
        };
        using var api = Client(server);
        await Download(api);
        Assert.Equal(2, _asked.Count);
        Assert.Equal(50_000, _asked[0].Range!.Ranges.Single().From);
        Assert.Null(_asked[1].Range);
        Assert.Null(_asked[1].IfRange);
        Assert.Equal(File1, File.ReadAllBytes(Destination));
        Assert.False(File.Exists(Destination + ".part"));
    }

    [Fact]
    public async Task A_refused_range_discards_the_kept_part()
    {
        File.WriteAllBytes(Destination + ".part", File1[..50_000]);
        File.WriteAllText(Destination + ".part.tag", "\"v1\"");
        int call = 0;
        var whole = Serve(File1, "v1");
        var server = new FakeServer
        {
            Download = (request, token) => ++call == 1 ? Task.FromResult(FakeServer.Status(HttpStatusCode.RequestedRangeNotSatisfiable)) : whole(request, token),
        };
        using var api = Client(server);
        await Download(api);
        Assert.Null(_asked.Single().Range);
        Assert.Equal(File1, File.ReadAllBytes(Destination));
    }

    [Fact]
    public async Task A_file_over_the_cap_is_refused_and_nothing_is_kept()
    {
        var server = new FakeServer { Download = Serve(File1, "v1") };
        using var api = Client(server);
        var e = await Assert.ThrowsAsync<AgentApiException>(() => Download(api, max: 100_000));
        Assert.Equal("too_large", e.Code);
        Assert.False(File.Exists(Destination + ".part"));
        Assert.False(File.Exists(Destination));
    }

    [Fact]
    public async Task A_refused_download_discards_the_kept_part()
    {
        File.WriteAllBytes(Destination + ".part", File1[..50_000]);
        File.WriteAllText(Destination + ".part.tag", "\"v1\"");
        var server = new FakeServer { Download = (_, _) => Task.FromResult(FakeServer.Status(HttpStatusCode.NotFound)) };
        using var api = Client(server);
        var e = await Assert.ThrowsAsync<AgentApiException>(() => Download(api));
        Assert.Equal("download_refused", e.Code);
        Assert.False(File.Exists(Destination + ".part"));
        Assert.False(File.Exists(Destination + ".part.tag"));
    }

    /// <summary>A response body that stops with a network error after a number of bytes.</summary>
    private sealed class CutStream(byte[] bytes, long cutAfter) : Stream
    {
        private long _at;
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => _at; set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override int Read(byte[] buffer, int offset, int count)
        {
            if (_at >= cutAfter) throw new IOException("The connection was reset.");
            int n = (int)Math.Min(Math.Min(count, bytes.Length - _at), cutAfter - _at);
            Array.Copy(bytes, _at, buffer, offset, n);
            _at += n;
            return n;
        }
    }
}

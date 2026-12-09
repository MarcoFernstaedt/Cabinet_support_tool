using Cabinet.Agent.Contracts;

namespace Cabinet.Agent.Core.Monitoring;

/// <summary>
/// The fixed drives' size and free space for the heartbeat, at most once an hour: the server alerts on each drive by percent and by
/// size (the plan to completion kept in the project vault, PR 1). Reading the drives is a plain file-system query that needs no rights. A drive
/// that cannot be read is left out; nothing is sent when none can be.
/// </summary>
public sealed class VolumeReport(Func<IEnumerable<VolumeReport.Reading>> read, TimeProvider clock)
{
    /// <summary>How often the drives are sent once the server has accepted them.</summary>
    public static readonly TimeSpan Every = TimeSpan.FromHours(1);

    /// <summary>The most drives sent, matching the heartbeat contract.</summary>
    public const int Max = 8;

    /// <summary>One drive as the file system reports it.</summary>
    public readonly record struct Reading(string Name, DriveType Type, bool Ready, long SizeBytes, long FreeBytes);

    private DateTimeOffset? _sentAt;

    /// <summary>The drives to send with this heartbeat, or null when they were sent within the hour or none can be read.</summary>
    public IReadOnlyList<HeartbeatVolume>? Due()
    {
        if (_sentAt is { } at)
        {
            TimeSpan since = clock.GetUtcNow() - at;
            // A clock set back is not left waiting for the time it lost.
            if (since >= TimeSpan.Zero && since < Every) return null;
        }
        try { return Fixed(read()) is { Count: > 0 } volumes ? volumes : null; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    /// <summary>The server accepted a heartbeat that carried the drives: the next are due in an hour.</summary>
    public void Sent() => _sentAt = clock.GetUtcNow();

    /// <summary>The ready fixed drives with a letter and a size, in letter order, at most <see cref="Max"/>.</summary>
    public static IReadOnlyList<HeartbeatVolume> Fixed(IEnumerable<Reading> drives) => drives
        .Where(d => d.Type == DriveType.Fixed && d.Ready && d.SizeBytes > 0 && d.FreeBytes >= 0 && Letter(d.Name) is not null)
        .Select(d => new HeartbeatVolume { Drive = Letter(d.Name)!, SizeBytes = d.SizeBytes, FreeBytes = Math.Min(d.FreeBytes, d.SizeBytes) })
        .DistinctBy(v => v.Drive)
        .OrderBy(v => v.Drive, StringComparer.Ordinal)
        .Take(Max)
        .ToList();

    /// <summary>
    /// The fixed drives this machine has, as the file system lists them. Other drives are skipped before they are asked anything, so an
    /// empty optical drive or a slow network share is never queried; a fixed drive that fails to answer is left out.
    /// </summary>
    public static IEnumerable<Reading> System()
    {
        foreach (DriveInfo d in DriveInfo.GetDrives())
        {
            if (d.DriveType != DriveType.Fixed) continue;
            Reading? r;
            try { r = new Reading(d.Name, DriveType.Fixed, d.IsReady, d.IsReady ? d.TotalSize : 0, d.IsReady ? d.TotalFreeSpace : 0); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { r = null; }
            if (r is { } reading) yield return reading;
        }
    }

    /// <summary>"C:" from a root such as "C:\" or "c:"; null for anything that is not a drive letter.</summary>
    private static string? Letter(string name)
    {
        string root = name.TrimEnd('\\', '/');
        return root.Length == 2 && root[1] == ':' && char.IsAsciiLetter(root[0]) ? $"{char.ToUpperInvariant(root[0])}:" : null;
    }
}

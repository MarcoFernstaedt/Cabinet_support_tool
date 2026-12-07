using System.Runtime.Versioning;
using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core;
using Cabinet.Agent.Core.Helpers;

namespace Cabinet.Agent.Windows;

/// <summary>The reads that need the broker's rights: event logs, Windows Update, disk health and files.list.</summary>
[SupportedOSPlatform("windows")]
public static class BrokerReadOperations
{
    private const int MaxEntries = 200_000;

    /// <summary>The operations the broker serves, for its request handler.</summary>
    public static OperationRegistry Registry() => new OperationRegistry()
        .Register<EmptyParams, EventlogChannelsOutput>(Catalog.EventlogChannels, EventLogOperations.ChannelsAsync)
        .Register<EventlogQueryParams, EventlogQueryOutput>(Catalog.EventlogQuery, EventLogOperations.QueryAsync)
        .Register<BootHistoryParams, BootHistoryOutput>(Catalog.BootHistory, EventLogOperations.BootHistoryAsync)
        .Register<EmptyParams, CrashListOutput>(Catalog.CrashList, CrashOperations.ListAsync)
        .Register<EventlogGetParams, EventlogGetOutput>(Catalog.EventlogGet, EventLogOperations.GetAsync)
        .Register<EmptyParams, UpdatesStatusOutput>(Catalog.UpdatesStatus, SystemOperations.UpdatesStatusAsync)
        .Register<FilesListParams, FilesListOutput>(Catalog.FilesList, FilesListAsync)
        .Register<EmptyParams, SystemPerformanceOutput>(Catalog.SystemPerformance, new LiveReadings().PerformanceAsync)
        .Register<EmptyParams, NetworkListenersOutput>(Catalog.NetworkListeners, new LiveReadings().ListenersAsync);

    /// <summary>
    /// Lists one directory on C:. Listing only: no file is opened. The path
    /// and every directory above it must be ordinary directories, because a
    /// junction or symbolic link could lead the listing somewhere else.
    /// </summary>
    public static Task<FilesListOutput> FilesListAsync(FilesListParams p, CancellationToken token)
    {
        string path = FilesListing.Canonical(p.Path)
            ?? throw new OperationFailedException("not_found", "That path names a device or is not a plain directory path.");
        foreach (string directory in FilesListing.SelfAndAncestors(path))
        {
            FileAttributes attributes;
            try { attributes = File.GetAttributes(directory); }
            catch (Exception e) when (e is FileNotFoundException or DirectoryNotFoundException)
            {
                throw new OperationFailedException("not_found", "That directory does not exist.");
            }
            catch (Exception e) when (e is UnauthorizedAccessException or IOException)
            {
                throw new OperationFailedException("execution_failed", "Windows refused access to that directory.");
            }
            if ((attributes & FileAttributes.Directory) == 0) throw new OperationFailedException("not_found", "That path is a file, not a directory.");
            if (directory != "C:\\" && (attributes & FileAttributes.ReparsePoint) != 0)
                throw new OperationFailedException("unavailable", "That path goes through a link or junction, which files.list does not follow.");
        }

        var entries = new List<FileEntry>();
        var options = new EnumerationOptions { RecurseSubdirectories = false, IgnoreInaccessible = true, AttributesToSkip = 0, ReturnSpecialDirectories = false };
        foreach (FileSystemInfo info in new DirectoryInfo(path).EnumerateFileSystemInfos("*", options))
        {
            token.ThrowIfCancellationRequested();
            if (entries.Count >= MaxEntries) break;
            if (info.Name.Length is 0 or > 256 || info.Name.Any(char.IsControl)) continue;
            bool isDirectory = (info.Attributes & FileAttributes.Directory) != 0;
            entries.Add(new FileEntry
            {
                Name = info.Name,
                Type = isDirectory ? FileEntryType.Directory : FileEntryType.File,
                SizeBytes = isDirectory ? null : ((FileInfo)info).Length,
                ModifiedAt = info.LastWriteTimeUtc.Year > 1601 ? new DateTimeOffset(info.LastWriteTimeUtc, TimeSpan.Zero) : null,
            });
        }
        int page = p.Page ?? 1;
        var (slice, hasMore) = FilesListing.Page(entries, page, p.PageSize ?? 100);
        return Task.FromResult(new FilesListOutput { Path = path, Page = page, Entries = slice, HasMore = hasMore });
    }
}

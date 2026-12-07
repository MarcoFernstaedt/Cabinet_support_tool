using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Monitoring;

namespace Cabinet.Agent.Core.Tests;

public class VolumeReportTests
{
    private static VolumeReport.Reading Drive(string name, long size, long free, DriveType type = DriveType.Fixed, bool ready = true) =>
        new(name, type, ready, size, free);

    [Fact]
    public void Only_ready_fixed_drives_with_a_letter_and_a_size_are_sent_in_letter_order()
    {
        IReadOnlyList<HeartbeatVolume> v = VolumeReport.Fixed([
            Drive("D:\\", 1_000, 400), Drive("C:\\", 500, 100),
            Drive("E:\\", 64, 10, DriveType.Removable), Drive("F:\\", 700, 0, DriveType.CDRom), Drive("Z:\\", 900, 90, DriveType.Network),
            Drive("G:\\", 100, 50, ready: false), Drive("H:\\", 0, 0), Drive("I:\\", 100, -1),
            Drive("\\\\server\\share\\", 100, 10), Drive("C:\\Mount\\", 100, 10), Drive("", 100, 10)]);
        Assert.Equal(["C:", "D:"], v.Select(x => x.Drive));
        Assert.Equal(100, v[0].FreeBytes);
        Assert.Equal(500, v[0].SizeBytes);
    }

    [Fact]
    public void A_lower_case_letter_is_named_as_windows_names_it_and_free_space_never_exceeds_the_size()
    {
        HeartbeatVolume v = Assert.Single(VolumeReport.Fixed([Drive("c:", 100, 250)]));
        Assert.Equal("C:", v.Drive);
        Assert.Equal(100, v.FreeBytes);
    }

    [Fact]
    public void At_most_eight_drives_are_sent_and_a_letter_only_once()
    {
        IEnumerable<VolumeReport.Reading> many = Enumerable.Range(0, 12).Select(i => Drive($"{(char)('C' + i)}:\\", 100, 50)).Append(Drive("C:\\", 999, 1));
        IReadOnlyList<HeartbeatVolume> v = VolumeReport.Fixed(many);
        Assert.Equal(VolumeReport.Max, v.Count);
        Assert.Equal(v.Count, v.Select(x => x.Drive).Distinct().Count());
        Assert.Equal(100, v.Single(x => x.Drive == "C:").SizeBytes);
    }

    [Fact]
    public void The_drives_are_sent_again_an_hour_after_the_server_accepted_them_not_before()
    {
        var clock = new ManualClock(Fixtures.Start);
        int reads = 0;
        var report = new VolumeReport(() => { reads++; return [Drive("C:\\", 100, 40)]; }, clock);

        Assert.NotNull(report.Due());
        Assert.NotNull(report.Due());           // not accepted yet (the heartbeat failed): offered again
        report.Sent();
        clock.Advance(TimeSpan.FromMinutes(59));
        Assert.Null(report.Due());
        clock.Advance(TimeSpan.FromMinutes(1));
        Assert.NotNull(report.Due());
        Assert.Equal(3, reads);                 // the drives are not read while nothing is due
    }

    [Fact]
    public void A_clock_set_back_does_not_hold_the_drives_back()
    {
        var clock = new ManualClock(Fixtures.Start);
        var report = new VolumeReport(() => [Drive("C:\\", 100, 40)], clock);
        report.Sent();
        clock.Advance(TimeSpan.FromDays(-1));
        Assert.NotNull(report.Due());
    }

    [Fact]
    public void Nothing_is_sent_when_no_drive_can_be_read_or_the_read_fails()
    {
        var clock = new ManualClock(Fixtures.Start);
        Assert.Null(new VolumeReport(() => [Drive("E:\\", 64, 10, DriveType.Removable)], clock).Due());
        Assert.Null(new VolumeReport(() => throw new IOException("device not ready"), clock).Due());
        Assert.Null(new VolumeReport(() => throw new UnauthorizedAccessException(), clock).Due());
    }

    [Fact]
    public void This_machine_s_drives_can_be_listed_without_rights()
    {
        IReadOnlyList<HeartbeatVolume> v = VolumeReport.Fixed(VolumeReport.System());
        Assert.All(v, x => { Assert.Matches("^[A-Z]:$", x.Drive); Assert.InRange(x.FreeBytes, 0, x.SizeBytes); });
    }
}

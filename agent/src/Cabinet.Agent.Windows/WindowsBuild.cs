using System.Globalization;
using Cabinet.Agent.Contracts;
using Cabinet.Agent.Core.Server;
using Microsoft.Win32;

namespace Cabinet.Agent.Windows;

public static class WindowsBuild
{
    private const string CurrentVersionKey = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion";

    public static AgentOs Current()
    {
        using RegistryKey? nt = Registry.LocalMachine.OpenSubKey(CurrentVersionKey);
        int build = int.TryParse(nt?.GetValue("CurrentBuild") as string, NumberStyles.None, CultureInfo.InvariantCulture, out int b) ? b : Environment.OSVersion.Version.Build;
        int revision = nt?.GetValue("UBR") is int u && u >= 0 ? u : 0;
        bool server = string.Equals(nt?.GetValue("InstallationType") as string, "Server", StringComparison.OrdinalIgnoreCase);
        return new AgentOs { Product = CapabilityReport.ProductFor(build, server), Build = Math.Clamp(build, 0, 999_999), Revision = Math.Min(revision, 999_999) };
    }
}

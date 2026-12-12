// Wolf TV's "shell" on Windows: what Windows starts instead of its desktop (Explorer)
// when the TV's user signs in. It opens Wolf TV and opens it again if it ever closes,
// so the Windows desktop, taskbar and Start menu never show.
// If Wolf TV can't start (it closes 4 times in 2 minutes), it puts the normal Windows
// desktop back and signs out, so the PC is never stuck on a black screen.
// Built on the PC itself by setup.ps1 with the C# compiler that comes with Windows.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Runtime.InteropServices;
using Microsoft.Win32;

static class WolfShell
{
    const string ExeName = "PS5 Game Launcher";

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);

    // Windows' taskbar must never show over the TV. It appears when something starts Explorer
    // (explorer.exe thinks it's the shell); it's closed again unless a folder window is open
    // (someone is copying files, e.g. for an update).
    static void WatchTaskbar()
    {
        int seen = 0;
        while (true)
        {
            Thread.Sleep(2000);
            try
            {
                bool bar = FindWindow("Shell_TrayWnd", null) != IntPtr.Zero;
                bool folder = FindWindow("CabinetWClass", null) != IntPtr.Zero;
                seen = bar && !folder ? seen + 1 : 0;
                if (seen >= 2)
                {
                    foreach (var p in Process.GetProcessesByName("explorer")) try { p.Kill(); } catch { }
                    seen = 0;
                }
            }
            catch { }
        }
    }

    static void Main()
    {
        new Thread(WatchTaskbar) { IsBackground = true }.Start();
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string exe = Path.Combine(dir, "app", ExeName + ".exe");
        var closes = new List<DateTime>();
        string flag = Path.Combine(dir, "updating");
        while (true)
        {
            // Wolf TV is updating itself (main/updater.js): wait for the new one (10 minutes at most).
            for (int i = 0; File.Exists(flag) && i < 600; i++) Thread.Sleep(1000);
            if (File.Exists(flag)) try { File.Delete(flag); } catch { }
            if (!File.Exists(exe)) { Rescue(); return; }
            try
            {
                var p = Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = Path.GetDirectoryName(exe), UseShellExecute = false });
                p.WaitForExit();
            }
            catch { }
            // Wolf TV restarting itself (an update, Developer Mode) starts a new process: wait for it.
            while (Process.GetProcessesByName(ExeName).Length > 0) Thread.Sleep(2000);
            if (File.Exists(flag)) continue;   // (an update isn't a crash)
            closes.Add(DateTime.Now);
            closes.RemoveAll(t => (DateTime.Now - t).TotalSeconds > 120);
            if (closes.Count >= 4) { Rescue(); return; }
            Thread.Sleep(1500);
        }
    }

    // The normal Windows desktop for the next sign-in, then sign out.
    static void Rescue()
    {
        try
        {
            using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows NT\CurrentVersion\Winlogon"))
                k.SetValue("Shell", "explorer.exe");
        }
        catch { }
        try { Process.Start(new ProcessStartInfo("shutdown.exe", "/l") { UseShellExecute = false, CreateNoWindow = true }); }
        catch { Process.Start("explorer.exe"); }
    }
}

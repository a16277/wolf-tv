// Wolf TV on Windows, console mode (WolfShell.exe next to the app): nothing of Windows shows on the TV.
// A small watcher (C# inside one hidden PowerShell, started once) looks at the windows a few times a
// second and:
//  - turns every app or game window that has Windows' frame (title bar, minimise / maximise / close,
//    borders) into a borderless window that fills the screen, as apps open on a PS5;
//  - hides Windows' taskbar the moment anything shows it (unless a folder window is open: someone is
//    doing maintenance).
// Left alone: Wolf TV itself, dialogs and small windows (splash screens, pop-ups), tool windows, and
// Windows' own maintenance tools (Explorer, Task Manager, PowerShell, Command Prompt, Notepad…).
// It stops by itself when Wolf TV closes.

const { spawn } = require('child_process');
const path = require('path');

const CS = String.raw`
using System; using System.Collections.Generic; using System.Diagnostics; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class WolfWin {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetLong(IntPtr h, int i);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetLong(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public int dwFlags; }
  const long WS_CAPTION = 0xC00000, WS_THICKFRAME = 0x40000, WS_SYSMENU = 0x80000, WS_MINBOX = 0x20000, WS_MAXBOX = 0x10000;
  const long EX_TOOL = 0x80, EX_DLGFRAME = 0x1, EX_WINEDGE = 0x100, EX_CLIENTEDGE = 0x200, EX_STATIC = 0x20000, EX_NOACTIVATE = 0x8000000;
  static readonly HashSet<string> Skip = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "PS5 Game Launcher", "WolfShell", "syshelper", "explorer", "powershell", "pwsh", "cmd", "conhost", "OpenConsole",
    "WindowsTerminal", "Taskmgr", "mmc", "regedit", "notepad", "ApplicationFrameHost", "TextInputHost", "ShellExperienceHost",
    "StartMenuExperienceHost", "SearchHost", "LockApp", "SystemSettings", "Autologon", "Autologon64", "msiexec", "consent" };
  static readonly Dictionary<int, string> Names = new Dictionary<int, string>();
  static string NameOf(int pid) {
    string n;
    if (Names.TryGetValue(pid, out n)) return n;
    try { n = Process.GetProcessById(pid).ProcessName; } catch { n = null; }
    if (Names.Count > 400) Names.Clear();
    Names[pid] = n;
    return n;
  }
  static bool Fix(IntPtr h, IntPtr l) {
    try {
      if (!IsWindowVisible(h) || IsIconic(h) || GetWindow(h, 4) != IntPtr.Zero) return true;   // hidden, minimised, or a dialog of another window
      long st = GetLong(h, -16).ToInt64(), ex = GetLong(h, -20).ToInt64();
      if ((ex & EX_TOOL) != 0 || (ex & EX_NOACTIVATE) != 0) return true;
      if ((st & WS_CAPTION) != WS_CAPTION && (st & WS_THICKFRAME) == 0) return true;            // no frame: games, splash screens, Edge apps
      RECT r; GetWindowRect(h, out r);
      if (r.R - r.L < 480 || r.B - r.T < 320) return true;                                       // small: pop-ups, messages
      var cls = new StringBuilder(64); GetClassName(h, cls, 64);
      string c = cls.ToString();
      if (c == "#32770" || c == "Shell_TrayWnd" || c == "Progman" || c == "WorkerW" || c == "CabinetWClass") return true;
      int pid; GetWindowThreadProcessId(h, out pid);
      string name = NameOf(pid);
      if (name == null || Skip.Contains(name)) return true;
      var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(mi);
      GetMonitorInfo(MonitorFromWindow(h, 2), ref mi);
      var m = mi.rcMonitor;
      SetLong(h, -16, new IntPtr(st & ~(WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINBOX | WS_MAXBOX)));
      SetLong(h, -20, new IntPtr(ex & ~(EX_DLGFRAME | EX_WINEDGE | EX_CLIENTEDGE | EX_STATIC)));
      SetWindowPos(h, IntPtr.Zero, m.L, m.T, m.R - m.L, m.B - m.T, 0x0020 | 0x0004 | 0x0040);   // frame changed, same order, shown
      Console.WriteLine("fullscreen " + name + " (" + c + ")");
    } catch { }
    return true;
  }
  public static void Run(int parent) {
    SetProcessDPIAware();
    EnumProc fix = Fix;
    while (true) {
      try { if (Process.GetProcessById(parent).HasExited) return; } catch { return; }
      try {
        IntPtr bar = FindWindow("Shell_TrayWnd", null);
        if (bar != IntPtr.Zero && IsWindowVisible(bar) && FindWindow("CabinetWClass", null) == IntPtr.Zero) { ShowWindow(bar, 0); Console.WriteLine("taskbar hidden"); }
        EnumWindows(fix, IntPtr.Zero);
      } catch { }
      Thread.Sleep(500);
    }
  }
}`;

let child = null;
let restarts = 0;

/** Start the watcher (once). log(text) gets what it did. */
function start(log = () => {}) {
  if (child || process.platform !== 'win32') return;
  const script = `$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\nAdd-Type -TypeDefinition @'\n${CS}\n'@\n[WolfWin]::Run(${process.pid})`;
  const enc = Buffer.from(script, 'utf16le').toString('base64');
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', enc], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { log('warn', `window watcher: ${e.message}`); return; }
  child.stdout.on('data', (d) => String(d).split(/\r?\n/).filter(Boolean).forEach((l) => log('info', l)));
  child.stderr.on('data', (d) => { const t = String(d).trim(); if (t && !/^#< CLIXML|<Objs /.test(t)) log('warn', `window watcher: ${t.slice(0, 300)}`); });
  child.on('exit', (code) => {
    child = null;
    // Closed by something else while Wolf TV runs: started again in a moment.
    if (code !== 0 && ++restarts <= 3) setTimeout(() => start(log), 5000).unref();
  });
}

module.exports = { start };

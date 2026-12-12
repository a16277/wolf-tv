// Launcher updates from the GitHub Releases page (Settings › System › Software
// Update). The newest published release (pre-releases too, no drafts) is
// compared with this version; its "…Setup….exe" is downloaded, checked
// against the SHA-512 that electron-builder writes into latest.yml (uploaded
// with the release), and run silently once the launcher has closed:
//   Setup.exe /S --updated --force-run
// /S installs without pages over the existing installation (same folder,
// settings and library kept), --updated skips the "Extras" page
// (build/installer.nsh) and --force-run starts the launcher again.
// A copy unpacked from the zip has no installer to run: it only learns of the
// update and opens the download page.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { app, shell } = require('electron');

// Wolf TV (installed by install/windows/setup.ps1 in C:\WolfTV\app, next to WolfShell.exe): its own
// releases, as a zip of the whole app that replaces C:\WolfTV\app (see installWolf below).
const WOLF_ROOT = path.resolve(path.dirname(process.execPath), '..');
const WOLF = process.platform === 'win32' && fs.existsSync(path.join(WOLF_ROOT, 'WolfShell.exe'));
const WOLF_ASSET = /^wolf-tv-app-win-x64\.zip$/i;
const REPO = WOLF ? 'a16277/wolf-tv' : 'arisqz/PS5-GameLauncher';
const RELEASES = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
const PAGE = `https://github.com/${REPO}/releases/latest`;
const AUTO_EVERY = 6 * 60 * 60 * 1000;

/** "v1.2.0-beta" -> [1, 2, 0, "beta"]; null when it isn't a version. */
function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?$/.exec(String(v || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0), m[4] || ''] : null;
}

/** Semver order: 1.1.0 > 1.1.0-beta > 1.0.0. */
function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  if (x[3] === y[3]) return 0;
  if (!x[3]) return 1;
  if (!y[3]) return -1;
  return x[3].localeCompare(y[3], undefined, { numeric: true });
}

/** Markdown of the release notes as plain lines for the UI. */
function plainNotes(md) {
  return String(md || '')
    .replace(/\r/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim();
}

class Updater {
  constructor({ send, settings }) {
    this.send = send;
    this.settings = settings;
    this.timer = null;
    this.busy = null;
    this.state = {
      current: app.getVersion(),
      installable: this.installable(),
      status: 'idle', // idle | checking | none | available | downloading | ready | installing | error
      latest: null, // { version, tag, name, notes, url, size, published, asset }
      progress: 0,
      checked: 0,
      error: null,
    };
  }

  /** Installed with the setup (it left its uninstaller next to the launcher), not run from the zip. */
  installable() {
    if (!app.isPackaged) return false;
    if (WOLF) return true;
    const dir = path.dirname(process.execPath);
    try {
      return fs.readdirSync(dir).some((f) => /^Uninstall .*\.exe$/i.test(f));
    } catch {
      return false;
    }
  }

  publicState() {
    return { ...this.state };
  }

  set(patch) {
    Object.assign(this.state, patch);
    this.send('update:state', this.publicState());
  }

  /** Check at startup and every few hours when Settings › System › Check Automatically is on. */
  start() {
    clearTimeout(this.timer);
    const run = async () => {
      if (this.settings.data.autoUpdateCheck !== false && this.state.status !== 'downloading' && this.state.status !== 'ready') {
        const before = this.state.latest && this.state.latest.version;
        await this.check().catch(() => {});
        const l = this.state.latest;
        if (this.state.status === 'available' && l && l.version !== before) {
          this.send('notify', { title: 'Update available', body: `${WOLF ? 'Wolf TV' : 'PS5 Game Launcher'} ${l.version}`, icon: 'download', kind: 'system', template: 'A' });
        }
      }
      this.timer = setTimeout(run, AUTO_EVERY);
    };
    this.timer = setTimeout(run, 15000);
  }

  stop() {
    clearTimeout(this.timer);
  }

  async fetchJson(url) {
    const res = await fetch(url, { headers: { 'User-Agent': 'PS5GameLauncher', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (res.status === 403 || res.status === 429) throw new Error('GitHub asked to wait a moment. Try again later.');
    if (res.status === 404 && WOLF) throw new Error('No Wolf TV updates are published yet.');
    if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
    return res.json();
  }

  /** Is there a newer release than this version? */
  check() {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      this.set({ status: 'checking', error: null });
      try {
        const list = await this.fetchJson(RELEASES);
        const releases = (Array.isArray(list) ? list : []).filter((r) => !r.draft && parseVersion(r.tag_name));
        releases.sort((a, b) => compareVersions(b.tag_name, a.tag_name));
        const r = releases[0];
        if (!r || compareVersions(r.tag_name, this.state.current) <= 0) {
          this.set({ status: 'none', latest: null, checked: Date.now() });
          return this.publicState();
        }
        const asset = (r.assets || []).find((a) => (WOLF ? WOLF_ASSET : /setup.*\.exe$/i).test(a.name));
        const yml = (r.assets || []).find((a) => /^latest\.yml$/i.test(a.name));
        this.set({
          status: 'available',
          checked: Date.now(),
          latest: {
            version: String(r.tag_name).replace(/^v/, ''),
            tag: r.tag_name,
            name: r.name || r.tag_name,
            notes: plainNotes(r.body),
            url: r.html_url || PAGE,
            published: r.published_at,
            size: asset ? asset.size : 0,
            asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size, digest: asset.digest || null } : null,
            yml: yml ? yml.browser_download_url : null,
          },
        });
      } catch (err) {
        const msg = err && err.name === 'TimeoutError' ? 'GitHub can’t be reached. Check the internet connection.' : String((err && err.message) || err);
        this.set({ status: 'error', error: /fetch failed/i.test(msg) ? 'GitHub can’t be reached. Check the internet connection.' : msg });
      } finally {
        this.busy = null;
      }
      return this.publicState();
    })();
    return this.busy;
  }

  /** The SHA-512 (base64) latest.yml gives for the setup, if the release has it. */
  async expectedHash(l) {
    if (!l.yml) return null;
    try {
      const res = await fetch(l.yml, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      const text = await res.text();
      const name = l.asset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // The entry under files: whose url is this setup, else the top-level sha512.
      const entry = new RegExp(`url:\\s*${name}\\s*\\n\\s*sha512:\\s*(\\S+)`).exec(text);
      const top = /^sha512:\s*(\S+)/m.exec(text);
      return (entry && entry[1]) || (top && top[1]) || null;
    } catch {
      return null;
    }
  }

  /** Download the setup (with progress) and check it. */
  async download() {
    const l = this.state.latest;
    if (!l) throw new Error('Check for updates first.');
    if (!this.state.installable || !l.asset) {
      shell.openExternal(l.url || PAGE);
      return this.publicState();
    }
    if (this.state.status === 'downloading' || this.state.status === 'ready') return this.publicState();
    const dir = path.join(app.getPath('temp'), 'PS5GameLauncher-update');
    const file = path.join(dir, l.asset.name);
    this.set({ status: 'downloading', progress: 0, error: null });
    try {
      fs.mkdirSync(dir, { recursive: true });
      const res = await fetch(l.asset.url);
      if (!res.ok || !res.body) throw new Error(`The download failed (${res.status}).`);
      const total = Number(res.headers.get('content-length')) || l.asset.size || 0;
      const hash = crypto.createHash('sha512');
      const out = fs.createWriteStream(file);
      let done = 0;
      let shown = 0;
      for await (const chunk of res.body) {
        hash.update(chunk);
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        done += chunk.length;
        const p = total ? done / total : 0;
        if (p - shown >= 0.01) {
          shown = p;
          this.set({ progress: p });
        }
      }
      await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
      let want = await this.expectedHash(l);
      let got = null;
      // Wolf TV's zip: GitHub's own SHA-256 of the file ("sha256:<hex>"), when it gives one.
      if (WOLF && l.asset.digest && /^sha256:/.test(l.asset.digest)) {
        want = l.asset.digest.slice(7);
        got = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      } else got = want ? hash.digest('base64') : null;
      if (want && got !== want) {
        fs.rmSync(file, { force: true });
        throw new Error('The download doesn’t match the release (its checksum differs). Try again.');
      }
      this.file = file;
      this.set({ status: 'ready', progress: 1, verified: !!want });
    } catch (err) {
      this.set({ status: 'error', error: String((err && err.message) || err) });
    }
    return this.publicState();
  }

  /**
   * Close the launcher and install: a hidden PowerShell waits for the launcher
   * and its helper to exit (the helper's files are being replaced), then runs
   * the setup silently, which starts the new launcher at the end.
   */
  install(quit) {
    if (this.state.status !== 'ready' || !this.file || !fs.existsSync(this.file)) throw new Error('Download the update first.');
    this.set({ status: 'installing' });
    const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
    if (WOLF) return this.installWolf(quit, q);
    const script = [
      `Wait-Process -Id ${process.pid} -Timeout 60 -ErrorAction SilentlyContinue`,
      `Wait-Process -Name syshelper -Timeout 15 -ErrorAction SilentlyContinue`,
      `Start-Sleep -Milliseconds 500`,
      `Start-Process -FilePath ${q(this.file)} -ArgumentList '/S','--updated','--force-run'`,
    ].join('; ');
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(ps, ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    setTimeout(quit, 300);
    return true;
  }
}

/**
 * Wolf TV: the update is installed by update.ps1 in C:\WolfTV, started through Windows (WMI), so it is not
 * a child of Wolf TV: Windows closes Wolf TV's own child processes together with it (an installer started
 * as one died the moment Wolf TV closed, 12 Dec 2026, and the TV stayed black until WolfShell gave up).
 * While it works, update-splash.ps1 shows a PS5-style "Installing Update" screen. It unpacks with
 * Windows' tar (much faster than Expand-Archive), puts the new app in C:\WolfTV\app, and always ends by
 * clearing the "updating" flag, so WolfShell starts Wolf TV again (or starts it itself), even if it failed.
 */
const SPLASH_PS = String.raw`
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace W -Name D -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.D]::SetProcessDPIAware() | Out-Null
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$prog = Join-Path $root 'update-progress.txt'
$f = New-Object Windows.Forms.Form
$f.FormBorderStyle = 'None'; $f.WindowState = 'Maximized'; $f.BackColor = [Drawing.Color]::Black; $f.TopMost = $true; $f.ShowInTaskbar = $false
$f.GetType().GetProperty('DoubleBuffered', [Reflection.BindingFlags]'NonPublic,Instance').SetValue($f, $true, $null)
[Windows.Forms.Cursor]::Hide()
$state = @{ target = 0.0; shown = 0.0; text = 'Preparing the update'; started = [DateTime]::Now; doneAt = $null; read = [DateTime]::MinValue }
$f.Add_Paint({
  param($s, $e)
  $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  $W = $f.ClientSize.Width; $H = $f.ClientSize.Height; $u = $H / 1080.0
  $title = New-Object Drawing.Font('Segoe UI Light', [single](40 * $u), [Drawing.FontStyle]::Regular, [Drawing.GraphicsUnit]::Pixel)
  $small = New-Object Drawing.Font('Segoe UI', [single](22 * $u), [Drawing.FontStyle]::Regular, [Drawing.GraphicsUnit]::Pixel)
  $white = New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(255, 255, 255, 255))
  $grey = New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(255, 150, 152, 160))
  $track = New-Object Drawing.SolidBrush([Drawing.Color]::FromArgb(255, 48, 50, 58))
  $c = New-Object Drawing.StringFormat; $c.Alignment = 'Center'
  $g.DrawString('Installing Update', $title, $white, [single]($W / 2), [single]($H / 2 - 90 * $u), $c)
  $bw = 640 * $u; $bh = 6 * $u; $bx = ($W - $bw) / 2; $by = $H / 2
  $g.FillRectangle($track, [single]$bx, [single]$by, [single]$bw, [single]$bh)
  $g.FillRectangle($white, [single]$bx, [single]$by, [single]($bw * [Math]::Min(1.0, [double]$state.shown)), [single]$bh)
  $pct = [int][Math]::Floor(100 * [Math]::Min(1.0, [double]$state.shown))
  $g.DrawString(($state.text + '   ' + $pct + '%'), $small, $grey, [single]($W / 2), [single]($by + 26 * $u), $c)
  $g.DrawString('Wolf TV starts again by itself. Don''t turn off the PC.', $small, $grey, [single]($W / 2), [single]($H - 110 * $u), $c)
})
$t = New-Object Windows.Forms.Timer; $t.Interval = 33
$t.Add_Tick({
  $now = [DateTime]::Now
  if (($now - $state.read).TotalMilliseconds -gt 400) {
    $state.read = $now
    if (Test-Path $prog) {
      $l = (Get-Content -LiteralPath $prog -Raw -ErrorAction SilentlyContinue)
      if ($l -match '^(\d+)\|(.*)') { $state.target = [int]$matches[1] / 100.0; $state.text = $matches[2].Trim() }
    }
    if ($state.target -ge 1 -and -not $state.doneAt) { $state.doneAt = $now }
    $up = Get-Process -Name 'PS5 Game Launcher' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
    if ($state.doneAt -and ($up -or ($now - $state.doneAt).TotalSeconds -gt 90)) { $f.Close() }
    if (($now - $state.started).TotalMinutes -gt 15) { $f.Close() }
  }
  # Glides towards the step it's on and keeps creeping inside it, as a console's bar does.
  $goal = [Math]::Max($state.target, [Math]::Min($state.target + 0.12, $state.shown + 0.0004))
  $state.shown += ($goal - $state.shown) * 0.06
  $f.Invalidate()
})
$t.Start()
[Windows.Forms.Application]::Run($f)
`;

Updater.prototype.installWolf = function installWolf(quit, q) {
  const root = WOLF_ROOT;
  const appDir = path.join(root, 'app');
  const fresh = path.join(root, 'app-new');
  const flag = path.join(root, 'updating');
  const log = path.join(root, 'update-log.txt');
  const prog = path.join(root, 'update-progress.txt');
  const exeName = path.basename(process.execPath);
  const exe = path.join(appDir, exeName);
  const version = this.state.latest && this.state.latest.version;
  const script = [
    `$ErrorActionPreference = 'Stop'`,
    `Start-Transcript -Path ${q(log)} -Force | Out-Null`,
    `function Step($p, $t) { Set-Content -LiteralPath ${q(prog)} -Value "$p|$t" -Encoding UTF8 }`,
    `Step 2 'Preparing the update'`,
    `Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File',${q(path.join(root, 'update-splash.ps1'))}`,
    `try {`,
    `  Wait-Process -Id ${process.pid} -Timeout 60 -ErrorAction SilentlyContinue`,
    `  Get-Process -Name ${q(exeName.replace(/\.exe$/i, ''))} -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue`,
    `  Wait-Process -Name syshelper -Timeout 10 -ErrorAction SilentlyContinue`,
    `  Get-Process -Name syshelper -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue`,
    `  Start-Sleep -Milliseconds 800`,
    `  Step 8 'Unpacking the update'`,
    `  if (Test-Path ${q(fresh)}) { Remove-Item ${q(fresh)} -Recurse -Force }`,
    `  New-Item -ItemType Directory -Path ${q(fresh)} | Out-Null`,
    `  & "$env:SystemRoot\\System32\\tar.exe" -xf ${q(this.file)} -C ${q(fresh)}`,
    `  if ($LASTEXITCODE -ne 0 -or -not (Test-Path ${q(path.join(fresh, exeName))})) { Write-Output 'tar failed, using Expand-Archive'; Expand-Archive -LiteralPath ${q(this.file)} -DestinationPath ${q(fresh)} -Force }`,
    `  if (-not (Test-Path ${q(path.join(fresh, exeName))})) { throw 'The update has no app in it.' }`,
    `  Step 62 'Installing'`,
    `  robocopy ${q(fresh)} ${q(appDir)} /MIR /NFL /NDL /NJH /NJS /NP /R:5 /W:2 | Out-Null`,
    `  if ($LASTEXITCODE -ge 8) { throw "Copy failed ($LASTEXITCODE)" }`,
    `  Step 94 'Finishing'`,
    `  Remove-Item ${q(fresh)} -Recurse -Force -ErrorAction SilentlyContinue`,
    `  Remove-Item ${q(this.file)} -Force -ErrorAction SilentlyContinue`,
    `  Write-Output 'Updated to ${String(version || '').replace(/'/g, '')}'`,
    `} catch { Write-Output "Update failed: $_" }`,
    `finally {`,
    `  Step 100 'Starting Wolf TV'`,
    `  Remove-Item ${q(flag)} -Force -ErrorAction SilentlyContinue`,
    // (WolfShell starts it again by itself when the flag goes; started here only when WolfShell isn't running)
    `  Start-Sleep -Seconds 3`,
    `  if (-not (Get-Process -Name WolfShell -ErrorAction SilentlyContinue) -and -not (Get-Process -Name ${q(exeName.replace(/\.exe$/i, ''))} -ErrorAction SilentlyContinue)) { Start-Process -FilePath ${q(exe)} -WorkingDirectory ${q(appDir)} }`,
    `  Start-Sleep -Seconds 20`,
    `  Remove-Item ${q(prog)} -Force -ErrorAction SilentlyContinue`,
    `  Stop-Transcript | Out-Null`,
    `}`,
  ].join('\r\n');
  const updatePs = path.join(root, 'update.ps1');
  try {
    fs.writeFileSync(updatePs, '\ufeff' + script, 'utf8');
    fs.writeFileSync(path.join(root, 'update-splash.ps1'), '\ufeff' + SPLASH_PS.replace(/\n/g, '\r\n'), 'utf8');
    fs.writeFileSync(prog, '1|Preparing the update');
    fs.writeFileSync(flag, String(Date.now()));
  } catch (e) {
    this.set({ status: 'error', error: `Couldn't prepare the update (${e.message}).` });
    return false;
  }
  // Started by Windows (WMI), outside Wolf TV's own group of processes, so it outlives Wolf TV.
  const cmd = `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${updatePs}"`;
  // ShowWindow 0: the installer's console never shows, not even for a moment.
  const starter = `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${q(cmd)}; ProcessStartupInformation = $si }; exit [int]$r.ReturnValue`;
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const enc = Buffer.from(starter, 'utf16le').toString('base64');
  require('child_process').execFile(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, timeout: 30000 }, (err) => {
    if (err) {
      try { fs.rmSync(flag, { force: true }); fs.rmSync(prog, { force: true }); } catch {}
      this.set({ status: 'error', error: 'The installer couldn’t start. Try again.' });
      return;
    }
    // The splash screen needs a moment to cover the screen before Wolf TV closes.
    setTimeout(quit, 1500);
  });
  return true;
};

module.exports = { Updater, compareVersions, parseVersion };

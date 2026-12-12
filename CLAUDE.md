# Wolf TV — handoff for the next Claude

Read this first. It is the full state of the project and of what the user wants, so you can carry on
exactly where the last session stopped.

## The user
- GitHub: **a16277**. Talks in **Portuguese (Portugal)**, casually ("bro", "mano"), often with typos. **Answer in Portuguese.**
- Everything **inside the product's UI must be in English**.
- Wants things "incrível", Apple / PS5 quality, and says plainly when he doesn't like something. He is not a developer:
  explain simply, step by step, and give terminal commands in their own code blocks.
- Has a **MacBook** (Apple Silicon, macOS 14) to work from. The console PC is not with him yet.
- Never put his e-mail or personal details in anything sent to external services.

### Design feedback so far (respect it everywhere)
- **No emojis** in any GUI.
- **No coloured side bars / strips** (e.g. a blue or orange `border-left` on cards). He hates them.
- **No pill / very round shapes.** Corners are small and squarish (`.7rem`–`1rem`); only real circles stay round.
- Controller drawings: **not thin blueprint lines**. They are now bold strokes with a glassy fill and filled buttons,
  and he still isn't fully happy. If he sends photos of his controllers, trace them from the photos.
- While an AI works on the PC: a light runs round the edge of the TV in that AI's colour (orange for Claude), and
  **only the AI's logo in the bottom-right corner**, with a little text ("Running a command…"). Nothing in the middle
  of the screen.

## What Wolf TV is
His "PS5 at home": an old **HP ProDesk 400 G3 SFF** (Intel 6th gen, iGPU, 8 GB) on **Bazzite (Linux, KDE edition)**,
connected to the TV, with a PS5-style launcher as the whole interface.

The launcher is **PS5 Game Launcher** by Aris (MIT, see LICENSE/README), which was made for **Windows**. The
golden rule from the user: **make it work on Linux without changing or breaking anything of the original.**
So all Wolf TV work is *added next to* the original code:

| Added | What it is |
| --- | --- |
| `main/native/syshelper-linux.js` | Linux version of `syshelper.exe`, **same JSON-lines protocol**: PipeWire volume + per-app volume (wpctl/pactl), ddcutil brightness, bluetoothctl, playerctl media, KDE night light, Guide/PS button and pad events read from `/dev/input`, Flirc detection |
| `main/linuxapps.js` | Linux games/apps from `.desktop` files (Roblox via Sober…), Steam's Linux folders, the Apps list |
| `main/wolf/*.js` | Everything else on the main side (see below), set up by **one line** in `main.js` |
| `renderer/wolf/*` | All new screens, loaded by **two lines** in `renderer/index.html` |
| `install/` | `install-bazzite.sh` (one-command setup), `GUIA.md` (guide, PT), `PLANO.md` (phases, honest limits, PT) |
| `branding/` | Wolf store logo (shopping bag with a wolf head, SVG + PNG) |
| `.github/workflows/linux.yml` | Builds the AppImage and replaces the `linux-latest` release on every push to main |
| `tools/test/` | The test tools used so far (below) |

### The only edits to original files (keep them this small)
- `main/system.js`: on Linux, spawn `syshelper-linux.js` with Electron's Node instead of `syshelper.exe` (one `if`).
- `main/main.js`: `wolf` setup line + a tap in `send()`; Linux branch in `power:action`; `.mjs`/`.wasm` MIME types;
  `clipboard:text` made async (Electron 44's `clipboard.readText()` returns a Promise).
- `main/scanner.js`: Linux Steam paths. `main/library.js`: Linux apps/ROMs in the scan + their `keep` rule; GameTDB
  disc art via `ninArt`.
- `main/preload.js`: a second bridge, `window.wolf` (`invoke`/`send` only on `wolf:*` channels, `on` for `wolf:event`).
- `renderer/index.html`: `wolf/wolf.css`, `wolf/wolf.js`, and `'wasm-unsafe-eval'` in the CSP (MediaPipe).
- `renderer/js/views/home.js`, `ui/tiles.js`, `ui/gamehub.js`: the store tile is Wolf Store when `window.wolfStore` is set.
- `renderer/js/power.js`, `views/home.js`, `views/boot.js`, `ui/explore.js`: with `window.wolf`, no Exit/Minimize Launcher,
  "Turn Off" / "Restart", "Welcome Back to Wolf TV", "Wolf TV <version>".
- `package.json`: `dist:linux` script, `build.linux` (AppImage), deps `ws` + `qrcode`, devDep `@mediapipe/tasks-vision`.

## Main side — `main/wolf/`
- `index.js`: wires everything; IPC `wolf:*`; events to the window on `wolf:event`; wraps `ipcMain.handle('game:launch')`
  so Wii/GC games show the players screen first and the emulator is configured; usage sessions; standby (waits for
  games, calls, media); TV confirmations; QR codes; backgrounds; apps; store opener.
- `sys.js`: network/Wi-Fi/airplane (nmcli, rfkill), controller batteries (`/sys/class/power_supply`), CPU/RAM, systemd power, log ring buffer.
- `roms.js`: Wii/GameCube/PS2 discs in `~/Games/{Wii,GameCube,PS2}` → games (title read from the disc), Dolphin and PCSX2
  ini set-up (fullscreen, no menus, Wiimotes, DSU, SDL pads, EyeToy), PS2 BIOS check, GameTDB covers.
- `dsu.js`: cemuhook/DSU server (UDP 26761) for the camera players. Tested with a client: 100-byte packets, valid CRC, 60 Hz.
- `presence.js`: Discord Rich Presence over the local IPC socket. Needs an Application ID (Customize › Discord).
- `usage.js`: play sessions per profile (flatpak ps, Steam AppId, game monitor); sends `game:started` when the game is up;
  brings Wolf TV back when it closes.
- `phone.js`: HTTP + WebSocket on port 8765, home network only, token in the QR: phone as TV remote / PS5-style
  controller (menus only), background upload, file download for shares.
- `mcp.js`: **Connect AI** — MCP (streamable HTTP, JSON responses) on port 8770 at `/mcp/<6-digit code>`; each connection
  confirmed on the TV; levels read / full / unlimited; risky commands confirmed; history with undo; Disconnect kills all.
  Tools: system_status, get_logs, get_errors, screenshot, list/read/write_file, run_command, restart_service, tv_command
  and tv_screenshot (adb, his Google TV), get_history. Emits `ai-activity` for the on-screen indicator.
- `share.js`: share targets that are installed (ZapZap/WhatsApp, Discord without bots, Telegram, KDE Connect phones,
  Gallery, Copy, QR); clipboard history.

## Renderer — `renderer/wolf/`
`wolf.js` (entry: shortcuts F3 Quick Settings / F4 Apps / F6 Customize, long-press PS, events, battery warnings, English
by default) · `ui.js` (screens on the launcher's own overlay stack, spatial navigation, sliders, confirm dialog) ·
`quicksettings.js` (left panel) · `connect.js` + `controllers.js` (connecting screen, line art, vendor detection) ·
`intro.js` · `players.js` · `camera.js` (MediaPipe Pose+Hands offline from `vendor/mediapipe`, Kalman, identity by clothes
colour, "I can't see you", GPU→CPU fallback) · `camtest.js` · `devmode.js` (7 presses on the version) · `aiglow.js` ·
`share.js` (sheet + hold-A copy/paste) · `playtime.js` (weekly report + Year in Review, 1 Dec–15 Jan) · `customize.js`
(backgrounds, phone, intro, Discord, standby, game folders) · `apps.js` (Apple TV-style grid) · `wolf.css`.

## Added in the Mac session (branch mac-preview)
- `tools/preview/` + `Testar UI no Mac.command`: the UI in a normal browser (http://localhost:5178) with a fake back end
  (`mock.js`), sample games with Steam art, real Flathub data for the store. Nothing runs on the Mac.
- `renderer/wolf/logo.js`: the real Wolf TV logo = Wolf OS's low-poly wolf (25 triangles from its WolfLogoView), used in
  the intro (builds triangle by triangle) and on the Wolf Store bag (PS Store-style bag with the wolf).
- `renderer/wolf/store.js` + `main/wolf/store.js`: **Wolf Store** (Flathub; `flatpak --user`, no password), on Home's store
  tile and in Apps. `renderer/wolf/switcher.js`: open apps (hold Create / F7), close one or all.
- Customize › Profile picture: pictures from `~/Pictures/Wolf TV Avatars` or an uploaded photo. He wanted Sony's PS5
  avatars from Google: not fetched or committed (the repo is public); he saves the pictures there himself.
- `renderer/wolf/local/` (gitignored): pictures that aren't ours (the CodePen's DualSense line art for the intro, an
  optional `logo.png`/`logo.svg`).
- He dropped the webcam "fake VR" for Roblox.

## Windows 11 (decided last: the TV PC runs Windows 11, not Bazzite)
He chose **Windows 11** (Fortnite works; the launcher was made for Windows). The Linux code stays, untouched.
- `main/wolf/win.js`: Windows versions of the system bits (Get-NetAdapter / netsh / WinRT radios for Wi-Fi and
  airplane, shutdown/rundll32 power, tasklist/taskkill, windowed apps via PowerShell, Start menu shortcuts, Edge
  `--app` windows for sites). PowerShell always via `-EncodedCommand`.
- `main/wolf/store-win.js`: Wolf Store on **winget** (table `WIN`: Flathub id → winget id, Start menu shortcut, exe).
  Store ids stay the Flathub ids (pictures/texts still from Flathub + App Store). Fortnite = Epic Games Launcher +
  the `com.epicgames.launcher://` install URI. WhatsApp = WhatsApp Web. Installed list via `winget export`.
  What was installed is recorded in `%LOCALAPPDATA%\WolfTV\store-apps.json` and joins the library
  (`libraryEntries`, called from `main/library.js`). Renderer: `useWindowsCatalog()` in `catalog.js` hides what has
  no Windows version; no Flathub "More games"/search on Windows.
- `index.js`, `sys.js`, `usage.js`, `share.js`, `presence.js` (named pipe), `roms.js` (Dolphin portable in
  `%LOCALAPPDATA%\WolfTV\Dolphin`, PCSX2 from winget, settings in `Documents\PCSX2`), `mcp.js` (PowerShell, own
  RISKY_WIN list, screenshots via desktopCapturer): `win32` branches next to the Linux ones.
- `install/windows/`: `INSTALAR.cmd` → `setup.ps1` (copies the app to `C:\WolfTV\app`, builds `syshelper.exe` and
  `WolfShell.exe` with Windows' own csc, winget apps, Dolphin from dolphin-emu.org, debloat, TV settings, Sysinternals
  Autologon, and **HKCU Winlogon Shell = WolfShell.exe** so the desktop never shows). `WolfShell.cs` restarts Wolf TV
  if it closes; 4 closes in 2 min → puts Explorer back and signs out. `Back to Wolf TV.cmd`; Developer Mode has
  "Windows desktop (for maintenance)". `GUIA.md` (PT): Rufus Windows 11 install on the unsupported 6th-gen CPU, then the setup.
- Build the Windows package on Linux: `npx electron-builder --win dir --x64 --publish never -c.win.signAndEditExecutable=false`
  (Concentus.dll / libVIIPER.dll fetched by `scripts/fetch-*.js`, faked as win32 with a `tar` shim for zips), then
  `tools/pack-windows.sh` makes `dist/Wolf TV para Windows.zip`.
- **Updates from Settings** (Settings › System › System Software): `main/updater.js` in Wolf mode (WolfShell.exe next to
  the app) reads releases of `a16277/wolf-tv`, downloads `wolf-tv-app-win-x64.zip` (checked with GitHub's sha256 digest),
  then a hidden PowerShell swaps `C:\WolfTV\app` (file `C:\WolfTV\updating` makes WolfShell wait). One press: download
  then install (`renderer/js/updates.js`). `.github/workflows/windows.yml` builds on windows-latest and releases
  `v<package.json version>` when the version is new: **bump `version` in package.json for every release.**
  Linux AppImage moved to the `linux-latest` tag (not "latest").
- **Never run on real Windows yet.** Tested here: Linux still boots, the Windows store logic with a fake winget,
  PowerShell parse checks.


## Session of 12 Dec 2026 (first look at the real PC, Windows 11) — 2.2.0
- **Reaching the PC from the Mac:** the PC gets internet from his phone over USB (address 10.x), so the Mac (192.168.1.x)
  can't call it. What works: a relay on the Mac (scratch `relay.js`, port 8790) and, on the PC, Task Manager › Run new task ›
  `powershell` › `irm http://<mac-ip>:8790/go | iex` (a hidden PowerShell that polls the Mac and forwards MCP calls to
  `127.0.0.1:8770/mcp/<code>`). The TV still asks "Allow" for the connection.
- Measured on the PC: idle, the GPU process takes ~15 % of the CPU; with the AI glow on ~35 % (spinning conic gradient +
  blur + breathing shadow redrawn every frame). Store pictures load fine (internet and clock OK).
- **2.2.0:** `main/wolf/winwatch.js` (console mode only): every app/game window with Windows' frame becomes borderless
  full screen (tested live with Minecraft Launcher), the taskbar is hidden at once. Control Center: "Wi-Fi and More" is now
  a real card "Network" (`renderer/wolf/ccnetwork.js`, same rows as Sound/Screen) + "Open Apps" (the switcher: close
  anything, never stuck in an app; Esc stays the game's). Developer Mode is a category of the launcher's own Settings
  (`devmode.js` gives the tabs; `settingsSchema.js` adds it when `window.wolf`). English forced (`i18n.js` setLanguage:
  'auto' -> 'en' on Wolf TV; the old one-time switch had failed and left `language: auto`). AI box moved bottom-right;
  light AI glow on wolf-lite. New MCP tools: `ui_press`, `ui_state`, `ui_open`, `ui_eval`. Minecraft's program is
  `MinecraftLauncher.exe`. Santa hat: new drawing; his own picture wins if it's `<userData>/santa-hat.png` (not in git).
- **Updates (2.2.1):** 2.1.0's installer died with Wolf TV (Windows closes the app's child processes with it; event log
  showed its PowerShell start at 22:36:19 and nothing after), so the TV stayed black 10 min until WolfShell dropped the
  flag. Now `update.ps1` is written to C:\WolfTV and started through WMI (Win32_Process.Create), unpacks with tar.exe,
  and `update-splash.ps1` (WinForms) shows a PS5-style "Installing Update" screen with a progress bar (tested on the TV).
  PowerShell gotcha: `[Math]::Min(1, $double)` picks the Int32 overload (0) — use 1.0.
- **2.2.2:** the white Minecraft tile: worker-made bitmaps shown in a 'bitmaprenderer' canvas come out white on the
  HD 530 (proved live: the same picture through <img> + 2D canvas shows). `renderer/js/ui/pictures.js` turns the
  workers off when `window.wolf.platform === 'win32'`. His Santa hat photo (transparent, rotated 14 degrees so the brim is
  level, 650 px) is at `%APPDATA%\PS5 Game Launcher\santa-hat.png` on the TV; CSS `wolf-hat-photo` places it.
  With the AI glow on, CPU went from ~45 % to ~17 % (light glow).
- **2.2.3:** Wolf Store on Windows has ~50 more entries: `win:` launchers (EA, Ubisoft, Battle.net, GOG, VALORANT, LoL by
  winget, icons from cdn.simpleicons.org), Flathub-id apps mapped to winget (VLC, Kodi, Plex HTPC, Stremio, Parsec,
  Moonlight, OBS, Chrome, Firefox, Zoom, RetroArch, PPSSPP, PCSX2), more sites, and `steam:<appid>` games (installed /
  bought / opened / removed through steam:// links; installed = appmanifest in a Steam library; pictures from Steam's CDN).
  Customize is now Settings › Personalize (`customizeSections` in customize.js). Welcome screen says "Welcome Back to
  PsWolf" (the user's wish). The installer and its splash start hidden (Win32_ProcessStartup ShowWindow 0).
- **2.2.4:** Wolf Store on Windows reads Steam's live charts (ISteamChartsService/GetMostPlayedGames + store search JSON
  topsellers / free, appdetails per game, cached 12 h in %LOCALAPPDATA%\WolfTV\steam-catalog.json; adult-only left out):
  ~155 games in 3 shelves, and Search on Windows searches Steam. Rocket League as `epic:rocket-league` (Epic launcher
  store page; launch `com.epicgames.launcher://apps/Sugar`). Personalize: room for the hat on the profile picture.
- **Still open:** the animated Home background's cost on this iGPU (measure with ui_eval toggling `background`).

## Status
All 13 requested features are built and were tested in a virtual screen (Xvfb + Electron), packaged AppImage included.
See `install/PLANO.md` for the table, what is limited, and what won't be done (MEO box, real Roblox VR, etc.).
**Not yet tested on the real PC** (sound, Bluetooth, brightness, real controllers, real camera speed, Dolphin/PCSX2 runs).

## Next steps (in order)
0. **Windows:** he installs per `install/windows/GUIA.md` and reports what breaks (log: `C:\WolfTV\setup-log.txt`).
1. **Publish.** The repo `a16277/wolf-tv` does not exist yet: the previous session couldn't create repos. Ask him to create it
   at github.com/new, **Public** (the install command downloads without login) and **empty**, then add it to the session
   and push `main`. The workflow builds the AppImage (~5 min).
2. On the real PC: `curl -fsSL https://raw.githubusercontent.com/a16277/wolf-tv/main/install/install-bazzite.sh | bash`,
   then go through `install/GUIA.md` and fix what the real hardware shows.
3. Controller drawings: improve from his photos if he sends them.
4. He also asked (and then said "don't do it now") for an easy Mac preview: a double-click `Testar no Mac.command`
   that runs `npm install` + `npx electron .`. `PREVIEW-MAC.md` has the manual steps. Only do it if he asks again.

## Testing (Linux container)
```bash
npm install
node node_modules/electron/install.js || true      # if Electron didn't download, fetch the zip from GitHub
                                                    # into node_modules/electron/dist and write "electron" to node_modules/electron/path.txt
bash tools/test/make-fake-home.sh                   # fake home with Roblox, Wii Sports, 2 PS2 files, setup done
xvfb-run -a -s "-screen 0 1600x900x24" node tools/test/drive.js '[["shot","boot",3000],["key","Enter",4500],["key","Enter",4000],["key","F3",1500],["shot","quick",300]]'
WOLF_GL=1 xvfb-run -a -s "-screen 0 1600x900x24" node tools/test/drive.js "$(cat tools/test/steps-cam.json)"   # camera needs WebGL
node tools/test/dsu-client.js                       # DSU protocol check
node tools/test/controllers-sheet.mjs dualsense xbox switchpro   # tools/test/out/controllers.png
npm run dist:linux -- -c.electronDist=node_modules/electron/dist   # AppImage in dist/
```
Screenshots land in `tools/test/out/`. `steps-*.json` are the step lists used for MCP, the AI glow, players/connect/
camera/share/phone and the camera tracker test (some contain absolute paths from the old container: adjust).
The first two Enter presses get past the intro and the welcome screen.

## Rules that carried over
- Don't commit Sony's assets (PS5 sounds from khinsider, Sony images, the SST font): the launcher keeps them local only.
- Don't copy official AI logos (Claude, ChatGPT, Gemini): the indicator uses Wolf TV's own drawings in their style.
- Don't modify or "unlock" his ISP's MEO set-top box.
- Discord: no bots, no webhooks, nothing sent in his name.
- Commit with the user's GitHub identity (`a16277 <a16277@users.noreply.github.com>`) and the session's attribution lines.

## His other project (same conversation): Gilla WebXR
`a16277/gilla-webxr` (public): a Gorilla Tag-style WebXR browser game on `endlock.net` (Cloudflare Pages) with an
Electron desktop app and an always-on multiplayer server (Cloudflare Worker + Durable Object) on `gilla.endlock.net`.
Last work there: PC/phone controls, arms mode (hold mouse buttons to reach a hand where you look, walk/jump at the same
time), graphics setting, phone pause/settings. **Standing refusal:** do not make his client connect to the official
Gilla or WebSim servers by spoofing Origin or replaying captured tokens; his own server is the legitimate path.

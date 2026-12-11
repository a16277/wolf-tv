#!/usr/bin/env bash
# Wolf TV: one-command setup on Bazzite (KDE / Desktop edition).
#
#   curl -fsSL https://raw.githubusercontent.com/a16277/wolf-tv/main/install/install-bazzite.sh | bash
#
# What it does (safe to run again, it only adds what's missing):
#   1. downloads the newest Wolf TV AppImage into ~/Applications
#   2. adds it to the app menu and starts it full screen when you log in
#   3. installs the apps the console uses (Flatpak, from Flathub): Roblox (Sober),
#      Discord, Dolphin (Wii/GameCube) and PCSX2 (PS2)
#   4. lets the launcher set the TV's brightness (DDC/CI, if the TV supports it)
# Skip the apps with:  ... | bash -s -- --no-apps
# Joy-Con / Pro Controller motion for Wii games:  ... | bash -s -- --motion

set -euo pipefail

REPO="${WOLF_REPO:-a16277/wolf-tv}"
APPDIR="$HOME/Applications"
APPIMAGE="$APPDIR/WolfTV.AppImage"
WITH_APPS=1
WITH_MOTION=0
for a in "$@"; do [ "$a" = "--no-apps" ] && WITH_APPS=0; [ "$a" = "--motion" ] && WITH_MOTION=1; done

say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok()   { printf '    \033[1;32mOK\033[0m %s\n' "$*"; }
warn() { printf '    \033[1;33m!!\033[0m %s\n' "$*"; }

if [ "$(id -u)" = "0" ]; then echo "Run this as your normal user (not with sudo)."; exit 1; fi

say "1/5  Downloading Wolf TV"
mkdir -p "$APPDIR"
URL="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/tags/linux-latest" \
  | grep -o '"browser_download_url": *"[^"]*linux[^"]*\.AppImage"' | head -1 | cut -d'"' -f4 || true)"
if [ -z "$URL" ]; then
  warn "No release found on github.com/$REPO yet. Build one first (see install/GUIA.md)."
  exit 1
fi
curl -fL --progress-bar -o "$APPIMAGE.new" "$URL"
chmod +x "$APPIMAGE.new"
mv -f "$APPIMAGE.new" "$APPIMAGE"
ok "$APPIMAGE"

say "2/5  App menu and start at login"
mkdir -p "$HOME/.local/share/applications" "$HOME/.config/autostart" "$HOME/.local/share/icons"
curl -fsSL -o "$HOME/.local/share/icons/wolf-tv.png" \
  "https://raw.githubusercontent.com/$REPO/main/renderer/assets/icon.png" || true
DESKTOP="[Desktop Entry]
Type=Application
Name=Wolf TV
Comment=Console home screen
Exec=$APPIMAGE --no-sandbox
Icon=$HOME/.local/share/icons/wolf-tv.png
Categories=Game;
Terminal=false
StartupWMClass=PS5 Game Launcher"
printf '%s\n' "$DESKTOP" > "$HOME/.local/share/applications/wolf-tv.desktop"
printf '%s\nX-GNOME-Autostart-enabled=true\n' "$DESKTOP" > "$HOME/.config/autostart/wolf-tv.desktop"
ok "Wolf TV opens by itself after login (remove ~/.config/autostart/wolf-tv.desktop to stop that)"

say "3/5  Apps"
if [ "$WITH_APPS" = "1" ]; then
  flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo || true
  for app in org.vinegarhq.Sober com.discordapp.Discord org.DolphinEmu.dolphin-emu net.pcsx2.PCSX2 com.rtosta.zapzap; do
    if flatpak info "$app" >/dev/null 2>&1; then ok "$app (already there)";
    elif flatpak install --user -y --noninteractive flathub "$app" >/dev/null 2>&1; then ok "$app";
    else warn "$app could not be installed now (try again later)"; fi
  done
else
  ok "skipped (--no-apps)"
fi

say "4/5  TV brightness and controllers"
if command -v ddcutil >/dev/null 2>&1; then
  if getent group i2c >/dev/null && ! id -nG | grep -qw i2c; then
    sudo usermod -aG i2c "$USER" && ok "added you to the i2c group (brightness works after the next login)"
  else ok "brightness access ready"; fi
else
  warn "ddcutil isn't installed: brightness will be dimmed in software instead"
fi
for t in wpctl pactl bluetoothctl playerctl; do
  command -v "$t" >/dev/null 2>&1 && ok "$t" || warn "$t missing: that part of Quick Settings will be hidden"
done

say "5/5  Game folders, source code (for Connect AI) and extras"
mkdir -p "$HOME/Games/Wii" "$HOME/Games/GameCube" "$HOME/Games/PS2"
ok "Put your own Wii / GameCube / PS2 disc copies in ~/Games/Wii, ~/Games/GameCube, ~/Games/PS2"
if command -v git >/dev/null 2>&1; then
  if [ -d "$HOME/wolf-tv/.git" ]; then git -C "$HOME/wolf-tv" pull -q --ff-only && ok "~/wolf-tv updated";
  else git clone -q "https://github.com/$REPO.git" "$HOME/wolf-tv" && ok "Source in ~/wolf-tv (Connect AI edits it there)"; fi
fi
if [ "$WITH_MOTION" = "1" ]; then
  # joycond-cemuhook: Joy-Con / Pro Controller motion to Dolphin (DSU on port 26760).
  D="$HOME/.local/share/joycond-cemuhook"
  if [ ! -d "$D" ]; then git clone -q https://github.com/joaorb64/joycond-cemuhook "$D"; fi
  python3 -m venv "$D/venv" && "$D/venv/bin/pip" install -q -r "$D/requirements.txt" && ok "joycond-cemuhook installed" || warn "joycond-cemuhook could not be installed"
  mkdir -p "$HOME/.config/systemd/user"
  printf '[Unit]\nDescription=Joy-Con motion for Dolphin (Wolf TV)\n[Service]\nExecStart=%s/venv/bin/python %s/joycond-cemuhook.py\nRestart=on-failure\n[Install]\nWantedBy=default.target\n' "$D" "$D" > "$HOME/.config/systemd/user/joycond-cemuhook.service"
  systemctl --user daemon-reload && systemctl --user enable --now joycond-cemuhook.service >/dev/null 2>&1 && ok "Joy-Con motion service on" || warn "Start it later with: systemctl --user start joycond-cemuhook"
fi

say "Done. Log out and back in (or reboot): Wolf TV starts on the TV."
echo "    Open it now with:  $APPIMAGE --no-sandbox"

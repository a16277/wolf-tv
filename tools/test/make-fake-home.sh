#!/bin/bash
# A fake home for tests: Roblox (Sober) app, a Wii Sports disc header, two PS2 files,
# and Wolf TV's first-time setup marked as done (so the intro and home screen show).
cd "$(dirname "$0")"; H=home
mkdir -p "$H/.local/share/applications" "$H/Games/Wii" "$H/Games/PS2" "$H/.config/PS5 Game Launcher"
printf '[Desktop Entry]\nType=Application\nName=Roblox\nExec=/bin/sh -c true %%u\nIcon=org.vinegarhq.Sober\nCategories=Game;\n' > "$H/.local/share/applications/org.vinegarhq.Sober.desktop"
python3 -c "
import struct
h=bytearray(0x100); h[0:6]=b'RSPE01'; struct.pack_into('>I',h,0x18,0x5D1C9EA3); h[0x20:0x2b]=b'Wii Sports\x00'
open('$H/Games/Wii/wiisports.iso','wb').write(h)
open('$H/Games/PS2/EyeToy - Play (Europe).iso','wb').write(b'x')
open('$H/Games/PS2/GRAND_THEFT_AUTO_SAN_ANDREAS (USA).chd','wb').write(b'x')"
[ -f "$H/.config/PS5 Game Launcher/settings.json" ] || echo '{"setupDone":true,"language":"en"}' > "$H/.config/PS5 Game Launcher/settings.json"
echo "fake home ready: $(pwd)/$H"

#!/usr/bin/env bash
# Makes "dist/Wolf TV para Windows.zip": the app built for Windows (dist/win-unpacked) plus the installer.
# Build the app first: npx electron-builder --win dir --x64 --publish never -c.win.signAndEditExecutable=false
set -e
cd "$(dirname "$0")/.."
OUT="dist/Wolf TV para Windows"
rm -rf "$OUT" "$OUT.zip"
mkdir -p "$OUT/native"
cp -r dist/win-unpacked "$OUT/app"
cp install/windows/INSTALAR.cmd install/windows/ATUALIZAR.cmd install/windows/setup.ps1 install/windows/WolfShell.cs "install/windows/Back to Wolf TV.cmd" "$OUT/"
cp install/windows/GUIA.md "$OUT/GUIA.md"
cp main/native/syshelper.cs main/native/build.cmd "$OUT/native/"
(cd dist && zip -qr9 "Wolf TV para Windows.zip" "Wolf TV para Windows")
ls -la "$OUT.zip"

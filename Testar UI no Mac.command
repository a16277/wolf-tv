#!/bin/bash
# Wolf TV: see the interface in the browser, with sample games.
# Nothing is installed and nothing on this Mac is changed. Close this window to stop.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing: install the LTS version from https://nodejs.org and open this again."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
# The first time: the two small packages the preview needs (no Electron, nothing else).
if [ ! -d node_modules/ws ] || [ ! -d node_modules/qrcode ]; then
  echo "Preparing (only the first time)..."
  npm install --omit=dev --no-audit --no-fund >/dev/null 2>&1 || { echo "Couldn't prepare: is the Mac online?"; read -n 1 -s -r; exit 1; }
fi
echo "Wolf TV UI preview: http://localhost:5178"
echo "Keys: arrows = move, Enter = select, Esc = back, F3 = Quick Settings, F4 = Apps, F6 = Customize."
echo "Close this window to stop it."
(sleep 1; open "http://localhost:5178") &
exec node tools/preview/serve.js

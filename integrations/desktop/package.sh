#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
out="${OUT_DIR:-$PWD/dist}"
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd ../.. && go build -o bin/radar ./cmd/radar)
node_modules/.bin/electron-packager . Dalora --no-asar --platform=darwin --arch=arm64 --out="$tmp" --app-bundle-id=dev.dalora.desktop --icon=Dalora.icns --extra-resource=../../bin/radar --ignore='^/(dist|.*test\.cjs|\.git|.*\.command|package\.sh)' --overwrite
mkdir "$tmp/install"
app="$tmp/install/Dalora.app"
mv "$tmp/Dalora-darwin-arm64/Dalora.app" "$app"
chmod +x "$app/Contents/Resources/app/node_modules/node-pty/prebuilds/darwin-arm64/spawn-helper"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
ln -s /Applications "$tmp/install/Applications"
hdiutil create -volname Dalora -srcfolder "$tmp/install" -ov -format UDZO "$out/Dalora-arm64.dmg"
hdiutil verify "$out/Dalora-arm64.dmg" >/dev/null
(cd "$out"; shasum -a 256 Dalora-arm64.dmg > SHA256SUMS)

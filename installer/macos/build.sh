#!/usr/bin/env bash
# Baut das macOS-Installationspaket (DMG) für MeinWetter.
#
#   1. Web-App bauen (npm ci, npm run build → dist/)
#   2. dist/ in den Starter einbetten und ihn für arm64 und x86_64 bauen,
#      zu einem Universal-Binary zusammenfügen (lipo)
#   3. MeinWetter.app zusammenstellen und ad-hoc signieren
#   4. DMG mit Verknüpfung zu „Programme“ → installer/macos/out/MeinWetter-<Version>-universal.dmg
#
# Voraussetzungen: macOS mit Xcode Command Line Tools, Node.js ≥ 20, Go ≥ 1.24.
#
#   installer/macos/build.sh                      # Version aus scripts/version.mjs
#   installer/macos/build.sh --version 0.2.0 --skip-npm-ci
set -euo pipefail

hier="$(cd "$(dirname "$0")" && pwd)"
wurzel="$(cd "$hier/../.." && pwd)"
# Der Starter ist plattformübergreifend und wird mit Windows geteilt.
starter="$wurzel/installer/windows/launcher"
ausgabe="$hier/out"

version=""
npm_ci=1
while [[ $# -gt 0 ]]; do
  case "$1" in
    --version) version="$2"; shift 2 ;;
    --skip-npm-ci) npm_ci=0; shift ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "Unbekannte Option: $1" >&2; exit 2 ;;
  esac
done

schritt() { printf '\033[36m==> %s\033[0m\n' "$1"; }

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Dieses Skript läuft nur unter macOS (lipo, codesign, hdiutil)." >&2
  exit 1
fi

if [[ -z "$version" ]]; then
  # MW-21: Major.Minor aus package.json, dritte Stelle = Anzahl der Commits
  version="$(node "$wurzel/scripts/version.mjs")"
fi
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Ungültige Version '$version' (erwartet: Major.Minor.Patch, z. B. 0.1.0)" >&2
  exit 1
fi
printf '\033[32mMeinWetter %s\033[0m\n' "$version"

# 1. Web-App
cd "$wurzel"
if [[ $npm_ci -eq 1 ]]; then schritt 'npm ci'; npm ci; fi
schritt 'Web-App bauen'
npm run build

# 2. Starter mit eingebetteter Web-App
find "$starter/web" -mindepth 1 ! -name .gitkeep -exec rm -rf {} +
cp -R "$wurzel/dist/." "$starter/web/"
rm -rf "$ausgabe"
mkdir -p "$ausgabe/bin"

cd "$starter"
schritt 'Starter testen'
go test ./...
for arch in arm64 amd64; do
  schritt "Starter bauen (darwin/$arch)"
  CGO_ENABLED=0 GOOS=darwin GOARCH="$arch" \
    go build -trimpath -ldflags "-s -w" -o "$ausgabe/bin/MeinWetter-$arch" .
done
schritt 'Universal-Binary'
lipo -create -output "$ausgabe/bin/MeinWetter" "$ausgabe/bin/MeinWetter-arm64" "$ausgabe/bin/MeinWetter-amd64"
lipo -info "$ausgabe/bin/MeinWetter"

# 3. App-Bundle
schritt 'MeinWetter.app zusammenstellen'
app="$ausgabe/dmg/MeinWetter.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$ausgabe/bin/MeinWetter" "$app/Contents/MacOS/MeinWetter"
chmod 755 "$app/Contents/MacOS/MeinWetter"
sed "s/@VERSION@/$version/g" "$hier/Info.plist" > "$app/Contents/Info.plist"
plutil -lint "$app/Contents/Info.plist"
printf 'APPL????' > "$app/Contents/PkgInfo"
cp "$hier/MeinWetter.icns" "$app/Contents/Resources/MeinWetter.icns"

# Ad-hoc-Signatur: Apple Silicon führt nur signierten Code aus. Sie ersetzt
# keine Notarisierung (siehe „Bitte lesen.txt“).
schritt 'Ad-hoc signieren'
codesign --force --deep --sign - --identifier io.github.uwehenker.meinwetter "$app"
codesign --verify --deep --strict --verbose=2 "$app"

# 4. DMG
schritt 'DMG bauen'
cp "$hier/Bitte lesen.txt" "$ausgabe/dmg/"
ln -s /Applications "$ausgabe/dmg/Programme"
dmg="$ausgabe/MeinWetter-$version-universal.dmg"
hdiutil create -volname "MeinWetter" -srcfolder "$ausgabe/dmg" -fs HFS+ -format UDZO -ov "$dmg"
hdiutil verify "$dmg"

printf '\033[32mFertig: %s\033[0m\n' "$dmg"

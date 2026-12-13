#!/usr/bin/env bash
# Rauchtest für das DMG (TC-17.4 bis TC-17.7): einhängen, Inhalt und Signatur
# prüfen, App nach einem temporären „Programme“-Ordner kopieren, starten,
# ein zweites Mal starten und beenden.
#
#   installer/macos/test-dmg.sh installer/macos/out/MeinWetter-0.1.0-universal.dmg
set -euo pipefail

dmg="${1:?Pfad zum DMG fehlt}"
port=47321
basis="http://localhost:$port"
arbeit="$(mktemp -d)"
mount="$arbeit/volume"
app="$arbeit/Programme/MeinWetter.app"
programm="$app/Contents/MacOS/MeinWetter"

ok() { printf '\033[32m✓ %s\033[0m\n' "$1"; }
fail() { printf '\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

aufraeumen() {
  [[ -x "$programm" ]] && "$programm" --stop >/dev/null 2>&1 || true
  hdiutil detach "$mount" -quiet >/dev/null 2>&1 || true
  rm -rf "$arbeit"
}
trap aufraeumen EXIT

server_pids() { lsof -nP -iTCP:$port -sTCP:LISTEN -t 2>/dev/null | sort -u || true; }

warte_auf() { # warte_auf <Beschreibung> <Befehl...>
  local beschreibung="$1"; shift
  for _ in $(seq 1 100); do
    if "$@"; then return 0; fi
    sleep 0.2
  done
  fail "Zeitüberschreitung: $beschreibung"
}

[[ -z "$(server_pids)" ]] || fail "Port $port ist schon vor dem Test belegt"

# TC-17.4: Inhalt, Architekturen, Signatur
mkdir -p "$mount" "$arbeit/Programme"
hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$mount" -quiet
[[ -d "$mount/MeinWetter.app" ]] || fail "MeinWetter.app fehlt im DMG"
[[ "$(readlink "$mount/Programme")" == "/Applications" ]] || fail "Verknüpfung 'Programme' → /Applications fehlt"
[[ -f "$mount/Bitte lesen.txt" ]] || fail "'Bitte lesen.txt' fehlt"
ok "DMG-Inhalt"

cp -R "$mount/MeinWetter.app" "$app"
hdiutil detach "$mount" -quiet
archs="$(lipo -archs "$programm")"
[[ "$archs" == *x86_64* && "$archs" == *arm64* ]] || fail "Architekturen: $archs"
ok "Universal-Binary ($archs)"
codesign --verify --deep --strict "$app" || fail "Signatur ungültig"
ok "Signatur gültig (ad-hoc)"
plutil -lint "$app/Contents/Info.plist" >/dev/null || fail "Info.plist ungültig"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$app/Contents/Info.plist")" == "11.0" ]] \
  || fail "LSMinimumSystemVersion"
ok "Info.plist"

# TC-17.5: Start über Launch Services wie per Doppelklick
open -n "$app" --args --no-browser
warte_auf "Server antwortet" curl -fsS -o /dev/null "$basis/__meinwetter/status"
for pfad in / /rueckblick; do
  inhalt="$(curl -fsS "$basis$pfad")" || fail "GET $pfad"
  [[ "$inhalt" == *"<title>MeinWetter</title>"* ]] || fail "GET $pfad: Titel fehlt"
done
ok "HTTP 200 für / und /rueckblick"
adressen="$(lsof -nP -iTCP:$port -sTCP:LISTEN | awk 'NR>1 {print $9}' | sort -u)"
[[ "$adressen" == "127.0.0.1:$port" ]] || fail "Lauscht nicht nur auf 127.0.0.1: $adressen"
ok "Nur 127.0.0.1"
pid1="$(server_pids)"
[[ "$(wc -l <<<"$pid1" | tr -d ' ')" == 1 ]] || fail "Erwartet genau einen Server: $pid1"
# Der Starter selbst hat sich beendet: nur noch der Server-Prozess läuft.
warte_auf "Starter beendet" bash -c "[[ \$(pgrep -f '$programm' | wc -l | tr -d ' ') == 1 ]]"
ok "Starter beendet, Server läuft (PID $pid1)"

# TC-17.6: zweiter Start
"$programm" --no-browser || fail "Zweiter Start: Exit-Code $?"
open -n "$app" --args --no-browser
sleep 2
[[ "$(server_pids)" == "$pid1" ]] || fail "Zweiter Start hat einen neuen Server gestartet: $(server_pids)"
ok "Zweiter Start nutzt den laufenden Server"

# TC-17.7: Beenden
"$programm" --stop
warte_auf "Port frei" bash -c "[[ -z \$(lsof -nP -iTCP:$port -sTCP:LISTEN -t) ]]"
ok "--stop beendet den Server"

# Intel-Teil unter Rosetta, sofern installiert
if arch -x86_64 /usr/bin/true 2>/dev/null; then
  arch -x86_64 "$programm" --no-browser
  warte_auf "Server (x86_64) antwortet" curl -fsS -o /dev/null "$basis/"
  "$programm" --stop
  warte_auf "Port frei" bash -c "[[ -z \$(lsof -nP -iTCP:$port -sTCP:LISTEN -t) ]]"
  ok "x86_64 unter Rosetta"
else
  echo "Rosetta nicht installiert, x86_64 nicht ausgeführt"
fi

echo "Alle Prüfungen bestanden."

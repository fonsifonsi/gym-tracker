#!/bin/sh
# Renews the app on the iPhone by itself, over Wi-Fi or cable. A free Apple account only allows 7 days.
#   sh ios/renew.sh on       turn it on, after npm run ios:install
#   sh ios/renew.sh off      turn it off and remove everything it made
#   sh ios/renew.sh status   how long the app still runs, and what happened last
#   sh ios/renew.sh now      renew right away, also during a workout
# It keeps a private copy of the version that is on the phone and always installs that one. It never sees a password:
# Xcode signs with the account that is signed in there.
set -eu
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
APP=com.fonsifonsi.gymtracker
JOB=$APP.renew
DIR="$HOME/Library/Application Support/Gym 2 renewal"
PLIST="$HOME/Library/LaunchAgents/$JOB.plist"
PROFILES="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
DAY=86400
START=$((4 * DAY))  # renew when this much time or less is left
WARN=$((2 * DAY))   # tell the user when this much or less is left and it did not work
REST=$((6 * 3600))  # after a failure, leave Apple's server alone for this long

say() { echo "$(date '+%Y-%m-%d %H:%M') $*" >> "$DIR/log.txt"; [ ! -t 1 ] || echo "$*"; }
number() { cat "$DIR/$1" 2>/dev/null || echo 0; }

# When does the permission inside a built app end? The app and its widgets each have one: the earlier counts.
ends() {
  first=
  for p in "$1/embedded.mobileprovision" "$1"/PlugIns/*.appex/embedded.mobileprovision; do
    security cms -D -i "$p" -o "$DIR/profile.plist" 2>/dev/null
    t=$(date -j -u -f '%Y-%m-%dT%H:%M:%SZ' "$(plutil -extract ExpirationDate raw "$DIR/profile.plist")" +%s)
    { [ -n "$first" ] && [ "$first" -le "$t" ]; } || first=$t
  done
  rm -f "$DIR/profile.plist"
  echo "$first"
}

# Xcode uses a permission until it ends. Without the old ones it asks Apple for new ones. Only those of this app are touched.
put_away() {
  mkdir -p "$DIR/old"
  for p in "$PROFILES"/*.mobileprovision; do
    [ -f "$p" ] || continue
    id=$(security cms -D -i "$p" 2>/dev/null | plutil -extract Entitlements.application-identifier raw - 2>/dev/null || true)
    case "$id" in *."$APP" | *."$APP".widgets) mv "$p" "$DIR/old/" ;; esac
  done
}
put_back() { for p in "$DIR"/old/*.mobileprovision; do [ ! -f "$p" ] || mv -n "$p" "$PROFILES/"; done; }

# Called after every install by hand: remembers the version, the phone and the end date.
save() {
  here=$(cd "$(dirname "$0")" && pwd)
  mkdir -p "$DIR/app/ios"
  chmod 700 "$DIR"
  rsync -a --delete "$here/../dist/" "$DIR/app/dist/"
  rsync -a --delete --exclude build --exclude xcuserdata "$here/" "$DIR/app/ios/"
  cp "$here/renew.sh" "$DIR/renew.sh"
  echo "$1" > "$DIR/phone"
  ends "$2" > "$DIR/until"
  rm -f "$DIR/failed" "$DIR/told"
}

# A workout keeps the app awake. Installing would close the app and take the card off the Lock Screen.
training() {
  grep -qE 'Gym\.app\\?/Gym"' "$DIR/processes.json" || return 1
  xcrun devicectl device copy from --device "$PHONE" --domain-type appDataContainer --domain-identifier $APP --source "Library/Preferences/$APP.plist" \
    --destination "$DIR/prefs.plist" --timeout 20 >/dev/null 2>&1 || return 0
  last=$(plutil -extract cardLog xml1 -o - "$DIR/prefs.plist" 2>/dev/null | grep -oE 'awake (true|false)' | tail -1)
  rm -f "$DIR/prefs.plist"
  [ "$last" = "awake true" ]
}

renew() {
  PHONE=$(cat "$DIR/phone")
  xcrun devicectl device info processes --device "$PHONE" --timeout 30 --json-output "$DIR/processes.json" >/dev/null 2>&1 || { say "iPhone not reachable"; return 1; }
  if [ "$1" != now ] && training; then say "a workout is running, later"; return 1; fi
  if [ $(($(date +%s) - $(number failed))) -lt $REST ] && [ "$1" != now ]; then return 1; fi
  TEAM=$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier | sed -n 's/.*teamID = \(.*\);/\1/p' | head -1)
  put_away
  if ! xcodebuild -project "$DIR/app/ios/Gym.xcodeproj" -scheme Gym -configuration Release -destination generic/platform=iOS -derivedDataPath "$DIR/build" \
    -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM" build > "$DIR/build.txt" 2>&1; then
    put_back
    date +%s > "$DIR/failed"
    say "build failed: $(grep -m1 'error:' "$DIR/build.txt" | sed 's/.*error: //' | cut -c1-200)"
    return 1
  fi
  built="$DIR/build/Build/Products/Release-iphoneos/Gym.app"
  until=$(ends "$built")
  if [ "$until" -le "$(number until)" ]; then
    put_back; rm -rf "$DIR/old"
    date +%s > "$DIR/failed"
    say "Apple gave no new end date"
    return 1
  fi
  rm -rf "$DIR/old"
  xcrun devicectl device install app --device "$PHONE" --timeout 180 "$built" > "$DIR/install.txt" 2>&1 || { date +%s > "$DIR/failed"; say "install failed: $(grep -m1 ERROR "$DIR/install.txt" | cut -c1-200)"; return 1; }
  echo "$until" > "$DIR/until"
  rm -f "$DIR/failed" "$DIR/told"
  say "renewed until $(date -r "$until" '+%A, %B %-d, %-I:%M %p')"
}

warn() {
  osascript - "$1" >/dev/null 2>&1 <<'E' || true
on run a
  display alert "Gym 2 needs you" message (item 1 of a) giving up after 1800
end run
E
}

# Every hour, and when the Mac wakes up.
check() {
  left=$(($(number until) - $(date +%s)))
  [ $left -le $START ] || return 0
  if renew "" ; then return 0; fi
  left=$(($(number until) - $(date +%s)))
  { [ $left -le $WARN ] && [ $(($(date +%s) - $(number told))) -ge $DAY ]; } || return 0
  date +%s > "$DIR/told"
  if [ $left -gt 0 ]; then when="It stops opening on $(date -r "$(number until)" '+%A at %-I:%M %p')."; else when="It no longer opens. Your workouts are still on the iPhone: do not delete the app."; fi
  warn "The automatic renewal did not work yet. $when Plug your iPhone into this Mac and unlock it. If this message comes back, ask Claude to renew Gym 2."
}

case "${1:-}" in
  save) [ ! -f "$PLIST" ] || save "$2" "$3" ;;
  on)
    here=$(cd "$(dirname "$0")" && pwd)
    phone=$(plutil -extract result.devices json -o - "$here/build/devices.json" | /usr/bin/python3 -I -c '
import json, sys
print(next(d["hardwareProperties"]["udid"] for d in json.load(sys.stdin) if d.get("hardwareProperties", {}).get("reality") != "simulated" and d["hardwareProperties"].get("platform") == "iOS"))')
    save "$phone" "$here/build/device/Build/Products/Release-iphoneos/Gym.app"
    cat > "$PLIST" <<E
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$JOB</string>
  <key>ProgramArguments</key><array><string>/usr/bin/caffeinate</string><string>-i</string><string>/bin/sh</string><string>$DIR/renew.sh</string><string>check</string></array>
  <key>StartInterval</key><integer>3600</integer>
  <key>RunAtLoad</key><true/>
  <key>Umask</key><integer>63</integer>
</dict></plist>
E
    launchctl bootout "gui/$(id -u)/$JOB" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    say "turned on, the app runs until $(date -r "$(number until)" '+%A, %B %-d, %-I:%M %p')" ;;
  off)
    launchctl bootout "gui/$(id -u)/$JOB" 2>/dev/null || true
    rm -f "$PLIST"
    rm -rf "$DIR"
    echo "Turned off." ;;
  status)
    [ -f "$PLIST" ] || { echo "Turned off."; exit 0; }
    echo "Gym 2 runs until $(date -r "$(number until)" '+%A, %B %-d, %-I:%M %p')."
    tail -5 "$DIR/log.txt" ;;
  now) renew now ;;
  check) check ;;
  *) sed -n '2,8p' "$0"; exit 1 ;;
esac

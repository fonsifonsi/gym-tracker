#!/bin/sh
# Builds the app and puts it on the iPhone that is plugged in: npm run ios:install
# With a free Apple account it runs for 7 days. Run this again to renew it; the data on the phone stays.
set -e
cd "$(dirname "$0")"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
mkdir -p build
xcrun devicectl list devices --json-output build/devices.json >/dev/null
PHONE=$(python3 -I -c '
import json
for d in json.load(open("build/devices.json"))["result"]["devices"]:
    h = d.get("hardwareProperties", {})
    if h.get("reality") != "simulated" and h.get("platform") == "iOS" and h.get("udid"): print(h["udid"]); break')
[ -n "$PHONE" ] || { echo "No iPhone found. Plug it in, unlock it and tap Trust."; exit 1; }
# The team comes from the account in Xcode, so it is not written in this public project.
TEAM=${TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier | sed -n 's/.*teamID = \(.*\);/\1/p' | head -1)}
(cd .. && npm run build >/dev/null)
xcodebuild -project Gym.xcodeproj -scheme Gym -configuration Release -destination "id=$PHONE" -derivedDataPath build/device \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM="$TEAM" build > build/install.log 2>&1 \
  || { grep -E "error:|\*\* BUILD" build/install.log | sort -u; exit 1; }
xcrun devicectl device install app --device "$PHONE" build/device/Build/Products/Release-iphoneos/Gym.app
# The automatic renewal, if it is on, has to install this version from now on.
sh renew.sh save "$PHONE" "$PWD/build/device/Build/Products/Release-iphoneos/Gym.app"

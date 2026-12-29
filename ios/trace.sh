#!/bin/sh
# Where does a tap lose time? Reads the exact times of the last taps from the connected iPhone, or from a simulator: sh ios/trace.sh <its id>
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
T=$(mktemp -d); A=com.fonsifonsi.gymtracker
[ -n "$1" ] || U=$(xcrun devicectl list devices --filter "reality != 'simulated'" --columns udid --hide-headers 2>/dev/null | tr -d ' ' | grep -m1 .)
for B in $A $A.widgets; do
  if [ -n "$1" ]; then
    for M in "$HOME/Library/Developer/CoreSimulator/Devices/$1"/data/Containers/Data/*/*/.com.apple.mobile_container_manager.metadata.plist; do
      [ "$(plutil -extract MCMMetadataIdentifier raw "$M" 2>/dev/null)" = $B ] && cp "$(dirname "$M")/Library/Caches/trace.txt" "$T/$B" 2>/dev/null
    done
    cp "$HOME/Library/Developer/CoreSimulator/Devices/$1/data/Library/Preferences/$B.plist" "$T/$B.plist" 2>/dev/null
  else
    xcrun devicectl device copy from --device "$U" --domain-type appDataContainer --domain-identifier $B --source Library/Caches/trace.txt --destination "$T/$B" --timeout 20 >/dev/null 2>&1 || echo "no times from $B yet"
    xcrun devicectl device copy from --device "$U" --domain-type appDataContainer --domain-identifier $B --source Library/Preferences/$B.plist --destination "$T/$B.plist" --timeout 20 >/dev/null 2>&1
  fi
done
python3 -I - "$T/$A" "$T/$A.widgets" <<'P'
import plistlib, sys, time
rows = []
for who, f in zip(("app   ", "widget"), sys.argv[1:]):
    try: rows += [(float(t), who, x) for t, x in (l.rstrip("\n").split(" ", 1) for l in open(f))]
    except OSError: pass
    try: rows += [(float(t), who, x.strip()) for t, x in (l.split(" ", 1) for l in plistlib.load(open(f + ".plist", "rb")).get("trace", []))]
    except OSError: pass
rows.sort(); last = None
for t, who, x in rows[-90:]:
    print(time.strftime("%H:%M:%S", time.localtime(t)) + ("%.3f" % (t % 1))[1:], who, x, "" if last is None else "+%.3f" % (t - last)); last = t
P
rm -rf "$T"

#!/bin/sh
# Builds the iPhone app for the simulator: npm run ios:build
set -e
cd "$(dirname "$0")"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
(cd .. && npm run build >/dev/null)
mkdir -p build
xcodebuild -project Gym.xcodeproj -target Gym -configuration Debug -sdk iphonesimulator -arch arm64 SYMROOT="$PWD/build" OBJROOT="$PWD/build/obj" build > build/build.log 2>&1 || { grep -E "error:|^\*\* BUILD" build/build.log | sort -u; exit 1; }
grep -E "^/.*\.swift.*warning|^\*\* BUILD" build/build.log | sort -u

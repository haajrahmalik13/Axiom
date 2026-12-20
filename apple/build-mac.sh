#!/bin/bash
# Developer build for this Mac. Store archives use the Xcode project.
set -euo pipefail
cd "$(dirname "$0")/.."
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
app="$build/Axiom.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$build/Axiom.iconset" output
swiftc -parse-as-library -DDEBUG -target "$(uname -m)-apple-macosx13.0" apple/Axiom/*.swift -o "$app/Contents/MacOS/Axiom"
cp apple/Axiom/Assets.xcassets/AppIcon.appiconset/icon_*.png "$build/Axiom.iconset/"
iconutil -c icns "$build/Axiom.iconset" -o "$app/Contents/Resources/Axiom.icns"
info="$app/Contents/Info.plist"
cp apple/Axiom/Info.plist "$info"
plutil -replace CFBundleIdentifier -string "local.axiom.student.dev" "$info"
plutil -replace CFBundleExecutable -string Axiom "$info"
plutil -replace AxiomOrigin -string "${AXIOM_ORIGIN:-http://localhost:5173}" "$info"
plutil -insert CFBundleIconFile -string Axiom "$info"
plutil -insert LSMinimumSystemVersion -string 13.0 "$info"
codesign --force --sign - --entitlements apple/Axiom/Mac.entitlements "$app"
codesign --verify --strict --verbose "$app"
ditto "$app" output/Axiom.app
ditto -c -k --keepParent "$app" output/Axiom-Mac.zip
echo "Built output/Axiom.app and output/Axiom-Mac.zip"

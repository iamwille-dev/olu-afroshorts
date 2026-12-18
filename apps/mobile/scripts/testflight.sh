#!/bin/bash
# Only export or upload archives signed for Afro Studios Collective Inc.
set -euo pipefail
mode=${1:-}
archive=${2:-}
if [[ "$mode" != export && "$mode" != upload ]] || [[ ! -d "$archive" ]]; then
  echo "Usage: $0 export|upload path/to/OLU.xcarchive" >&2
  exit 2
fi
team=UVJ2MX5W54
bundle=$(node -p 'require(process.argv[1]).expo.ios.bundleIdentifier' "$(cd "$(dirname "$0")/.." && pwd)/app.json")
property() { plutil -extract "ApplicationProperties.$1" raw -o - "$archive/Info.plist"; }
if [[ "$(property Team)" != "$team" || "$(property CFBundleIdentifier)" != "$bundle" ]]; then
  echo "Blocked. Expected Afro Studios Collective Inc. ($team) and $bundle." >&2
  exit 1
fi
dest=$(mktemp -d "${TMPDIR:-/tmp}/olu-testflight.XXXXXXXX")
cat >"$dest/options.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>$mode</string>
<key>teamID</key><string>$team</string>
<key>signingStyle</key><string>automatic</string>
<key>manageAppVersionAndBuildNumber</key><false/>
<key>uploadSymbols</key><true/>
</dict></plist>
PLIST
echo "TestFlight $mode for $team / $bundle in $dest"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$dest/output" \
  -exportOptionsPlist "$dest/options.plist" -allowProvisioningUpdates

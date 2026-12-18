#!/bin/sh
# Build the local Android test APK with embedded JS, fonts and artwork.
set -eu
if [ ! -x android/gradlew ]; then
  npx expo prebuild --platform android --no-install
fi
mkdir -p android/app/src/debug/assets
NODE_ENV=production npx expo export:embed --platform android --dev false \
  --entry-file index.ts --bundle-output android/app/src/debug/assets/index.android.bundle \
  --assets-dest android/app/src/debug/res
cd android
./gradlew assembleDebug -PreactNativeArchitectures="${ANDROID_ABI:-arm64-v8a}"

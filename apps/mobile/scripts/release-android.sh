#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export NODE_ENV=production EXPO_PUBLIC_API_URL=https://olu.afroshorts.tv
export OLU_UPLOAD_STORE="${OLU_UPLOAD_STORE:-$HOME/Documents/OLU/olu-upload.p12}"
if [ -z "${OLU_UPLOAD_PASSWORD:-}" ]; then
  OLU_UPLOAD_PASSWORD=$(cat "$HOME/.config/olu/android-upload-password")
fi
export OLU_UPLOAD_PASSWORD
test -r "$OLU_UPLOAD_STORE"
node <<'JS'
const android = require("./app.json").expo.android;
const google = require(android.googleServicesFile);
if (!google.client?.some(client =>
    client.client_info?.android_client_info?.package_name === android.package)) {
  throw new Error("Firebase configuration must include the ÓLÚ Android package");
}
JS
if [ ! -x android/gradlew ]; then
  npx expo prebuild --platform android --no-install
fi
grep -q 'signingConfig signingConfigs.release' android/app/build.gradle
grep -q "applicationId 'com.afroshorts.olu'" android/app/build.gradle
code=$(node -p 'require("./app.json").expo.android.versionCode')
if ! cmp -s google-services.json android/app/google-services.json ||
   ! grep -Eq "versionCode +$code([^0-9]|$)" android/app/build.gradle ||
   ! grep -q 'com.google.gms.google-services' android/app/build.gradle; then
  echo "Refresh the Android project with npx expo prebuild --platform android --no-install before releasing." >&2
  exit 1
fi
cd android
./gradlew :app:assembleRelease :app:bundleRelease --max-workers=4 -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64

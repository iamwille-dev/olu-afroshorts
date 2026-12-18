# ÓLÚ Capture

Private [ÓLÚ](olu-spec.md) pilot. Adults may record themselves for testing under the in-app terms. Use synthetic media for automated tests. Pilot consent alone authorizes no payments, casting, training or likeness reuse. See [optional paid speech licensing](TTS-LICENSING.md) for the separate, disabled-by-default program.

## Studio

Open [ÓLÚ Studio](https://olu.afroshorts.tv/studio) to [author, review and publish scripts](apps/admin/README.md#editorial-workflow) or assess submitted takes. Separate editor and reviewer accounts are available. A dedicated admin can do both jobs and correct rejection feedback. See the [review workflow and deployment notes](apps/admin/README.md).

## Recording in two languages

Choose an app language during onboarding. Open an audition and choose **Igbo** or **Nigerian English** under **Recording language**. Both prompts appear on the script screen. Read the highlighted version. After submitting, record the same line in the other language or continue in the current one. Each language has its own progress, private drafts, queue, review, feedback and pilot estimate. Both audio and video work in either language.

Deploy the API and Studio together before distributing the updated mobile app. Existing drafts, claims and untagged recordings retain the Igbo prompt. No script duplication or republication is needed. For a new language, extend the prompt mapping and required line validation in the API, editor, preview and mobile registries. Only offer a language where a reviewed prompt is available, including for previously downloaded packs.

## iPhone pilot

The iOS target uses `com.afroshorts.olu.ios` on Afro Studios Collective Inc. (`UVJ2MX5W54`). This is a separate installation from the original `com.afroshorts.olu` development app. Sync drafts before removing that app. From apps/mobile with dependencies installed and a paired iPhone, rebuild with the signed-in Xcode team using

```sh
EXPO_PUBLIC_API_URL=https://olu.afroshorts.tv npx expo run:ios --device --configuration Release
```

For [TestFlight](https://appstoreconnect.apple.com/apps/6848935781/testflight), increment the build number and archive the Release scheme. Run `scripts/testflight.sh export /path/to/OLU.xcarchive` from apps/mobile. Verify the exported app's production push entitlement and application identifier `UVJ2MX5W54.com.afroshorts.olu.ios` before running `scripts/testflight.sh upload /path/to/OLU.xcarchive`. Both commands reject other signing teams and bundle IDs.

Sign in online with a private pilot account, review the terms, choose a language and download an audition. Disable cellular and Wi-Fi. Record, review and queue a take. Reopen offline to verify persistence, then reconnect to Wi-Fi with the app open. Check the upload queue for “Received by ÓLÚ”.

In **My tapes**, select **Rejected** and tap **Re-record**. The recorder shows the reviewer’s feedback and starts in the original audio or video mode. Record a new take, review it and choose **Resubmit for review** or **Queue submission** offline. The original receipt and feedback stay in history. Only an approved take contributes to estimated earnings.

On iPhone, choose **Enable alerts** and allow notifications. Use **Account → Notifications** to check registration or open iOS settings. New publications open the audition. Review alerts include any feedback and open the corresponding take in **My tapes**. Test with a separate pilot submission so the original decisions stay intact. The original development install uses its sandbox key. TestFlight uses a production APNs key restricted to the new bundle ID. See [private performer access](apps/api/PILOT.md) and [pilot privacy](https://olu.afroshorts.tv/studio/privacy.html). Keep the key outside the repository. See [API notification setup](apps/api/README.md).

Cloudflare routes [the pilot API](https://olu.afroshorts.tv/api/v1/health) through the Home-lab application tunnel to the Coolify origin at olu.iamwille.xyz. Build the image on the host from apps/api with `docker build -t olu-api:admin-1 .` and build the Studio image from apps/admin with `docker build -t olu-studio:admin-1 .`. Use [the Coolify compose file](apps/api/compose.coolify.yaml). Preserve /srv/olu/private for secrets and /srv/olu/data for SQLite and the original three pilot backups across deployments. New media goes to the private R2 bucket `olu-recordings`. See [storage setup](apps/api/README.md#private-recording-storage).

## Run the API

Use Node 24.14+ and install FFmpeg including ffprobe. From apps/api:

```sh
npm ci
npm test
npm run dev
```

The [NestJS API](apps/api/README.md) uses Better Auth on loopback port 4100. Demo users are actor@olu.test and actor2@olu.test with the local-only password `OluDemo2026!`. Use one installation per demo account. SQLite and original files stay in the ignored API data directory. Do not expose demo mode publicly.

## Android production

From `apps/mobile`, use `scripts/release-android.sh` to produce the signed APK and Play bundle against the HTTPS pilot API. The Expo config plugin replaces the debug signing fallback. Keep `OLU_UPLOAD_STORE` (PKCS12, alias `olu-upload`) and `OLU_UPLOAD_PASSWORD` outside the repository. The script supports local credentials or environment variables from a secret manager. Back up the key and its password securely in separate locations.

The native Android directory is generated. After changing native configuration, preserve local changes and regenerate with Expo before building. Check versionCode, package, signing certificate and permissions before uploading. Increment versionCode for every subsequent Play upload. Keep the matching R8 mapping with each bundle. Android users can check review results in My tapes. Android alerts use Firebase Cloud Messaging. Place the client configuration for com.afroshorts.olu in apps/mobile/google-services.json before prebuilding. Keep the server credential off the device.

## Android offline test

Use a test emulator with a simulated camera or a dedicated test phone. Start an arm64 Android emulator, then from apps/mobile:

```sh
npm ci
npm run typecheck
npm run offline:android
adb reverse tcp:4100 tcp:4100
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.afroshorts.olu/.MainActivity
```

This debug build embeds JS and assets. Stop Metro before a cold-start test. Rebuild after edits. Set ANDROID_ABI=x86_64 if needed. For interactive development use npm run android with Metro. The app uses localhost via USB or emulator port forwarding. Reapply adb reverse after disconnecting. For private HTTPS development set EXPO_PUBLIC_API_URL before bundling. Google and Apple buttons use EXPO_PUBLIC_GOOGLE_AUTH=true and EXPO_PUBLIC_APPLE_AUTH=true with matching server setup. Those providers require independent credentials. Use npm run ios for iOS development and a real iPhone for camera testing.

## Reproduce the offline audition

1. Sign in as a fresh test actor. Check both languages and that changing language resets consent. Continue only after reading the test terms and checking the adult agreement.
2. Download A mother’s concern. Turn on airplane mode, disable Wi-Fi and remove API forwarding with `adb reverse --remove tcp:4100`.
3. Record a line in video mode. Replay, retake, compare thumbnails, choose the second take and queue it. Record another line in audio mode. Confirm both are queued.
4. Force-stop the app and reopen offline. Check Downloaded and Upload queue. Confirm both selected takes survived.
5. Restore port forwarding and Wi-Fi. With the app open, verify My tapes shows a receipt per submitted language and line and the queue clears. Relaunch and confirm the same receipts.
6. For local development, compare SHA-256 hashes for the selected device files with the server. The unselected file must have no corresponding receipt.

```sh
adb shell 'run-as com.afroshorts.olu sh -c "sha256sum files/take-*"'
# From the repository root
sqlite3 apps/api/.data/auditions/auditions.sqlite "select lineId,takeId,mode,json_extract(response,'$.sha256') from receipts"
```

## Scope

Capture currently stores per-account metadata in SQLite and takes in app-private documents. Test builds retain drafts on sign-out. Use a dedicated test device. The upload queue retries whole files while foregrounded and resumes on reconnect or reopen. Server receipts confirm intake only. Audio uses a compressed recording profile and video includes its microphone track. Android narrowband AMR video is marked preview-only. Test the microphones, audio quality, focus, timing and interruptions on physical hardware before collection. Native-reviewed localization, release agreements, deletion and retention controls, lossless masters, background multipart transfer, cross-device reconciliation, and disaster recovery testing are outstanding.

## Contributor dashboard

Open **My tapes** online once to cache your account’s review history. Pull down to refresh. Tap a status count to filter, or a submission to see its line, timing, rate and receipt. Rejection feedback appears directly in the list. The upload queue counts only takes awaiting a receipt. The pilot estimate includes only approved lines at their original rates. It does not represent a payout.

When two recordings compete for the same line, language and submission attempt, the server accepts only one. Retrying the same file with the same take ID returns the original receipt. If another take already occupies that attempt, the app checks the account’s receipts and keeps the extra recording under **My tapes > Saved on this device**. Tap the audition to play the local takes. These files stay on this phone and are lost if you uninstall the app or clear its data. If the app cannot confirm the conflict, the recording stays queued. For a rejected take, start a new attempt from the rejection in **My tapes**.

From apps/mobile, run `npm run typecheck` and `node --test tests/history.test.mjs`. The optional simulator entry point `tests/dashboard-preview.tsx` uses synthetic recordings for visual checks. Device releases use `index.ts`.

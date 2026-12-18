# Olu Capture API

This NestJS service supports local end-to-end testing with synthetic accounts and media. Use Node.js 24.14+ and install FFmpeg with ffprobe on PATH (`brew install ffmpeg` on macOS). From `apps/api`, run:

```sh
npm ci
npm test
npm run dev
```

Check `http://127.0.0.1:4100/api/v1/health`. For Android, use `adb reverse tcp:4100 tcp:4100` and the mobile app's default localhost URL. The API binds to loopback. Keep the demo private.

The development command builds once, enables `OLU_DEMO=1` and seeds `actor@olu.test` and `actor2@olu.test` with the same local password `OluDemo2026!`. The second account permits a fresh first-run test without affecting the first. For a fresh server state without deleting existing recordings, select an empty private directory with `DATA_DIR` and use a clean app installation. Sessions, agreements, claims and receipts survive process restarts in the default ignored `.data/` directory. Never commit or share that directory.

## Authentication

Like Afroshorts, the service uses Better Auth at `/api/auth`, the NestJS global session guard, Expo and bearer plugins, 30-day sessions with daily refresh, and disabled automatic account linking. The app scheme is `olu://` and cookie prefix is `olu`. A successful `POST /api/auth/sign-in/email` with email and password sets a cookie and provides a bearer token. Mutations under `/api/v1` using cookies must send the app origin or the exact API origin. Public password registration is disabled.

For isolated OAuth testing, run `npm run build` then `npm start` with environment variables or a private `.env`. Set a unique random `BETTER_AUTH_SECRET` of at least 32 bytes, `BETTER_AUTH_URL`, and comma-separated `OLU_INVITE_EMAILS` for eligible new accounts. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, or `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET` and `APPLE_APP_BUNDLE_IDENTIFIER` for the chosen provider. Configure callbacks at `/api/auth/callback/google` or `/api/auth/callback/apple` on the API origin. Supply extra exact origins via `TRUSTED_ORIGINS`. OAuth requires dedicated provider credentials and separate testing. No Afroshorts credentials or sessions are reused.

## Local audition contract

- Get the current user with `GET /api/v1/me`.
- Under `/api/v1/auditions`, read `GET /profile`. A null language or version requires onboarding. Submit `POST /profile` with `{"language":"en","termsVersion":"1","accepted":true,"adult":true}`. The other language is `ig`. This choice controls the interface and agreement language.
- List `GET /packs` then `POST /packs/:id/claim`. Cache the returned script to record offline.
- Reconnect and send `POST /spoken-takes` as multipart form data with `spokenLanguage` (`ig-NG` or `en-NG`), `packId`, `lineId`, `takeId`, `mode` (audio or video) and `file`. The first accepted copy returns HTTP 202 and a durable receipt. Retry the same take ID and bytes after a lost reply. Reusing the ID for changed content returns 409. Reconcile with `GET /takes` or request distinct submitted lines by language with `GET /takes?view=progress`. Legacy clients can still use `POST /takes`. Missing language tags mean Igbo.
- To re-record a rejected line, send a fresh `takeId` and include `replacesReceiptId` with the latest rejected receipt ID for that contributor, pack, line and spoken language. The new receipt starts pending and retains this link in both `GET /takes` and `GET /dashboard`. Retry with the same ID, link and bytes if the reply is lost. Stale attempts, missing links on repeat submissions and replacements of pending or approved takes return 409. Studio retains each recording and its own review.
- Back up `auditions.sqlite` before the first rollout with replacements. At startup the API transactionally rebuilds the legacy receipts table, preserving row order and asset references. A unique index allows one original per contributor, pack, line and language, and one successor per rejected receipt. Back up before this migration. Older servers cannot enforce this rule once both languages have been submitted. No R2 objects move during this upgrade.
- Receipts indicate intake only. No payout, quality approval, training permission or model release is implied.

## Private recording storage

In production, mount an owner-only JSON file at `/run/olu/r2.json` via the existing read-only private directory. Set `OLU_R2_CONFIG_FILE` to that path. The file needs `accountId`, `bucket`, `accessKeyId` and `secretAccessKey`. Scope the Cloudflare Object Read & Write credential to `olu-recordings` only. Keep public development URLs and custom domains disabled. Never put keys in the mobile app, build context or compose file.

The server stages multipart files, checks the media, uploads to `originals/<receiptId>` and reads the object back to compare byte count and SHA-256 before committing a receipt in SQLite. The mobile contract is unchanged. A storage failure returns 503 for retry. The client must keep its file until a receipt arrives.

Back up SQLite before migration. With the production mounts and environment configured, run `node dist/migrate-r2.js` in the API container. This replaces each local asset reference only after verifying both the local file and the remote object against the receipt. Rerun to verify all objects and expect zero changes. Original local files are retained for recovery. Include these and database backups when handling deletion requests. Keep SQLite backed up separately because R2 contains only media.

## Limits

Development defaults to SQLite and private local files. Production uses SQLite and R2. Intake probes media directly with ffprobe, and transport retries whole files. Before collecting real data, complete the consent and editorial reviews, managed enrollment, production database and media isolation, resumable object uploads, and the remaining operational controls in the spec. Do not deploy demo mode through Coolify.

## Studio review

For combined editor and reviewer access, provision a [Studio admin](../admin/README.md#admin-access) with `OLU_ADMIN_EMAIL` and `OLU_ADMIN_PASSWORD_FILE`. Only admins may call `POST /api/v1/reviews/:receiptId/feedback` with the current `previous` reason and a replacement `reason` of 1 to 1000 characters. This records the change in `feedback_edits` and updates queued notifications. A stale reason or a take that is not rejected returns 409.

For review alone, use a dedicated reviewer identity. In local demo mode the reviewer signs in as `reviewer@olu.test` with the demo password. In production set `OLU_REVIEWER_EMAIL` to an unused email address and `OLU_REVIEWER_PASSWORD_FILE` to a server-only bootstrap secret file containing a random password of 20 to 128 characters. The API pins reviewer access to the newly provisioned Better Auth user ID. A pre-existing actor cannot be promoted by changing this setting. Changing the bootstrap file does not rotate an existing password. Unset the reviewer email and restart to disable access.

For a same-origin Studio proxy, forward the session cookie, request origin and Range header. Add the exact Studio origin to `TRUSTED_ORIGINS` (comma-separated). Preserve the response status, media headers and private cache controls.

- `GET /api/v1/reviews` lists independent submissions with the frozen script, speaker pseudonym and decision state.
- `GET /api/v1/reviews/:receiptId/media` streams the private recording, including single byte ranges for seeking.
- `POST /api/v1/reviews/:receiptId/decision` accepts `status` of `approved` or `rejected` and an optional `reason` of up to 1000 characters. Rejection requires a nonblank reason. Decisions are final for the pilot. The first writer receives 201 and any later decision returns 409. SQLite retains the reviewer ID and timestamp. Approval accrues a fee for separately licensed audio only. See [commercial speech licensing](../../TTS-LICENSING.md). Review never initiates a transfer or grants usage rights.

## Contributor dashboard

`GET /api/v1/auditions/dashboard` requires an authenticated contributor with current pilot terms. It returns the contributor’s received takes, newest first, with the original claimed line, rate in kobo, review status, decision time and rejection reason. Only approved items contribute to `estimatedKobo`. The endpoint is read-only. It creates no financial balances or payout rights. Upload receipts and queued files are tracked separately.

## iPhone notifications

After onboarding, use the performer's authenticated session to POST to `/api/v1/auditions/push/register`. Supply the APNs device token as a hex string in `token`, the signed build’s `environment` (`sandbox` or `production`) and `locale` (`ig` or `en`). Re-register on token changes. POST the same token and environment to `/api/v1/auditions/push/unregister` before signing out or disabling notifications. An account change discards queued notifications from the previous owner of that token.

Use separate [APNs signing keys](https://developer.apple.com/documentation/usernotifications/sending-push-notifications-using-command-line-tools) mounted read-only. The original development install uses `OLU_APNS_TEAM_ID` and `OLU_APNS_TOPIC` (default `com.afroshorts.olu`). TestFlight requires `OLU_APNS_PRODUCTION_TEAM_ID=UVJ2MX5W54` and `OLU_APNS_PRODUCTION_TOPIC=com.afroshorts.olu.ios`. A new Afro Studios development build needs a matching sandbox key and topic before it can receive alerts.

| Build | APNs environment | Container key path | Key ID |
| --- | --- | --- | --- |
| Xcode development signing | sandbox | `OLU_APNS_KEY_FILE` | `OLU_APNS_KEY_ID` |
| TestFlight and App Store | production | `OLU_APNS_PRODUCTION_KEY_FILE` | `OLU_APNS_PRODUCTION_KEY_ID` |

Restart the API after a key change. Each environment has its own signing token and connection. A missing or unreadable key leaves that environment's jobs queued until expiry. Registration still stores the device, and `configured` reports local signing availability for that environment only. In the API container, run the following to check availability without printing credentials.

```sh
node -e 'const a=require("./dist/auditions/apns").apns(); for (const e of ["sandbox","production"]) console.log(e, a?.configured(e) ?? false); a?.close()'
```

To verify production delivery, sign in from TestFlight with a dedicated pilot account, enable alerts and confirm a production registration. Submit a test take, review it in Studio and confirm the alert reaches that phone. Check that tapping it opens the matching take. Local configuration or an empty queue alone cannot confirm delivery.

## Android notifications

Register the case-sensitive native Firebase token with the same authenticated endpoints and locale rules as iOS. Set `environment` to `fcm`. The Android client must create the `auditions` notification channel before registration. The sender restricts delivery to `com.afroshorts.olu` and encodes the tap destination as JSON in `data.body` for Expo.

Enable the Firebase Cloud Messaging HTTP v1 API in the Android app’s Firebase project. Use a dedicated service account in that project with permission to send FCM messages. Mount its JSON key read-only in the API container and set `OLU_FCM_CREDENTIALS_FILE` to its container path. Keep the service account file out of the repository and the mobile build. Restart the API when rotating keys.

Check local key loading inside the API container with the following command.

```sh
node -e 'const t=require("./dist/auditions/fcm").fcm(); console.log("fcm", t?.configured("fcm") ?? false); t?.close()'
```

Verify delivery separately on a signed-in Android device. Confirm a decision alert arrives with the app in the background and opens the correct take. Keep raw tokens, credentials and message content out of logs.

## Delivery queue

Publication creates a delivery job for each registered device. Approval and rejection target only the submitter's devices. Review notes appear in alert previews and may be visible on the lock screen depending on iOS settings. Each notification carries `kind` and `packId`, plus `receiptId` and `lineId` for decisions. Long feedback may be shortened to fit the alert. Use the authenticated dashboard for the full text. SQLite enqueues jobs within the Studio transaction. The sender retries transient failures for up to 24 hours and removes invalid devices. Queued jobs expire even if the API was offline or awaiting a key when created. Monitor queue counts and age without logging tokens or feedback.

## Performer invitations

Studio admins can open **Users** to create performer accounts and reset passwords. The API accepts `GET /api/v1/users`, `POST /api/v1/users` with `name` and `email`, and `POST /api/v1/users/:id/reset-password`. The list includes invited performers and active file-provisioned performers. Studio, owner, withdrawn and social accounts are excluded. Keep Studio invitations separate from the pilot file. Removing a pilot file entry only withdraws file-provisioned accounts.

Use the Afroshorts catalog-agent mail identity (`afroshorts-catalog-email`). Map its `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` to `AWS_SES_ACCESS_KEY` and `AWS_SES_SECRET_KEY` respectively. Copy `AWS_SES_REGION` and `EMAIL_FROM` unchanged. The Afroshorts backend’s similarly named variables currently point to a MediaConvert identity that cannot send mail. For Coolify, put those four dotenv entries in `/srv/olu/private/ses.env` with mode 0600 and ownership matching the API user. Compose mounts it read-only at `OLU_SES_FILE`. Restart the API after configuration changes. Demo mode disables email even when keys are available.

SES acceptance triggers account creation or password replacement and session revocation. It does not guarantee inbox delivery. If an address bounces, verify it before resetting the password. Passwords are sent in plain text by email and remain valid until changed. Only the hash is stored in the auth database.

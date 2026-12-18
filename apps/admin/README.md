# ÓLÚ Studio

The Next.js review workspace lives at [ÓLÚ Studio](https://olu.afroshorts.tv/studio). Sign in with a Studio account. Actor sessions cannot access review routes. Choose a take to compare its performance with the script in the recorded language, the other language for reference and the director’s note. Refresh the queue after new uploads. Approvals and rejections are final in the pilot. A rejection requires a reason. Approving licensed audio accrues the listed fee. Decisions alone grant no training rights.

## Add a script language

In **Scripts**, choose **Add language**, pick a language or enter a supported two or three letter language code under **Other language**, then choose **Create drafts**. Editors copy their own original auditions. Admins copy all originals and each editor keeps ownership of their scripts. Search and status filters do not limit the batch.

Each draft starts with the current brief, rate, English lines and directions. Fill in the blank translations and send them for review. Use the language filter to switch between versions. Repeat **Add language** to copy new auditions. Existing translations stay untouched, even if the original changed. After approval, publish each translation independently. Updated mobile clients discover it on their next catalog refresh. Performers record the target language with English for reference. New languages are for private review only under the current voice license.

## Recording data

Admins can open [Data](https://olu.afroshorts.tv/studio#data) to inspect recording metadata and export filtered rows. The totals reflect the current filters across every page. Open a script title for receipt and audio details. Speaker codes are pseudonyms. Treat downloads as confidential.

- **CSV** is UTF-8 with a header. In pandas, use `pd.read_csv(path, dtype={"lineId": "string", "packId": "string"}, encoding="utf-8-sig")`. Spreadsheet formula prefixes are escaped.
- **Download notebook** creates a self-contained Jupyter file with the same selection. Open it locally and run all cells. Python 3 and pandas are required. The complete table is `df`, the eligible subset at export is `ready`, and per-speaker progress is `hours`. The five-hour target combines both languages. Speech duration includes silence. Written tone marks cannot establish spoken coverage.
- The admin-only `GET /api/v1/tts/dataset` returns `asOf` and `rows`. The inventory includes rejected takes, retakes and video. Only currently eligible audio has prompt text. The fee column shows recorded payment status. No export includes media, account names, transfer references or access credentials.

Downloads are point-in-time copies. Refresh the selection and export again for updated results. Never use the snapshot as permission to train. Follow the [live training and withdrawal checks](../../TTS-LICENSING.md#training-operations).

To run an exported notebook on a computer with uv, open a terminal in its folder and run `uv run --with jupyterlab --with pandas jupyter lab`. Avoid uploading performer data to public notebook services.

## Admin access

In local demo mode sign in with `admin@olu.test` and `OluDemo2026!`. Open **Scripts** to create scripts, edit any draft or returned script, request changes, approve and publish. Admins can approve their own work. Use separate editor and reviewer accounts when independent review is required. Published versions stay locked.

In **Takes**, play and decide pending submissions. Under **Rejected**, choose **Edit feedback** to correct the reason shown in My tapes. This preserves the decision, original recording, receipt and reviewer. Already delivered notifications cannot be changed.

To enable a live admin, place a unique random password of 20 to 128 characters in `/srv/olu/private/admin-password` on the Coolify host. Restrict access to the API service. Use a dedicated, unused address for `OLU_ADMIN_EMAIL` in the compose file and redeploy the API and Studio. The compose file mounts the secret at `OLU_ADMIN_PASSWORD_FILE`. The API pins the account by user ID. Removing the email and restarting disables admin privileges. Replacing the file does not rotate an existing password.

## Local review test

Install dependencies with `npm ci` in both apps/api and apps/admin. Build the API with `npm run build` in apps/api. From apps/admin, run `npm run typecheck` and `npm test`. The browser test uses Chrome and FFmpeg, a temporary demo database, and loopback ports 3510 and 4510. It uploads synthetic media, plays both formats, submits both decisions and checks persistence. It needs no R2 credentials.

## Deployment

Build the images from their respective app directories on the Coolify host using the tags in [compose.coolify.yaml](../api/compose.coolify.yaml). Route /studio and its descendants to Next.js and keep /api on NestJS. Both share the same public origin. Leave STUDIO_DEV_API unset for production. Set TRUSTED_ORIGINS on the API to the public HTTPS origin.

Provision OLU_REVIEWER_EMAIL separately from the actor account. OLU_REVIEWER_PASSWORD_FILE points to the server-only bootstrap secret for a new account. Changing the file does not reset an existing password. Authorization checks the provisioned user ID. Only NestJS has the credentials for private object storage. Back up the auth database and the auditions database, including decisions, alongside the media recovery plan.

## Editorial workflow

1. Sign in as the editor. Choose **New audition**, enter the title, character, scene context and example rate per approved recording in each language. Optionally paste up to 50 English sentences, one per line. Use only material cleared for the pilot.
2. Write the spoken Igbo yourself and check that the Nigerian English reads naturally aloud. Choose wording that fits the relationship and situation. Use the letter buttons to insert Igbo characters. Place the cursor after a vowel before adding a tone mark. Add a playable performance cue to each line.
3. Reorder lines if needed. Drafts save automatically. Switch languages in **Performer preview** to check both reading orders. Complete all three fields on every line before sending for review.
4. A separate reviewer opens **Scripts**, reads each line and approves the script or requests changes with feedback. Returned scripts can be revised and resubmitted. The saved version protects concurrent changes.
5. The editor refreshes the library, opens the approved version and chooses **Publish audition**. Publication makes the pack available to all onboarded pilot performers. Published versions are locked. Reopen Capture online and select **Available** to download the audition.

Set OLU_EDITOR_EMAIL and OLU_EDITOR_PASSWORD_FILE on the NestJS service for a separate new editor identity. Keep credentials out of Next.js. Script versions are stored in the auditions database. The editor and reviewer demo accounts are editor@olu.test and reviewer@olu.test with the local demo password. The Playwright script test exercises the full workflow with a temporary database and calls the same catalog and claim endpoints as the mobile app.

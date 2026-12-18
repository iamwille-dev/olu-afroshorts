# ÓLÚ Studio

The Next.js review workspace lives at [ÓLÚ Studio](https://olu.afroshorts.tv/studio). Sign in with a Studio account. Actor sessions cannot access review routes. Choose a take to compare its performance with the Igbo script, English source and director’s note. Refresh the queue after new uploads. Approvals and rejections are final in the pilot. A rejection requires a reason. Decisions do not change earnings, release rights, or the original receipt.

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

1. Sign in as the editor. Choose **New audition**, enter the title, character, scene context and example rate per approved line. Optionally paste up to 50 English sentences, one per line. Use only material cleared for the pilot.
2. Write the spoken Igbo yourself. Choose wording that fits the relationship and situation. Use the letter buttons to insert Igbo characters. Place the cursor after a vowel before adding a tone mark. Add a playable performance cue to each line.
3. Reorder lines if needed. Drafts save automatically. **Performer preview** shows the scene and line in the mobile reading order. Complete all three fields on every line before sending for review.
4. A separate reviewer opens **Scripts**, reads each line and approves the script or requests changes with feedback. Returned scripts can be revised and resubmitted. The saved version protects concurrent changes.
5. The editor refreshes the library, opens the approved version and chooses **Publish audition**. Publication makes the pack available to all onboarded pilot performers. Published versions are locked. Reopen Capture online and select **Available** to download the audition.

Set OLU_EDITOR_EMAIL and OLU_EDITOR_PASSWORD_FILE on the NestJS service for a separate new editor identity. Keep credentials out of Next.js. Script versions are stored in the auditions database. The editor and reviewer demo accounts are editor@olu.test and reviewer@olu.test with the local demo password. The Playwright script test exercises the full workflow with a temporary database and calls the same catalog and claim endpoints as the mobile app.

# Commercial speech licensing

The pilot stays private by default. Production explicitly enables the approved offer in the Coolify configuration. Leave `OLU_TTS_LICENSE` unset in any environment that should only allow private review. Only the exact API setting `OLU_TTS_LICENSE=tts-1` enables grants and training exports. Removing it and restarting suspends exports and new grants. Existing grants remain on file, performers can still withdraw, and earned fees remain payable.

## Release checklist

1. Have counsel and a fluent Igbo editor review [both agreements](apps/api/src/auditions/tts-license.ts) and the [privacy policy](apps/admin/public/privacy.html). Confirm script and performer rights, permitted markets, processors, retention, deletion, consent withdrawal, model licensing restrictions and payment timelines. The current draft has no automatic expiry. Agree on a secure way to verify payees and reconcile transfers. Never request bank details in take feedback.
2. Keep the pilot terms intact. Any change to the license text changes its digest and suspends eligibility under the earlier digest. Version changes also require updating the app version check. Test the revised text with a fresh grant. Never backfill consent.
3. Test in staging with synthetic fixtures. Check both languages, decline, offline uploads, withdrawal, old-client behavior, fee reconciliation and dataset removal. Publish the matching privacy policy and update both stores for the new build before enabling production. Review the [Apple data use rules](https://developer.apple.com/app-store/review/guidelines/#data-use-and-sharing), [Google Play User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) and [meaningful consent guidance](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805/).
4. In App Store Connect review linked Audio Data, User ID, Other User Content and payment records, including training as an additional purpose. In Play Console review Data safety for voice recordings, identifiers, payment records, optional use and recipients. Preserve existing video, account and notification disclosures. Check actual processors, tracking, sharing, deletion and security practices against the final build. Supply a review account with synthetic data.

Suggested release and review copy for both stores

> Adults can keep submissions private for review or opt in under Account → Voice permissions. With permission, ÓLÚ uses approved, paid audio to train commercial Igbo and Nigerian English text-to-speech models. Each licensed, approved take earns the listed rate once, with no additional royalties. Earlier recordings require a separate choice. You can withdraw from future training in the same screen. We do not sell recordings or authorize voice cloning.

## From recording to payment

- The authenticated performer reads and posts to `/api/v1/auditions/voice-permissions`. The server saves the exact terms, digest, language, choice and timestamp. Earlier audio requires a second checkbox bound to the displayed list and rates. To include earlier takes after a new-only grant, withdraw and review a new offer.
- New audio must carry the matching grant from capture through upload. Old clients, unsigned drafts and invalid or stale grants default to private review. Check My tapes after syncing. Eligible private submissions can be included later through the earlier-audio choice. Video and rejected takes are excluded.
- Studio approval or explicit enrollment of already approved audio creates one fee per receipt at the frozen claim rate. Each language earns separately. Withdrawing never cancels earned fees. A covered take still earns its fee if approved after withdrawal.
- An admin verifies the recipient and pays externally. In Studio, open the approved take and enter the completed transfer reference. The server checks the amount and unique reference via `POST /api/v1/tts/fees/:id/paid` with `amountKobo` and `reference`. It records the admin's attestation. It cannot verify bank settlement. Use a distinct reference per take. Reconcile discrepancies before exporting.

## Training operations

Use authenticated admin access and isolate exports from application and review storage. Never train directly from the bucket, review playback or database backups.

1. Read `GET /api/v1/tts/manifest`. Each eligible entry has a receipt, speaker code, locale, prompt, duration, checksum and grant. Treat speaker codes and audio as sensitive. Verify transcription, tone and language before training.
2. Request each original via `POST /api/v1/tts/audio/:id` with JSON fields `grantId` and a unique training job identifier in `run`. Retain the run, receipt and grant IDs through derived datasets, checkpoints and releases. Verify hashes. Limit use to the licensed models. Test for memorization and recognizable speaker imitation before release.
3. Recheck the manifest and poll `GET /api/v1/tts/revocations` before and during use and before release. Stop if checks fail. This report lists previously exported run, receipt and grant combinations no longer eligible, including all exports while suspended. A new grant never clears an old run's invalidation.
4. Stop affected runs, remove revoked audio and derivatives from working sets, notify processors and assess existing checkpoints for retraining or removal. Log completion. The API cannot erase external copies, untrain models or recall delivered speech. For email requests verify identity, suspend affected access while processing, and handle deletion separately from withdrawal. Removing an account from the pilot roster and restarting invalidates its active grant permanently.

# Olu | Multilingual speech, video and image data collection

Technical specification · v0.2 · 17 December 2026 · Proposed for implementation

**Product goal**  
Build the corpus for a real-time English speech → English transcript → contextual Igbo translation → streaming Igbo speech pipeline. Optimize first for intelligible, natural conversational Igbo. Preserve separately authorized material for expressive speech, speech recognition, lip synchronization, facial animation, digital interpreters and image captioning. Keep the corpus independent of any model.

**First release**  
Olu Studio is the desktop web workspace for editors, reviewers and operations. Olu Capture is an offline-first native mobile app where adults perform audition-style scripts or caption licensed images in an assigned language. Olu Research starts with private dataset loaders, benchmarks and experiment records. Model serving and the consumer translator follow separately.

**Definition of done**  
An editor writes an original line or translates an English line in context. A second qualified person approves it. A performer downloads a pack, records offline, selects a take and resumes an interrupted upload. An independent reviewer verifies the result. A captioner completes a parallel offline image task. Each paid approval produces one earning. A curator can reproduce purpose-specific exports and withdraw affected items without changing earned pay. Repeat the workflow in a second test language.

## 01 / Scope and decisions

| Decision | Implementation |
|---|---|
| Audience | Invite-only pilot with adult native or fluent Igbo speakers. English and Igbo interface strings, reviewed by a native editor. Test Android first and support iOS. Verify device availability with pilot participants. |
| Ownership | Operator-controlled private corpus. Obtain documented rights for source material, translations and recordings. Record assignments and licenses separately. Private storage alone establishes no ownership. |
| Compensation | Choose a paid or volunteer assignment before starting. Show rate, acceptance criteria and payment terms before acceptance. Never convert unpaid work into paid work or vice versa silently. |
| First language | English to Igbo, Standard Igbo first. Preserve regional variants with speaker and utterance labels. No dialect inferred from location. |
| Outputs | Separate translation, TTS, streaming evaluation, ASR, audiovisual, silent reaction and image-caption releases. No public downloads. |
| Deferred | Model training, live speech generation, automated translation, synthetic readers, direct speech-to-speech modeling, referrals, leaderboards, multi-party recordings and third-party research access. |

All thresholds, rates, vendor choices and pilot sizes below are proposed defaults unless marked as launch decisions. Build the workflow against synthetic fixtures before admitting real participants.

## 02 / Pilot and measurement

### Afroshorts founding cohort

Invite ten adult Igbo-speaking Afroshorts actors and creators for a paid pilot. Include both experienced performers and people comfortable with everyday conversational delivery. Appoint an operations lead, a native editorial lead and at least three independent qualified reviewers with coverage for conflicts. Recruit through Afroshorts with a separate Olu invitation. Participation has no effect on casting. Never import casting tapes or reuse pilot footage for publicity or casting.

| Brief | Per actor | Cohort |
|---|---:|---:|
| Natural conversational lines | 100 | 1,000 |
| Emotional range, 20 lines with four deliveries each | 80 | 800 |
| Responses to dialogue | 30 | 300 |
| Silent reactions | 20 | 200 |
| Short monologues | 10 | 100 |
| Total commissioned performances | 240 | 2,400 |

Split work over sessions. At ten seconds per performance this is about 6.7 hours of footage including silence and margins. Track the actual video opt-in count. Offer audio-only briefs to those declining video and reassign video slots by agreement. Separately target 1,000 distinct verified translation pairs and five hours of eligible speech. Schedule additional lines if needed. Repeated deliveries count once toward translation coverage.

Run a separate caption trial with 100 licensed images and two independently authored Igbo captions per image. This is a proposed experiment outside the actors' quotas. Measure factual errors, naturalness, coverage and agreement. Ask actors about comfort, direction, retakes, data costs and willingness to return. Track review time, usable synchronized minutes, upload bytes, interruptions and earnings per active hour by task type.

### Collection strategy

Start with roughly 60% contextual translations and 40% original Igbo scripts by unique script count. Cover daily conversation, responses, tonal contrasts, names, numbers, mixed language, longer turns and expressive speech. Keep natural and cinematic collections separately selectable.

After the pilot, evaluate speech at 5, 20, 50 and 100 accepted hours before commissioning more. Proposed 100-hour mix is two dedicated speakers at 25 hours each, five supporting speakers at six hours each and 40 community speakers at 30 minutes each. Aim for 50,000 translation pairs and 25 hours of synchronized video at that stage. Video can overlap eligible speech. Equip dedicated performers with tested microphones, stands, lighting, headphones and consistent rooms. Allow authorized studio imports through the same checks. Consider 500 and 1,000 hours only if evaluation supports expansion.

| Dashboard measure | Definition |
|---|---|
| Approved hours | Sum decoded duration of current approved, eligible, distinct audio assets divided by 3,600. Show separately by permitted purpose. |
| Translation coverage | Count distinct approved source and target revision pairs. Also show unique English sources. |
| Quality | First-pass acceptance, correction reasons, disagreement on double-reviewed items, adjudicated error rate and review age. |
| Representation | Speakers, hours per speaker, self-described varieties, domains, styles, code-switching and device class. Suppress small demographic groups in reports. |
| Economics | Reserved, earned, processing, settled and disputed amounts by campaign. Cost per accepted hour includes review and rejected-work overhead. |
| Reliability | Interrupted uploads, successful resumes, duplicates, lost drafts and time to receipt. Keep recording time separate from active task time. |

**Expansion gate.** Sample 100 accepted clips and 100 translation pairs independently. Aim for at least 95 correct in each sample, no unresolved rights or payout discrepancies, and a successful withdrawal rehearsal. Also audit 100 video takes for framing, timing and direction and 100 captioned images for factual accuracy and fluency before expanding those tracks. Use the same 95/100 target per track. Report counts and uncertainty. If a gate fails, correct the collection process and re-audit before scaling to 50 people. Five hours validates collection, not model quality.

## 03 / Studio and Capture

### Studio editorial workflow

Editors create scenes with setting, character relationships, preceding dialogue, intent and ordered turns. Import rights-cleared English prompts in batches or author directly in the target language. For each turn show context, English meaning when available, editable natural spoken text, alternatives, register, variety, optional tone marks and pronunciation notes. Preserve raw input. Provide language-specific character tools, keyboard navigation, draft saving, progress and performer preview. Original Igbo may receive a separately reviewed English translation later.

A language reviewer checks meaning, naturalness, spelling and direction against a versioned editorial guide. Approve each script revision before publishing briefs. A brief specifies character, circumstance, exact line if any, intended expression or transition, intensity, delivery, framing, margins, capture mode, performer count, required variants and rate per payable unit. Show total assignments, estimated bytes and budget before publication.

Support natural line reads, cold reads, emotional variants, dialogue responses, monologues, silent listening, reaction shots and expression transitions. Keep improvisation in a separate transcription queue. For example, direct the same question as curious, relieved and suspicious only when the wording fits all three situations. Record requested and observed delivery separately. A reader cue can be licensed prerecorded speech played privately through an earpiece. Store it separately from the performance and flag bleed. Synthetic readers are deferred.

### Capture mobile experience

| Screen | Required behavior |
|---|---|
| Join | Redeem an invite, verify email with a one-time code, choose interface language, confirm adult eligibility, indicate fluent languages and optional regional varieties. Save a pseudonymous contributor ID. |
| Consent | Show localized, versioned choices for each purpose, commercial scope, withdrawal limits, compensation, operator and contact. Offer a receipt. |
| Home | Resume a session or browse audition and caption packs. Show scenario, mode, expression, line count, progress, effort, rate or Volunteer label, download and upload estimates, free space, expiry and pending work. Make paid work availability explicit. |
| Brief and rehearsal | Explain who the actor is speaking to and why. Show the approved line prominently with optional meaning, director notes and preceding turn. Offer rehearsal, memorized mode and a compact prompt near the lens. |
| Record | Run a mic and, where relevant, camera check. Show framing, lighting, level, countdown, elapsed time and accessible start/stop controls. Allow script recall, skip and report. Never request a camera for audio or caption packs. |
| My tapes | Replay takes locally, compare, retake and explicitly select one per commissioned variant. Show the files and rights included before queuing. Only selected takes leave the device. Allow private take deletion. |
| Caption | Zoom an offline image, read the target-language brief, enter a caption with the language keyboard, save a draft, skip, report or submit. |
| Feedback | Show actionable private direction tied to a criterion. Ask for corrections under the original terms. Additional creative variants require new offers. |
| Verify | Show one assigned revision at a time without account identifiers or payment mode. Require playback for audio and video. Use separate language, technical and performance checklists. Hide peer captions until independent submission. Collect individual checks and a reason for corrections. |
| Activity | Distinguish saved on device, uploading, received, in review, needs changes, approved and declined. Show the receipt ID and allow an appeal. |
| Earnings | Separate pending review, earned, in transfer and paid. Show each task, amount, date and payout reference. Volunteers see contribution history without a fictitious balance. |
| Privacy | View agreements, update optional permissions, request access or withdrawal, clear device data and track requests. Warn before discarding unsent work. |

Support keyboard-only input, screen readers, visible focus, reduced motion, large tap targets, readable contrast and text alternatives to color and waveform feedback. Never autoplay recordings. Provide recovery instructions for denied microphone or camera permission, no storage, unsupported capture and expired sessions.

## 04 / Content and task lifecycle

Editors author or import original prompts with source, evidence of rights, domain, context, register and language. Quarantine missing rights and duplicates. Ban real bank details, phone numbers and identifying personal stories in prompts. Use fictional examples. Every edit creates an immutable revision.

1. Publish independently approved original or contextual scripts. Paid translation and editorial tasks use the same assignment and review trail. Preserve source rights, translation groups and alternative IDs.
2. Assign each requested delivery separately against a frozen approved brief. Enforce at most one accepted take per performer, brief revision and commissioned variant. Retakes never create extra earnings. Check speaker cohorts before assignment.
3. Validate selected media, then review exact words, pronunciation, noise, variety and delivery. For video also review visibility, synchronization, expression, unwanted people and camera effects. Judge the brief without inferring personal traits. Silent tasks require no transcript.
4. Preserve displayed and spoken text separately. Request a retake or route mismatches and improvisations through transcription and editorial review. Exclude paraphrases from exact read-speech exports. Never substitute an audio-only submission for a contracted video performance without an explicit new agreement.
5. Atomically record final approval, applicable credit and audit event. Determine eligibility separately for each purpose.

### Image captioning

An editor imports a licensed image with provenance, checksum, version, permitted uses, language, caption style and scene family. Quarantine duplicates, unapproved likenesses, private details and unclear rights. Create a metadata-stripped, orientation-correct preview linked to the original. Only offer offline packs when source rights allow device copies.

Ask contributors to describe visible subjects, actions and relationships naturally in the assigned language. Start with one concise sentence and optionally commission a detailed description separately. Do not guess identity, sensitive attributes, intentions or events outside the frame. Hide source labels, filenames and other answers. A missing English sentence is valid. A caption translation is a separate linked revision.

Assign multiple independent captioners per image. A qualified reviewer compares each answer with the image for factual grounding, omissions, fluency, spelling and variety. Accept multiple valid descriptions independently. Route unsupported details to correction. Report unsafe or unclear images to the editor and suspend affected tasks during investigation. Pay per accepted caption assignment. Spoken descriptions can later use approved captions as scripts with separate speech grants.

**Assignment states**  
Available → claimed → submitted → checking → in review → approved or declined. A correction returns to the original contributor as a new revision under the same assignment and rate. A superseded revision cannot earn twice. Withdrawal blocks use independently of the review state.

**Offline claims**  
Claim packs online. Freeze item rates, policy, required assets and grant versions. Reserve paid amounts atomically for the entire accepted pack. Offer a smaller pack explicitly if funds or storage are insufficient. Default to 10 items for occasional work and configurable sessions up to 50 for dedicated performers. Use a proposed 72-hour lease or seven days for dedicated sessions, plus a disclosed upload grace period of at least 24 hours. Show deadlines in device time and validate on the server. Retain drafts after expiry, offer re-claim at a newly disclosed rate and never convert expired work to volunteer data. Check consent, ownership and revision again on sync.

Keep submitted reservations through review, corrections and appeals. Show correction deadlines and reminders. Missed deadlines trigger a reviewable decline with an appeal window. Release funds only after the applicable window closes without appeal or the appeal resolves against the submission. Reserve reviewer and adjudication capacity separately.

**Disagreement**  
Double-review a random 10% plus all disputed or flagged items. Hold final approval until required reviews agree or a qualified third person adjudicates. Exclude authors, speakers and prior reviewers from adjudication. Treat valid regional pronunciation as a labeling issue. Proposed appeal window is 14 days, with a five-business-day response target.

## 05 / Media and language requirements

**Capture profiles.** Audio only, synchronized audio and video, and silent video are distinct profiles. Direction applies independently. Start with fixed, well-lit 1080p at 30 fps, H.264, face and shoulders visible, no beauty filters, stable background and no bystanders. Test 4K or 60 fps for equipped performers only. Allow natural movement and pilot two seconds of rest before and after each spoken line. Define separate duration and byte limits for monologues and reactions.

Record native mono PCM at 48 kHz where supported. Preserve losslessly as FLAC or WAV. Store original video and audio against a common monotonic clock with track starts, frame timestamps, time base, orientation, capture settings, dropped frames and interruption markers. Preserve original timestamps through export. Measure initial offset and drift with a calibration cue on each device class. Start by flagging offsets exceeding one frame at either end for manual review. Never silently repair or certify a broken pair. Keep compressed fallback audio in a disclosed separate tier.

- Run room silence, calibration speech, playback, framing and light checks at session start as applicable. Disable processing where supported and record actual settings.
- Target 3–15 seconds of speech, with a 30-second standard line limit excluding margins. Allow curated short replies below three seconds. Keep an utterance type so short replies are not indiscriminately filtered out.
- Reject undecodable, empty, oversized or out-of-policy media. Initially flag peak clipping above 0.5% of PCM samples, excessive silence and possible duplicates for review. Calibrate on pilot phones. Never deny payment based solely on an accent, an ASR score or a fraud heuristic.
- Preserve pauses and breaths in masters. Store derived trims, alignments, phonemes and model-specific resamples as versioned artifacts with tool version and settings. Never overwrite masters.

**Language registry.** Resolve UI locale, source language, target language, spoken language and optional variety independently. Task routing, caption entry, text validation, search, font fallback, bidirectional rendering, reviewer qualification and exports read versioned language profiles. Never require an English source for original work. Publish a new language with native-reviewed instructions, examples, editorial rules, keyboard and normalization fixtures, reviewers and a small release rehearsal. Provide a generic Unicode editor for scripts without custom input tools. Support ị, ọ, ụ, ṅ, uppercase forms and combining tone marks for Igbo.

**Language.** Use BCP 47 tags such as en-NG and ig-NG. Keep interface locale independent of recorded language. Maintain a language registry with script, direction, keyboards, normalization rules, reviewer qualifications and dialect vocabulary. Add another language by configuration plus reviewed content and locale tests.

- Store raw input and Unicode NFC text. Do not strip dots below vowels, the dot above ṅ or tonal marks. Keep punctuation, apostrophes and combining characters through export. Use folded strings for search only.
- Save everyday spelling, standard spelling and expert tone-marked text separately when available. Leave unknown annotations null. Include context for ambiguous words and test multiple meanings in sentences.
- Tag mixed speech at the utterance level and optionally by language spans using Unicode code point offsets in a named NFC revision. Preserve Nigerian English and Pidgin phrases as spoken.
- Collect questions, greetings, numbers, dates, naira amounts, names, proverbs, formal speech and everyday dialogue. Commission original Igbo prompts as well as translations to reduce English-influenced phrasing.
- For streaming evaluation collect short replies, fragments, long turns, pauses and linked prompts with conversation and turn IDs. Benchmark first audible output, real-time factor and intelligibility later on named hardware. Streaming needs no separate microphone format.

## 06 / Architecture and storage

Use a monorepo with TypeScript applications and isolated Python research tooling. Deploy the web application and workers separately. Keep the API and operations UI in one application initially.

| Component | Proposed implementation |
|---|---|
| Capture | React Native with Expo development builds, native Kotlin and Swift capture modules, SQLite queue and app-private encrypted files. Secure device credential storage, scoped renewable sessions. |
| Studio and API | Next.js, React, TypeScript, managed email authentication and server-managed web sessions. Share contracts, validation and language profiles with Capture. |
| Research | Restricted Python loaders, release validation and experiment registry. No access to contributor identities or the production database. |
| Transactional store | PostgreSQL for identities, assignments, revisions, rights, reviews, ledger and export manifests. Schema migrations committed with tests. Separate private identity and finance schemas. |
| Media | Private S3-compatible storage. Random immutable keys, checksum verification, encryption, short-lived authorized reads and direct uploads scoped to one asset. Separate quarantine, approved and export storage. |
| Background work | PostgreSQL job table with transactional outbox and leased jobs. Container worker runs sandboxed FFmpeg and ffprobe with time, memory and file limits. Retry transient failures and expose failed jobs to operators. |
| Payments | Provider-neutral payout adapter. Start with sandbox and reconciled manual bank batches. Enable automated transfers after provider onboarding and webhook verification. |
| Operations | Separate development, staging and production databases, buckets, keys and accounts. Structured redacted logs, metrics, request IDs and alerting. Synthetic data only outside production. |

### Offline capture and synchronization

1. Download a versioned pack manifest with item hashes, scripts, cues, image previews, policy, reserved amounts and deadlines. Verify completeness before showing offline availability. Preflight storage for media, temporary encoding and retakes. Keep device data separated by account.
2. Journal capture to disk and atomically finalize each take locally. A call, crash, battery loss or full disk leaves an interrupted take marked incomplete. Recover playable drafts when possible. Never submit automatically after interruption.
3. Persist the selected take, asset IDs, checksums and idempotency keys before upload. Show per-track bytes, remaining space, pause, retry, Wi-Fi-only, mobile data limits and manual sync. Schedule Android WorkManager and iOS background URLSession transfers where available. Resume on reopen or reconnect. Reauthenticate expired sessions without losing work.
4. Upload directly to quarantine with scoped, renewable authorization. Persist multipart IDs, offsets or part numbers, checksums and acknowledgements. Retry missing parts with backoff. Verify the assembled hash, size and ownership per asset. Commit one submission receipt and processing job only when every required track is present. Caption submissions reference the existing image revision.
5. Verify the server receipt before deleting the submitted local copy. Never send discarded takes. Resolve or explicitly discard unsynced work before shared-device sign-out. Purge account caches and expired previews. Never cache reviewer or admin material for offline use.

**Optional field transfer.** If connectivity warrants it, test an authenticated local Wi-Fi station or managed physical import with encrypted payloads, signed manifests, chain of custody and the same server validation. A station acknowledgement cannot clear a device copy or trigger earnings. Reconcile duplicate direct and station uploads by submission ID. Budget data allowances separately.

**Storage and recovery.** At 5 Mbps video plus 48 kHz mono 16-bit PCM, plan for about 2.6 GB per recorded hour before compression, retakes, derivatives and backups. Show estimates using actual profile and margins. Keep the 16 MiB ceiling for standard audio-only clips. Define explicit per-track, duration, resolution, decoded pixel and aggregate pack limits by profile. Sandbox image and video inspection alongside audio. Monitor actual growth and failed multipart sessions. Test point-in-time database and versioned media recovery. Target 15 minutes maximum database loss and four hours to restore.

## 07 / Database contract

Use opaque UUIDs, UTC timestamps, foreign keys and explicit revision numbers. Money is integer kobo with currency NGN. Keep media bytes out of PostgreSQL. Store language profile versions and allow a null source language for original work.

| Entity group | Minimum fields and invariants |
|---|---|
| accounts, profiles, role_grants | Account ID, verified identity reference, adult attestation, public pseudonym, languages, self-described varieties, qualification, scoped role and expiry. Separate contributor identity from public task IDs. |
| agreements, grants, withdrawals | Agreement text hash, version, rendered language, signer, purpose, rights basis, asset or campaign scope, acceptance and revocation timestamps, receipt, request status. Append changes without rewriting history. |
| campaigns, rate_cards | Owner, source and target languages, permitted purposes, allowed modes, reviewer count, quality policy, currency, rates by task, budget and effective dates. Freeze a snapshot on claim. |
| prompts, text_revisions | Source lineage, rights document, author, language, raw and NFC text, requested variety, topic, context, parent revision, translation group, optional tones, language spans and approval status. |
| scenes, turns, briefs | Ordered turn, context, script revision, cue rights, requested delivery, expression, intensity, capture profile, margins and variant ID. |
| images, captions | Image asset revision, rights, preview, family ID, target language, style, raw and NFC caption revision, independent author, review and optional translation lineage. |
| packs, pack_items | Manifest version, account, assignment IDs, deadlines, hashes, required tracks and policy snapshot. |
| performances, tracks, uploads | Selected take, brief variant, observed expression, asset IDs, clock, offsets, frame timing, drift, interruption and multipart progress. One finalized bundle per submission attempt. |
| assignments, submissions | Task type, campaign, prompt revision, assignee, mode, agreed amount, lease, state, attempt number and idempotency key. One winning revision per assignment. |
| assets, utterances | Object key and version, SHA-256, byte length, codec, sample rate, duration, channels, speaker, displayed text ID, actual transcript ID, style, dialect, session, QC version, flags and parent asset. |
| reviews, appeals | Reviewer, submission revision, checklist, decision, reason, adjudication link and timestamp. Unique reviewer per revision. Enforce conflicts on the server. |
| ledger_transactions, entries, payouts | Assignment, posting type, balanced account entries, payout recipient token, external reference, state and reconciliation evidence. Unique approval credit per assignment and unique provider event ID. |
| export_runs, export_items | Purpose, immutable query and policy version, split seed, source revision IDs, asset hashes, grant references, output checksum, destination, expiry and revocation state. |
| audit_events, jobs | Actor, action, target, timestamp, request ID, sanitized change summary, deduplication key, attempts, lease and failure reason. Never log signed URLs or raw transcripts. |

## 08 / API and concurrency

Expose versioned JSON under /api/v1. Publish an OpenAPI contract before frontend integration. Use scoped mobile tokens and server-managed Studio sessions. Authenticated application mutations require actor scope, CSRF protection for cookie sessions and an Idempotency-Key. Reusing a key with different input returns 409. Store the first successful response for retries. Use revision preconditions for competing writes.

| Route | Behavior |
|---|---|
| POST /agreements/accept | Submit agreement version, selected purposes and server challenge. Return receipt ID. Reject stale versions. |
| GET /tasks | Filter available work by language, mode, qualification and task type. Return amount, currency, review criteria and download size. |
| POST /tasks/{id}/claim | Lock task and budget, check eligibility, reserve paid amount and return assignment, immutable prompt revision and expiry. |
| POST /studio/scenes · POST /studio/images · POST /studio/briefs | Import or author versioned content with rights, language, review and publishing controls. |
| POST /packs/{id}/claim · GET /packs/{id} | Atomically reserve assignments and return the authorized manifest with refreshable downloads. |
| POST /uploads/{id}/parts · POST /uploads/{id}/complete | Renew missing parts, verify multipart state and finalize one immutable asset idempotently. |
| POST /assignments/{id}/uploads | Validate lease, size, media type and checksum. Allocate private key and expiring upload URL. Renew against the same asset ID. |
| POST /assignments/{id}/submissions | Accept versioned text, a caption with image revision, or a selected performance with required track IDs and timing metadata. Verify ownership and storage receipt. Return 202 with submission ID and processing state. |
| GET /submissions/{id} | Return authorized receipt, QC progress, correction reason and next action. |
| POST /reviews/claim · POST /reviews/{id}/decision | Assign eligible independent reviewer, then accept checklist, decision and reason. Enforce current revision and review count. |
| POST /submissions/{id}/appeals | Create a case for independent review. Keep the original decision visible. |
| GET /me/earnings · POST /admin/payouts | Return personal ledger view or create a finance-only disbursement batch from locked eligible balances. |
| POST /payments/events | Provider-only exception. Authenticate raw payload signature, check replay window and deduplicate event ID. Reconcile amount, currency and status against provider records. |
| POST /privacy/requests | Open access, correction or withdrawal request. Immediately suspend affected assets for withdrawal pending identity checks. |
| POST /admin/exports · GET /admin/exports/{id} | Require purpose and export role. Return job ID, counts, exclusions, checksum and restricted retrieval authorization when ready. |

Return 403 for unauthorized functions, 404 for inaccessible objects, 409 for stale revisions or contested claims, 413 for oversized media, 422 for validation failures and 429 with retry instructions for throttling. Responses include a stable machine code, localized message key and request ID.

## 09 / Paid and volunteer operations

The campaign owner sets rates separately for editing, translation, captions, audio, audiovisual performances, silent reactions, verification and adjudication. Disclose separate compensation for identifiable likeness and voice use. A rejected optional use cannot reduce payment for accepted contracted work. Rates in this example are test fixtures. A paid recording at ₦20 reserves 2,000 kobo. Volunteering reserves zero. The contributor may choose a different mode on the next task.

1. Atomically check remaining budget on claim. Available funds equal funded budget less active reservations and net committed costs, including settled work. Block new paid claims when insufficient. A volunteer alternative requires a fresh choice.
2. Keep reservations through corrections and appeals. Release unused reservations on expired claims or final decline. Record a separate reviewer earning for completed valid reviews regardless of whether the submission passes.
3. On approval, move the reservation into earned payable once. Retrying approval cannot create another credit. Record corrections as compensating entries with a reason and a second approver.
4. Pay weekly by default after finance approval. Show the next payout date and any threshold before claim. Pay residual balances on closure. Store provider recipient tokens instead of bank details where possible.
5. Move payable to processing, then settled only on reconciliation. On known failure restore payable once. On timeout mark unknown and query the provider before retrying. Two operators approve manual batches and reconcile against bank references.
6. Withdrawal, campaign closure or removal from an export does not reverse legitimate earnings. Never expose payment mode to quality reviewers.

**Admin workspaces**  
Editors manage prompt imports, rights and coverage. Review leads manage qualifications, backlogs and appeals. Finance staff see balances and disbursements without contributor media. Privacy staff process rights requests. Dataset curators preview exclusions and create approved exports. Require MFA for privileged roles and separate payout initiation from approval.

## 10 / Privacy, rights and security

Private by default. No public bucket, public corpus, unrestricted staff download or participant directory. Record the operator's legal identity and contact information before real enrollment. Use adult contributors only in the pilot.

| Purpose | Enforcement |
|---|---|
| Collection and review | Necessary processing disclosed before claim. Record access to assigned material. No use outside the task scope. |
| Translation training | Require compatible source rights and translator permissions. Text export remains independent of speaker permissions unless text derives from speech. |
| Generic TTS and ASR | Capture each purpose separately, including commercial scope. Explain that speech models may reproduce aspects of a voice. Exclude incompatible items from the requested purpose. |
| Identifiable synthetic voice | Separate explicit agreement for named voice reproduction, compensation, distribution and duration. Default off. No speaker reference library from generic contributors. |
| Image captioning | Verify source display, offline copying, annotation and export rights independently. Require caption rights and image training rights for paired release. |
| Facial recording and video training | Separate camera capture and review from model training. Offer distinct opt-ins for general audiovisual training, expression or motion analysis and lip synchronization. No automatic permission from speech grants. |
| Identifiable digital performers | Default off. Separate agreement for face reproduction, combined likeness and voice, allowed outputs, compensation, audience, term and withdrawal limits. No casting, publicity or Afroshorts reuse by default. |
| External sharing | Default off. Any future controlled research access requires a new policy, applicable grants, named recipient and audit trail. |

Blind review hides identity metadata and compensation. A face or voice may identify someone. Explain this before capture, restrict playback to assigned reviewers, log access and avoid unnecessary face crops, landmarks or identity inference. Obtain local review of facial processing, data protection impact, performer contracts and likeness rights before enrollment.

**Withdrawal procedure**  
Suspend use, verify the request, resolve all direct and derived assets through lineage, cancel queued exports and revoke active downloads. Notify internal custodians to quarantine prior exports and rebuild clean versions. Track affected training runs and model releases for review. Explain any limits on undoing past training. Delete or restrict records according to the approved retention policy. Keep only necessary financial and audit evidence separately. Reapply deletion records after restoring backups.

**Proposed retention**  
Clear synced device recordings once receipt is verified. Purge abandoned upload parts 48 hours after expiry of the relevant grace period. Delete rejected media 30 days after dispute closure. Expire generated download packages after seven days. Review retention of accepted masters annually against project purpose and grants. Set financial, backup and rights-record schedules with counsel before launch.

**Engineering controls**  
Deny access unless actor, role, purpose and resource scope all match. Use TLS, managed encryption keys, secret rotation, secure cookies, rate limits and short-lived read URLs. Validate decoded content independently of extension and MIME claims. Sandbox processing without outbound network access. Limit upload quota per account. Audit privileged reads, exports, role changes and payout edits. Treat pseudonymous voice as potentially identifiable. Do not collect GPS, persistent voiceprints or unnecessary identity documents.

**Launch review**  
Before real collection, have Nigerian counsel assess lawful bases, notices, contributor rights, assignments, data protection impact assessment, retention, incident response, processor contracts, registration and cross-border hosting under the [Nigeria Data Protection Act](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf) and [NDPC implementation directive](https://ndpc.gov.ng/wp-content/uploads/2025/03/NDP-ACT-GAID-2025-MARCH-20TH.pdf). These are design proposals pending review. Use the OWASP [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) checklists for implementation tests.

## 11 / Dataset releases

A release is an immutable manifest plus a private package. Re-check all upstream rights at selection, packaging and download. Fail closed on missing or stale grants. A revoked release stays blocked even if its underlying files still exist. Retain a restricted lineage index separate from the training files.

| Package | Content |
|---|---|
| Translation | UTF-8 JSONL with pair ID, source, target, languages, context, variety, accepted alternatives and split. No audio needed. |
| TTS | Lossless audio, verified spoken text, random release-specific speaker ID, style, variety, duration and quality tier. Exclude mismatches. Generate a minimal model-specific manifest alongside the rich version. |
| Streaming evaluation | Held-out short replies, fragments, full turns, punctuation boundaries and optional reviewed alignments. Preserve order within conversations. |
| Image captions | Release-specific image ID, authorized sanitized image, hash, accepted captions, language, style, revision IDs and family split. Omit private metadata. |
| Audiovisual performance | Synchronized approved tracks, clock mapping, script and transcript when spoken, scene and turn IDs, delivery, observed expression and quality flags. Separate cinematic from conversational examples. Restrict identity-specific releases to explicit grants. |
| Silent reactions | Authorized video, scenario, timing and reviewed observable actions. Exclude speech tracks and invented transcripts. |
| ASR | Only explicitly eligible speech with verbatim transcripts, including spoken disfluencies. Isolate noisy tiers. |

Example caption row with synthetic identifiers and illustrative Igbo for native review. Store image checksums in the manifest.

~~~json
{"image_id":"img_01","image":"images/01.jpg","language":"ig-NG","captions":[{"revision_id":"cap_01","text":"Nwamba na-ehi ụra."}],"split":"train"}
~~~

Example translation row with synthetic identifiers

~~~json
{"id":"pair_01","source_lang":"en-NG","target_lang":"ig-NG","source":"Have you eaten today?","target":"Ị riela nri taa?","split":"train"}
~~~

Example VoxCPM2 training row from the matching approved utterance

~~~json
{"audio":"audio/clip_01.wav","text":"Ị riela nri taa?"}
~~~

For VoxCPM2, use a derived 16 kHz encoder input or loader resampling. Preserve the native-rate master. See the [upstream training guide](https://voxcpm.readthedocs.io/en/latest/finetuning/finetune.html). Validate examples with native editors before use.

**Prevent leakage before assigning recordings.** Keep image originals, crops, near-duplicates, all captions and translations together. Group all takes, delivery variants, scene turns and derivatives together. Allocate prompt families, translations, alternatives and near-duplicates to stable splits, initially 90/5/5 by family. Reserve distinct speaker cohorts and prompt pools for an unseen-speaker benchmark. Keep all turns of one conversation together. Maintain a separate seen-speaker, unseen-text benchmark for premium voices. If historical assignments conflict, quarantine crossing items or skip the affected benchmark. Report actual split sizes and limitations. Never silently promote test data into training.

Every release records schema, dataset version, build revision, split policy, counts, duration, exclusions, license scope and SHA-256 checksums. A repeat build against the same immutable selection must produce identical ordered manifest bytes. Use a private registry to link model runs to release IDs.

### Research and evaluation

Start with VoxCPM2 as an experimental candidate. Verify Igbo text handling and pronunciation before scaling. Compare LoRA, full adaptation where justified and an alternative Igbo or multilingual baseline on identical held-out material. Compare everyday, selectively marked and fully tone-marked input. Track naturalness, listener transcriptions, meaning, tonal errors, expression and speaker consistency with blinded native listeners. Keep voice reference conditioning limited to specifically authorized performers.

Collect a separate held-out set of timed English speech, transcripts, contextual Igbo translations and performances. Include fragments, pauses, corrections, delayed meaning and full conversations. Test incremental translation against full context. Measure first audio after stable text, end-to-end lag, real-time factor, stalls and premature commitments at median and p95 on named hardware and networks. Initial experimental targets are under 300 ms to first TTS audio, real-time factor below 0.5, translation lag under two seconds where context allows, naturalness 4/5 and meaning preservation 95%. Report conditions and failures separately.

Record release, model, configuration, evaluation rubric and results. Turn recurring errors into new editor briefs without recycling held-out examples. Later add blinded synthesized speech comparisons and pronunciation feedback tasks.

## 12 / Delivery and acceptance

| Milestone | Deliverable and exit condition |
|---|---|
| 0 · Device validation | Test native capture, interruptions, synchronization, storage and resumable transfers on representative Android and iOS phones with synthetic fixtures. |
| 1 · Foundation | Monorepo, migrations, roles, invitations, grants, language registry, budgets, licensed script and image import. Demonstrate denied cross-account access. |
| 2 · Collection | Studio authoring and review, offline Capture packs, self-tapes, audio-only and caption submissions. Demonstrate complete workflows on both platforms. |
| 3 · Review and earnings | Media checks, independent review, feedback, corrections, appeals, reservations and sandbox payouts. Reconcile duplicate events and an unknown transfer. |
| 4 · Private releases | Dashboards, eligibility, deterministic exports, withdrawal, restore rehearsal, split validation and loader smoke tests. |
| 5 · Afroshorts pilot | Complete legal and operational gates, train reviewers, enroll ten adults, run the paid pilot, audit each track and decide whether to expand. |

**Required end-to-end tests**

- A volunteer submits and a paid speaker completes the same prompt. Both receive review receipts. Only the paid speaker receives an earning.
- Two contributors compete for the last funded task. Exactly one receives the paid claim. A later rate change leaves that claim unchanged.
- A contributor records in airplane mode after prefetch, closes the app, reopens online and retries after an expired URL. One asset and one receipt result.
- A speaker denies microphone access, runs out of space or receives a call mid-recording. The UI explains recovery and never submits a partial take silently.
- An Igbo sentence with combining marks, underdots and a mixed English phrase survives entry, normalization, review, search and export without loss.
- A reviewer tries to approve their own work or an obsolete revision. Both requests fail. A disagreement reaches an independent adjudicator.
- Forged audio, an oversized upload, another user's asset ID and an expired download link fail without revealing private data.
- Two approvals arrive concurrently and the provider repeats a webhook. One payable and one settlement exist. Total ledger entries balance.
- A contributor withdraws during export. Retrieval fails, the replacement release excludes the affected assets and earned pay is unchanged.
- Enable a second test locale through the registry. Tasks route to qualified reviewers without schema or language-specific code changes.
- An editor publishes four deliveries of one reviewed line. A performer keeps two retakes private and submits one take per delivery. Each accepted delivery earns once. An obsolete script cannot be submitted.
- Interrupt one track mid-upload, reboot offline and reconnect with expired credentials. Resume missing parts only. Verify one synchronized bundle, one receipt and no premature deletion. Flag deliberate drift and reject missing tracks.
- Decline camera permission and finish an audio-only pack. Complete a silent reaction without a transcript. Verify that no unselected take or bystander footage enters a release.
- Two independent captioners describe the same offline image. Review a hallucinated detail, correct it and export approved alternatives in one split. Revoke image rights and block all affected releases.
- Withdraw video training permission while retaining independently granted speech use. Block video and derived facial artifacts, preserve eligible standalone audio and earnings, and deny a combined avatar export.
- Complete original authoring, translation, captions and performance review in a second language with a different UI locale. Check character input, layout, normalization and release round-trip.

**Decisions before accepting real work**  
Name the data controller and operator, approve contributor agreements and hosting region, appoint language reviewers, select payout method and pay schedule, set pilot funding and rates, and approve retention and appeal policies. Confirm Afroshorts recruitment terms, separate voice and likeness permissions, device profiles, image licenses and offline copying rights. None of these decisions blocks development with synthetic test data.

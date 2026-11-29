# Amend issue #639: add call recordings (and fax files, if approved)

## Answer to the fax question
No. Nothing in our systems saves RingCentral faxes today. The only fax-related code is in the portal: when a document is already filed in Elation as a letter, the portal copies the letter details and an "has fax attachments" flag, never the fax pages. Faxes were left out of #639 only to keep the amount of stored patient data small in the first step, not because another function covers them. Fax details (sender, time, page count) are still in #639; only the fax pages were excluded.

## Changes to #639
1. Call recordings: download each new recording RingCentral reports in the call log (App 1 already has recording-read permission) and save the audio file in the Firebase project's Cloud Storage, in a private `ops-recordings/` folder. The call's Firestore record keeps a link to the file, its length and its status (saved / waiting / failed).
2. Fax pages (only if you approve, see question): save each fax's PDF in a private `ops-faxes/` folder, linked from the fax record. This prepares the later fax-filing routine.
3. Access: Storage rules deny all app/browser access; only our server functions and staff screens (through a server check) can open files. Recordings marked for Second Listen stay owner-only.
4. Retention: keep files for a set period (proposed 1 year for recordings, 90 days for fax PDFs once filed in Elation), deleted automatically by a Storage lifecycle rule. Adjustable.
5. Reliability: files download in a separate step from the 5-minute sync, retry on failure, never download twice, and record failures in the run log.
6. Update the #639 issue text on GitHub to reflect this, then build on its own branch as a draft PR, no merge or deploy.

## Technical details
- RingCentral: `GET /restapi/v1.0/account/~/recording/{id}/content` and message attachment content URIs; respect RingCentral rate limits (heavy group) with pacing.
- Storage paths: `ops-recordings/{yyyy}/{mm}/{callId}.{ext}`, `ops-faxes/{yyyy}/{mm}/{messageId}.pdf`; Firestore stores path + sha256 + size, never signed URLs.
- `storage.rules`: deny all client read/write; emulator tests prove it.
- Lifecycle rules set on the bucket prefixes; owner applies them as one gcloud step if CI cannot.
- Transcription is not in #639; it belongs to the later phone-note drafts issue.

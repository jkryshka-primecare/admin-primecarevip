# Call recordings: 6-year retention + transcripts

## Goal
Keep call recordings and their transcripts for 6 years, matching medical-record timing. Transcripts are searchable and linked to the patient by patient ID only.

## Steps (after #640 deploys green)
1. Check that the first RingCentral sync and recording saves ran, and measure the daily recording volume.
2. Owner: set the storage deletion rule for saved recordings to 6 years (2,190 days), not 365.
3. New GitHub issue (owner supplies the number): transcribe each saved recording.
   - A separate, paced scheduled function picks up recordings that have no transcript yet.
   - AI transcription through the existing covered AI processing; text is saved beside the call record, admin-read only, and clients cannot write it.
   - Retries, a duplicate guard and a failed/held status; nothing is sent to patients.
   - Transcripts are deleted with their recording at 6 years.
4. Tests (unit + emulator) and an integration contract amendment; draft PR, no merge/deploy.
5. Later: show transcripts in the Prime Care OS Operations area and feed call summaries into the daily briefs.

## Technical details
- Store transcripts at `ops_call_transcripts/{callId}` with: text, language, model, sourceChecksum, createdAt, deleteAfter (createdAt + 6y).
- A daily cleanup function removes transcripts past deleteAfter, because Firestore has no lifecycle rule like Storage does (or use a TTL policy on deleteAfter).
- Patient link comes from the call doc (phone match, exactly one patient); never by email.
- Estimate storage cost from the measured volume before turning transcription on.

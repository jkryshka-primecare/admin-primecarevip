# Review mirror rules

- Keep this source review-only and aligned with the owning portal feature branch, because importing it into the admin app cannot update the portal release.
- Keep the private Gmail transport behind separate info@ and roster-validated provider senders, because the domain-wide grant does not restrict recipients itself.
- Select outstanding communication before PCP partitioning and resolve chart names/PCPs once per run, because an unlinked outbound response still counts as handled.
- Persist provider/date claim and content-free audit atomically before sending and retain uncertain claims, because mail acceptance cannot safely be replayed after a timeout.

- Give each provider attempt a unique immutable brief ID and preserve recorded failure status on duplicate runs, because audit history must match the actual email rather than later source data.

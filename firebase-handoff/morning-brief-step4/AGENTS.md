# Review mirror rules

- Keep these files review-only and publish changes solely on the owning portal feature branch; this admin app cannot release portal functions.
- Share explicit physician activity eligibility between refill routing and recipient selection; unknown activity must fail closed, not become active by omission.
- Provider sending requires both flags and a durably confirmed info@ send; report later outcomes in a separate immutable status brief because they cannot be known before provider delivery.
- Persist daily claims and pending audit atomically before sends, append every later audit status, and retain uncertain claims because timeouts cannot prove mail rejection.
- Bound chart lookups to five concurrent GETs and one overall deadline; ignore late completions to keep sent identity content stable.
- The roster dry run accepts only authenticated server-verified admins and returns explicitly selected counts, never caller-supplied recipient data or member records.

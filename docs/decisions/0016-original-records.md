# 16. Keep original Records so we can analyze them again

**Status:** Accepted, 2026-12-24

## Context

As Friction improves, it should notice things in old sessions that it missed the first time. Keeping only our interpretation would lose what we didn't think to look for. Keeping only the original would make every analysis understand each protocol.

## Decision

Keep the captured material, after masking sensitive data, separately from what Friction makes of it. Make processing repeatable, and record which version produced each result.

## Consequences

- We can improve an interpretation, or compare two, without collecting the data again.
- Reprocessing must not silently change the Evidence behind an existing Finding.
- Masking happens before saving, so what it removes is gone for good.
- Records and Findings may be kept for different lengths of time. When a Record expires, say that its Finding can no longer be checked against it.
- Imported Records already store the importer and masking versions. Reprocessing and retention aren't built.

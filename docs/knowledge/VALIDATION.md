# 2026-12-01 — Progress fold indexing

- **Source inspection:** confirmed the browser fold used linear array lookups for member duplicate checks, member settlement/image lookup and violation deduplication. The typed fold already used a member Map. CONFIRMED (source read).
- **Change:** browser fold now keeps a member Map and violation Set; settlement reconciliation uses the Map. Added a 512-member one-event-at-a-time regression test.
- **Bundle consistency:** fetched and compared the nine committed client fragments against both committed browser bundle files before editing; all three matched byte-for-byte. Regenerated both browser bundle files from the same nine fragments. CONFIRMED (content comparison).
- **Tests:** local typecheck, lint, Vitest and verify-lib = NOT_RUN (no local repository execution in this session). Remote CI = pending PR creation.
- **Performance:** no before/after runtime benchmark has been run. 2x target = NOT_CONFIRMED.
- **Code size:** 50% reduction has not been attempted or measured. Target = NOT_CONFIRMED.
- **Live DSH acceptance:** isolated profile / real model soak = NOT_RUN; live profile was not touched.

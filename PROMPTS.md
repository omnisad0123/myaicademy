# PROMPTS.md — AI conversation log (rule G3)

Per the assignment's AI policy (G3), this records that AI assistance was used and
how it was directed and verified. The follow-up interview is a walkthrough of
this code; every line here is meant to be understood and defensible by the
submitter (G4).

## Tool used

- **Claude (Anthropic)**, used as a pair-programmer across both assignments.

## How the work was directed

The assistant was given the two assignment briefs and the starter files, with one
standing instruction: keep every requirement, validation, acceptance check, and
evaluation criterion exactly as written, but implement on a **Node.js + Express /
React** stack instead of the briefs' Go + Python / Flutter. A second instruction
was to keep the frontend and backend independent (faithful to each brief) rather
than wiring them together.

The direction proceeded brief-first, not code-first:

1. **Inspect before building.** The data files were read and the `enriched.json`
   defects were enumerated programmatically (rather than eyeballed) so the
   defect catalogue in the README is exact: L3 missing `correctIndex`, L6
   `correctIndex` as `[0,1]`, L9 three options with `correctIndex: 3`.
2. **Backend Part A.** Asked for a storage interface with an in-memory impl, four
   endpoints with a documented status-code contract, idempotency under replays,
   certificate monotonicity, and a per-user lock for concurrency — then for tests
   covering the 5.4 acceptance checks plus a concurrency burst.
3. **Backend Part B.** Asked for mock-first generation, content-hash caching,
   retry/backoff, skip-malformed-and-continue with end-of-run counts, a budget
   ceiling, and the TF-IDF related-lessons stretch — with a fault-injection flag
   so the resilience path is demonstrable in pure mock mode.
4. **Frontend.** Asked for a repository interface over localStorage + a
   SimulatedApi (latency + 1-in-4 failure + write logging), debounced/flushed
   saves, course home + slide player + resume, skeletons, error/retry, defensive
   AI-content rendering, and accessibility.
5. **Part C.** The written answers were drafted against the actual transcript and
   data (e.g. C1 cites the specific hallucinations in `output_A`).

## How the output was verified

Nothing was trusted blindly:

- **Backend service:** `npm test` — 11 tests pass, including the 200-write
  concurrency burst and the certificate-replay-monotonicity check.
- **Pipeline:** `npm test` — 7 tests pass; the pipeline was run in mock mode and
  the cache (re-run → cache hits), budget ceiling (clean early stop), and
  fault-injection (skip-and-continue with correct counts) behaviours were each
  observed in the run logs.
- **Frontend:** `npm test` — 7 tests pass (lesson-row "Resume from slide N",
  certificate gating, debounce 10→1 + flush, defensive validator) and
  `npm run build` compiles the full app (43 modules) with no errors.
- The `enriched.json` defect list in the README was generated from the file, not
  recalled, so it matches the bytes on disk.

## Note

If a full turn-by-turn transcript export is required by the reviewer in addition
to this summary, it can be provided on request.

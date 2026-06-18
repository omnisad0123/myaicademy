# myAIcademy — SWE Assignment

A learning backend and a learner-facing lesson player for **myAIcademy**, an
AI-education platform where learners take courses made of slide-based lessons.

This repository implements **two independent assignments** (Backend SWE and
Frontend SWE). They are built and run separately and share no runtime — exactly
as their briefs specify (the frontend builds against an in-app simulated API and
"no backend is provided and none should be built"; the backend is standalone).

> **Tech-stack note.** The original briefs name Go + Python (backend) and Flutter
> (frontend). At the candidate's request this submission keeps every requirement,
> validation, acceptance check, and evaluation criterion **identical** but
> implements them on a JavaScript stack:
> **Node.js + Express** (backend) and **React** (frontend).

```
myaicademy/
├── service/     Backend Part A — lesson-progress HTTP service (Node + Express)
├── pipeline/    Backend Part B — content-enrichment pipeline (Node, mock-first)
├── frontend/    Frontend Parts A+B — React lesson player
├── README.md    (this file) run instructions, contract, design notes, Part C
└── PROMPTS.md   AI conversation log (rule G3)
```

---

## How to run

### Backend — Part A: progress service (`/service`)

```bash
cd service
npm install
npm start          # http://localhost:3001
npm test           # 11 tests: storage layer + handlers + concurrency burst
```

Quick smoke test:

```bash
curl -X POST localhost:3001/progress/slide \
  -H 'content-type: application/json' \
  -d '{"userId":"u1","courseId":"genai-101","lessonNumber":1,"slide":4}'
curl localhost:3001/resume/u1/genai-101/1            # -> {"slide":4,"saved":true}
curl localhost:3001/course/u1/genai-101              # -> {completed,total,percent,certificate}
```

### Backend — Part B: enrichment pipeline (`/pipeline`)

Mock mode is the default and needs **no API key** (requirement B2):

```bash
cd pipeline
npm test                       # 7 tests: validator, cache, budget, determinism
npm start                      # runs end-to-end in mock mode -> data/enriched.json
```

Useful flags (environment variables):

| Variable                | Effect                                                            |
| ----------------------- | ---------------------------------------------------------------- |
| `PROVIDER`              | `mock` (default), `openai`, or `anthropic`                       |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | enables real mode for that provider (B3)           |
| `BUDGET_CEILING`        | token (or request) ceiling; pipeline stops cleanly when reached  |
| `BUDGET_UNIT`           | `tokens` (default) or `requests`                                 |
| `MOCK_INJECT_MALFORMED` | e.g. `L3` — make mock emit invalid output to demo the skip path  |
| `WITH_RELATED`          | `0` to disable the TF-IDF related-lessons stretch                |

Demonstrations:

```bash
MOCK_INJECT_MALFORMED=L3 npm start   # L3 skipped, run continues, counts at end (B5)
BUDGET_CEILING=1500 npm start        # stops cleanly mid-run and reports progress (B6)
npm start                            # re-run -> cache hits, no regeneration (B4)
```

### Frontend — React lesson player (`/frontend`)

```bash
cd frontend
npm install
npm run dev        # Vite dev server (prints a localhost URL)
npm test           # 7 tests: lesson-row component + debounce/validator units
npm run build      # production build
```

**Failure-mode toggle:** a checkbox in the top bar ("Simulate unreliable
network"). When on, ~1 in 4 simulated calls fail — drives the inline error +
retry on load and the quiet background retry on saves. The choice persists across
reloads. A **"Simulated write log"** disclosure at the bottom counts every
simulated write so save-discipline (F5) is observable.

---

## Backend status-code contract (requirement A5)

| Endpoint | Success | 400 (bad request) | 404 (not found) |
| --- | --- | --- | --- |
| `POST /progress/slide` | `200 {ok, status, slide}` | malformed JSON; missing `userId`/`courseId`; non-integer `lessonNumber`; negative/non-integer `slide` | unknown `courseId`; `lessonNumber` outside `1..lessonCount` |
| `GET /resume/:userId/:courseId/:lessonNumber` | `200 {slide, saved}` | non-integer `lessonNumber` | unknown course/lesson |
| `POST /progress/complete` | `200 {ok, completed, certificate}` | malformed JSON; missing ids; non-integer `lessonNumber` | unknown course/lesson |
| `GET /course/:userId/:courseId` | `200 {completed, total, percent, certificate}` | — | unknown `courseId` |

**No saved slide (A2):** documented default is `200 {"slide": 0, "saved": false}`.
A completed lesson also reports `slide: 0` — a finished lesson restarts cleanly.

**Idempotency / retries:** all writes converge to the same state on replay and
always return `200` (never an error) so a client retrying on timeout is safe.
`status: "ignored_completed_lesson"` is returned when a slide write targets an
already-completed lesson (see the delayed-packet note below).

---

## Design decisions & trade-offs

### Backend Part A

- **Storage behind an interface (A6).** Handlers depend only on a `Store`
  contract (`store.interface.js`); `MemoryStore` is the in-memory implementation
  injected at construction. A `PostgresStore` could be dropped in without
  touching a single handler. All store methods are `async` on purpose so a real
  I/O backend wouldn't force handler changes.
- **Concurrency without a race detector (A7).** Node executes JS on one thread,
  so there is no `go test -race` equivalent. The real hazard is an *interleaved
  read-modify-write* across `await` points for the same user (two devices at
  once). I serialise those critical sections with a tiny per-user promise-chain
  mutex (`withUserLock`) and prove safety with a **concurrency-burst test**
  firing 200 concurrent writes for one user. The guarantee rests on the
  event-loop model **plus** explicit locking, and that reasoning is the
  trade-off I'm naming rather than hiding.
- **Certificate monotonicity (A4).** `certificate` is a pure function of "all
  lessons complete". `completeLesson` only ever *adds* to the completed set, and
  replayed slide writes never touch that set, so once earned a certificate can
  never be revoked by any retry or replay.
- **Delayed slide packet after completion (5.5).** A `/progress/slide` request
  that arrives *after* the lesson was completed is **ignored** (documented
  no-op, `status: "ignored_completed_lesson"`). Rationale: a completed lesson
  must restart from slide 0, so resurrecting a stale resume point would be wrong.
  `setSlide` checks the completed set and returns early.

### Backend Part B

- **Mock-first (B2).** The default provider is a deterministic local stub, so
  the pipeline runs end-to-end with no network and no key. Real providers
  (OpenAI/Anthropic) are wired and selectable but only exercised when a key is
  present — they share the exact prompt the README quotes below.
- **Cache keyed by content hash (B4).** The key is `sha256(lessonId + transcript)`.
  Unchanged lessons hit the cache (no regeneration); editing one transcript
  changes only that key, invalidating exactly that lesson.
- **Resilience (B5).** Provider calls retry with exponential backoff. Every
  generated result is validated (4 options, exactly one correct, index in range);
  a malformed result is **skipped with a logged reason** and the run continues,
  printing success/failure counts at the end.
- **Budget (B6).** A configurable ceiling is checked *before* each call; when the
  next call would exceed it the run stops cleanly and reports progress.
- **Stretch (6.3):** TF-IDF cosine similarity over transcripts adds the two most
  related lessons per entry — no external API.

### Frontend

- **State management: plain React + a repository + a custom hook.** Justification
  (S2): the app is a single course with shallow, view-local state; there is no
  deep cross-tree shared state that would justify Redux/Zustand/etc. The
  **repository pattern** supplies the architectural seam the brief asks for
  (`Repository.js` contract, `LocalRepository` implementation), and `useState` /
  `useEffect` / a `useDebouncedSave` hook keep behaviour close to where it's
  used. Adding a state library here would be ceremony, not clarity.
- **Durability vs. the simulated network (F4).** Progress is written to
  `localStorage` **synchronously and immediately** (free, durable, survives a
  kill — F3). The *simulated* remote write is the slow/failing/logged one; on
  failure it retries quietly in the background (R2) without blocking the reader.
- **Save discipline (F5).** Position saves are **debounced ~1.5s** after the last
  navigation and **flushed immediately** on three exits: leaving the lesson,
  component unmount, and `beforeunload`. Flipping 10 slides in 5 seconds produces
  **one** simulated write, not ten — visible in the write-log panel.
- **Defensive rendering (R4).** `enriched.json` is treated as hostile input. Each
  entry is normalised at the boundary; valid questions render, individually
  broken questions are dropped (smallest blast radius), and an entry with no
  usable questions shows a per-lesson "Quiz unavailable" fallback. One broken
  lesson can never crash the screen.
- **Signature / honesty (C2).** Machine-generated content carries an explicit
  "AI-generated" banner and a distinct violet provenance accent so learners can
  always tell it from the human-authored lesson slides.

---

## enriched.json defect catalogue (Frontend R4 / C1)

Detected by validating every quiz question at the rendering boundary:

| Lesson | Defect | Rendering policy |
| --- | --- | --- |
| **L3** | Quiz Q2 is **missing `correctIndex`** | Drop that question; render the other two (partial render) |
| **L6** | Quiz Q1 `correctIndex` is a **list `[0,1]`** (zero/two correct) | Drop that question; render the rest |
| **L9** | Quiz Q3 has **only 3 options** and `correctIndex: 3` (**out of range**) | Drop that question; render the rest |

A softer, non-structural issue also worth flagging: every **summary** is
formulaic ("This lesson covers _<title>_ with practical examples"), and the first
quiz question is templated ("What is the main topic of …"). These render fine but
are exactly why the AI-provenance framing (C2) matters — they read as generated.

**General rule for UIs consuming machine-generated content:** validate at the
boundary, never trust the shape; render per-item with the smallest possible blast
radius (drop the bad unit, keep its siblings); and always ship a typed fallback.
Treat "missing / malformed / wrong type" as an *expected* state with its own UI,
not an exception.

---

## Part C — Backend (applied GenAI judgment)

### C1. output_A vs output_B — which ships, and why

**Ship `output_B`.** `output_A` is fluent but contains three problems when read
against the lesson 6 transcript:

1. **Fabricated statistic:** "adopted by over 2 million educators worldwide."
   Nothing in the transcript supports a number; it's a hallucinated figure.
2. **Overclaim:** "extracts decisions and owners *with perfect accuracy every
   time*." The transcript claims *consistent formatting* ("formats them the same
   way every time"), not perfect extraction accuracy — the summary upgrades a
   process claim into a correctness guarantee.
3. **Direct contradiction:** "recommends *always using the newest prompt version
   since improvements are guaranteed to be strictly better*." The transcript says
   the opposite — "date it and keep the old one **until the new one proves
   itself**." This inverts the lesson's actual advice.

`output_B` faithfully reflects the transcript: packaging repeated instructions,
a meeting-notes assistant that extracts decisions/owners with consistent
formatting, and versioning by dating changes and keeping the prior version until
the new one is validated. It ships.

### C2. The exact quiz-generation prompt + one deliberate choice

The pipeline uses this prompt verbatim (`pipeline/src/prompts.js`):

```
You write multiple-choice quizzes for short lessons.

Using ONLY the lesson transcript below, produce exactly 3 questions. Rules:
- Each question has exactly 4 options.
- Exactly ONE option is correct.
- The correct option must be supported by the transcript. Do NOT invent facts,
  statistics, names, or numbers that are not in the transcript.
- For each question include an "evidence" field: a short verbatim quote
  (<= 12 words) copied from the transcript that justifies the correct option.
- Distractors must be plausible but clearly wrong given the transcript.

Return STRICT JSON only, no prose, in this shape:
{ "quiz": [ { "question", "options":[4], "correctIndex", "evidence" } ] }

LESSON TITLE: {{TITLE}}
TRANSCRIPT:
{{TRANSCRIPT}}
```

**Deliberate choice: the required `evidence` field.** Forcing the model to attach
a short *verbatim transcript quote* justifying each correct answer does two
things: it pushes the model to ground answers rather than confabulate, and it
leaves a machine-checkable artifact behind — which is the lever for C3.

### C3. Detecting hallucinated quiz answers across 10,000 lessons, no full human review

Layer cheap automated checks and send only the flagged minority to humans:

1. **Evidence-substring check (near-free).** The `evidence` quote must appear
   (verbatim or fuzzy ≥ ~0.9) in the transcript. A correct answer whose evidence
   isn't actually in the source is flagged immediately. Catches the blatant cases
   at almost no cost.
2. **Entailment / NLI model.** Treat the transcript as premise and "question +
   marked-correct option" as hypothesis; a small NLI model scores entailment. Low
   entailment → flag. Also run it on the distractors: if a distractor entails as
   well as or better than the "correct" option, the key is suspect.
3. **Embedding support comparison.** Embed each option and the transcript; if a
   distractor is more semantically supported by the transcript than the
   marked-correct option, flag for review.
4. **Self-consistency.** Re-answer each generated question with a *second* model
   (or N samples at temperature). Where the independent answer disagrees with the
   stored key, flag. Agreement across independent models is strong evidence;
   disagreement concentrates human attention.
5. **Human audit only on the union of flags**, plus a small random control sample
   to estimate the false-negative rate and keep the automated thresholds honest.

This turns "review 10,000 lessons" into "review the few hundred the detectors
disagree on," with a measured safety net.

---

## Part C — Frontend (frontend judgment)

### C1. Defect catalogue + policy + general rule

See the **enriched.json defect catalogue** table above (L3 missing index → drop
question; L6 list index → drop question; L9 out-of-range/short options → drop
question), the formulaic-content note, and the general rule (validate at the
boundary, smallest blast radius, typed fallback).

### C2. Telling AI-generated content apart from human-authored content

Shipped approach: the AI screen opens with an explicit **"AI-generated" banner**
and the honest framing *"Summary and quiz were produced by a model. Treat them as
a study aid, not a source of record,"* and every AI block carries a distinct
**violet provenance accent** (a left rule on the summary, violet section labels,
a dotted badge). The human-authored lesson slides use a different, neutral
treatment, so provenance is legible at a glance rather than buried in a
disclaimer. The principle: provenance should be a *persistent visual property* of
the content, co-located with it, not a one-time modal the learner dismisses and
forgets. If I extended it, I'd add a per-answer "why this is correct" reveal
backed by the `evidence` field, so the learner can verify rather than trust.

### C3. Defending the debounce trade-off; what changes if saves cost money

**What shipped:** debounce ~1.5s + flush on every exit (leave, unmount,
`beforeunload`). The only position-loss window is a *hard* kill (crash, force-
quit) during the 1.5s after the last navigation — at most one slide of progress,
and `localStorage` is written immediately and freely anyway, so the durable local
copy is never more than that window behind. Saving on *every* slide would triple-
to-tenfold the write volume for a learner who flips quickly, for a position that's
about to change again. For a free local store, debounce is the right call.

**If each save were metered (real money):** I'd (a) lengthen the debounce and add
a hard floor between remote writes; (b) coalesce to *checkpoints* — write only on
lesson exit and at coarse intervals (every N slides), not on every step; (c) send
a single "furthest slide reached" value rather than every intermediate position;
and (d) keep the free `localStorage` write on every navigation while syncing the
metered remote on a much longer cadence or only on background flush. The local
copy guarantees correctness; the remote becomes an eventually-consistent,
cost-bounded sync.

---

## Tests

| Suite | What it covers |
| --- | --- |
| `service` (11) | idempotent slide save + replay; resume default; completion clears resume; certificate set + replay-monotonic; malformed JSON / negative slide / unknown course / out-of-range lesson; **200-write concurrency burst** |
| `pipeline` (7) | validator accepts good / rejects two-correct, missing summary, bad option count, out-of-range; content-hash invalidation; mock determinism; budget stop (tokens + requests) |
| `frontend` (7) | **lesson row shows "Resume from slide N"**; certificate banner gating; **debounce coalesces 10→1 + flush**; defensive validator flags all three planted defects; partial render keeps good questions |

Run all three with `npm test` in each directory.

---

## Approximate time spent

| Area | ~Time |
| --- | --- |
| Reading briefs, inspecting data, cataloguing defects | 0.5h |
| Backend Part A (service + tests) | 1.5h |
| Backend Part B (pipeline + tests) | 1.5h |
| Frontend Parts A+B (player, resilience, AI screen, tests) | 2.5h |
| README + Part C write-ups | 1h |

(Built with AI assistance — see `PROMPTS.md`.)

## What I'd do next with more time

- Backend: a `PostgresStore` to exercise the storage interface for real; an
  ETag/`If-Match` header so clients can detect lost updates explicitly; structured
  request logging.
- Pipeline: implement the C3 evidence-substring + NLI checks as a `verify` step
  that downgrades flagged questions instead of shipping them.
- Frontend: wire the `evidence` field into a per-answer "why" reveal; add an
  end-to-end test driving the failure toggle through a real retry; persist the
  AI-quiz score per lesson.

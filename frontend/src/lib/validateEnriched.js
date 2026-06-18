/**
 * Defensive validation of untrusted, machine-generated enriched.json (R4, C1).
 *
 * enriched.json is treated as read-only, hostile input. Rather than trusting
 * it, every entry is normalised into a safe shape the UI can render without
 * crashing. The policy (documented in README C1):
 *   - summary missing/blank  -> hide the summary block, keep the quiz
 *   - a single quiz question malformed -> drop THAT question, render the rest
 *   - no usable questions at all -> show "Quiz unavailable for this lesson"
 * One broken lesson can never take down the screen.
 */

export function validateQuestion(q) {
  if (!q || typeof q !== 'object') return { ok: false, reason: 'not an object' };
  if (typeof q.question !== 'string' || !q.question.trim()) {
    return { ok: false, reason: 'missing question text' };
  }
  if (!Array.isArray(q.options) || q.options.length < 2) {
    return { ok: false, reason: 'fewer than 2 options' };
  }
  if (q.correctIndex === undefined || q.correctIndex === null) {
    return { ok: false, reason: 'missing correctIndex' };
  }
  if (Array.isArray(q.correctIndex)) {
    return { ok: false, reason: 'correctIndex is a list (zero or multiple correct)' };
  }
  if (!Number.isInteger(q.correctIndex)) {
    return { ok: false, reason: 'correctIndex not an integer' };
  }
  if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
    return { ok: false, reason: 'correctIndex out of range' };
  }
  return { ok: true };
}

/**
 * Normalises one enriched entry into:
 *   { lessonId, summary|null, questions:[validOnly], dropped:[{index,reason}],
 *     quizAvailable:boolean }
 */
export function normalizeEntry(entry) {
  const out = {
    lessonId: entry?.lessonId ?? null,
    summary: typeof entry?.summary === 'string' && entry.summary.trim() ? entry.summary : null,
    questions: [],
    dropped: [],
    quizAvailable: false,
  };
  const quiz = Array.isArray(entry?.quiz) ? entry.quiz : [];
  quiz.forEach((q, i) => {
    const v = validateQuestion(q);
    if (v.ok) out.questions.push(q);
    else out.dropped.push({ index: i, reason: v.reason });
  });
  out.quizAvailable = out.questions.length > 0;
  return out;
}

/** Build a lookup keyed by lessonId, each value normalised + safe. */
export function buildEnrichedIndex(enrichedList) {
  const map = new Map();
  (enrichedList || []).forEach((e) => {
    if (e && e.lessonId) map.set(e.lessonId, normalizeEntry(e));
  });
  return map;
}

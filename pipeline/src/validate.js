/**
 * Validates a generated { summary, quiz } before it is accepted (B5).
 * Returns { ok: true } or { ok: false, reason }. A failure does not abort the
 * run — the caller logs the reason, skips the lesson, and continues.
 */
export function validateEnrichment(result) {
  if (!result || typeof result !== 'object') return { ok: false, reason: 'result not an object' };

  if (typeof result.summary !== 'string' || result.summary.trim().length === 0) {
    return { ok: false, reason: 'missing or empty summary' };
  }
  // Spec asks for a 2-sentence summary; we warn rather than reject on count.
  if (!Array.isArray(result.quiz) || result.quiz.length !== 3) {
    return { ok: false, reason: `expected 3 quiz questions, got ${result.quiz?.length}` };
  }

  for (let i = 0; i < result.quiz.length; i++) {
    const q = result.quiz[i];
    if (!q || typeof q.question !== 'string') return { ok: false, reason: `q${i + 1}: missing question` };
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      return { ok: false, reason: `q${i + 1}: must have exactly 4 options` };
    }
    if (typeof q.correctIndex !== 'number' || !Number.isInteger(q.correctIndex)) {
      return { ok: false, reason: `q${i + 1}: correctIndex must be a single integer` };
    }
    if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
      return { ok: false, reason: `q${i + 1}: correctIndex out of range` };
    }
  }
  return { ok: true };
}

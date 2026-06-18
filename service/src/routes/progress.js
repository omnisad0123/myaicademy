import { Router } from 'express';
import { getCourse, courseExists, isValidLessonNumber } from '../courses.js';

/**
 * Builds the progress routes against an injected store (dependency injection
 * keeps handlers storage-agnostic — A6).
 *
 * Status-code contract (also documented in README, requirement A5):
 *   200  success
 *   400  malformed JSON body, missing/!integer fields, negative slide
 *   404  unknown courseId, or lessonNumber outside 1..lessonCount
 * Replays/retries are idempotent and return 200 (never an error), so a client
 * that retries on timeout always converges to the same state.
 */
export function makeProgressRouter(store) {
  const router = Router();

  // ---- helpers -----------------------------------------------------------
  const isNonEmptyString = (v) => typeof v === 'string' && v.length > 0;

  function validateLessonTarget(res, courseId, lessonNumber) {
    if (!courseExists(courseId)) {
      res.status(404).json({ error: 'unknown_course', courseId });
      return false;
    }
    if (!isValidLessonNumber(courseId, lessonNumber)) {
      res.status(404).json({ error: 'unknown_lesson', lessonNumber });
      return false;
    }
    return true;
  }

  // ---- A1: POST /progress/slide -----------------------------------------
  router.post('/progress/slide', async (req, res) => {
    const { userId, courseId, lessonNumber, slide } = req.body || {};

    if (!isNonEmptyString(userId) || !isNonEmptyString(courseId)) {
      return res.status(400).json({ error: 'missing_user_or_course' });
    }
    if (!Number.isInteger(lessonNumber)) {
      return res.status(400).json({ error: 'lessonNumber_must_be_integer' });
    }
    if (!Number.isInteger(slide) || slide < 0) {
      return res.status(400).json({ error: 'slide_must_be_nonnegative_integer' });
    }
    if (!validateLessonTarget(res, courseId, lessonNumber)) return;

    // Per-user lock guards the read(completed?)-then-write sequence (A7).
    const result = await store.withUserLock(userId, async () => {
      const wasComplete = await store.isLessonComplete(userId, courseId, lessonNumber);
      await store.setSlide(userId, courseId, lessonNumber, slide);
      return { wasComplete };
    });

    // Idempotent in all cases. If the lesson is already complete, the write is
    // a documented no-op (a completed lesson must restart from slide 0).
    return res.status(200).json({
      ok: true,
      status: result.wasComplete ? 'ignored_completed_lesson' : 'saved',
      slide,
    });
  });

  // ---- A2: GET /resume/:userId/:courseId/:lessonNumber ------------------
  router.get('/resume/:userId/:courseId/:lessonNumber', async (req, res) => {
    const { userId, courseId } = req.params;
    const lessonNumber = Number(req.params.lessonNumber);
    if (!Number.isInteger(lessonNumber)) {
      return res.status(400).json({ error: 'lessonNumber_must_be_integer' });
    }
    if (!validateLessonTarget(res, courseId, lessonNumber)) return;

    const slide = await store.getSlide(userId, courseId, lessonNumber);
    // Documented default: no saved slide (or a completed lesson) resumes at 0.
    return res.status(200).json({ slide: slide ?? 0, saved: slide !== null });
  });

  // ---- A3: POST /progress/complete --------------------------------------
  router.post('/progress/complete', async (req, res) => {
    const { userId, courseId, lessonNumber } = req.body || {};
    if (!isNonEmptyString(userId) || !isNonEmptyString(courseId)) {
      return res.status(400).json({ error: 'missing_user_or_course' });
    }
    if (!Number.isInteger(lessonNumber)) {
      return res.status(400).json({ error: 'lessonNumber_must_be_integer' });
    }
    if (!validateLessonTarget(res, courseId, lessonNumber)) return;

    const progress = await store.withUserLock(userId, async () => {
      await store.completeLesson(userId, courseId, lessonNumber); // idempotent
      return store.getCourseProgress(userId, courseId);
    });

    const total = getCourse(courseId).lessonCount;
    return res.status(200).json({
      ok: true,
      completed: progress.completedLessons,
      certificate: progress.completedLessons.length === total,
    });
  });

  // ---- A4: GET /course/:userId/:courseId --------------------------------
  router.get('/course/:userId/:courseId', async (req, res) => {
    const { userId, courseId } = req.params;
    if (!courseExists(courseId)) {
      return res.status(404).json({ error: 'unknown_course', courseId });
    }
    const total = getCourse(courseId).lessonCount;
    const progress = await store.getCourseProgress(userId, courseId);
    const completed = progress.completedLessons.length;

    // Certificate is a pure function of "all lessons complete". Because
    // completeLesson only ever ADDS to the set and replayed slide writes never
    // touch the set, a certificate, once true, can never be revoked (A4).
    return res.status(200).json({
      completed,
      total,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
      certificate: completed === total,
    });
  });

  return router;
}

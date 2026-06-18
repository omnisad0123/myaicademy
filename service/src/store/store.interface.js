/**
 * Store interface (contract).
 *
 * Part A requirement A6: storage is in-memory for this assignment, but every
 * handler talks to this interface only. A real database (Postgres, Redis, …)
 * could be dropped in by writing another class with these same methods and
 * the route handlers would not change one line.
 *
 * All methods are async on purpose: the in-memory implementation resolves
 * immediately, but a real backend would do I/O here, and we do not want the
 * handlers to assume synchronous storage.
 *
 * Data model (per requirement 5.2), kept per (userId, courseId):
 *   completedLessons : Set<number>             // 1-based lesson numbers
 *   slides           : Map<number, number>     // lessonNumber -> 0-based slide
 *
 * This file is documentation-as-code: it is not imported for behaviour, it
 * records the contract that MemoryStore (and any future DbStore) must honour.
 *
 * @typedef {Object} CourseProgress
 * @property {number[]} completedLessons
 * @property {Object.<number, number>} slides
 *
 * Interface methods every Store implementation must provide:
 *
 *   getSlide(userId, courseId, lessonNumber): Promise<number|null>
 *     Returns the saved 0-based slide, or null when nothing is saved.
 *
 *   setSlide(userId, courseId, lessonNumber, slide): Promise<void>
 *     Persists the slide. Idempotent: the same call repeated leaves identical
 *     state. No-op if the lesson is already completed (see service semantics).
 *
 *   completeLesson(userId, courseId, lessonNumber): Promise<void>
 *     Marks the lesson complete and clears its saved slide. Idempotent.
 *
 *   getCourseProgress(userId, courseId): Promise<CourseProgress>
 *     Returns the completed-lesson set and the slide map for the course.
 *
 *   isLessonComplete(userId, courseId, lessonNumber): Promise<boolean>
 *
 *   withUserLock(userId, fn): Promise<T>
 *     Runs fn() while holding a per-user lock so read-modify-write sequences
 *     from two devices cannot interleave (requirement A7).
 */

export {};

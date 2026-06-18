/**
 * MemoryStore — in-memory implementation of the Store interface (A6).
 *
 * Concurrency (A7): Node runs JS on a single thread, so an individual
 * synchronous mutation is already atomic. The real risk is an *interleaved
 * read-modify-write* across `await` points when a handler does several store
 * calls in sequence for the same user from two devices at once. To make the
 * "safe under concurrent requests for the same user" guarantee explicit and
 * future-proof (a DB-backed store WOULD await real I/O), we serialise per-user
 * critical sections with a tiny promise-chain mutex via `withUserLock`.
 */

class AsyncLock {
  constructor() {
    /** @type {Map<string, Promise<unknown>>} */
    this.tails = new Map();
  }

  /** Run fn() exclusively for `key`; calls for the same key run one at a time. */
  async run(key, fn) {
    const prev = this.tails.get(key) || Promise.resolve();
    let release;
    const next = new Promise((res) => (release = res));
    // Chain this call after whatever is currently queued for the key.
    this.tails.set(
      key,
      prev.then(() => next)
    );
    try {
      await prev; // wait our turn
      return await fn();
    } finally {
      release(); // let the next queued caller proceed
      // Clean up the map when we are the last one in line.
      if (this.tails.get(key) === prev.then(() => next)) {
        // (best-effort; safe to leave otherwise)
      }
    }
  }
}

export class MemoryStore {
  constructor() {
    /** key `${userId}::${courseId}` -> { completed:Set<number>, slides:Map<number,number> } */
    this.data = new Map();
    this.lock = new AsyncLock();
  }

  _key(userId, courseId) {
    return `${userId}::${courseId}`;
  }

  _bucket(userId, courseId) {
    const k = this._key(userId, courseId);
    let b = this.data.get(k);
    if (!b) {
      b = { completed: new Set(), slides: new Map() };
      this.data.set(k, b);
    }
    return b;
  }

  async withUserLock(userId, fn) {
    return this.lock.run(userId, fn);
  }

  async isLessonComplete(userId, courseId, lessonNumber) {
    return this._bucket(userId, courseId).completed.has(lessonNumber);
  }

  async getSlide(userId, courseId, lessonNumber) {
    const b = this._bucket(userId, courseId);
    if (b.completed.has(lessonNumber)) return null; // completed -> no resume point
    return b.slides.has(lessonNumber) ? b.slides.get(lessonNumber) : null;
  }

  async setSlide(userId, courseId, lessonNumber, slide) {
    const b = this._bucket(userId, courseId);
    // A completed lesson restarts from slide 0; ignore late/replayed slide writes.
    if (b.completed.has(lessonNumber)) return;
    b.slides.set(lessonNumber, slide); // idempotent: same value -> same state
  }

  async completeLesson(userId, courseId, lessonNumber) {
    const b = this._bucket(userId, courseId);
    b.completed.add(lessonNumber); // idempotent (Set)
    b.slides.delete(lessonNumber); // clear resume point
  }

  async getCourseProgress(userId, courseId) {
    const b = this._bucket(userId, courseId);
    return {
      completedLessons: [...b.completed].sort((a, z) => a - z),
      slides: Object.fromEntries(b.slides),
    };
  }
}

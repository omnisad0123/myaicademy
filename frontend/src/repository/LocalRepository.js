import courses from '../data/courses.json';
import lessons from '../data/lessons.json';
import enriched from '../data/enriched.json';

const STORAGE_KEY = 'myaicademy.progress.v1';

/**
 * LocalRepository — concrete Repository (F4).
 *
 * Durability strategy: progress is written to localStorage SYNCHRONOUSLY and
 * immediately, so killing/reloading the app never loses committed state (F3).
 * The SimulatedApi write happens in parallel as the "remote" sync; if it fails
 * (failure mode), we retry it quietly in the background without blocking the
 * reader or surfacing an error (R2).
 */
export class LocalRepository {
  constructor(api) {
    this.api = api;
    this.progress = this._readLocal();
  }

  _readLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { completed: [], slides: {} };
      const p = JSON.parse(raw);
      return { completed: p.completed || [], slides: p.slides || {} };
    } catch {
      return { completed: [], slides: {} };
    }
  }

  _writeLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      /* storage full / unavailable — remote sync still attempted */
    }
  }

  getProgress() {
    return this.progress;
  }

  /** Loads bundled content through the simulated API (skeletons + retry path). */
  async load() {
    const content = await this.api.fetchContent({
      courses: courses.courses,
      lessons: lessons.lessons,
      enriched: enriched.lessons,
    });
    return { ...content, progress: this.progress };
  }

  /** Push the current snapshot to the "remote", retrying quietly on failure. */
  async _syncRemote(attempt = 0) {
    try {
      await this.api.saveProgress(this.progress);
    } catch (err) {
      if (!err.simulated || attempt >= 5) return; // give up silently after a few tries
      const backoff = 400 * 2 ** attempt;
      setTimeout(() => this._syncRemote(attempt + 1), backoff);
    }
  }

  async saveSlide(lessonNumber, slide) {
    // Completed lessons restart from 0 — do not record a resume point.
    if (this.progress.completed.includes(lessonNumber)) return;
    this.progress.slides[lessonNumber] = slide;
    this._writeLocal(); // durable immediately
    this._syncRemote(); // remote, with quiet background retry
  }

  async completeLesson(lessonNumber) {
    if (!this.progress.completed.includes(lessonNumber)) {
      this.progress.completed.push(lessonNumber);
    }
    delete this.progress.slides[lessonNumber]; // clear resume point (F3)
    this._writeLocal();
    this._syncRemote();
  }
}

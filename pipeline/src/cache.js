import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Disk cache keyed by a hash of the lesson content (B4).
 *
 * Re-running does NOT re-call the generator for unchanged lessons; editing one
 * transcript changes its hash and invalidates ONLY that lesson, because the key
 * is derived from (lessonId + transcript), nothing global.
 */
export class ContentCache {
  constructor(dir) {
    this.dir = dir;
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  }

  static hash(lesson) {
    return createHash('sha256')
      .update(`${lesson.id}\u0000${lesson.transcript}`)
      .digest('hex')
      .slice(0, 16);
  }

  _path(key) {
    return join(this.dir, `${key}.json`);
  }

  get(key) {
    const p = this._path(key);
    if (!existsSync(p)) return null;
    try {
      return JSON.parse(readFileSync(p, 'utf-8'));
    } catch {
      return null; // corrupt cache entry -> treat as miss
    }
  }

  set(key, value) {
    writeFileSync(this._path(key), JSON.stringify(value, null, 2));
  }
}

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Loads course metadata from data/courses.json once at startup.
 * Shape: { courses: [{ id, title, lessonCount }] }
 */
function loadCourses() {
  const raw = readFileSync(join(__dirname, '..', 'data', 'courses.json'), 'utf-8');
  const parsed = JSON.parse(raw);
  const byId = new Map();
  for (const c of parsed.courses) byId.set(c.id, c);
  return byId;
}

const courses = loadCourses();

export function getCourse(courseId) {
  return courses.get(courseId) || null;
}

export function courseExists(courseId) {
  return courses.has(courseId);
}

/** Valid lesson numbers are 1..lessonCount (1-based). */
export function isValidLessonNumber(courseId, lessonNumber) {
  const c = courses.get(courseId);
  if (!c) return false;
  return Number.isInteger(lessonNumber) && lessonNumber >= 1 && lessonNumber <= c.lessonCount;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memoryStore.js';

const U = 'u1';
const C = 'genai-101';

test('setSlide is idempotent: replaying the same write keeps the value', async () => {
  const s = new MemoryStore();
  await s.setSlide(U, C, 3, 4);
  await s.setSlide(U, C, 3, 4); // replay
  assert.equal(await s.getSlide(U, C, 3), 4);
});

test('getSlide returns null when nothing is saved', async () => {
  const s = new MemoryStore();
  assert.equal(await s.getSlide(U, C, 7), null);
});

test('completing a lesson clears its resume point', async () => {
  const s = new MemoryStore();
  await s.setSlide(U, C, 2, 9);
  await s.completeLesson(U, C, 2);
  assert.equal(await s.getSlide(U, C, 2), null); // resumes from 0
  assert.equal(await s.isLessonComplete(U, C, 2), true);
});

test('a slide write to an already-completed lesson is ignored', async () => {
  const s = new MemoryStore();
  await s.completeLesson(U, C, 5);
  await s.setSlide(U, C, 5, 12); // late/replayed delayed packet
  assert.equal(await s.getSlide(U, C, 5), null); // still restarts from 0
});

test('completeLesson is idempotent (replays do not duplicate)', async () => {
  const s = new MemoryStore();
  await s.completeLesson(U, C, 1);
  await s.completeLesson(U, C, 1);
  const p = await s.getCourseProgress(U, C);
  assert.deepEqual(p.completedLessons, [1]);
});

test('concurrency burst: many concurrent slide writes do not crash or corrupt state', async () => {
  const s = new MemoryStore();
  // Fire 200 concurrent writes for the same user/lesson, each through the
  // per-user lock, then assert the final state is one of the written values
  // and the structure is intact.
  const writes = [];
  for (let i = 0; i < 200; i++) {
    writes.push(s.withUserLock(U, () => s.setSlide(U, C, 8, i)));
  }
  await Promise.all(writes);
  const v = await s.getSlide(U, C, 8);
  assert.ok(Number.isInteger(v) && v >= 0 && v < 200);
  const p = await s.getCourseProgress(U, C);
  assert.equal(typeof p, 'object');
});

test('certificate set logic via progress is monotonic across replays', async () => {
  const s = new MemoryStore();
  const total = 3;
  for (let n = 1; n <= total; n++) await s.completeLesson(U, C, n);
  let p = await s.getCourseProgress(U, C);
  assert.equal(p.completedLessons.length === total, true); // certificate would be true

  // Replay an old slide write for lesson 1 after completion.
  await s.setSlide(U, C, 1, 2);
  p = await s.getCourseProgress(U, C);
  // completed set is untouched -> certificate stays earned.
  assert.equal(p.completedLessons.length === total, true);
});

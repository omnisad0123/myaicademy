import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEnrichment } from '../src/validate.js';
import { ContentCache } from '../src/cache.js';
import { mockGenerate } from '../src/providers.js';
import { Budget, estimateTokens } from '../src/budget.js';

const lesson = { id: 'L1', title: 'Say Hello', transcript: 'Generative AI creates content. It does not only classify.' };

test('validator accepts a well-formed mock result', () => {
  const r = mockGenerate(lesson);
  assert.equal(validateEnrichment(r).ok, true);
});

test('validator rejects two-correct (correctIndex as array)', () => {
  const r = mockGenerate(lesson, { injectMalformed: new Set(['L1']) });
  const v = validateEnrichment(r);
  assert.equal(v.ok, false);
  assert.match(v.reason, /correctIndex/);
});

test('validator rejects missing summary, wrong option count, out-of-range index', () => {
  assert.equal(validateEnrichment({ quiz: [] }).ok, false);
  assert.equal(
    validateEnrichment({ summary: 'x', quiz: [{ question: 'q', options: ['a', 'b', 'c'], correctIndex: 0 }, {}, {}] }).ok,
    false
  );
});

test('cache hash changes only when the edited lesson changes (B4)', () => {
  const a = ContentCache.hash(lesson);
  const same = ContentCache.hash({ ...lesson });
  const edited = ContentCache.hash({ ...lesson, transcript: lesson.transcript + ' Extra.' });
  assert.equal(a, same); // unchanged -> same key -> cache hit
  assert.notEqual(a, edited); // edited transcript -> new key -> regenerated
});

test('mock generation is deterministic', () => {
  assert.deepEqual(mockGenerate(lesson), mockGenerate(lesson));
});

test('budget stops before exceeding the ceiling', () => {
  const b = new Budget({ ceiling: 300, unit: 'tokens' });
  assert.equal(b.canAfford(estimateTokens('short')), true); // ~202 <= 300
  b.charge(300);
  assert.equal(b.canAfford(1), false);
});

test('budget in request mode counts calls', () => {
  const b = new Budget({ ceiling: 2, unit: 'requests' });
  assert.equal(b.canAfford(1), true);
  b.charge(1);
  b.charge(1);
  assert.equal(b.canAfford(1), false);
});

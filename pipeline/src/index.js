import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { ContentCache } from './cache.js';
import { Budget, estimateTokens } from './budget.js';
import { resolveProvider } from './providers.js';
import { validateEnrichment } from './validate.js';
import { relatedLessons } from './related.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const CACHE_DIR = join(__dirname, '..', '.cache');

function log(...args) {
  // eslint-disable-next-line no-console
  console.log(...args);
}

export async function run() {
  const lessonsRaw = JSON.parse(readFileSync(join(DATA_DIR, 'lessons.json'), 'utf-8'));
  const lessons = lessonsRaw.lessons;

  const injectMalformed = new Set(
    (process.env.MOCK_INJECT_MALFORMED || '').split(',').map((s) => s.trim()).filter(Boolean)
  );
  const provider = resolveProvider({ injectMalformed });

  const budget = new Budget({
    ceiling: process.env.BUDGET_CEILING ? Number(process.env.BUDGET_CEILING) : Infinity,
    unit: process.env.BUDGET_UNIT || 'tokens',
  });
  const cache = new ContentCache(CACHE_DIR);

  log(`\n▶ Pipeline starting — provider: ${provider.name}, budget: ${budget.ceiling} ${budget.unit}`);
  if (injectMalformed.size) log(`  (fault injection on: ${[...injectMalformed].join(', ')})`);

  const results = [];
  let ok = 0;
  let skipped = 0;
  let fromCache = 0;
  let stoppedForBudget = false;

  for (const lesson of lessons) {
    const key = ContentCache.hash(lesson);

    // --- B4: cache hit, no generation ---
    const cached = cache.get(key);
    if (cached) {
      results.push(cached);
      fromCache++;
      ok++;
      log(`  ✓ ${lesson.id} (cache hit)`);
      continue;
    }

    // --- B6: budget check BEFORE spending ---
    const cost = budget.unit === 'requests' ? 1 : estimateTokens(lesson.transcript) * 2;
    if (!budget.canAfford(cost)) {
      stoppedForBudget = true;
      log(`  ⏸ budget ceiling reached before ${lesson.id}; stopping cleanly`);
      break;
    }

    // --- generate (with retry inside the provider) ---
    let generated;
    try {
      generated = await provider.generate(lesson);
      budget.charge(cost);
    } catch (err) {
      skipped++;
      log(`  ✗ ${lesson.id} skipped — generation failed after retries: ${err.message}`);
      continue;
    }

    // --- B5: validate; skip-and-continue on malformed output ---
    const verdict = validateEnrichment(generated);
    if (!verdict.ok) {
      skipped++;
      log(`  ✗ ${lesson.id} skipped — invalid output: ${verdict.reason}`);
      continue;
    }

    const entry = { lessonId: lesson.id, summary: generated.summary, quiz: generated.quiz };
    cache.set(key, entry);
    results.push(entry);
    ok++;
    log(`  ✓ ${lesson.id} generated`);
  }

  // --- optional stretch: related lessons (no API) ---
  if (process.env.WITH_RELATED !== '0') {
    const rel = new Map(relatedLessons(lessons).map((r) => [r.lessonId, r.related]));
    for (const entry of results) entry.related = rel.get(entry.lessonId) || [];
  }

  writeFileSync(join(DATA_DIR, 'enriched.json'), JSON.stringify({ lessons: results }, null, 2));

  // --- B5: end-of-run summary counts ---
  log('\n── Run summary ───────────────────────────');
  log(`  succeeded : ${ok}  (of which ${fromCache} from cache)`);
  log(`  skipped   : ${skipped}`);
  log(`  budget    : ${budget.spent}/${budget.ceiling} ${budget.unit} spent`);
  if (stoppedForBudget) log('  note      : stopped early on budget ceiling');
  log(`  output    : data/enriched.json (${results.length} lessons)`);
  log('──────────────────────────────────────────\n');

  return { ok, skipped, fromCache, stoppedForBudget };
}

// Run when invoked directly.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error('Pipeline crashed:', err);
    process.exit(1);
  });
}

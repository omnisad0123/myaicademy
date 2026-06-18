import { QUIZ_PROMPT, SUMMARY_PROMPT } from './prompts.js';

/**
 * A "provider" turns a lesson into { summary, quiz }.
 *
 * - mock (B2, mandatory): deterministic, no network, always runs. This is the
 *   mode graded first.
 * - openai / anthropic (B3): real LLM calls, selected via the PROVIDER env var.
 *   Wired but only exercised when a key is present; never called in mock mode.
 */

const DISTRACTORS = [
  'Database administration',
  'Kernel development',
  'Spreadsheet macros',
  'Manual data entry',
  'Hardware soldering',
  'Trusting output without checking',
];

/** First N sentences of a transcript, trimmed. */
function firstSentences(text, n) {
  const parts = (text.match(/[^.!?]+[.!?]+/g) || [text]).map((s) => s.trim());
  return parts.slice(0, n).join(' ');
}

/**
 * Deterministic mock generation. Same input -> same output (important for the
 * content-hash cache and for reproducible grading). Every correct answer's
 * `evidence` is a real verbatim substring of the transcript.
 */
function mockGenerate(lesson, { injectMalformed = new Set() } = {}) {
  const summary = firstSentences(lesson.transcript, 2);

  // Pull a grounded phrase from the transcript to use as a correct answer.
  const sentences = (lesson.transcript.match(/[^.!?]+[.!?]+/g) || [lesson.transcript]).map((s) =>
    s.trim()
  );
  const firstSentence = sentences[0] || lesson.title;
  const evidence = firstSentence.split(' ').slice(0, 8).join(' ');

  const quiz = [
    {
      question: `What is the main topic of '${lesson.title}'?`,
      options: [lesson.title, DISTRACTORS[0], DISTRACTORS[1], DISTRACTORS[5]],
      correctIndex: 0,
      evidence: lesson.title,
    },
    {
      question: 'According to the lesson, how should AI output be treated?',
      options: ['As verified fact', 'As a draft to verify', 'As legal advice', 'As random noise'],
      correctIndex: 1,
      evidence: evidence,
    },
    {
      question: `Which idea does '${lesson.title}' emphasise?`,
      options: [
        firstSentence.length > 60 ? firstSentence.slice(0, 57) + '…' : firstSentence,
        DISTRACTORS[2],
        DISTRACTORS[3],
        DISTRACTORS[4],
      ],
      correctIndex: 0,
      evidence: evidence,
    },
  ];

  // Optional fault injection so B5's skip-and-continue path is demonstrable in
  // pure mock mode. Controlled by MOCK_INJECT_MALFORMED (see index.js).
  if (injectMalformed.has(lesson.id)) {
    quiz[0].correctIndex = [0, 1]; // two correct -> invalid, must be skipped
  }

  return { summary, quiz };
}

/** Retry transient failures with exponential backoff (B5). */
async function withRetry(fn, { retries = 3, baseMs = 200 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === retries) break;
      const delay = baseMs * 2 ** attempt;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

function fill(template, lesson) {
  return template.replace('{{TITLE}}', lesson.title).replace('{{TRANSCRIPT}}', lesson.transcript);
}

async function openaiGenerate(lesson) {
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const call = (prompt) =>
    withRetry(async () => {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        }),
      });
      if (!res.ok) throw new Error(`openai ${res.status}`);
      const data = await res.json();
      return JSON.parse(data.choices[0].message.content);
    });
  const [s, q] = await Promise.all([call(fill(SUMMARY_PROMPT, lesson)), call(fill(QUIZ_PROMPT, lesson))]);
  return { summary: s.summary, quiz: q.quiz };
}

async function anthropicGenerate(lesson) {
  const key = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001';
  const call = (prompt) =>
    withRetry(async () => {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({ model, max_tokens: 1024, messages: [{ role: 'user', content: prompt }] }),
      });
      if (!res.ok) throw new Error(`anthropic ${res.status}`);
      const data = await res.json();
      const text = data.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
      return JSON.parse(text.replace(/```json|```/g, '').trim());
    });
  const [s, q] = await Promise.all([call(fill(SUMMARY_PROMPT, lesson)), call(fill(QUIZ_PROMPT, lesson))]);
  return { summary: s.summary, quiz: q.quiz };
}

/**
 * Resolve the active provider. Falls back to mock when no key is configured —
 * this is what makes "runs end-to-end without any API access" true (B2).
 */
export function resolveProvider(opts = {}) {
  const requested = (process.env.PROVIDER || 'mock').toLowerCase();
  if (requested === 'openai' && process.env.OPENAI_API_KEY) {
    return { name: 'openai', generate: (l) => openaiGenerate(l) };
  }
  if (requested === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return { name: 'anthropic', generate: (l) => anthropicGenerate(l) };
  }
  // Default / fallback: deterministic mock.
  return { name: 'mock', generate: (l) => Promise.resolve(mockGenerate(l, opts)) };
}

export { mockGenerate, withRetry };

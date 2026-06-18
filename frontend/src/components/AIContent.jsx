import { useState } from 'react';
import { normalizeEntry } from '../lib/validateEnriched.js';

const KEYS = ['A', 'B', 'C', 'D', 'E'];

/**
 * AI content screen (R3/R4) + the honest-framing answer to C2.
 *
 * Everything here is machine-generated, so it is wrapped in an explicit
 * "AI-generated" banner and a violet provenance accent — the learner can always
 * tell it apart from the human-authored lesson slides. The quiz is interactive:
 * selecting an option reveals whether it was correct.
 *
 * Defensive rendering (R4): the raw entry is normalised first. Valid questions
 * render; individually broken questions are dropped; if nothing is usable we
 * show a per-lesson "Quiz unavailable" fallback. One bad entry never crashes
 * the screen.
 */
export function AIContent({ lesson, entry, onBack }) {
  const safe = normalizeEntry(entry || { lessonId: lesson.id });

  return (
    <div>
      <button className="backlink" onClick={onBack} aria-label="Back to course">
        ← Back
      </button>

      <div className="eyebrow" style={{ marginTop: '0.5rem' }}>
        Lesson {lesson.number}
      </div>
      <h1 className="course-title" style={{ fontSize: '1.4rem', marginBottom: '0.9rem' }}>
        {lesson.title}
      </h1>

      <div className="ai-banner" role="note">
        <span className="badge">
          <span className="dot" aria-hidden="true" />
          AI-generated
        </span>
        <span>Summary and quiz were produced by a model. Treat them as a study aid, not a source of record.</span>
      </div>

      {safe.summary ? (
        <>
          <div className="section-label">
            <span className="dot" style={{ width: '0.5rem', height: '0.5rem', borderRadius: '50%', background: 'var(--ai)' }} />
            Summary
          </div>
          <div className="summary">{safe.summary}</div>
        </>
      ) : (
        <div className="fallback">Summary unavailable for this lesson.</div>
      )}

      <div className="section-label">
        <span className="dot" style={{ width: '0.5rem', height: '0.5rem', borderRadius: '50%', background: 'var(--ai)' }} />
        Quiz
      </div>

      {safe.quizAvailable ? (
        safe.questions.map((q, i) => <Question key={i} q={q} number={i + 1} />)
      ) : (
        <div className="fallback">Quiz unavailable for this lesson.</div>
      )}

      {safe.dropped.length > 0 && (
        <p className="lesson-status" style={{ marginTop: '0.75rem' }}>
          {safe.dropped.length} question{safe.dropped.length > 1 ? 's were' : ' was'} hidden because the source data was
          malformed.
        </p>
      )}
    </div>
  );
}

function Question({ q, number }) {
  const [picked, setPicked] = useState(null);
  const answered = picked !== null;
  const correct = answered && picked === q.correctIndex;

  return (
    <div className="card q">
      <div className="q-text">
        {number}. {q.question}
      </div>
      <div className="options" role="group" aria-label={`Options for question ${number}`}>
        {q.options.map((opt, i) => {
          let cls = 'option';
          if (answered && i === q.correctIndex) cls += ' correct';
          else if (answered && i === picked) cls += ' wrong';
          return (
            <button
              key={i}
              className={cls}
              disabled={answered}
              onClick={() => setPicked(i)}
              aria-label={`Option ${KEYS[i]}: ${opt}`}
            >
              <span className="key" aria-hidden="true">
                {KEYS[i]}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={'q-feedback ' + (correct ? 'right' : 'wrong')} role="status">
          {correct ? 'Correct' : `Not quite — the right answer is ${KEYS[q.correctIndex]}.`}
        </div>
      )}
    </div>
  );
}

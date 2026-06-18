import { useState, useEffect, useRef, useCallback } from 'react';
import { useDebouncedSave } from '../hooks/useDebouncedSave.js';

/**
 * Lesson player (F2/F3/F5).
 *
 * - Opens on the saved slide (resume), falling back to slide 0.
 * - Forward/back navigation + a "Slide X of N" indicator + keyboard arrows.
 * - The last slide offers "Done" -> completes the lesson and returns home.
 * - Position saves are debounced (~1.5s) and flushed on leave (F5); each
 *   simulated write is logged by the SimulatedApi so a reviewer can count them.
 */
export function LessonPlayer({ lesson, repo, onBack, onCompleted }) {
  const saved = repo.getProgress().slides[lesson.number];
  const startAt = Number.isInteger(saved) ? Math.min(saved, lesson.slides.length - 1) : 0;
  const [index, setIndex] = useState(startAt);

  const saveSlide = useCallback((i) => repo.saveSlide(lesson.number, i), [repo, lesson.number]);
  const { schedule, flush } = useDebouncedSave(saveSlide, 1500);

  // Flush any pending save if the learner closes/refreshes the tab mid-lesson.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const handler = () => flushRef.current();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  const total = lesson.slides.length;
  const isLast = index === total - 1;

  function go(next) {
    const clamped = Math.max(0, Math.min(total - 1, next));
    setIndex(clamped);
    schedule(clamped); // debounced; not one write per slide
  }

  // keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function leave() {
    flush(); // F5: flush immediately on leave
    onBack();
  }

  async function done() {
    flush();
    await repo.completeLesson(lesson.number);
    onCompleted();
  }

  const slide = lesson.slides[index] || { title: lesson.title, body: '' };

  return (
    <div>
      <div className="player-top">
        <button className="backlink" onClick={leave} aria-label="Back to course">
          ← Back
        </button>
        <span className="slide-counter" aria-live="polite">
          Slide {index + 1} of {total}
        </span>
      </div>

      <div className="player-progress" aria-hidden="true">
        <i style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>

      <div className="card slide" role="group" aria-label={`Slide ${index + 1} of ${total}`}>
        <h2>{slide.title}</h2>
        <p>{slide.body}</p>
      </div>

      <div className="player-nav">
        <button className="btn ghost" onClick={() => go(index - 1)} disabled={index === 0}>
          ← Previous
        </button>
        <span className="spacer" />
        {isLast ? (
          <button className="btn" onClick={done}>
            Done — mark completed
          </button>
        ) : (
          <button className="btn" onClick={() => go(index + 1)}>
            Next →
          </button>
        )}
      </div>
    </div>
  );
}

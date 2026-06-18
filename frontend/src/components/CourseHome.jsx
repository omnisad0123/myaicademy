import { ProgressRing } from './ProgressRing.jsx';

/**
 * Course home (F1). Shows the title, an overall progress ring, the lesson list
 * with per-row status (not started / "Resume from slide N" / completed), and a
 * certificate banner when every lesson is complete.
 */
export function CourseHome({ course, lessons, progress, onOpenLesson, onOpenAI }) {
  const completedSet = new Set(progress.completed);
  const completedCount = completedSet.size;
  const total = lessons.length;
  const allDone = completedCount === total && total > 0;

  function statusFor(lesson) {
    if (completedSet.has(lesson.number)) return { kind: 'completed', label: 'Completed' };
    const saved = progress.slides[lesson.number];
    if (Number.isInteger(saved)) {
      // saved slide is 0-based; show a 1-based human number
      return { kind: 'in_progress', label: `Resume from slide ${saved + 1}` };
    }
    return { kind: 'not_started', label: 'Not started' };
  }

  return (
    <div>
      <div className="card course-head">
        <ProgressRing completed={completedCount} total={total} />
        <div className="meta">
          <div className="eyebrow">Course</div>
          <h1 className="course-title">{course.title}</h1>
          <p className="course-sub">
            {completedCount} of {total} lessons completed
          </p>
        </div>
      </div>

      {allDone && (
        <div className="certificate" role="status">
          <span className="seal" aria-hidden="true">
            🏅
          </span>
          <div>
            <b>Certificate earned</b>
            <small>You completed every lesson in {course.title}.</small>
          </div>
        </div>
      )}

      <ul className="lesson-list">
        {lessons.map((lesson) => {
          const status = statusFor(lesson);
          return (
            <li key={lesson.id}>
              <button
                className="lesson-row"
                data-status={status.kind}
                onClick={() => onOpenLesson(lesson)}
                aria-label={`Open lesson ${lesson.number}: ${lesson.title}. ${status.label}`}
              >
                <span className="lesson-num" aria-hidden="true">
                  {status.kind === 'completed' ? '✓' : lesson.number}
                </span>
                <span className="lesson-body">
                  <span className="lesson-name">{lesson.title}</span>
                  <span
                    className={
                      'lesson-status' +
                      (status.kind === 'in_progress' ? ' resume' : status.kind === 'completed' ? ' done' : '')
                    }
                  >
                    {status.label}
                  </span>
                </span>
                <span
                  className="chip ai lesson-ai"
                  role="button"
                  tabIndex={0}
                  aria-label={`View AI summary and quiz for ${lesson.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenAI(lesson);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenAI(lesson);
                    }
                  }}
                >
                  <span className="dot" aria-hidden="true" />
                  AI summary & quiz
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

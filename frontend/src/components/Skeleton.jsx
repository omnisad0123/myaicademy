/** Skeleton placeholders for the course home (R1) — not a bare spinner. */
export function CourseHomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading course">
      <div className="card course-head">
        <div className="sk" style={{ width: 76, height: 76, borderRadius: '50%' }} />
        <div className="meta">
          <div className="sk" style={{ width: '40%', height: '0.7rem', marginBottom: '0.6rem' }} />
          <div className="sk" style={{ width: '70%', height: '1.6rem', marginBottom: '0.5rem' }} />
          <div className="sk" style={{ width: '50%', height: '0.9rem' }} />
        </div>
      </div>
      <ul className="lesson-list">
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i} className="card" style={{ padding: '0.9rem 1rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <div className="sk" style={{ width: '2rem', height: '2rem', borderRadius: '50%' }} />
            <div style={{ flex: 1 }}>
              <div className="sk" style={{ width: '55%', height: '1rem', marginBottom: '0.45rem' }} />
              <div className="sk" style={{ width: '30%', height: '0.8rem' }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

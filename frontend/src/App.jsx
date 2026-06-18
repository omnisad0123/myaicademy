import { useState, useEffect, useRef, useCallback } from 'react';
import { SimulatedApi } from './api/SimulatedApi.js';
import { LocalRepository } from './repository/LocalRepository.js';
import { CourseHome } from './components/CourseHome.jsx';
import { LessonPlayer } from './components/LessonPlayer.jsx';
import { AIContent } from './components/AIContent.jsx';
import { CourseHomeSkeleton } from './components/Skeleton.jsx';

export default function App() {
  // Failure mode is a toggle (F4 / R2). Persisted so a reload keeps the choice.
  const [failureMode, setFailureMode] = useState(() => localStorage.getItem('myaicademy.failmode') === '1');
  const [writeLog, setWriteLog] = useState([]);

  // One SimulatedApi + repository for the app's lifetime.
  const apiRef = useRef(null);
  const repoRef = useRef(null);
  if (!apiRef.current) {
    apiRef.current = new SimulatedApi({
      failureMode,
      onWriteLog: (entry) => setWriteLog((log) => [...log, entry]),
    });
    repoRef.current = new LocalRepository(apiRef.current);
  }
  const api = apiRef.current;
  const repo = repoRef.current;

  useEffect(() => {
    api.setFailureMode(failureMode);
    localStorage.setItem('myaicademy.failmode', failureMode ? '1' : '0');
  }, [failureMode, api]);

  // Load lifecycle: 'loading' | 'ready' | 'error'
  const [phase, setPhase] = useState('loading');
  const [data, setData] = useState(null);
  const [view, setView] = useState({ name: 'home' });
  const [progressTick, setProgressTick] = useState(0); // force re-read after writes

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      const result = await repo.load(); // content appears together, not row by row
      setData(result);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, [repo]);

  useEffect(() => {
    load();
  }, [load]);

  function refreshProgress() {
    setProgressTick((t) => t + 1);
  }

  if (phase === 'loading') {
    return (
      <div className="app">
        <TopBar failureMode={failureMode} setFailureMode={setFailureMode} />
        <CourseHomeSkeleton />
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="app">
        <TopBar failureMode={failureMode} setFailureMode={setFailureMode} />
        <div className="error" role="alert">
          <b>Couldn’t load the course.</b>
          The simulated network dropped the request. Your saved progress is safe.
          <div style={{ marginTop: '0.9rem' }}>
            <button className="btn" onClick={load}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const course = data.courses[0];
  const lessons = data.lessons;
  const enrichedById = new Map(data.enriched.map((e) => [e?.lessonId, e]));
  const progress = repo.getProgress(); // re-read; progressTick forces re-render

  return (
    <div className="app" key={progressTick}>
      <TopBar failureMode={failureMode} setFailureMode={setFailureMode} />

      {view.name === 'home' && (
        <CourseHome
          course={course}
          lessons={lessons}
          progress={progress}
          onOpenLesson={(lesson) => setView({ name: 'lesson', lesson })}
          onOpenAI={(lesson) => setView({ name: 'ai', lesson })}
        />
      )}

      {view.name === 'lesson' && (
        <LessonPlayer
          lesson={view.lesson}
          repo={repo}
          onBack={() => {
            refreshProgress();
            setView({ name: 'home' });
          }}
          onCompleted={() => {
            refreshProgress();
            setView({ name: 'home' });
          }}
        />
      )}

      {view.name === 'ai' && (
        <AIContent
          lesson={view.lesson}
          entry={enrichedById.get(view.lesson.id)}
          onBack={() => setView({ name: 'home' })}
        />
      )}

      <WriteLog log={writeLog} />
    </div>
  );
}

function TopBar({ failureMode, setFailureMode }) {
  return (
    <div className="topbar">
      <div className="brand">
        <b>myAIcademy</b>
        <span>lesson player</span>
      </div>
      <label className="toggle">
        <input
          type="checkbox"
          checked={failureMode}
          onChange={(e) => setFailureMode(e.target.checked)}
          aria-label="Simulate an unreliable network (one in four calls fails)"
        />
        Simulate unreliable network
      </label>
    </div>
  );
}

/** Visible write log so a reviewer can count simulated writes (F5). */
function WriteLog({ log }) {
  return (
    <details className="writelog">
      <summary>Simulated write log ({log.length})</summary>
      {log.length === 0 ? (
        <p>No writes yet. Navigate slides or complete a lesson to see debounced saves.</p>
      ) : (
        <ul>
          {log.slice(-12).map((e) => (
            <li key={e.n}>
              #{e.n} at {e.at.split('T')[1]?.replace('Z', '')} — completed:{e.state.completed.length}, slides:
              {Object.keys(e.state.slides).length}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

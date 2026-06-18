import { useRef, useEffect, useCallback } from 'react';

/**
 * Debounced save (F5).
 *
 * Rapid slide navigation must not produce one write per slide. We debounce the
 * save ~1.5s after the last navigation, and `flush()` forces an immediate save
 * when the learner leaves the lesson. The hook also flushes on unmount so a
 * pending position is never silently dropped on navigation away.
 *
 * @param {(value:any)=>void} saveFn  the actual save (repo.saveSlide bound)
 * @param {number} delay              debounce window in ms
 */
export function useDebouncedSave(saveFn, delay = 1500) {
  const timer = useRef(null);
  const pending = useRef(undefined);
  const saveRef = useRef(saveFn);
  saveRef.current = saveFn;

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current !== undefined) {
      saveRef.current(pending.current);
      pending.current = undefined;
    }
  }, []);

  const schedule = useCallback(
    (value) => {
      pending.current = value;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        if (pending.current !== undefined) {
          saveRef.current(pending.current);
          pending.current = undefined;
        }
      }, delay);
    },
    [delay]
  );

  // Flush any pending save when the component unmounts (leaving the lesson).
  useEffect(() => flush, [flush]);

  return { schedule, flush };
}

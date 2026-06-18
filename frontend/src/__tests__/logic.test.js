import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebouncedSave } from '../hooks/useDebouncedSave.js';
import { normalizeEntry, validateQuestion } from '../lib/validateEnriched.js';

/**
 * S4 unit test of the debounce logic (F5): rapid navigation must collapse into
 * a small number of writes, and flush() must force the latest value out now.
 */
describe('useDebouncedSave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('coalesces rapid schedules into a single write', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useDebouncedSave(save, 1500));

    act(() => {
      for (let i = 0; i < 10; i++) result.current.schedule(i); // flip 10 slides fast
    });
    expect(save).not.toHaveBeenCalled(); // nothing yet — still within the window

    act(() => vi.advanceTimersByTime(1500));
    expect(save).toHaveBeenCalledTimes(1); // one write, not ten
    expect(save).toHaveBeenCalledWith(9); // the last position
  });

  it('flush() writes the pending value immediately', () => {
    const save = vi.fn();
    const { result } = renderHook(() => useDebouncedSave(save, 1500));
    act(() => {
      result.current.schedule(3);
      result.current.flush();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(3);
  });
});

/** Defensive validator catches exactly the planted defects in enriched.json. */
describe('enriched defensive validation', () => {
  it('flags the three planted quiz defects', () => {
    expect(validateQuestion({ question: 'q', options: ['a', 'b', 'c', 'd'] }).ok).toBe(false); // L3: missing correctIndex
    expect(validateQuestion({ question: 'q', options: ['a', 'b', 'c', 'd'], correctIndex: [0, 1] }).ok).toBe(false); // L6: list
    expect(validateQuestion({ question: 'q', options: ['a', 'b', 'c'], correctIndex: 3 }).ok).toBe(false); // L9: out of range
    expect(validateQuestion({ question: 'q', options: ['a', 'b', 'c', 'd'], correctIndex: 1 }).ok).toBe(true);
  });

  it('drops only the bad question and keeps the rest', () => {
    const entry = {
      lessonId: 'L9',
      summary: 'ok',
      quiz: [
        { question: 'good', options: ['a', 'b', 'c', 'd'], correctIndex: 0 },
        { question: 'bad', options: ['a', 'b', 'c'], correctIndex: 3 },
      ],
    };
    const safe = normalizeEntry(entry);
    expect(safe.questions).toHaveLength(1);
    expect(safe.dropped).toHaveLength(1);
    expect(safe.quizAvailable).toBe(true);
  });

  it('reports quiz unavailable when no question survives', () => {
    const safe = normalizeEntry({ lessonId: 'X', summary: 's', quiz: [{ options: [] }] });
    expect(safe.quizAvailable).toBe(false);
  });
});

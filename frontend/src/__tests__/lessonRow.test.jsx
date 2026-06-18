import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CourseHome } from '../components/CourseHome.jsx';

/**
 * S4 component test: an in-progress lesson row must show "Resume from slide N".
 * progress.slides is 0-based; the UI shows a 1-based slide number, so a saved
 * value of 4 surfaces as "Resume from slide 5".
 */
describe('CourseHome lesson rows', () => {
  const course = { id: 'genai-101', title: 'Generative AI Foundations', lessonCount: 3 };
  const lessons = [
    { id: 'L1', number: 1, title: 'Intro', slides: [{ title: 'a', body: 'b' }] },
    { id: 'L2', number: 2, title: 'Prompting', slides: [{ title: 'a', body: 'b' }] },
    { id: 'L3', number: 3, title: 'Agents', slides: [{ title: 'a', body: 'b' }] },
  ];

  it('shows "Resume from slide N" for a lesson with a saved slide', () => {
    const progress = { completed: [1], slides: { 2: 4 } };
    render(
      <CourseHome
        course={course}
        lessons={lessons}
        progress={progress}
        onOpenLesson={vi.fn()}
        onOpenAI={vi.fn()}
      />
    );
    expect(screen.getByText('Resume from slide 5')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
  });

  it('shows the certificate banner only when all lessons are complete', () => {
    const { rerender } = render(
      <CourseHome course={course} lessons={lessons} progress={{ completed: [1, 2], slides: {} }} onOpenLesson={vi.fn()} onOpenAI={vi.fn()} />
    );
    expect(screen.queryByText('Certificate earned')).not.toBeInTheDocument();

    rerender(
      <CourseHome course={course} lessons={lessons} progress={{ completed: [1, 2, 3], slides: {} }} onOpenLesson={vi.fn()} onOpenAI={vi.fn()} />
    );
    expect(screen.getByText('Certificate earned')).toBeInTheDocument();
  });
});

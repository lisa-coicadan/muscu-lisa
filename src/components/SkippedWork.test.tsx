import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import SkippedWork from './SkippedWork';

describe('récap personnel — non faits', () => {
  it('sépare les exercices non faits des séries sautées', () => {
    render(<SkippedWork session={{
      plan: [{ exerciseId: 'a', name: 'Squat', reps: [5, 5] }, { exerciseId: 'b', name: 'Mollets', reps: [15] }],
      sets: [{ exerciseId: 'a', exerciseName: 'Squat', setNumber: 1, reps: 5, weight: 60, completed: true }],
    }} />);
    expect(screen.getByRole('heading', { name: '1 exercice non fait' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Séries sautées' })).toBeInTheDocument();
    expect(screen.getByText('1 série : 1 × 5 reps')).toBeInTheDocument();
  });
});

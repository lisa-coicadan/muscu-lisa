import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import RpeSlider from './RpeSlider';
import { RPE_TONE_COLOR } from '@/lib/exerciseProgress';

// Le point du curseur et le chiffre prennent la couleur de la note ; la ligne reste grise.
describe('RpeSlider — couleur de la note', () => {
  const slider = (value?: number) => {
    render(<RpeSlider value={value} onChange={vi.fn()} label="RPE Série 1, Squat" />);
    return screen.getByLabelText('RPE Série 1, Squat') as HTMLInputElement;
  };

  it.each([[6, 'easy'], [7, 'medium'], [8, 'medium'], [9, 'hard'], [10, 'hard']] as const)('note %s → couleur « %s » sur le point', (rpe, tone) => {
    const input = slider(rpe);
    expect(input.style.getPropertyValue('--rpe-color')).toBe(RPE_TONE_COLOR[tone]);
  });

  it('colore aussi le chiffre à droite', () => {
    slider(9);
    // « 9 » apparaît aussi sous la ligne (les crans) : le chiffre de la note est le premier.
    expect(screen.getAllByText('9')[0]).toHaveStyle({ color: RPE_TONE_COLOR.hard });
  });

  it('reste grisé, sans couleur de note, tant qu’il n’est pas noté', () => {
    const input = slider(undefined);
    expect(input.style.getPropertyValue('--rpe-color')).toBe('');
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

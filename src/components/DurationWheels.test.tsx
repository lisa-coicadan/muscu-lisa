import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DurationWheels from './DurationWheels';

describe('molettes de durée (minuteur)', () => {
  it('ne tournent pas en rond : de 0 à 23 h et de 0 à 59 min, sans doublons au-dessus du 0', () => {
    const { container } = render(<DurationWheels totalSeconds={0} onChange={vi.fn()} withSeconds />);
    const rows = (name: string) => container.querySelectorAll(`[data-wheel="${name}"] [data-row]`);
    expect(rows('Heures')).toHaveLength(24);
    expect(rows('Minutes')).toHaveLength(60);
    expect(rows('Secondes')).toHaveLength(60);
    expect(rows('Heures')[0].textContent).toBe('0');
  });

  it('le champ clavier change la durée (27 min + 30 s)', () => {
    const onChange = vi.fn();
    render(<DurationWheels totalSeconds={30} onChange={onChange} withSeconds />);
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '27' } });
    expect(onChange).toHaveBeenCalledWith(27 * 60 + 30);
  });
});

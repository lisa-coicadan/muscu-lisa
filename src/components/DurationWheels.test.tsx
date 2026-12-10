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

describe('molettes : un geste vif file loin, comme le minuteur Apple', () => {
  it('un coup rapide vers le haut fait défiler bien au-delà de ce que la main a parcouru', async () => {
    const onChange = vi.fn();
    vi.useFakeTimers();
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => { t += 16; cb(t); }, 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    const { container } = render(<DurationWheels totalSeconds={0} onChange={onChange} />);
    const wheel = container.querySelector('[data-wheel="Minutes"]') as HTMLElement;
    const at = (type: string, y: number) => fireEvent(wheel, Object.assign(new Event(type, { bubbles: true }), { clientY: y, pointerId: 1 }));
    at('pointerdown', 170);
    for (let i = 1; i <= 6; i++) { t += 16; at('pointermove', 170 - i * 20); }
    at('pointerup', 50);
    await vi.advanceTimersByTimeAsync(3000);
    const last = onChange.mock.calls.at(-1)![0] / 60; // minutes (la molette renvoie des secondes)
    expect(last).toBeGreaterThan(25); // la main n’a parcouru que 120 px, soit 3 crans
    expect(last).toBeLessThanOrEqual(59);
    vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  });
});

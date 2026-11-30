import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import SwapIcon from './SwapIcon';
import restTimerSource from './RestTimer.tsx?raw';
import emomTimerSource from './EmomTimer.tsx?raw';

const icon = (root: HTMLElement, name: string) => root.querySelector(`[data-icon="${name}"]`)!;

describe('SwapIcon — Lecture / Pause en fondu flouté', () => {
  it("montre Lecture à l'arrêt, Pause floutée et invisible", () => {
    const { container } = render(<SwapIcon running={false} />);
    expect(icon(container, 'play')).toHaveClass('opacity-100');
    expect(icon(container, 'pause')).toHaveClass('opacity-0', 'blur-[6px]');
  });

  it('échange les deux icônes en gardant les deux montées pour la transition', () => {
    const { container, rerender } = render(<SwapIcon running={false} />);
    rerender(<SwapIcon running />);
    expect(icon(container, 'pause')).toHaveClass('opacity-100');
    expect(icon(container, 'play')).toHaveClass('opacity-0', 'blur-[6px]');
    expect(icon(container, 'play')).toHaveClass('transition-[opacity,filter]');
  });

  it('est utilisée par les deux minuteurs', () => {
    expect(restTimerSource).toContain('<SwapIcon running={isRunning}');
    expect(emomTimerSource).toContain('<SwapIcon running={isRunning}');
  });
});

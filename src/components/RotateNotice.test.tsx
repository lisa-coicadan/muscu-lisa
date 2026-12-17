import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RotateNotice from './RotateNotice';

const css = readFileSync('src/index.css', 'utf8');

describe('RotateNotice', () => {
  it('demande de remettre le téléphone à la verticale', () => {
    render(<RotateNotice />);
    expect(screen.getByText('Remets ton téléphone à la verticale')).toBeInTheDocument();
  });

  it("n'apparaît que sur un téléphone couché (tactile, peu haut)", () => {
    expect(css).toContain('.rotate-notice {\n  display: none;');
    expect(css).toContain('@media (orientation: landscape) and (pointer: coarse) and (max-height: 500px) and (min-width: 560px)');
  });
});

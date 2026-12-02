import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import DevBadge from './DevBadge';

afterEach(() => vi.unstubAllEnvs());

describe('repère de la version d\'essai', () => {
  it('est absent de la version de tout le monde', () => {
    expect(render(<DevBadge />).container).toBeEmptyDOMElement();
  });

  it('s\'affiche dans la version d\'essai sans capter les touchers', () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    render(<DevBadge />);
    expect(screen.getByRole('img', { name: 'Version d\'essai' })).toHaveClass('pointer-events-none');
  });
});

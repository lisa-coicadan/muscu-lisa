import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import StatsSoon from './StatsSoon';

describe('onglet Statistiques suspendu', () => {
  it('annonce la mise à jour', () => {
    render(<StatsSoon />);
    expect(screen.getByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(screen.getByText('À venir : mise à jour en cours…')).toBeInTheDocument();
  });

  it('remplace la page dans la version de tout le monde seulement', () => {
    expect(readFileSync('src/pages/Index.tsx', 'utf-8')).toContain("currentChannel() === 'dev' ? StatsTabNew : StatsSoon");
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import StatsSoon from './StatsSoon';
import { generateDemoData } from '@/lib/demoData';
import { DEFAULT_APP_DATA, type AppData } from '@/lib/types';

vi.mock('./StatsTabClassic', () => ({ default: () => <p>Ancienne page</p> }));

const demo = generateDemoData();
const montre = (partial: Partial<AppData>) =>
  render(<StatsSoon data={{ ...DEFAULT_APP_DATA, ...partial }} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);

describe('onglet Statistiques en attendant la nouvelle page', () => {
  it.each([0, 1])('%i séance : invite à revenir', (n) => {
    montre({ sessions: demo.sessions.slice(0, n), cardioSessions: [] });
    expect(screen.getByText('Reviens ici quand tu auras enregistré plus de séances.')).toBeInTheDocument();
    expect(screen.queryByText('Ancienne page')).not.toBeInTheDocument();
  });

  it('dès 2 séances : l’ancienne page', () => {
    montre({ sessions: demo.sessions.slice(0, 2), cardioSessions: [] });
    expect(screen.getByText('Ancienne page')).toBeInTheDocument();
  });

  it('une séance de muscu et une de cardio comptent pour 2', () => {
    montre({ sessions: demo.sessions.slice(0, 1), cardioSessions: [{ id: 'c' } as never] });
    expect(screen.getByText('Ancienne page')).toBeInTheDocument();
  });

  it('remplace la nouvelle page dans la version de tout le monde seulement', () => {
    expect(readFileSync('src/pages/Index.tsx', 'utf-8')).toContain("currentChannel() === 'dev' ? StatsTabNew : StatsSoon");
  });
});

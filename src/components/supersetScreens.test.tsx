// Un superset se présente comme UN exercice, sans contour rose (choix de Lisa du 22/12/2026) ;
// chaque exercice garde ses chiffres et le total de séries ne change pas.
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SessionDetailView from './SessionDetailView';
import SessionSummary from './SessionSummary';
import SessionHomeList from './SessionHomeList';
import FriendsDemo from './friends/FriendsDemo';
import { DEFAULT_APP_DATA, type SessionLog, type SetLog } from '@/lib/types';

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const set = (exerciseName: string, setNumber: number, reps: number, weight: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId: exerciseName, exerciseName, setNumber, reps, weight, completed: true, supersetGroupId: 'g', ...extra });
const session = (id: string, date: string, w: number): SessionLog => ({
  id, date, workoutTypeId: 'wt1', workoutTypeName: 'Haut', startTime: null, duration: 50, exerciseDifficulty: { Curl: 8 },
  sets: [set('Curl', 1, 10, w), set('Dips lestés', 1, 12, 25), set('Curl', 2, 9, w), set('Dips lestés', 2, 11, 25, { failed: true })],
});
const before = session('s0', '2026-12-10', 10);
const now = session('s1', '2026-12-17', 12);
const rows = (root: HTMLElement) => [...root.querySelectorAll('[data-superset-row]')].map(r => r.textContent);

describe('superset : un seul exercice à l’écran', () => {
  it('récap d’une séance enregistrée', () => {
    const { container } = render(<SessionDetailView session={now} data={{ ...DEFAULT_APP_DATA, sessions: [before, now] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    const title = screen.getByRole('heading', { name: 'Curl + Dips lestés' });
    expect(title.closest('.pj-exo')).not.toHaveAttribute('style');
    expect(container.querySelectorAll('.pj-exo')).toHaveLength(1);
    const card = title.closest('.pj-exo') as HTMLElement;
    expect(rows(card)).toEqual([expect.stringMatching(/^Série 1.*10 × 12 kg \+ 12 × /), expect.stringMatching(/^Série 2Raté.*9 × 12 kg \+ 11 × /)]);
    expect(card).toHaveTextContent(/Superset · 1RM .+ kg \+ .+ kg/);
    expect(card).toHaveTextContent('RPE 8 + –');
    expect(card).toHaveTextContent(/Dernière fois : 10 × 10 kg \+ 12 × /);
    expect(card).toHaveTextContent(/↗ \+20.3% · = Identique vs séance précédente/);
    expect(screen.getByText('Séries').parentElement).toHaveTextContent('Séries4');
  });

  it('écran de fin : une seule ligne, qui s’ouvre sur les tours', () => {
    const { container } = render(<SessionSummary session={now} previousSessions={[before]} onSave={vi.fn()} onBack={vi.fn()} />);
    const line = screen.getByRole('button', { name: /Curl \+ Dips lestés/ });
    expect(line).toHaveTextContent('Superset · 2 séries');
    expect(line).toHaveTextContent('+2kg');
    expect(line).toHaveTextContent('Identique');
    expect(line).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(line);
    expect(line).toHaveAttribute('aria-expanded', 'true');
    expect(rows(container)).toHaveLength(2);
  });

  it('accueil Séance : squat + un superset = 2 exercices', () => {
    const ex = (id: string, extra = {}) => ({ id, name: id, sets: 3, reps: 10, ...extra });
    const type = { id: 'wt1', name: 'Haut', color: '1 1% 1%', exercises: [ex('Squat'), ex('Curl', { supersetGroupId: 'g', supersetRole: 'A' as const }), ex('Dips', { supersetGroupId: 'g', supersetRole: 'B' as const })] };
    render(<SessionHomeList types={[type]} sessions={[]} pastDate={null} simple={false} onStart={vi.fn()} onStartCardio={vi.fn()} />);
    expect(screen.getByText(/2 exercices · /)).toBeInTheDocument();
  });

  it('fil d’amis : les deux noms en titre, sans contour rose', () => {
    render(<FriendsDemo />);
    fireEvent.click(screen.getAllByText('Full body')[0]);
    const card = screen.getByText('Superset').closest('[class*="bg-[#17171d]"]') as HTMLElement;
    expect(card).toHaveTextContent(/^Élévations latérales \+ TricepsSuperset3 × 15 reps à 10 kgHaltères3 × 12 reps à 25 kgPoulie$/);
    expect(card.className).not.toMatch(/primary/);
  });
});

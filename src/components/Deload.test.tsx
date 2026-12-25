import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import DeloadCard from './DeloadCard';
import DeloadPage from './DeloadPage';
import { AppData, DEFAULT_APP_DATA, SessionLog } from '@/lib/types';

const NOW = new Date('2026-12-23T12:00:00');
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString().slice(0, 10);
const done = (days: number, extra: Partial<SessionLog> = {}): SessionLog =>
  ({ id: `s${days}`, date: ago(days), workoutTypeId: 'a', workoutTypeName: 'Haut', sets: [], startTime: 1, ...extra });
const weeks = (n: number, extra?: Partial<SessionLog>) => Array.from({ length: n }, (_, i) => done((i + 1) * 7, extra));
const base: AppData = {
  ...DEFAULT_APP_DATA, experienceMode: 'complete', programs: [], activeProgramId: undefined,
  workoutTypes: [
    { id: 'a', name: 'Haut', color: '0 0% 0%', exercises: [{ id: 'x', name: 'Développé couché', sets: 4, reps: 8, weight: 60 }] },
    { id: 'b', name: 'Bas', color: '0 0% 0%', exercises: [] },
  ],
};

let current: AppData;
const show = (Screen: typeof DeloadCard, data: Partial<AppData>) => {
  const App = () => {
    const [state, setState] = useState<AppData>({ ...base, ...data });
    current = state;
    return <Screen data={state} onUpdateData={partial => setState(s => ({ ...s, ...partial }))} />;
  };
  return render(<App />);
};
const after = () => {
  const value = document.querySelector('.deload-values b')!;
  return [value.textContent, [...value.querySelectorAll('.text-warning')].map(e => e.textContent)];
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
afterEach(() => vi.useRealTimers());

describe('Carte deload de Séance', () => {
  it('absente avant la 8e semaine, et en mode Simple', () => {
    const { unmount } = show(DeloadCard, { sessions: weeks(6) });
    expect(screen.queryByRole('region', { name: 'Semaine de deload' })).not.toBeInTheDocument();
    unmount();
    show(DeloadCard, { sessions: weeks(7), experienceMode: 'simple' });
    expect(screen.queryByRole('region', { name: 'Semaine de deload' })).not.toBeInTheDocument();
  });

  it('se déplie sur le choix conseillé, et garde le choix fait au départ', () => {
    show(DeloadCard, { sessions: weeks(7) });
    const head = screen.getByRole('button', { name: /Conseillée cette semaine/ });
    expect(head).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'true');
    // D'abord pourquoi (effort et forme), sans aucun choix ; « Commencer » les montre.
    expect(screen.getByText('Semaine 8 sur 8.')).toBeInTheDocument();
    expect(screen.getByText('RPE moyen sur 2 semaines')).toBeInTheDocument();
    expect(screen.getByText('Tes 5 dernières séances')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Les deux' })).not.toBeInTheDocument();
    click('Commencer le deload');
    expect(current.deload?.active).toBeUndefined();
    expect(screen.queryByText('RPE moyen sur 2 semaines')).not.toBeInTheDocument();
    // Le choix conseillé est déjà fait, et reste modifiable.
    expect(screen.getByRole('button', { name: 'Les deux' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Nettement moins' })).toHaveAttribute('aria-pressed', 'true');
    // En jaune après la flèche : seulement ce qui baisse.
    expect(after()).toEqual(['2 × 52,5 kg', ['2', '52,5 kg']]);
    click('Charges');
    click('Un peu moins');
    expect(after()).toEqual(['4 × 55 kg', ['55 kg']]);
    click('Séries');
    expect(after()).toEqual(['3 × 60 kg', ['3']]);
    click('Charges');
    click('Valider');
    expect(current.deload?.active).toMatchObject({ type: 'charges', intensity: 'light', pendingWorkoutTypeIds: ['a', 'b'], expiresAt: '2027-01-05' });
    expect(screen.queryByRole('region', { name: 'Semaine de deload' })).not.toBeInTheDocument();
  });

  it('se referme en plein mouvement', () => {
    show(DeloadCard, { sessions: weeks(7) });
    const head = screen.getByRole('button', { name: /Conseillée cette semaine/ });
    fireEvent.click(head);
    act(() => { vi.advanceTimersByTime(80); });
    fireEvent.click(head);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(head).toHaveAttribute('aria-expanded', 'false');
  });

  it('« Pas besoin » puis « Annuler » : la carte revient', () => {
    show(DeloadCard, { sessions: weeks(7) });
    click('Pas besoin');
    expect(current.deload?.lastDeloadCompletedAt).toBe('2026-12-23');
    click('Annuler');
    expect(current.deload).toBe(base.deload);
    expect(screen.getByRole('region', { name: 'Semaine de deload' })).toBeInTheDocument();
  });

  it('plus tôt : dit pourquoi', () => {
    show(DeloadCard, { sessions: weeks(5, { feeling: 1 }) });
    expect(screen.getByText('Fatigue élevée')).toBeInTheDocument();
    expect(screen.getByText('Semaine 6 sur 8. Proposé plus tôt à cause de ta fatigue.')).toBeInTheDocument();
    expect(screen.getByText('5 faibles sur 5')).toBeInTheDocument();
  });

  it('en 7e semaine avec de la fatigue : même numéro que la page, et la vraie raison', () => {
    const sessions = weeks(6, { feeling: 1 });
    const { unmount } = show(DeloadCard, { sessions });
    expect(screen.getByText('Fatigue élevée')).toBeInTheDocument();
    expect(screen.getByText('Semaine 7 sur 8. Proposé plus tôt à cause de ta fatigue.')).toBeInTheDocument();
    unmount();
    show(DeloadPage, { sessions });
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Proposé plus tôt à cause de ta fatigue')).toBeInTheDocument();
  });

  it('« Annuler » dans les choix revient aux raisons, sans rien commencer', () => {
    show(DeloadCard, { sessions: weeks(7) });
    click('Commencer le deload');
    click('Séries');
    click('Annuler');
    expect(current.deload?.active).toBeUndefined();
    expect(screen.getByText('RPE moyen sur 2 semaines')).toBeInTheDocument();
    click('Commencer le deload');
    expect(screen.getByRole('button', { name: 'Les deux' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Page Semaine de deload', () => {
  it('tout va bien : la semaine, la date prévue et les signaux', () => {
    show(DeloadPage, { sessions: weeks(4) });
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Prochain deload vers le 11 janvier')).toBeInTheDocument();
    expect(screen.getAllByText('Aucune note')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Commencer le deload' })).not.toBeInTheDocument();
  });

  it('dit depuis quand les semaines sont comptées, pas la date d’une vieille séance allégée', () => {
    show(DeloadPage, { sessions: [...weeks(3), done(140, { isDeload: true })], deload: { lastDeloadCompletedAt: '2026-11-20' } });
    expect(screen.getByText('Semaines comptées depuis le 20 novembre')).toBeInTheDocument();
    expect(screen.queryByText(/Dernière séance en deload/)).not.toBeInTheDocument();
  });

  it('« Fatigue » est écrit sur chaque barre jaune ; rien sans séance fatiguée', () => {
    const { container, unmount } = show(DeloadPage, { sessions: [done(1), done(2, { feeling: 1 }), done(3, { feeling: 2 }), done(4), done(5)] });
    expect([...container.querySelectorAll('.deload-dots i')].map(b => [b.className, b.textContent])).toEqual([['', ''], ['', ''], ['weak', 'Fatigue'], ['weak', 'Fatigue'], ['', '']]);
    expect(screen.getByText('Tes 5 dernières séances')).toBeInTheDocument();
    unmount();
    show(DeloadPage, { sessions: weeks(4) });
    expect(screen.getByText('RPE moyen sur 2 semaines')).toBeInTheDocument();
    expect(screen.queryByText(/Zone jaune/)).not.toBeInTheDocument();
    expect(screen.queryByText('Fatigue')).not.toBeInTheDocument();
  });

  it('conseillée, repoussée : annonce la date choisie', () => {
    show(DeloadPage, { sessions: weeks(7) });
    expect(screen.getByText("C'est le moment de ton deload")).toBeInTheDocument();
    click('Dans une semaine');
    expect(screen.getByText('Prochain deload vers le 30 décembre')).toBeInTheDocument();
  });

  it('« Commencer maintenant » demande d’abord quel deload, avant de pouvoir commencer', () => {
    show(DeloadPage, { sessions: weeks(4) });
    click('Commencer maintenant');
    expect(current.deload?.active).toBeUndefined();
    click('Charges');
    click('Annuler');
    expect(screen.getByText(/Prochain deload vers le/)).toBeInTheDocument();
    click('Commencer maintenant');
    // Un choix abandonné n'est pas gardé : on repart du conseil.
    expect(screen.getByRole('button', { name: 'Les deux' })).toHaveAttribute('aria-pressed', 'true');
    click('Séries');
    click('Un peu moins');
    click('Valider');
    expect(current.deload?.active).toMatchObject({ type: 'volume', intensity: 'light' });
  });

  it('conseillée : montre d’abord le choix, déjà fait sur « Les deux » et « Nettement moins »', () => {
    show(DeloadPage, { sessions: weeks(7) });
    click('Commencer le deload');
    expect(current.deload?.active).toBeUndefined();
    click('Valider');
    expect(current.deload?.active).toMatchObject({ type: 'both', intensity: 'medium' });
  });

  it('en cours : les séances faites et restantes, réglable, puis arrêté', () => {
    const active = { type: 'both' as const, intensity: 'medium' as const, pendingWorkoutTypeIds: ['b'], acceptedAt: ago(2), expiresAt: '2027-01-03' };
    show(DeloadPage, { sessions: [...weeks(7), done(1, { isDeload: true })], deload: { active } });
    expect(screen.getByText('Encore 1 séance en deload')).toBeInTheDocument();
    expect(screen.getByText('Fin au plus tard le 3 janvier')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Faite' })).toBeInTheDocument();
    click('Séries');
    expect(current.deload?.active?.type).toBe('volume');
    expect(screen.getByRole('button', { name: 'Arrêter le deload' })).toHaveClass('danger');
    click('Arrêter le deload');
    expect(current.deload?.active).toBeUndefined();
    expect(screen.getByText(/Prochain deload vers le/)).toBeInTheDocument();
  });
});

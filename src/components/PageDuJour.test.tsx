import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import SessionDetailView from './SessionDetailView';
import CardioDetailView from './CardioDetailView';
import { DEFAULT_APP_DATA, SessionLog, AppData } from '@/lib/types';
import { getLevel } from '@/lib/strengthStandards';
import { computeBodyweightAdjustedE1RM } from '@/lib/tonnage';

const today = new Date().toISOString().split('T')[0];
const push = (id: string, weight = 40, date = today): SessionLog => ({
  id, date, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 0, duration: 60,
  sets: [{ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: 1, reps: 8, weight, completed: true }],
});
const showCal = (extra: Partial<AppData>) => {
  render(<CalendarTab data={{ ...DEFAULT_APP_DATA, ...extra }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateData={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /aujourd'hui/i }));
};

describe('Page du jour', () => {
  it('une seule séance : ouvre directement son récap', () => {
    showCal({ sessions: [push('a')] });
    expect(screen.getByRole('heading', { name: 'Push' })).toBeInTheDocument();
    expect(screen.getByText('Tonnage')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modifier la séance' })).toBeInTheDocument();
  });

  it('récap d’une séance : durée en heures, y compris quand on la modifie', () => {
    showCal({ sessions: [{ ...push('a'), duration: 81 }] });
    expect(screen.getByText('Durée').nextSibling).toHaveTextContent('1h 21min');
    fireEvent.click(screen.getByRole('button', { name: 'Modifier la séance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Plus 5 minutes' }));
    expect(screen.getByText('1h 26min')).toBeInTheDocument();
  });

  it('une seule séance : « Ajouter une séance ce jour » reste possible', () => {
    showCal({ sessions: [push('a')] });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une autre séance ce jour' }));
    expect(screen.getByRole('button', { name: /Cardio/ })).toBeInTheDocument();
  });

  it('plusieurs séances : liste, avec durée totale muscu + cardio et tonnage muscu seul', () => {
    showCal({
      sessions: [push('a', 40), push('b', 50)],
      cardioSessions: [{ id: 'c', date: today, activityType: 'Vélo', durationMinutes: 30 }],
    });
    expect(screen.getByText('Durée totale').nextSibling).toHaveTextContent('2h 30min');
    // Chaque séance de la liste est écrite de la même façon.
    expect(screen.getAllByText(/^1h · /)).toHaveLength(2);
    // 8 × 40 + 8 × 50 = 720 kg, le cardio n'y compte pas
    expect(screen.getByText('Tonnage musculation').nextSibling).toHaveTextContent('720');
  });

  it('que du cardio : durée, distance et allure, sans tonnage ni nombre de séances', () => {
    showCal({ cardioSessions: [{ id: 'c', date: today, activityType: 'Natation', durationMinutes: 30, distanceKm: 1 }] });
    expect(screen.getByText('Durée').nextSibling).toHaveTextContent('30 min');
    expect(screen.getByText('Distance').nextSibling).toHaveTextContent('1000 m');
    expect(screen.getByText('Allure').nextSibling).toHaveTextContent('3min00/100 m');
    expect(screen.queryByText('Tonnage musculation')).toBeNull();
    expect(screen.queryByText('Séances')).toBeNull();
  });

  it('deux sports le même jour : distance additionnée, mais pas d\'allure mélangée', () => {
    showCal({ cardioSessions: [
      { id: 'c', date: today, activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5 },
      { id: 'd', date: today, activityType: 'Vélo', durationMinutes: 60, distanceKm: 20 },
    ] });
    expect(screen.getByText('Distance').nextSibling).toHaveTextContent('25 km');
    expect(screen.queryByText('Allure')).toBeNull();
  });
});

describe('Récap : bandeau de comparaison et boutons', () => {
  const sq = (id: string, date: string, weight: number, reps: number, nb = 1): SessionLog => ({
    id, date, workoutTypeId: 'wt1', workoutTypeName: 'Push', startTime: 0, duration: 60,
    sets: Array.from({ length: nb }, (_, i) => ({ exerciseId: 'ex1', exerciseName: 'Développé couché', setNumber: i + 1, reps, weight, completed: true })),
  });
  const show = (prev: SessionLog, cur: SessionLog) => render(<SessionDetailView session={cur} data={{ ...DEFAULT_APP_DATA, sessions: [prev, cur] }} onClose={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} onAddAnother={vi.fn()} />);

  it('le 1RM pèse plus que le tonnage : −6 % de 1RM avec +2,5 % de tonnage = en dessous', () => {
    // 1RM −6,2 % mais plus de séries : tonnage en hausse
    show(sq('p', '2026-03-01', 100, 5, 40), sq('c', '2026-03-08', 94, 5, 44));
    expect(screen.getByText('↘ En dessous de la précédente')).toBeInTheDocument();
  });

  it('volume et 1RM sont colorés : vert quand ça monte, rouge quand ça baisse', () => {
    show(sq('p', '2026-03-01', 100, 5, 40), sq('c', '2026-03-08', 94, 5, 44));
    expect(screen.getByText(/^Volume \+/)).toHaveStyle({ color: 'hsl(var(--success))' });
    expect(screen.getByText(/^1RM moy\. -/)).toHaveStyle({ color: 'hsl(var(--destructive))' });
  });

  it('« Modifier » est en bas, pas en haut ; le haut ne garde que Partager', () => {
    show(sq('p', '2026-03-01', 100, 5), sq('c', '2026-03-08', 100, 5));
    expect(screen.getByRole('button', { name: 'Partager le récap' })).toBeInTheDocument();
    const edit = screen.getByRole('button', { name: 'Modifier la séance' });
    expect(edit).toHaveClass('pj-btn');
    // « Modifier » est au-dessus de « Ajouter une autre séance ce jour »
    expect(edit.compareDocumentPosition(screen.getByRole('button', { name: 'Ajouter une autre séance ce jour' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ajouter une autre séance ce jour' })).toHaveClass('pj-btn', 'btn-neon');
  });

  it('la forme : le niveau d’abord, les raisons dessous en petit gris', () => {
    const cur = { ...sq('c', '2026-03-08', 100, 5), feeling: 4 as const, feelingReasons: ['moral' as const] };
    show(sq('p', '2026-03-01', 100, 5), cur);
    expect(screen.getByText('En forme')).toBeInTheDocument();
    expect(screen.getByText('Moral')).toHaveClass('text-muted-foreground');
  });
});

describe('Modifier une séance passée', () => {
  const open = (session = push('a'), data: Partial<AppData> = {}) => {
    const onUpdate = vi.fn();
    render(<SessionDetailView session={session} data={{ ...DEFAULT_APP_DATA, sessions: [session], ...data }} onClose={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier la séance' }));
    return onUpdate;
  };

  it('met le nom de la séance en grand', () => {
    open();
    // Le récap reste sous la page de modification (on le voit en glissant pour revenir).
    const titles = screen.getAllByRole('heading', { name: 'Push' });
    expect(titles).toHaveLength(2);
    expect(titles[1]).toHaveClass('pj-big');
    expect(screen.queryByText(/Pas de chrono/)).not.toBeInTheDocument();
  });

  it('une seule page défile : le récap dessous est figé, puis libéré', () => {
    open();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(document.body.style.overflow).toBe('');
  });

  it('laisse la place de la barre d\'onglets sous « Enregistrer », pour lire la note jusqu\'au bout', () => {
    open();
    const save = screen.getByRole('button', { name: 'Enregistrer' });
    expect(save.parentElement!.nextElementSibling).toBe(screen.getByTestId('edit-bottom-space'));
  });

  it('la légende pour les amis et la note perso se modifient, chacune de son côté', () => {
    const onUpdate = open({ ...push('a'), friendCaption: 'Avant', notes: 'Épaule fragile' });
    expect(screen.getByLabelText('Légende pour les amis')).toHaveValue('Avant');
    expect(screen.getByLabelText(/Ma note/)).toHaveValue('Épaule fragile');
    fireEvent.change(screen.getByLabelText('Légende pour les amis'), { target: { value: ' Enfin les 80 ' } });
    fireEvent.change(screen.getByLabelText(/Ma note/), { target: { value: 'Mieux dormi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onUpdate.mock.calls[0][0]).toMatchObject({ friendCaption: 'Enfin les 80', notes: 'Mieux dormi' });
  });

  it('vider la légende la retire, et quitter après l\'avoir changée demande confirmation', () => {
    const onUpdate = open({ ...push('a'), friendCaption: 'Avant' });
    fireEvent.change(screen.getByLabelText('Légende pour les amis'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer à modifier' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onUpdate.mock.calls[0][0].friendCaption).toBeUndefined();
  });

  it('la date se choisit avec le calendrier de base du téléphone', () => {
    const onUpdate = open(push('a', 40, '2026-03-10'));
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-12' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(onUpdate.mock.calls[0][0].date).toBe('2026-03-12');
  });

  it('choisir une méthode ouvre le pop-up du Training Max, comme dans les Réglages', () => {
    const onUpdate = open();
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cluster' }));
    expect(screen.getByRole('dialog', { name: /Méthode de Développé couché/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Training Max : Développé couché'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }));
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    const saved = onUpdate.mock.calls[0][0];
    expect(saved.sets[0].methodUsed).toBe('cluster');
    expect(saved.methodSettings.ex1).toMatchObject({ type: 'cluster', trainingMax: 100 });
  });

  it('le menu ⋯ est celui des Réglages : matériel, unilatéral, drop set, méthodes, reps / au temps, supprimer', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    ['Unilatéral', 'Drop set', '5/3/1', 'Cluster', 'EMOM', 'Reps', 'Sec', 'Supprimer l’exercice']
      .forEach(t => expect(screen.getByRole(t === 'Reps' || t === 'Sec' ? 'radio' : 'button', { name: new RegExp(t) })).toBeInTheDocument());
    expect(screen.queryByText(/Détails des séries/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Max de reps/ })).not.toBeInTheDocument();
  });

  it('« Au temps » change l’unité de la série en « sec »', () => {
    open();
    expect(screen.getByLabelText(/Répétitions série 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sec' }));
    expect(screen.getByLabelText(/Secondes série 1/)).toBeInTheDocument();
  });

  it('la corbeille rouge retire la série avec une petite animation', () => {
    vi.useFakeTimers();
    try {
      const onUpdate = open();
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter une série' }));
      fireEvent.click(screen.getAllByRole('button', { name: /Supprimer la série 2/ })[0]);
      expect(screen.getByLabelText(/Poids série 2/).closest('.row-leaving')).not.toBeNull();
      act(() => { vi.advanceTimersByTime(400); });
      expect(screen.queryByLabelText(/Poids série 2/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
      expect(onUpdate.mock.calls[0][0].sets).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });

  it('sans toucher à la méthode, rien n’est ajouté', () => {
    const onUpdate = open();
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    expect(onUpdate.mock.calls[0][0].sets[0].methodUsed).toBeUndefined();
  });

  it('baisser une charge baisse le niveau lu ensuite dans les données (rien n’est stocké)', () => {
    const squat = (w: number): SessionLog => ({
      ...push('s'), sets: [{ exerciseId: 'sq', exerciseName: 'Squat', setNumber: 1, reps: 1, weight: w, completed: true }],
    });
    const level = (w: number) => getLevel('F', 'Squat', computeBodyweightAdjustedE1RM(squat(w).sets[0], 60), 60);
    expect(level(120)).not.toEqual(level(40));
  });
});

it('course de la montre : mention Garmin et fréquence cardiaque, absentes d’une course notée à la main', () => {
  const run = { id: 'garmin-1', date: '2026-12-10', activityType: 'Course à pied' as const, durationMinutes: 30, distanceKm: 5 };
  const props = { data: DEFAULT_APP_DATA, backLabel: 'Calendrier', onClose: vi.fn(), onUpdate: vi.fn(), onAddAnother: vi.fn() };
  const { unmount } = render(<CardioDetailView {...props} cardio={{ ...run, source: 'garmin', avgHr: 151, maxHr: 173 }} />);
  expect(screen.getByText(/montre Garmin/)).toBeInTheDocument();
  expect(screen.getByText('151 bpm')).toBeInTheDocument();
  expect(screen.getByText('en moyenne · 173 au maximum')).toBeInTheDocument();
  unmount();
  render(<CardioDetailView {...props} cardio={run} />);
  expect(screen.queryByText(/Garmin|bpm/)).toBeNull();
});

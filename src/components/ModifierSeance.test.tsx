import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CalendarTab from './CalendarTab';
import SessionDetailView from './SessionDetailView';
import { todayIso } from '@/lib/today';
import { AppData, CardioSession, DEFAULT_APP_DATA, SessionLog, SetLog } from '@/lib/types';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const today = todayIso();
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('Calendrier : une séance cardio s’ouvre comme une séance de muscu', () => {
  const run = (over: Partial<CardioSession> = {}): CardioSession => ({ id: 'c', date: today, activityType: 'Course à pied', durationMinutes: 30, distanceKm: 5, ...over });
  const show = (cardioSessions: CardioSession[], extra: Partial<AppData> = {}) => {
    const save = vi.fn(), del = vi.fn();
    render(<CalendarTab data={{ ...DEFAULT_APP_DATA, cardioSessions, ...extra }} onDaySelect={vi.fn()} onUpdateSession={vi.fn()} onUpdateCardioSession={save} onDeleteCardioSession={del} onUpdateData={vi.fn()} />);
    click(/aujourd'hui/i);
    return { save, del };
  };

  it('récap en pleine page : durée, distance, allure, forme, légende et note', () => {
    show([run({ feeling: 4, friendCaption: 'Footing du soir', notes: 'Genou à surveiller' })]);
    expect(screen.getByRole('heading', { name: 'Course à pied' })).toBeInTheDocument();
    ['Durée', 'Distance', 'Allure', '5 km', 'En forme', 'Footing du soir', 'Genou à surveiller'].forEach(t => expect(screen.getByText(t)).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('se compare à la sortie d’avant, jamais à une plus récente', () => {
    show([run(), run({ id: 'avant', date: '2026-01-05', durationMinutes: 33 }), run({ id: 'apres', date: '2099-01-01', durationMinutes: 20 })]);
    expect(screen.getByText(/9 % plus rapide que la dernière fois/)).toBeInTheDocument();
  });

  it('se modifie : type, distance, légende et note ; la durée non touchée ne bouge pas', () => {
    const { save } = show([run({ durationMinutes: 31.3333333 })]);
    click('Modifier la séance');
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '5,4' } });
    fireEvent.change(screen.getByLabelText('Légende pour les amis'), { target: { value: 'Au soleil' } });
    fireEvent.change(screen.getByLabelText(/Ma note/), { target: { value: 'Facile' } });
    click('Enregistrer');
    expect(save.mock.calls[0][0]).toMatchObject({ distanceKm: 5.4, durationMinutes: 31.3333333, friendCaption: 'Au soleil', notes: 'Facile' });
  });

  it('la durée se change avec les molettes', () => {
    const { save } = show([run()]);
    click('Modifier la séance');
    click(/^Durée/);
    fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '42' } });
    click('Enregistrer');
    expect(save.mock.calls[0][0].durationMinutes).toBe(42);
  });

  it('quitter avec un changement demande confirmation, sans changement non', () => {
    const { save } = show([run()]);
    click('Modifier la séance');
    click('Annuler');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    click('Modifier la séance');
    fireEvent.change(screen.getByLabelText('Distance (km)'), { target: { value: '9' } });
    click('Annuler');
    click('Quitter sans enregistrer');
    expect(screen.getByText('5 km')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('« Supprimer » est en bas du récap et demande confirmation', () => {
    const { del } = show([run()]);
    click('Supprimer la séance');
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Supprimer' }));
    expect(del).toHaveBeenCalledWith('c');
  });

  it('plusieurs activités ce jour-là : la liste, puis le récap touché, puis retour à la liste', () => {
    show([run(), run({ id: 'v', activityType: 'Vélo', distanceKm: 20 })]);
    click(/Vélo/);
    expect(screen.getByRole('heading', { name: 'Vélo' })).toBeInTheDocument();
    click('Retour, Retour');
    expect(screen.getByRole('button', { name: /Course à pied/ })).toBeInTheDocument();
  });
});

describe('Modifier une séance de muscu', () => {
  const set = (id: string, name: string, n: number, over: Partial<SetLog> = {}): SetLog => ({ exerciseId: id, exerciseName: name, setNumber: n, reps: 10, weight: 40, completed: true, ...over });
  const base: SessionLog = {
    id: 's', date: '2026-12-10', workoutTypeId: 'w', workoutTypeName: 'Push', startTime: 2, duration: 60,
    sets: [set('a', 'Développé couché', 1), set('a', 'Développé couché', 2), set('b', 'Élévations latérales', 1), set('c', 'Extension triceps', 1), set('c', 'Extension triceps', 2)],
  };
  const open = (sets = base.sets, extra: Partial<AppData> = {}) => {
    const onUpdate = vi.fn();
    const session = { ...base, sets };
    render(<SessionDetailView session={session} data={{ ...DEFAULT_APP_DATA, ...extra, sessions: [session, ...(extra.sessions ?? [])] }} onClose={vi.fn()} onUpdate={onUpdate} />);
    click('Modifier la séance');
    return () => { click('Enregistrer'); return onUpdate.mock.calls[0][0].sets as SetLog[]; };
  };
  const paired = [set('b', 'Élévations latérales', 1, { supersetGroupId: 'g', supersetRole: 'A' }), set('b', 'Élévations latérales', 2, { supersetGroupId: 'g', supersetRole: 'A' }), set('c', 'Extension triceps', 1, { supersetGroupId: 'g', supersetRole: 'B' })];

  it('un seul exercice ouvert à la fois, les autres sur une ligne', async () => {
    open();
    expect(screen.getByLabelText('Poids série 1, Développé couché')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir Extension triceps' })).toHaveTextContent('2 × 10');
    click('Ouvrir Extension triceps');
    expect(screen.getByLabelText('Poids série 1, Extension triceps')).toBeInTheDocument();
    // L'autre se replie en glissant, puis disparaît ; retoucher le nom referme.
    await waitFor(() => expect(screen.queryByLabelText('Poids série 1, Développé couché')).not.toBeInTheDocument());
    click('Refermer Extension triceps');
    await waitFor(() => expect(screen.queryByLabelText('Poids série 1, Extension triceps')).not.toBeInTheDocument());
  });

  it('la ligne touchée reste à sa place pendant que l’autre se replie', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'cancelAnimationFrame'] });
    try {
      open();
      const row = screen.getByRole('button', { name: 'Ouvrir Extension triceps' });
      const page = row.closest<HTMLElement>('.overflow-y-auto')!;
      let above = 500; // hauteur de ce qui est au-dessus : elle fond pendant l'animation
      page.scrollTop = 300;
      row.closest<HTMLElement>('.pj-exo')!.getBoundingClientRect = () => ({ top: above - page.scrollTop }) as DOMRect;
      fireEvent.click(row);
      above = 420;
      act(() => { vi.advanceTimersByTime(50); });
      expect(above - page.scrollTop).toBe(200);
    } finally { vi.useRealTimers(); }
  });

  it('un filet sépare l’échauffement des séries de travail, une seule fois', () => {
    open();
    expect(document.querySelectorAll('[data-after-warmup]')).toHaveLength(0);
    click('Échauffement');
    expect(document.querySelectorAll('[data-after-warmup]')).toHaveLength(1);
  });

  it('une valeur tapée est gardée quand on replie l’exercice', () => {
    const save = open();
    fireEvent.change(screen.getByLabelText('Poids série 1, Développé couché'), { target: { value: '42,5' } });
    click('Ouvrir Extension triceps');
    expect(save()[0].weight).toBe(42.5);
  });

  it('le matériel se change sur la carte, pour toutes les séries', () => {
    const save = open();
    click('Matériel de Développé couché, choisir');
    click('Haltères');
    expect(save().slice(0, 2).map(s => s.equipment)).toEqual(['halteres', 'halteres']);
  });

  it('« Échauffement » ajoute la montée avant les séries, puis un palier de plus', () => {
    const save = open();
    click('Échauffement');
    const first = screen.getAllByText('É').length;
    click('Échauffement');
    expect(screen.getAllByText('É')).toHaveLength(first + 1);
    const sets = save();
    expect(sets.slice(0, first + 1).every(s => s.isWarmup && s.completed && s.exerciseId === 'a')).toBe(true);
    expect(sets[first + 1]).toMatchObject({ weight: 40, reps: 10 });
    expect(sets[first + 1].isWarmup).toBeFalsy();
  });

  it('échauffement et série ajoutés gardent la méthode et le matériel de la séance', () => {
    const save = open([set('a', 'Développé couché', 1, { methodUsed: 'cluster', equipment: 'barre' })]);
    click('Échauffement');
    click('Ajouter une série');
    expect(save().every(s => s.methodUsed === 'cluster' && s.equipment === 'barre')).toBe(true);
  });

  it('un superset tient sur une carte ; ajouter une série en ajoute une de chaque côté', () => {
    const save = open(paired);
    const card = screen.getByRole('group', { name: 'Élévations latérales + Extension triceps' });
    expect(within(card).getAllByText(/^Série/)).toHaveLength(2);
    fireEvent.click(within(card).getByRole('button', { name: 'Ajouter une série à Extension triceps' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Ajouter une série' }));
    const sets = save();
    expect(sets.map(s => s.exerciseId).join('')).toBe('bbbccc');
    expect(sets.every(s => s.supersetGroupId === 'g')).toBe(true);
  });

  it('« Délier » rend deux exercices simples ; supprimer l’un délie l’autre', () => {
    const save = open(paired);
    click('Délier le superset Élévations latérales + Extension triceps');
    expect(screen.getByRole('button', { name: 'Ouvrir Extension triceps' })).toBeInTheDocument();
    expect(save().some(s => s.supersetGroupId)).toBe(false);
  });

  it('associer deux exercices éloignés les rapproche dans la séance', () => {
    const save = open();
    click('Options de Développé couché');
    click(/Superset avec/);
    click('Extension triceps');
    expect(screen.getByRole('group', { name: 'Développé couché + Extension triceps' })).toBeInTheDocument();
    expect(save().map(s => s.exerciseId).join('')).toBe('aaccb');
  });

  it('un exercice ajouté se cherche et reprend sa dernière fois', () => {
    const before: SessionLog = { ...base, id: 'p', date: '2026-12-01', workoutTypeName: 'Pull', sets: [1, 2, 3].map(n => set('z', 'Curl pupitre', n, { weight: 20, reps: 8 })) };
    const save = open(base.sets, { sessions: [before] });
    click('Ajouter un exercice');
    fireEvent.change(screen.getByLabelText('Exercice'), { target: { value: 'curl' } });
    click(/^Curl pupitre/);
    expect(screen.getByLabelText('Poids série 3, Curl pupitre')).toHaveValue('20');
    expect(save().filter(s => s.exerciseName === 'Curl pupitre').map(s => s.reps)).toEqual([8, 8, 8]);
  });

  it('renoncer à l’ajout ne laisse aucun exercice sans nom', () => {
    const save = open();
    click('Ajouter un exercice');
    click('Supprimer cet exercice');
    expect(save()).toHaveLength(5);
  });

  it('la légende pour les amis se lit dans le récap', () => {
    render(<SessionDetailView session={{ ...base, friendCaption: 'Enfin les 80' }} data={{ ...DEFAULT_APP_DATA, sessions: [base] }} onClose={vi.fn()} onUpdate={vi.fn()} />);
    expect(screen.getByText('Enfin les 80')).toBeInTheDocument();
  });
});

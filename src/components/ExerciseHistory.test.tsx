import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import ExerciseHistory from './ExerciseHistory';
import { getFranceRecord } from '@/lib/strengthStandards';
import { AppData, DEFAULT_APP_DATA, SessionLog, SetLog, WorkoutType } from '@/lib/types';

const set = (exerciseId: string, exerciseName: string, weight: number, reps: number, extra: Partial<SetLog> = {}): SetLog =>
  ({ exerciseId, exerciseName, setNumber: 1, weight, reps, completed: true, ...extra });
const session = (sets: SetLog[]): SessionLog =>
  ({ id: 's1', date: '2026-09-01', workoutTypeId: 't1', workoutTypeName: 'Push', startTime: 1788278400000, sets });

const show = (exerciseName: string, data: Partial<AppData>) =>
  render(<ExerciseHistory exerciseName={exerciseName} data={{ ...DEFAULT_APP_DATA, ...data }} onUpdateData={vi.fn()} onClose={vi.fn()} />);

// Les boutons qui ouvrent une séance (les étiquettes d'équipement portent aussi aria-expanded).
const rowToggles = (expanded = false) => screen.getAllByRole('button', { expanded }).filter(b => b.hasAttribute('data-session-toggle'));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('Historique — une tentative ratée ne compte pas comme record', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([
      set('b', 'Développé couché', 40, 1, { isTestMax: true }),
      set('b', 'Développé couché', 57.5, 1, { isTestMax: true, failed: true }),
    ])],
  };

  it('garde la barre réussie comme record et comme base du niveau', () => {
    show('Développé couché', data);
    expect(screen.getByLabelText('Record')).toHaveTextContent('40kg');
    expect(screen.getByLabelText('Record')).toHaveTextContent('Meilleure série : 1 × 40 kg');
    tab('Records');
    const withFailed = screen.getByLabelText('Niveau').textContent;
    cleanup();
    // Même niveau que sans la tentative ratée.
    show('Développé couché', { ...data, sessions: [session([set('b', 'Développé couché', 40, 1, { isTestMax: true })])] });
    tab('Records');
    expect(screen.getByLabelText('Niveau').textContent).toBe(withFailed);
  });

  it('laisse la tentative visible dans l’historique, marquée « Raté »', () => {
    show('Développé couché', data);
    tab('Historique');
    // Ligne fermée : un résumé, la tentative ratée est comptée à part et n'est pas « la meilleure ».
    expect(screen.getByText(/2 séries/)).toHaveTextContent('2 séries · meilleure 1×40 · 1 raté');
    // Ligne ouverte : chaque série, la ratée marquée.
    fireEvent.click(screen.getByRole('button', { name: /sept/ }));
    expect(screen.getByText(/1 × 57\.5 kg/)).toBeInTheDocument();
    expect(screen.getAllByText('Raté')).toHaveLength(1);
  });

  it('n’affiche aucun record quand la seule tentative est ratée', () => {
    show('Développé couché', { sessions: [session([set('b', 'Développé couché', 57.5, 1, { failed: true })])] });
    expect(screen.queryByLabelText('Record')).not.toBeInTheDocument();
  });
});

describe('Historique — l’étiquette de méthode suit l’exercice, pas son nom', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
    { id: 't2', name: 'B', color: '0 0% 0%', exercises: [{ id: 'libre', name: 'Tractions lestées', sets: 3, reps: 5 }] },
  ];

  it('n’étiquette pas « EMOM » les séries de l’exercice classique du même nom', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('libre', 'Tractions lestées', 5, 5)])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('étiquette toujours les séries de l’exercice en EMOM', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 2)])] });
    tab('Historique');
    expect(screen.getByText('EMOM')).toBeInTheDocument();
  });
});

describe('Historique — niveau et record de France', () => {
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [session([set('b', 'Développé couché', 55, 1)])],
  };
  it('met le niveau en grand dans Records, sur la carte de son record', () => {
    show('Développé couché', data);
    expect(screen.queryByLabelText('Niveau')).not.toBeInTheDocument(); // plus dans Historique
    tab('Progression');
    expect(screen.queryByLabelText('Niveau')).not.toBeInTheDocument();
    tab('Records');
    const card = screen.getByLabelText('Niveau');
    expect(card).toHaveTextContent(/Niveau\s*\S+.*Record de France/);
    expect(within(card).getByRole('article', { name: 'Record · Barre' })).toHaveTextContent(/1 × 55 kg.*Élite à 58 kg/);
  });

  it('reste court : niveau, phrase en vert, record, puis détenteur et année à la ligne', () => {
    show('Développé couché', data);
    tab('Records');
    const card = screen.getByLabelText('Niveau');
    expect(card.querySelector('.text-success')).toHaveTextContent('Le fruit de plusieurs années');
    const record = getFranceRecord('F', 60, 'Développé couché')!;
    expect(card).toHaveTextContent(`Record de France ${record.categoryLabel} : ${record.recordKg} kg`);
    expect(screen.getByText(`${record.holder}, ${record.year}`)).toHaveClass('block');
    expect(card).not.toHaveTextContent(/Plus que|Basé sur|Tu es dans|Catégorie/);
  });
});

describe('Historique — ouverture depuis « Exos en force »', () => {
  it('s\'ouvre sur Records et met la carte Niveau en avant', () => {
    render(<ExerciseHistory exerciseName="Développé couché" focusLevel data={{ ...DEFAULT_APP_DATA, gender: 'F', bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }], sessions: [session([set('b', 'Développé couché', 40, 1)])] }} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('tab', { name: 'Records' })).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getByLabelText('Niveau')).getByRole('article').className).toContain('animate-level-glow');
  });
});

describe('Historique — pop-up des niveaux', () => {
  it('donne le 1RM de chaque niveau pour son poids, le sien en vert', () => {
    show('Développé couché', { gender: 'F', bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }], sessions: [session([set('b', 'Développé couché', 40, 1)])] });
    tab('Records');
    fireEvent.click(screen.getByRole('button', { name: 'Voir tous les niveaux' }));
    const rows = within(screen.getByRole('dialog')).getAllByRole('listitem');
    expect(rows.map(r => r.textContent)).toEqual([
      'Novicejamais fait', 'Débutant22,5 kg', 'Intermédiaire32,5 kg', 'Avancé45 kg', 'Élite58 kg',
    ]);
    expect(rows.filter(r => r.classList.contains('text-success'))).toEqual([rows[2]]);
    // Le poids de la personne ne se lit pas comme un 1RM ; ni compétiteurs, ni sources.
    expect(screen.getByRole('dialog')).toHaveTextContent('1RM estimé, pour quelqu’un qui pèse 60 kg');
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/compétiteur|OpenPowerlifting/);
  });
});

describe('Historique — niveau au poids du corps', () => {
  it('affiche Débutant pour une traction sans lest, avec le record de France', () => {
    show('Tractions lestées', { gender: 'F', bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }], sessions: [session([set('t', 'Tractions lestées', 0, 1)])] });
    tab('Records');
    expect(screen.getByLabelText('Niveau')).toHaveTextContent(/Débutant.*Record de France -63 kg/);
  });
});

describe('Historique — niveaux estimés', () => {
  const body: Partial<AppData> = { gender: 'F', bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }] };
  it('un exercice courant a son niveau estimé, sans record de France, avec ses repères par haltère', () => {
    show('Développé incliné', { ...body, sessions: [session([set('i', 'Développé incliné', 14, 1, { equipment: 'halteres' })])] });
    tab('Records');
    expect(screen.getByLabelText('Niveau')).toHaveTextContent('Niveau estiméIntermédiaire');
    expect(screen.getByLabelText('Niveau')).not.toHaveTextContent('Record de France');
    fireEvent.click(screen.getByRole('button', { name: 'Voir tous les niveaux' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Poids d’un seul haltère, pour quelqu’un qui pèse 60 kg');
    expect(dialog).toHaveTextContent('Estimé d’après le couché, selon l’angle du banc.');
    expect(within(dialog).queryByRole('link')).not.toBeInTheDocument();
  });

  it('barre et haltères : un niveau pour chacun', () => {
    show('Développé couché', { ...body, sessions: [session([set('b', 'Développé couché', 40, 1), set('h', 'Développé couché', 14, 1, { equipment: 'halteres' })])] });
    tab('Records');
    expect(screen.getByRole('button', { name: 'Voir tous les niveaux · Barre' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir tous les niveaux · Haltères' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Niveaux estimés · Développé couché · Haltères');
  });

  it('pas de niveau à la machine ; un rang gardé est expliqué', () => {
    show('Leg press', { ...body, sessions: [session([set('l', 'Leg press', 100, 5)])] });
    tab('Records');
    expect(screen.queryByLabelText('Niveau')).not.toBeInTheDocument();
    cleanup();
    show('Squat', { ...body, sessions: [session([set('s', 'Squat', 82, 1)])] });
    tab('Records');
    expect(screen.getByLabelText('Niveau')).toHaveTextContent('AvancéRang déjà atteint, tu le gardes');
  });
});

describe('Historique — haut de page, onglets et cas particuliers', () => {
  const multi: Partial<AppData> = {
    sessions: [
      { ...session([set('b', 'Squat', 100, 5)]), id: 's1', date: '2026-11-12' },
      { ...session([set('h', 'Squat haltères', 30, 8, { equipment: 'halteres' })]), id: 's2', date: '2026-11-05' },
    ],
  };

  it('Records : une carte par matériel, chacune avec sa meilleure série ; une machine n’a pas de niveau', () => {
    show('Squat', { sessions: [...multi.sessions!, { ...session([set('m', 'Squat', 140, 5, { equipment: 'machine' })]), id: 's3', date: '2026-11-13' }], gender: 'F', bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }] });
    tab('Records');
    const names = screen.getAllByRole('article').map(a => a.getAttribute('aria-label'));
    expect(names).toHaveLength(3);
    expect(screen.getByRole('article', { name: 'Record · Barre' })).toHaveTextContent('5 × 100 kg');
    const machine = screen.getAllByRole('article').find(a => /140/.test(a.textContent!))!;
    expect(machine).not.toHaveTextContent('Niveau');
  });

  it('Records : à niveau égal, garde la série la plus dure ; une série au temps n’est pas un record', () => {
    const on = (id: string, date: string, ...sets: SetLog[]) => ({ ...session(sets), id, date });
    show('Muscle up', { sessions: [on('a', '2026-11-01', set('m', 'Muscle up', 0, 5)), on('b', '2026-11-02', set('m', 'Muscle up', 0, 1))] });
    tab('Records');
    expect(screen.getByRole('article')).toHaveTextContent('5 × pdc');
    cleanup();
    show('Gainage', { sessions: [on('a', '2026-11-01', set('g', 'Gainage', 10, 45, { timed: true }))] });
    tab('Records');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText('Pas encore de record sur cet exercice.')).toBeInTheDocument();
  });

  it('s’ouvre sur Historique, puis Progression, puis Records', () => {
    show('Squat', multi);
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Historique', 'Progression', 'Records']);
    expect(screen.getByRole('tab', { name: 'Historique' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Progression' })).toHaveAttribute('aria-selected', 'false');
  });

  it('montre les pastilles d’équipement seulement à partir de deux variantes', () => {
    show('Squat', multi);
    tab('Progression');
    expect(screen.getByRole('group', { name: 'Équipement' })).toBeInTheDocument();
  });

  it('sans pastille ni interrupteur RPE avec une seule variante sans RPE noté', () => {
    show('Développé couché', { sessions: [session([set('b', 'Développé couché', 50, 5)])] });
    tab('Progression');
    expect(screen.queryByRole('group', { name: 'Équipement' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('propose l’interrupteur RPE quand un RPE a été noté', () => {
    show('Développé couché', { sessions: [{ ...session([set('b', 'Développé couché', 50, 5)]), exerciseDifficulty: { b: 8.5 } }] });
    tab('Progression');
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });

  it('sans historique : un message simple, ni onglets ni haut de page', () => {
    show('Tractions lestées', {});
    expect(screen.getByText("Pas encore d'historique")).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Record')).not.toBeInTheDocument();
  });

  it('ouvre une séance sur place avec ses échauffements estompés, ses 1RM et le RPE, une seule à la fois', () => {
    show('Squat', {
      sessions: [
        { ...session([set('b', 'Squat', 60, 5, { isWarmup: true }), set('b', 'Squat', 100, 5)]), id: 's1', date: '2026-11-12', exerciseDifficulty: { b: 8.5 } },
        { ...session([set('b', 'Squat', 90, 5)]), id: 's2', date: '2026-11-05' },
      ],
    });
    tab('Historique');
    const rows = rowToggles();
    expect(screen.queryByText('Échauffement')).not.toBeInTheDocument();
    fireEvent.click(rows[0]);
    expect(screen.getByText('Échauffement')).toBeInTheDocument();
    expect(screen.getByText(/RPE de l'exercice/)).toHaveTextContent('8.5');
    fireEvent.click(rowToggles()[0]);
    expect(screen.queryByText('Échauffement')).not.toBeInTheDocument();
  });
});

describe('Historique — la méthode enregistrée avec la série', () => {
  const types: WorkoutType[] = [
    { id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
  ];

  it('une série faite en « Normal » n’a pas d’étiquette, même si l’exercice est un EMOM aujourd’hui', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'none' })])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('une série faite en Cluster est étiquetée Cluster', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 5, { methodUsed: 'cluster' })])] });
    tab('Historique');
    expect(screen.getByText('Cluster')).toBeInTheDocument();
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });

  it('un palier de test 1RM n’est jamais étiqueté', () => {
    show('Tractions lestées', { workoutTypes: types, sessions: [session([set('emom', 'Tractions lestées', 5, 1, { isTestMax: true })])] });
    tab('Historique');
    expect(screen.queryByText('EMOM')).not.toBeInTheDocument();
  });
});

describe('Historique — lignes de séance : icônes, stylo, tonnage', () => {
  const curl = (date: string, id: string, weight: number): SessionLog =>
    ({ id, date, workoutTypeId: 't1', workoutTypeName: 'Pull', startTime: 1788278400000, sets: [
      set('c', 'Curl pupitre', weight, 10), set('c', 'Curl pupitre', weight, 8), set('c', 'Curl pupitre', weight, 8, { isWarmup: true }),
    ] });
  const today = () => new Date().toISOString().slice(0, 10);
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

  it('résume la séance sur une ligne : nombre de séries et meilleure série, sans pastille par série', () => {
    show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    expect(screen.getByText(/2 séries/)).toHaveTextContent('2 séries · meilleure 10×20');
  });

  it('met une icône de calendrier devant une date passée', () => {
    const { container } = show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    expect(container.querySelector('[data-session-date] svg.lucide-calendar-days')).not.toBeNull();
  });

  it('marque la séance en cours d’une icône magenta et du mot « en cours »', () => {
    const { container } = render(
      <ExerciseHistory exerciseName="Curl pupitre" data={{ ...DEFAULT_APP_DATA, sessions: [curl('2026-09-01', 's1', 20)] }}
        liveSession={{ date: today(), sets: [set('c', 'Curl pupitre', 22, 10)] }} onUpdateData={vi.fn()} onClose={vi.fn()} />
    );
    tab('Historique');
    expect(screen.getByText("Aujourd'hui (en cours)")).toBeInTheDocument();
    expect(screen.getByLabelText('Séance en cours')).toHaveClass('text-primary');
    // La séance en cours n'a pas de correction : ses séries ne sont pas encore enregistrées.
    const live = container.querySelector(`[data-session-date="${today()}"]`)!;
    expect(within(live as HTMLElement).queryByRole('button', { name: /modifier$/ })).not.toBeInTheDocument();
  });

  it('met la meilleure série en vert, dans le résumé et dans la séance ouverte, sans le faire pour les autres', () => {
    show('Curl pupitre', { sessions: [{ ...curl('2026-09-01', 's1', 20), sets: [
      set('c', 'Curl pupitre', 20, 10), set('c', 'Curl pupitre', 25, 8), set('c', 'Curl pupitre', 30, 5, { failed: true }),
    ] }] });
    tab('Historique');
    expect(screen.getByText('8×25')).toHaveClass('text-success');
    fireEvent.click(rowToggles()[0]);
    screen.getAllByText('8 × 25 kg').forEach(row => expect(row).toHaveClass('text-success'));
    expect(screen.getByText('10 × 20 kg')).not.toHaveClass('text-success');
    // La tentative ratée n'est jamais « la meilleure », même plus lourde.
    expect(screen.getByText(/5 × 30 kg/)).not.toHaveClass('text-success');
  });

  it('record égalé : toutes les séances à égalité sont sur fond vert, les autres non', () => {
    const { container } = show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20), curl('2026-09-08', 's2', 15), curl('2026-09-15', 's3', 20)] });
    tab('Historique');
    expect([...container.querySelectorAll('[data-session-date]')].map(x => [x.getAttribute('data-session-date'), x.classList.contains('bg-success/15')]))
      .toEqual([['2026-09-15', true], ['2026-09-08', false], ['2026-09-01', true]]);
  });

  it('met en vert toutes les séries à égalité pour la meilleure', () => {
    show('Curl pupitre', { sessions: [{ ...curl('2026-09-01', 's1', 20), sets: [
      set('c', 'Curl pupitre', 20, 10), set('c', 'Curl pupitre', 20, 10), set('c', 'Curl pupitre', 15, 10),
    ] }] });
    tab('Historique');
    fireEvent.click(rowToggles()[0]);
    screen.getAllByText('10 × 20 kg').forEach(row => expect(row).toHaveClass('text-success'));
    expect(screen.getAllByText('10 × 20 kg')).toHaveLength(3); // 2 séries + la ligne Record
    expect(screen.getByText('10 × 15 kg')).not.toHaveClass('text-success');
  });

  it('permet de corriger en touchant directement l’étiquette d’équipement, sans bouton en plus', () => {
    show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    expect(screen.queryByText(/Corriger équipement/)).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const tag = screen.getByRole('button', { name: /^Équipement : .*modifier$/ });
    expect(tag).toHaveAttribute('aria-expanded', 'false');
    expect(tag.querySelector('svg.lucide-chevron-down')).not.toBeNull();
    fireEvent.click(tag);
    expect(tag).toHaveAttribute('aria-expanded', 'true');
    const menu = within(screen.getByRole('dialog', { name: 'Équipement utilisé ce jour-là' }));
    expect(menu.getByRole('checkbox', { name: 'Unilatéral' })).not.toBeChecked();
    const labels = menu.getAllByRole('button').map(b => b.textContent);
    expect(labels[0]).toBe('Non précisé');
    expect(labels).toEqual(expect.arrayContaining(['Barre', 'Haltères', 'Machine']));
  });

  it('le menu d’équipement est ancré à l’étiquette, au-dessus de la liste des séances et pas sous la séance ouverte', () => {
    const { container } = show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    fireEvent.click(rowToggles()[0]);
    fireEvent.click(screen.getByRole('button', { name: /^Équipement : .*modifier$/ }));
    const row = container.querySelector('[data-session-date]')!;
    // Le menu n'est pas inséré dans la séance (donc pas « après le RPE ») : il flotte, rattaché à l'étiquette.
    expect(row.contains(screen.getByRole('dialog'))).toBe(false);
  });

  it('touche « Unilatéral » ouvre le même menu, et choisir un équipement l’enregistre puis referme', () => {
    const onUpdateData = vi.fn();
    render(<ExerciseHistory exerciseName="Curl pupitre" data={{ ...DEFAULT_APP_DATA, sessions: [{ ...curl('2026-09-01', 's1', 20), sets: [set('c', 'Curl pupitre', 20, 10, { unilateral: true })] }] }} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    tab('Historique');
    fireEvent.click(screen.getByRole('button', { name: 'Unilatéral, modifier' }));
    const menu = within(screen.getByRole('dialog'));
    expect(menu.getByRole('checkbox', { name: 'Unilatéral' })).toBeChecked();
    fireEvent.click(menu.getByRole('button', { name: /Haltères/ }));
    const sessions = onUpdateData.mock.calls.at(-1)![0].sessions;
    expect(sessions[0].sets[0].equipment).toBe('halteres');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('décocher « Unilatéral » dans le menu corrige les séries de la séance', () => {
    const onUpdateData = vi.fn();
    render(<ExerciseHistory exerciseName="Curl pupitre" data={{ ...DEFAULT_APP_DATA, sessions: [{ ...curl('2026-09-01', 's1', 20), sets: [set('c', 'Curl pupitre', 20, 10, { unilateral: true })] }] }} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    tab('Historique');
    fireEvent.click(screen.getByRole('button', { name: 'Unilatéral, modifier' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('checkbox', { name: 'Unilatéral' }));
    expect(onUpdateData.mock.calls.at(-1)![0].sessions[0].sets[0].unilateral).toBeUndefined();
  });

  it('propose de préciser l’équipement quand il manque', () => {
    show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    expect(screen.getByRole('button', { name: /^Équipement : /, expanded: false })).toBeInTheDocument();
  });

  it('montre le tonnage des séries de travail, échauffement exclu, en petit', () => {
    show('Curl pupitre', { sessions: [curl('2026-09-01', 's1', 20)] });
    tab('Historique');
    // 20×10 + 20×8 = 360 ; l'échauffement (20×8) ne compte pas.
    expect(screen.getByTitle('Tonnage des séries de travail')).toHaveTextContent(/^360\s+kg$/);
  });

  it('compare le volume des 7 derniers jours aux 7 d’avant', () => {
    show('Curl pupitre', { sessions: [curl(daysAgo(1), 's1', 30), curl(daysAgo(8), 's2', 20)] });
    tab('Historique');
    // 540 contre 360 : +50 %.
    expect(screen.getByText(/Volume des 7 derniers jours/)).toHaveTextContent(/540\s+kg \(\+50 % vs les 7 jours d'avant\)/);
  });

  it('n’affiche aucun tonnage pour une séance en 5/3/1 : le volume y varie exprès', () => {
    const type: WorkoutType = { id: 't1', name: 'Push', color: '0 0% 0%', exercises: [
      { id: 'b', name: 'Développé couché', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1 } },
    ] };
    show('Développé couché', { workoutTypes: [type], sessions: [session([set('b', 'Développé couché', 60, 5)])] });
    tab('Historique');
    expect(screen.queryByTitle('Tonnage des séries de travail')).not.toBeInTheDocument();
    expect(screen.queryByText(/Volume des 7 derniers jours/)).not.toBeInTheDocument();
  });

  it('un exercice qui n’est plus en 5/3/1 montre le tonnage de ses séances récentes, pas celui des anciennes en 5/3/1', () => {
    const type: WorkoutType = { id: 't1', name: 'Legs', color: '0 0% 0%', exercises: [{ id: 'q', name: 'Squat', sets: 3, reps: 5 }] };
    const old: SessionLog = { ...session([set('q', 'Squat', 60, 5, { methodUsed: '531' })]), id: 'old', date: daysAgo(30) };
    const recent: SessionLog = { ...session([set('q', 'Squat', 50, 10)]), id: 'recent', date: daysAgo(1) };
    show('Squat', { workoutTypes: [type], sessions: [old, recent] });
    tab('Historique');
    // Une seule ligne porte un tonnage (la récente : 50×10 = 500) ; l'ancienne en 5/3/1 n'en a pas.
    expect(screen.getAllByTitle('Tonnage des séries de travail')).toHaveLength(1);
    expect(screen.getByTitle('Tonnage des séries de travail')).toHaveTextContent(/^500\s+kg$/);
  });
});

describe('Historique — mode Simple / Complet', () => {
  const rated = { ...session([set('b', 'Développé couché', 40, 5)]), exerciseDifficulty: { b: 8 } };
  const data: Partial<AppData> = {
    gender: 'F',
    bodyWeightLogs: [{ date: '2026-08-01', weight: 60 }],
    sessions: [rated],
  };

  it('Complet : bloc Niveau, interrupteur RPE et RPE de l\u2019exercice dans l\u2019historique', () => {
    show('Développé couché', data);
    tab('Progression');
    expect(screen.getByRole('switch', { name: 'RPE' })).toBeInTheDocument();
    tab('Records');
    expect(screen.getByLabelText('Niveau')).toBeInTheDocument();
    tab('Historique');
    fireEvent.click(rowToggles()[0]);
    expect(screen.getByText(/RPE de l'exercice/)).toBeInTheDocument();
  });

  it('Simple : le bloc Niveau reste, mais ni RPE ni carte de programme', () => {
    show('Développé couché', { ...data, experienceMode: 'simple' });
    tab('Progression');
    expect(screen.queryByRole('switch', { name: 'RPE' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Record')).toBeInTheDocument();
    tab('Records');
    expect(screen.getByLabelText('Niveau')).toBeInTheDocument();
    tab('Historique');
    fireEvent.click(rowToggles()[0]);
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
  });
});

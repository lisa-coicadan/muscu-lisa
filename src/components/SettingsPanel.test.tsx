import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { Toaster } from '@/components/ui/toaster';
import { loadData } from '@/lib/storage';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const data = {
  ...DEFAULT_APP_DATA,
  workoutTypes: [
    { id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8 }] },
    { id: 'wt2', name: 'Pull', color: '262 83% 66%', exercises: [{ id: 'ex2', name: 'Tractions', sets: 3, reps: 8 }, { id: 'ex3', name: 'Rowing', sets: 3, reps: 10 }] },
  ],
};

const renderPanel = () => {
  const onUpdateData = vi.fn();
  render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
  advanced();
  return onUpdateData;
};

const advanced = () => fireEvent.click(screen.getByRole('tab', { name: 'Paramètres avancés' }));
const row = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const closeSheet = () => fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
// Passer en Simple demande d'abord confirmation : on la valide ici (le pop-up a son propre test plus bas).
const pickMode = (name: string) => {
  row(/^Mode d’utilisation/);
  fireEvent.click(screen.getByRole('radio', { name }));
  if (name === 'Simple') fireEvent.click(screen.getByRole('button', { name: 'Passer en Simple' }));
  closeSheet();
};
const program = () => fireEvent.click(screen.getByRole('tab', { name: 'Mon programme' }));

describe('Réglages — séances repliées', () => {
  it('masque les exercices à l\'ouverture mais garde le nom et la suppression', () => {
    renderPanel();
    program();
    expect(screen.queryByText('Développé couché')).not.toBeInTheDocument();
    expect(screen.getByText('Push')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réglages de la séance Push' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir Pull' })).toHaveTextContent('2 exercices');
  });

  it('ouvre une seule séance à la fois demandée', () => {
    renderPanel();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    expect(screen.getByDisplayValue('Développé couché')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Tractions')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replier Push' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('replier ne perd pas une modification, qui est bien enregistrée', () => {
    const onUpdateData = renderPanel();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nom de l’exercice : Développé couché' }), { target: { value: 'Développé incliné' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replier Push' }));
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les réglages/i }));
    expect(onUpdateData.mock.calls.at(-1)[0].workoutTypes[0].exercises[0].name).toBe('Développé incliné');
  });

  it('ouvre d\'office une séance qu\'on vient d\'ajouter', () => {
    Element.prototype.scrollIntoView = vi.fn(); // absent de jsdom
    renderPanel();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une séance' }));
    expect(screen.getByRole('button', { name: 'Replier cette séance' })).toBeInTheDocument();
  });

  it('enregistre un poids du corps tapé avec une virgule', () => {
    const onUpdateData = renderPanel();
    row(/^Profil/);
    fireEvent.change(screen.getByLabelText('Bodyweight (kg)'), { target: { value: '62,5' } });
    closeSheet();
    expect(onUpdateData.mock.calls.at(-1)[0].bodyWeightLogs.at(-1).weight).toBe(62.5);
  });
});

describe('Réglages — export de la sauvegarde', () => {
  it('annonce un export annulé, sans message de réussite', async () => {
    Object.assign(navigator, {
      canShare: () => true,
      share: vi.fn(async () => { throw new DOMException('fermé', 'AbortError'); }),
    });
    render(<><SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} /><Toaster /></>);
    advanced();
    fireEvent.click(screen.getByRole('button', { name: /sauvegarde et mise à jour/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Exporter' }));
    expect(await screen.findByText('Export annulé')).toBeInTheDocument();
    expect(screen.queryByText(/sauvegarde exportée|sauvegarde envoyée/i)).not.toBeInTheDocument();
    expect(navigator.share).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });
});

describe('Réglages — confirmation avant le mode Simple', () => {
  it('demande confirmation et dit ce qui disparaît ; « Rester en Complet » ne change rien', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={{ ...data, workoutTypes: [{ id: 'wt1', name: 'Push', color: 'x', exercises: [{ id: 'e1', name: 'Squat', sets: 3, reps: 5, method: { type: '531', trainingMax: 100, currentCycle: 1, currentWeek: 1, increment: 2.5 } }] }] } as unknown as typeof data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    advanced();
    row(/^Mode d’utilisation/);
    fireEvent.click(screen.getByRole('radio', { name: 'Simple' }));
    expect(screen.getByText('Passer en mode Simple ?')).toBeInTheDocument();
    expect(screen.getByText(/1 exercice en méthode/)).toBeInTheDocument();
    expect(screen.getByText(/Squat \(5\/3\/1\)/)).toBeInTheDocument();
    expect(screen.getByText('Le suivi du RPE série par série et le ressenti')).toBeInTheDocument();
    expect(onUpdateData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Rester en Complet' }));
    expect(onUpdateData).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Complet' })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Réglages — mode Simple / Complet', () => {
  it('un compte existant (sans champ) est en Complet : les blocs avancés sont visibles', () => {
    renderPanel();
    expect(screen.getByText('Exercices en Force')).toBeInTheDocument();
    expect(screen.getByText('Semaine de deload')).toBeInTheDocument();
    row(/^Mode d’utilisation/);
    expect(screen.getByRole('radio', { name: 'Complet' })).toHaveAttribute('aria-checked', 'true');
  });

  it('passer en Simple masque Force et deload, et enregistre le mode', () => {
    const onUpdateData = renderPanel();
    pickMode('Simple');
    expect(screen.queryByText('Exercices en Force')).not.toBeInTheDocument();
    expect(screen.queryByText('Semaine de deload')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).not.toBeInTheDocument();
    expect(onUpdateData).toHaveBeenCalledWith(expect.objectContaining({ experienceMode: 'simple' }));
  });
});

describe('Réglages — passer en Simple désactive les méthodes', () => {
  const M531 = { type: '531' as const, trainingMax: 100, currentWeek: 2, currentCycle: 1 };
  const methodData = {
    ...data,
    workoutTypes: [{ id: 'wt1', name: 'Jambes', color: '189 94% 55%', exercises: [
      { id: 'ex1', name: 'Squat', sets: 3, reps: 5, method: M531 },
      { id: 'ex2', name: 'Mollets', sets: 3, reps: 15 },
    ] }],
  };
  const saveWith = (d: unknown, clickMode: 'Simple' | 'Complet') => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={d as typeof data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    advanced();
    pickMode(clickMode);
    return onUpdateData.mock.calls.at(-1)[0];
  };

  it('Simple : plus aucune méthode enregistrée, mises de côté pour plus tard', () => {
    const saved = saveWith(methodData, 'Simple');
    expect(saved.workoutTypes[0].exercises.every((e: { method?: unknown }) => e.method === undefined)).toBe(true);
    expect(saved.methodsBackup).toEqual({ ex1: M531 });
  });

  it('Complet : les méthodes mises de côté reviennent et le backup est vidé', () => {
    const stripped = {
      ...methodData, experienceMode: 'simple' as const,
      workoutTypes: [{ ...methodData.workoutTypes[0], exercises: methodData.workoutTypes[0].exercises.map(({ method: _m, ...e }) => e) }],
      methodsBackup: { ex1: M531 },
    };
    const saved = saveWith(stripped, 'Complet');
    expect(saved.workoutTypes[0].exercises[0].method).toEqual(M531);
    expect(saved.methodsBackup).toEqual({}); // vidé exprès : absent voudrait dire perdu
  });

  it('« Exercices en Force » s\'ouvre en Complet et disparaît en Simple', () => {
    renderPanel();
    row(/^Exercices en Force/);
    expect(screen.getByText('Les records à suivre')).toBeInTheDocument();
    closeSheet();
    pickMode('Simple');
    expect(screen.queryByRole('button', { name: /^Exercices en Force/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Les records à suivre')).not.toBeInTheDocument();
  });

  it('un compte en Complet qui enregistre sans toucher au mode garde ses méthodes', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={methodData as unknown as typeof data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    advanced();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Jambes' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nom de l’exercice : Mollets' }), { target: { value: 'Mollets assis' } });
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
    const saved = onUpdateData.mock.calls.at(-1)[0];
    expect(saved.workoutTypes[0].exercises.map((e: { name: string }) => e.name)).toEqual(['Squat', 'Mollets assis']);
    expect(saved.workoutTypes[0].exercises[0].method).toEqual(M531);
  });

  it('cliquer Simple efface tout de suite les méthodes dans les séances, recliquer Complet les remet', () => {
    render(<SettingsPanel data={methodData as unknown as typeof data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Jambes' }));
    expect(screen.getAllByText(/5\/3\/1/).length).toBeGreaterThan(0);
    advanced();
    pickMode('Simple');
    expect(screen.queryByText(/5\/3\/1/)).not.toBeInTheDocument();
    pickMode('Complet');
    expect(screen.getAllByText(/5\/3\/1/).length).toBeGreaterThan(0);
  });

  it('le clic sur Simple s\u2019applique tout de suite aux données de l\u2019app, sans « Enregistrer »', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={methodData as unknown as typeof data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    advanced();
    pickMode('Simple');
    const applied = onUpdateData.mock.calls[0][0];
    expect(applied.experienceMode).toBe('simple');
    expect(applied.workoutTypes[0].exercises.every((e: { method?: unknown }) => e.method === undefined)).toBe(true);
    expect(applied.methodsBackup).toEqual({ ex1: M531 });
    pickMode('Complet');
    expect(onUpdateData.mock.calls[1][0].experienceMode).toBe('complete');
  });
});

describe('Réglages — « Comment installer l’app »', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

  it('absent hors iPhone (ordinateur, Android)', () => {
    renderPanel();
    expect(screen.queryByRole('button', { name: /Comment installer l’app/ })).not.toBeInTheDocument();
  });

  it('sur iPhone dans Safari : rouvre le pop-up d’installation, qu’on ferme avec la croix', () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Comment installer l’app/ }));
    const popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Bienvenue ! Commence par installer l’app sur ton écran d’accueil');
    fireEvent.click(within(popup).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    ua.mockRestore();
  });
});

describe('Réglages — exercice au temps', () => {
  it('« Au temps » est dans les options avancées d’un exercice seul, et s’enregistre', () => {
    const onUpdateData = renderPanel();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    fireEvent.click(screen.getByRole('button', { name: 'Options de Développé couché' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sec' }));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Sec' }), { key: 'Escape' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Secondes : Développé couché' }), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /enregistrer les réglages/i }));
    expect(onUpdateData.mock.calls.at(-1)[0].workoutTypes[0].exercises[0].timed).toBe(true);
  });
});

describe('Réglages — onglets et choix du RPE', () => {
  it('ouvre sur « Mon programme » ; le RPE est dans les paramètres avancés et s’enregistre', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={DEFAULT_APP_DATA} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    expect(screen.queryByRole('radio', { name: /aucun rpe/i })).toBeNull();
    advanced();
    row(/^Effort/);
    expect(screen.getByRole('radio', { name: /force : chaque série/i })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: /sur tous les exercices/i }));
    expect(onUpdateData).toHaveBeenLastCalledWith({ rpeLevel: 'all' });
  });
});

describe('Réglages — enregistrement', () => {
  it('fait pulser le bouton puis referme la page', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nom de l’exercice : Développé couché' }), { target: { value: 'Développé incliné' } });
    const btn = screen.getByRole('button', { name: 'Enregistrer les réglages' });
    fireEvent.click(btn);
    expect(btn.className).toContain('animate-btn-pulse');
    expect(onClose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

// Le vrai parcours depuis l'onglet Moi : ouvrir une page, changer, partir, revenir.
describe('Réglages avancés — chaque page enregistre tout de suite, sans bouton', () => {
  afterEach(() => vi.useRealTimers());
  const start = (initial: Partial<AppData> = {}) => {
    vi.useFakeTimers();
    let current = { ...data, sessions: [{ id: 's1', date: '2026-01-05', workoutTypeId: 'wt1', sets: [] }], ...initial } as unknown as AppData;
    const Me = () => {
      const [d, setD] = useState(current);
      const [open, setOpen] = useState<string | null>(null);
      current = d;
      return open
        ? <SettingsPanel data={d} onUpdateData={p => setD(prev => ({ ...prev, ...p }))} only="advanced" startSection={open} onClose={() => setOpen(null)} />
        : <>{['profile', 'goals', 'mode', 'rpe', 'force', 'deload'].map(k => <button key={k} onClick={() => setOpen(k)}>{`page ${k}`}</button>)}</>;
    };
    render(<Me />);
    return () => current;
  };
  const open = (key: string) => fireEvent.click(screen.getByRole('button', { name: `page ${key}` }));
  const left = () => {
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.queryByText(/sans enregistrer|non enregistr/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'page profile' })).toBeInTheDocument();
  };
  const leave = () => {
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).not.toBeInTheDocument();
    closeSheet();
    left();
  };

  it('Exercices en Force : tout décocher puis partir reste décoché en revenant, sans aucun bouton en bas', () => {
    const saved = start({ forceExercises: ['Squat', 'Presse à cuisses'] });
    open('force');
    screen.getAllByRole('checkbox', { checked: true }).forEach(b => fireEvent.click(b));
    expect(saved().forceExercises).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Terminé' })).not.toBeInTheDocument();
    leave();
    open('force');
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    expect(saved().sessions).toHaveLength(1);
  });

  it('Effort (RPE) : le choix est gardé en revenant', () => {
    const saved = start();
    open('rpe');
    fireEvent.click(screen.getByRole('radio', { name: /sur tous les exercices/i }));
    expect(saved().rpeLevel).toBe('all');
    leave();
    open('rpe');
    expect(screen.getByRole('radio', { name: /sur tous les exercices/i })).toHaveAttribute('aria-checked', 'true');
  });

  it('Objectifs : muscu et cardio sont gardés', () => {
    const saved = start();
    open('goals');
    fireEvent.change(screen.getByRole('slider', { name: 'Objectif hebdomadaire de séances' }), { target: { value: '6' } });
    fireEvent.change(screen.getByRole('slider', { name: 'Objectif hebdomadaire d’activités cardio' }), { target: { value: '0' } });
    leave();
    expect(saved()).toMatchObject({ weeklyGoal: 6, cardioWeeklyGoal: 0 });
    open('goals');
    expect(screen.getByRole('slider', { name: 'Objectif hebdomadaire de séances' })).toHaveValue('6');
  });

  it('Mode d’utilisation : Simple après confirmation, puis Complet', () => {
    const saved = start();
    open('mode');
    fireEvent.click(screen.getByRole('radio', { name: 'Simple' }));
    fireEvent.click(screen.getByRole('button', { name: 'Passer en Simple' }));
    leave();
    expect(saved().experienceMode).toBe('simple');
    open('mode');
    fireEvent.click(screen.getByRole('radio', { name: 'Complet' }));
    leave();
    expect(saved().experienceMode).toBe('complete');
  });

  it('Profil : Femme / Homme est gardé', () => {
    const saved = start();
    open('profile');
    fireEvent.click(screen.getByRole('button', { name: 'Homme' }));
    leave();
    expect(saved().gender).toBe('H');
  });

  it('Profil : une seule pesée par saisie, corrigée sans doublon, les anciennes restent', () => {
    const old = { date: '2026-01-01', weight: 60 };
    const saved = start({ bodyWeightLogs: [old] });
    open('profile');
    const field = screen.getByLabelText('Bodyweight (kg)');
    for (const value of ['6', '62', '62,', '62,5']) fireEvent.change(field, { target: { value } });
    expect(saved().bodyWeightLogs).toEqual([old]);
    fireEvent.blur(field);
    expect(saved().bodyWeightLogs?.map(l => l.weight)).toEqual([60, 62.5]);
    expect(screen.getByText(/Dernière pesée : 62.5 kg/)).toBeInTheDocument();
    // Correction, puis départ sans quitter le champ (iPhone).
    fireEvent.change(field, { target: { value: '63' } });
    leave();
    expect(saved().bodyWeightLogs?.map(l => l.weight)).toEqual([60, 63]);
    open('profile');
    leave();
    expect(saved().bodyWeightLogs).toHaveLength(2);
  });

  it('Semaine de deload : l’activation est gardée', () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    const saved = start();
    open('deload');
    ['Commencer maintenant', 'Les deux', 'Nettement moins', 'Commencer le deload'].forEach(name => fireEvent.click(screen.getByRole('button', { name })));
    expect(saved().deload).toBeTruthy();
    leave();
    open('deload');
    expect(screen.getByRole('button', { name: 'Arrêter le deload' })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('« Mon programme » garde son bouton : une modification non enregistrée demande confirmation', () => {
    const onClose = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={onClose} />);
    advanced();
    pickMode('Simple');
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).not.toBeInTheDocument();
    program();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Push' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nom de l’exercice : Développé couché' }), { target: { value: 'Développé incliné' } });
    expect(screen.getByRole('button', { name: 'Enregistrer les réglages' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer les réglages' }));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Réglages — page derrière', () => {
  it('ne défile pas tant que les Réglages sont ouverts, et redéfile après', () => {
    const { unmount } = render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('Réglages — deload en pause sur la version de tout le monde', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('en production, la ligne affiche « À venir » et ouvre un écran « à venir »', () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'prod');
    renderPanel();
    fireEvent.click(screen.getByRole('tab', { name: 'Mon programme' }));
    expect(screen.getByRole('button', { name: /Semaine de deload.*À venir/ })).toBeInTheDocument();
    row(/^Semaine de deload/);
    expect(screen.getByTestId('deload-coming-soon')).toBeInTheDocument();
    expect(screen.queryByText(/Prochain deload/)).not.toBeInTheDocument();
  });

  it('en version d’essai, le deload reste disponible', () => {
    vi.stubEnv('VITE_APP_CHANNEL', 'dev');
    renderPanel();
    fireEvent.click(screen.getByRole('tab', { name: 'Mon programme' }));
    row(/^Semaine de deload/);
    expect(screen.queryByTestId('deload-coming-soon')).not.toBeInTheDocument();
    expect(screen.getByText(/Prochain deload vers le/)).toBeInTheDocument();
  });
});

describe('Réinitialiser l’app', () => {
  it('efface tout, y compris le sexe, le mode et les anciens objectifs', () => {
    const full = { ...data, gender: 'F', experienceMode: 'simple', weeklyGoalHistory: [{ from: '2026-01-01', goal: 4 }] } as unknown as AppData;
    const onUpdateData = vi.fn();
    localStorage.setItem('fitness-tracker-cloud-sync-lea', '{}');
    render(<SettingsPanel data={full} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    advanced();
    if (!screen.queryByRole('button', { name: /Réinitialiser l'app/ })) row(/Sauvegarde/);
    row(/Réinitialiser l'app/);
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }));
    const after = { ...full, ...onUpdateData.mock.calls[0][0] };
    expect(after).toMatchObject({ gender: undefined, experienceMode: undefined, weeklyGoalHistory: undefined, sessions: [], workoutTypes: [], rpeScaleV2: true, forceExerciseSelectionAcknowledged: true });
    expect(localStorage.getItem('fitness-tracker-cloud-sync-lea')).toBeNull();
  });
});

describe('Restaurer une sauvegarde depuis les Réglages', () => {
  afterEach(() => { vi.useRealTimers(); localStorage.clear(); });
  it('un fichier sans classement d’exercices garde ceux déjà faits (Stats > Volume)', async () => {
    const muscleChoices = { 'machine tirage': { p: ['Dos'], s: ['Biceps'] } };
    render(<SettingsPanel data={{ ...data, muscleChoices }} onUpdateData={vi.fn()} onClose={vi.fn()} only="advanced" startSection="backup" />);
    const text = JSON.stringify({ sessions: [], workoutTypes: data.workoutTypes });
    const file = new File([text], 'a.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => text });
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    const restore = await screen.findByRole('button', { name: 'Restaurer' });
    vi.useFakeTimers(); // le rechargement de la page n'a pas lieu
    fireEvent.click(restore);
    expect(loadData().muscleChoices).toEqual(muscleChoices);
    vi.clearAllTimers();
  });
});

it('Profil : retirer son sexe s’enregistre comme un retrait voulu, et ne revient pas du compte', () => {
  const onUpdateData = vi.fn();
  render(<SettingsPanel data={{ ...data, gender: 'F' }} onUpdateData={onUpdateData} onClose={vi.fn()} only="advanced" startSection="profile" />);
  fireEvent.click(screen.getByRole('button', { name: 'Femme' }));
  expect(onUpdateData).toHaveBeenLastCalledWith({ gender: null });
});

import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, within, render, screen } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { DEFAULT_APP_DATA, AppData } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA,
  programs: [{ id: 'p1', name: 'PPL' }],
  activeProgramId: 'p1',
  workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', programId: 'p1', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8, dropSet: {} }] }],
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** Écran « Vérifions ensemble » de Nouveau programme : matériel confirmé, puis « Continuer ». */
const passerRevue = () => {
  if (!screen.queryByText('Vérifions ensemble')) return;
  screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
  click('Continuer');
};

describe('Nouveau programme depuis des notes', () => {
  it('crée un programme à part et garde l’ancien intact', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Nouveau programme');
    click(/je l’importe de mes notes/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Push\nDéveloppé couché 4x6' } });
    click('Lire mes notes');
    passerRevue();
    click('Continuer');
    click('Activer ce programme');
    click('Enregistrer les réglages');
    const saved = onUpdateData.mock.calls.at(-1)![0] as AppData;
    expect(saved.programs).toHaveLength(2);
    expect(saved.activeProgramId).not.toBe('p1');
    const old = saved.workoutTypes.find(t => t.id === 'wt1')!;
    expect(old.hidden).toBe(true);
    expect(old.exercises[0]).toMatchObject({ sets: 3, reps: 8 });
    const fresh = saved.workoutTypes.find(t => t.programId === saved.activeProgramId)!;
    expect(fresh.exercises[0]).toMatchObject({ id: 'ex1', sets: 4, reps: 6 });
  });
});

describe('Nouveau programme : même lecture que le premier démarrage', () => {
  it('garde la méthode et le drop set écrits, et exige le Training Max du 5/3/1', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Nouveau programme');
    click(/je change de découpage/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Jambes\nSquat 5/3/1\nCurl biceps 3x10 dropset' } });
    click('Lire mes notes');
    passerRevue();
    click('Continuer');
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Training Max : Squat' }), { target: { value: '100' } });
    click('Continuer');
    click('Activer ce programme');
    click('Enregistrer les réglages');
    const saved = onUpdateData.mock.calls.at(-1)![0] as AppData;
    const [squat, curl] = saved.workoutTypes.find(t => t.programId === saved.activeProgramId)!.exercises;
    expect(squat.method).toMatchObject({ type: '531', trainingMax: 100 });
    expect(curl.dropSet).toBeDefined();
  });
});

describe('Options d’un exercice en icône', () => {
  it('« Drop set » s’affiche sur la carte et se retire depuis le menu « ⋯ »', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    expect(screen.getByText(/Drop set/)).toBeInTheDocument();
    click('Options de Développé couché');
    expect(screen.getByRole('button', { name: 'Drop set' })).toHaveAttribute('aria-pressed', 'true');
    click('Drop set');
    expect(screen.getByRole('button', { name: 'Drop set' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('une case vide bloque « Enregistrer les réglages »', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    fireEvent.change(screen.getByRole('textbox', { name: 'Répétitions : Développé couché' }), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Enregistrer les réglages' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Répétitions : Développé couché' }), { target: { value: '9' } });
    expect(screen.getByRole('button', { name: 'Enregistrer les réglages' })).not.toBeDisabled();
  });
});

describe('Nouveau programme : notes de test complètes', () => {
  it('lit tous les cas (méthodes, « ou », manquants, non reconnu) et mène jusqu’à « Activer »', () => {
    const notes = readFileSync('donnees-test/notes-test-onboarding.txt', 'utf8');
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Nouveau programme');
    click(/je l’importe de mes notes/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: notes } });
    click('Lire mes notes');
    expect(screen.getByText('Vérifions ensemble')).toBeInTheDocument();
    expect(screen.getByText('Lignes à corriger')).toBeInTheDocument();
    expect(screen.getAllByText('Configuré à la page suivante').length).toBe(4);
    expect(screen.getByText('Tu avais écrit 8-10 reps')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    // Tout régler : lignes à corriger supprimées, un choix pour chaque « ou », matériel confirmé, reps manquantes remplies.
    screen.queryAllByText('Supprimer').forEach(b => fireEvent.click(b));
    for (let tour = 0; tour < 3; tour++) { // le matériel n'est demandé qu'après le choix « A ou B » : plusieurs tours
    screen.queryAllByRole('radiogroup').forEach(g => {
      const radios = within(g).queryAllByRole('radio');
      if (radios.length && radios.every(r => r.getAttribute('aria-checked') === 'false')) fireEvent.click(radios[0]);
    });
    screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
    screen.queryAllByRole('button', { name: /^Max de reps : / }).forEach(b => fireEvent.click(b));
    }
    // « Max dips ou max tractions » n'a pas de séries : on en met 3 (le « max de reps » est déjà compris).
    screen.queryAllByLabelText(/^Séries : /).forEach(i => { if (!(i as HTMLInputElement).value) fireEvent.change(i, { target: { value: '3' } }); });
    expect(screen.getByRole('button', { name: 'Continuer' })).not.toBeDisabled();
    click('Continuer');
    expect(screen.getByText('Ton nouveau programme')).toBeInTheDocument(); // écran de relecture des séances
    click('Continuer');
    for (let i = 1; i <= 4; i++) {
      expect(screen.getByText(`Exercice ${i} sur 4`)).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/Training Max :/), { target: { value: '100' } });
      click('Continuer');
    }
    expect(screen.getByRole('button', { name: 'Activer ce programme' })).toBeInTheDocument();
  }, 30000);
});

describe('Nouveau programme : A ou B', () => {
  it('demande lequel garder, le matériel et les lignes non comprises avant de continuer', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Nouveau programme');
    click(/je l’importe de mes notes/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Push\nHack squat ou squat barre 3x10\nUne phrase pas comprise' } });
    click('Lire mes notes');
    expect(screen.getByText('Vérifions ensemble')).toBeInTheDocument();
    expect(screen.getByText('Lignes à corriger')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Squat barre' }));
    click('Supprimer');
    screen.queryAllByRole('button', { name: /^Valider le matériel/ }).forEach(b => fireEvent.click(b));
    expect(screen.getByRole('button', { name: 'Continuer' })).not.toBeDisabled();
    click('Continuer');
    expect(screen.getByDisplayValue('Squat barre')).toBeInTheDocument();
  });
});

describe('Réglages — carte commune', () => {
  const saved = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as AppData;

  it('une méthode se règle dans un pop-up : « Valider » attend le Training Max du 5/3/1', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Options de Développé couché');
    click('5/3/1');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Training Max : Développé couché' }), { target: { value: '80' } });
    click('Valider');
    expect(screen.queryByRole('button', { name: 'Valider' })).toBeNull();
    click('Enregistrer les réglages');
    expect(saved(onUpdateData).workoutTypes[0].exercises[0].method).toMatchObject({ type: '531', trainingMax: 80 });
  });

  it('le Training Max doit être rempli pour les trois méthodes, mais 0 permis', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Options de Développé couché');
    click('EMOM');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Training Max : Développé couché' }), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Valider' })).not.toBeDisabled();
  });

  it('le pop-up Cluster propose trois formats pré-remplis ; séries et mini-séries sont dans « Réglages avancés »', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Options de Développé couché');
    click('Cluster');
    expect(screen.getByRole('radio', { name: /Volume uniforme/ })).toHaveTextContent('2-2-2');
    expect(screen.getByRole('textbox', { name: 'Repos entre séries (secondes)' })).toBeInTheDocument();
    expect(screen.queryByText(/\(s\)/)).toBeNull();
    expect(screen.queryByRole('textbox', { name: /Répétitions, mini-série 1/ })).toBeNull();
    click('Réglages avancés');
    expect(screen.getByRole('textbox', { name: /Répétitions, mini-série 1/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Pyramide ascendante/ }));
    expect(screen.getByRole('radio', { name: /Pyramide ascendante/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('des notes « A ou B » demandent lequel garder ; une ligne illisible affiche l’erreur dans la fenêtre', () => {
    render(<SettingsPanel data={{ ...data, workoutTypes: [{ ...data.workoutTypes[0], exercises: [] }] }} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Remplir depuis mes notes');
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: '10 hack squat ou squat barre' } });
    click('Lire mes notes');
    expect(screen.getByRole('alert')).toHaveTextContent('Aucun exercice reconnu');
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Hack squat ou squat barre 3x10' } });
    click('Lire mes notes');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'Squat barre' }));
    click('Valider');
    expect(screen.getByDisplayValue('Squat barre')).toBeInTheDocument();
  });

  it('les notes de test complètes (séance Push) se lisent dans Réglages : choix « ou », puis les exercices arrivent', () => {
    const push = readFileSync('donnees-test/notes-test-onboarding.txt', 'utf8').split('\n\n')[0];
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={{ ...data, workoutTypes: [{ ...data.workoutTypes[0], exercises: [] }] }} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Remplir depuis mes notes');
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: push } });
    click('Lire mes notes');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled();
    screen.queryAllByRole('radiogroup').forEach(g => {
      const radios = within(g).queryAllByRole('radio');
      if (radios.length && radios.every(r => r.getAttribute('aria-checked') === 'false')) fireEvent.click(radios[0]);
    });
    click('Valider');
    expect(screen.getByDisplayValue('Fentes bulgares')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Gainage')).toBeInTheDocument();
  });

  it('fermer le pop-up d’un 5/3/1 sans Training Max retire la méthode', () => {
    render(<SettingsPanel data={data} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Options de Développé couché');
    click('5/3/1');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Valider' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: /Régler 5\/3\/1/ })).toBeNull();
  });

  it('on touche le titre pour renommer la séance ; le rond et son crayon changent la couleur', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Options de Push' })).toBeNull();
    click('Renommer la séance Push');
    fireEvent.change(screen.getByRole('textbox', { name: 'Nom de la séance' }), { target: { value: 'Haut du corps' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nom de la séance' }), { key: 'Enter' });
    click('Réglages de la séance Haut du corps');
    click('Couleur violet');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Couleur violet' }), { key: 'Escape' });
    click('Enregistrer les réglages');
    expect(saved(onUpdateData).workoutTypes[0]).toMatchObject({ name: 'Haut du corps' });
    expect(saved(onUpdateData).workoutTypes[0].color).not.toBe('189 94% 55%');
  });

  it('deux exercices en superset sont dans un seul bloc', () => {
    const two = { ...data, workoutTypes: [{ ...data.workoutTypes[0], exercises: [
      { id: 'a', name: 'Curl', sets: 3, reps: 10, supersetGroupId: 'g', supersetRole: 'A' as const },
      { id: 'b', name: 'Dips', sets: 3, reps: 10, supersetGroupId: 'g', supersetRole: 'B' as const },
    ] }] };
    render(<SettingsPanel data={two} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click('Ouvrir Push');
    const block = screen.getByRole('group', { name: 'Superset' });
    expect(block).toHaveTextContent('Superset');
    expect(block.querySelectorAll('textarea')).toHaveLength(2);
  });

  it('remplir une séance vide depuis des notes reprend les méthodes écrites', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={{ ...data, workoutTypes: [{ ...data.workoutTypes[0], exercises: [] }] }} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Remplir depuis mes notes');
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Squat 5/3/1\nCurl 3x10 dropset' } });
    click('Lire mes notes');
    click('Enregistrer les réglages');
    const [squat, curl] = saved(onUpdateData).workoutTypes[0].exercises;
    expect(squat.method).toMatchObject({ type: '531' });
    expect(curl.dropSet).toBeDefined();
  });
});

describe('Anciens programmes', () => {
  it('le plus récent est en haut, le plus ancien en bas', () => {
    const programs = [...data.programs!, { id: 'vieux', name: 'Vieux', startedAt: '2024-10-01', endedAt: '2025-01-01' }, { id: 'recent', name: 'Récent', startedAt: '2026-02-01', endedAt: '2026-06-01' }];
    render(<SettingsPanel data={{ ...data, programs }} onUpdateData={vi.fn()} onClose={vi.fn()} />);
    click(/Anciens programmes/);
    const names = screen.getAllByRole('button').map(b => b.textContent ?? '').filter(t => /^(Vieux|Récent)/.test(t));
    expect(names.map(t => t.slice(0, 5))).toEqual(['Récen', 'Vieux']);
    expect(screen.getAllByText(/2026/)[0]).toHaveClass('text-accent-blue');
  });
});

describe('Supprimer une séance dans les Réglages : sans confirmation, avec « Annuler » 6 secondes', () => {
  it('retire la séance tout de suite, puis « Annuler » la remet', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Réglages de la séance Push');
    click('Supprimer la séance');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText('Séance Push supprimée')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réglages de la séance Push' })).toBeNull();
    click('Annuler');
    expect(screen.getByRole('button', { name: 'Réglages de la séance Push' })).toBeInTheDocument();
  });
});

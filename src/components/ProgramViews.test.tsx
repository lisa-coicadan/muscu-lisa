import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SettingsPanel from './SettingsPanel';
import { DEFAULT_APP_DATA, AppData } from '@/lib/types';

const data: AppData = {
  ...DEFAULT_APP_DATA,
  programs: [{ id: 'p1', name: 'PPL' }],
  activeProgramId: 'p1',
  workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', programId: 'p1', exercises: [{ id: 'ex1', name: 'Développé couché', sets: 3, reps: 8, dropSet: {} }] }],
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Nouveau programme depuis des notes', () => {
  it('crée un programme à part et garde l’ancien intact', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Nouveau programme');
    click(/je l’importe de mes notes/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Tes notes' }), { target: { value: 'Push\nDéveloppé couché 4x6' } });
    click('Lire mes notes');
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
    click('Continuer');
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Training Max de Squat' }), { target: { value: '100' } });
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
    expect(screen.getByText('Drop set')).toBeInTheDocument();
    click('Options de Développé couché');
    expect(screen.getByRole('button', { name: 'Drop set' })).toHaveAttribute('aria-pressed', 'true');
    click('Drop set');
    expect(screen.getByRole('button', { name: 'Drop set' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('remplacer un exercice crée un exercice neuf, renommer garde le même', () => {
    const onUpdateData = vi.fn();
    render(<SettingsPanel data={data} onUpdateData={onUpdateData} onClose={vi.fn()} />);
    click('Ouvrir Push');
    click('Options de Développé couché');
    click('Remplacer par un autre exercice');
    fireEvent.change(screen.getByRole('textbox', { name: 'Nouvel exercice' }), { target: { value: 'Pompes' } });
    click('Remplacer');
    click('Enregistrer les réglages');
    const ex = (onUpdateData.mock.calls.at(-1)![0] as AppData).workoutTypes[0].exercises[0];
    expect(ex).toMatchObject({ name: 'Pompes', sets: 3, reps: 8 });
    expect(ex.id).not.toBe('ex1');
    expect(ex.dropSet).toBeUndefined();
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

// Un nouvel utilisateur : des types de séance, mais aucune séance enregistrée.
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import WorkoutTab from './WorkoutTab';
import { AppData, DEFAULT_APP_DATA, Exercise } from '@/lib/types';

const ex = (name: string, more: Partial<Exercise> = {}): Exercise => ({ id: name, name, sets: 2, reps: 5, ...more });
const pair = (name: string, role: 'A' | 'B') => ex(name, { supersetGroupId: 'g', supersetRole: role });
const cases: [string, Exercise[]][] = [
  ['normal', [ex('Rowing barre')]],
  ['drop set', [ex('Curl', { dropSet: { stages: 1 } as never })]],
  ['superset', [pair('Curl', 'A'), pair('Dips', 'B')]],
  ['AMRAP et temps', [ex('Tractions', { amrap: true }), ex('Gainage', { timed: true })]],
  ['5/3/1', [ex('Squat', { method: { type: '531', trainingMax: 0, currentWeek: 1, currentCycle: 1 } })]],
  ['cluster', [ex('Dips', { method: { type: 'cluster', trainingMax: 0 } })]],
  ['EMOM', [ex('Dips', { method: { type: 'emom', trainingMax: 0 } })]],
];

describe('séance sans aucun historique', () => {
  it.each(cases)('%s : démarre et ajoute un échauffement sans valeur cassée', (_, exercises) => {
    const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'w', name: 'Push', color: '189 94% 55%', exercises }] };
    const { container } = render(<WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    const warmup = screen.queryAllByRole('button', { name: /^échauffement/i })[0];
    if (warmup) { fireEvent.click(warmup); fireEvent.click(screen.getAllByRole('button', { name: /^échauffement/i })[0]); }
    expect(container.textContent).not.toMatch(/NaN|undefined|Infinity|Dernière fois/);
    container.querySelectorAll('input').forEach(input => expect(input.value).not.toMatch(/NaN|undefined/));
  });
});

import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SortMachines from './SortMachines';
import type { SessionLog } from '@/lib/types';

let saved: SessionLog[] = [];
const Page = ({ weights }: { weights: number[] }) => {
  const [sessions, setSessions] = useState<SessionLog[]>(() => weights.map((weight, i) => ({
    id: `s${i}`, date: `2026-11-${10 + i}`, workoutTypeId: 't', workoutTypeName: 'Jambes', startTime: i,
    sets: [{ exerciseId: 'e', exerciseName: 'Leg press', setNumber: 1, reps: 10, weight, completed: true, equipment: 'machine' }],
  })));
  saved = sessions;
  return <SortMachines sessions={sessions} workoutTypes={[]} onChange={setSessions} />;
};
const marks = () => saved.map(s => s.sets[0].otherMachine);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Trier mes machines', () => {
  it('montre les groupes, ne change rien avant « Enregistrer », puis « Annuler » remet comme avant', () => {
    render(<Page weights={[40, 55, 40]} />);
    click(/Leg press/);
    expect(screen.getByRole('radio', { name: /Machine habituelle/ })).toHaveTextContent('40 kg');
    expect(screen.getByRole('radio', { name: /Autre machine/ })).toHaveTextContent('55 kg');
    expect(marks()).toEqual([undefined, undefined, undefined]);
    click('Enregistrer');
    expect(marks()).toEqual([false, true, false]);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
    click('Annuler');
    expect(marks()).toEqual([undefined, undefined, undefined]);
    expect(screen.getByRole('button', { name: /Leg press/ })).toBeInTheDocument();
  });

  it('choisir une autre habituelle', () => {
    render(<Page weights={[40, 55, 40]} />);
    click(/Leg press/);
    fireEvent.click(screen.getByRole('radio', { name: /Autre machine/ }));
    click('Enregistrer');
    expect(marks()).toEqual([true, false, true]);
  });

  it('déplacer une séance, vers un groupe ou vers une machine de plus', () => {
    render(<Page weights={[40, 55, 40, 55, 40]} />);
    click(/Leg press/);
    click('Autre machine : voir 2 séances');
    click(/11 nov/);
    click('Machine habituelle');
    click('Machine habituelle : voir 4 séances');
    click(/10 nov/);
    click('Encore une autre');
    expect(screen.getByRole('radio', { name: /Autre machine 2/ })).toHaveTextContent('40 kg');
    click('Enregistrer');
    expect(marks()).toEqual([true, false, false, true, false]);
    expect(saved[0].sets[0].otherMachineGroup).not.toBe(saved[3].sets[0].otherMachineGroup);
  });

  it('« C’est la même machine » ne met rien à part', () => {
    render(<Page weights={[40, 55, 40]} />);
    click(/Leg press/);
    click('C’est la même machine');
    expect(marks()).toEqual([false, false, false]);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
  });

  it('environ la moitié : « Oui, unilatéral » garde la même machine, en variante ; « Annuler » défait tout', () => {
    render(<Page weights={[40, 20, 40]} />);
    click(/Leg press/);
    click('Oui, unilatéral');
    expect(screen.getByText('20 kg par côté, même machine')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Autre machine/ })).toBeNull();
    click('Enregistrer');
    expect(saved.map(s => s.sets[0].unilateral)).toEqual([undefined, true, undefined]);
    expect(marks()).toEqual([false, false, false]);
    click('Annuler');
    expect(saved.map(s => s.sets[0].unilateral)).toEqual([undefined, undefined, undefined]);
    expect(marks()).toEqual([undefined, undefined, undefined]);
  });

  it('« Non » : une autre machine, comme les autres', () => {
    render(<Page weights={[40, 20, 40]} />);
    click(/Leg press/);
    click('Oui, unilatéral');
    click('Non');
    click('Enregistrer');
    expect(marks()).toEqual([false, true, false]);
    expect(saved[1].sets[0].unilateral).toBeUndefined();
  });

  it('l’habituelle était en unilatéral : l’autre groupe devient l’habituelle à deux côtés', () => {
    render(<Page weights={[40, 20, 20, 20]} />);
    click(/Leg press/);
    click('Oui, unilatéral');
    expect(screen.getByRole('radio', { name: /Machine habituelle/ })).toHaveTextContent('40 kg');
    click('Enregistrer');
    expect(saved.map(s => !!s.sets[0].unilateral)).toEqual([false, true, true, true]);
    expect(marks()).toEqual([false, false, false, false]);
  });

  it('pas de question d’unilatéral quand l’écart n’est pas de moitié', () => {
    render(<Page weights={[40, 55, 40]} />);
    click(/Leg press/);
    expect(screen.queryByText(/unilatéral/)).toBeNull();
  });

  it('« Oui » puis « Non » sur l’habituelle la remet habituelle', () => {
    render(<Page weights={[40, 20, 20, 20]} />);
    click(/Leg press/);
    click('Oui, unilatéral');
    click('Non');
    expect(screen.getByRole('radio', { name: /Machine habituelle/ })).toHaveTextContent('20 kg');
  });

  it('la question ne porte que sur la moitié de l’habituelle, pas d’une autre machine', () => {
    render(<Page weights={[100, 40, 20, 100, 100, 100]} />);
    click(/Leg press/);
    const asked = screen.getAllByRole('group', { name: /en unilatéral/ }).map(g => g.getAttribute('aria-label'));
    expect(asked).toEqual(['40 kg : en unilatéral ?']);
  });

  it('une machine vidée ne revient pas habituelle sous son ancien numéro', () => {
    render(<Page weights={[40, 40, 55]} />);
    click(/Leg press/);
    fireEvent.click(screen.getByRole('radio', { name: /Autre machine/ }));
    click('Machine habituelle : voir 1 séance');
    click(/12 nov/);
    click('Autre machine');
    click('Machine habituelle : voir 3 séances');
    click(/12 nov/);
    click('Encore une autre');
    expect(screen.getByRole('radio', { name: /Machine habituelle/ })).toHaveTextContent('40 kg');
  });
});

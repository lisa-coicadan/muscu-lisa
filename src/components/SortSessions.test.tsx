import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SortSessions from './SortSessions';
import type { SessionLog, WorkoutType } from '@/lib/types';

let saved: SessionLog[] = [];
let savedTypes: WorkoutType[] = [];
const Page = ({ weights, equipment = 'machine', program = [] }: { weights: number[]; equipment?: 'machine' | null; program?: WorkoutType[] }) => {
  const [sessions, setSessions] = useState<SessionLog[]>(() => weights.map((weight, i) => ({
    id: `s${i}`, date: `2026-11-${10 + i}`, workoutTypeId: 't', workoutTypeName: 'Jambes', startTime: i,
    sets: [{ exerciseId: 'e', exerciseName: 'Leg press', setNumber: 1, reps: 10, weight, completed: true, equipment: equipment ?? undefined }],
  })));
  const [types, setTypes] = useState<WorkoutType[]>(program);
  saved = sessions;
  savedTypes = types;
  return <SortSessions sessions={sessions} workoutTypes={types} onChange={partial => { if (partial.sessions) setSessions(partial.sessions); if (partial.workoutTypes) setTypes(partial.workoutTypes); }} />;
};
const marks = () => saved.map(s => s.sets[0].otherMachine);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Trier mes anciennes séances : les machines', () => {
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

describe('Trier mes anciennes séances : le matériel qui manque', () => {
  const tags = () => saved.map(s => [s.sets[0].equipment, s.sets[0].unilateral]);
  const choose = (range: string, value: string) => fireEvent.change(screen.getByLabelText(`Matériel, ${range}`), { target: { value } });

  it('du matériel aux machines, en une seule fois : rien n’est écrit avant « Enregistrer », et « Annuler » défait tout', () => {
    render(<Page weights={[40, 55, 40]} equipment={null} />);
    click(/Leg press/);
    expect(screen.getByLabelText('Matériel, 40 kg')).toHaveValue('machine');
    expect(screen.getByLabelText('Matériel, 55 kg')).toHaveDisplayValue('Autre machine');
    expect(screen.getByText(/Comptée à part/)).toBeInTheDocument();
    expect(tags()).toEqual([[undefined, undefined], [undefined, undefined], [undefined, undefined]]);
    click('Enregistrer');
    expect(tags().map(t => t[0])).toEqual(['machine', 'machine', 'machine']);
    expect(marks()).toEqual([false, true, false]);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
    click('Annuler');
    expect(tags().map(t => t[0])).toEqual([undefined, undefined, undefined]);
    expect(marks()).toEqual([undefined, undefined, undefined]);
  });

  it('un matériel par groupe : pas de question de machine s’ils diffèrent', () => {
    render(<Page weights={[40, 80, 40]} equipment={null} />);
    click(/Leg press/);
    choose('80 kg', 'smith');
    click('Enregistrer');
    expect(tags().map(t => t[0])).toEqual(['machine', 'smith', 'machine']);
  });

  it('un groupe en unilatéral : pas de question de machine non plus', () => {
    render(<Page weights={[40, 20, 40]} equipment={null} />);
    click(/Leg press/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Unilatéral' })[1]);
    click('Enregistrer');
    expect(tags()).toEqual([['machine', undefined], ['machine', true], ['machine', undefined]]);
  });

  it('« Mettre partout » dit ce qu’il recopie, et n’apparaît que s’il change quelque chose', () => {
    render(<Page weights={[40, 80, 40]} equipment={null} />);
    click(/Leg press/);
    expect(screen.queryByRole('button', { name: /partout/ })).toBeNull();
    choose('40 kg', 'barre');
    click('Mettre « Barre » partout');
    expect(screen.getByLabelText('Matériel, 80 kg')).toHaveValue('barre');
    expect(screen.queryByRole('button', { name: /partout/ })).toBeNull();
  });

  it('« Machine » à la place de « Autre machine » : c’est la même, sans autre question', () => {
    render(<Page weights={[40, 55, 40]} equipment={null} />);
    click(/Leg press/);
    choose('55 kg', 'machine');
    click('Enregistrer');
    expect(marks()).toEqual([false, false, false]);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
  });

  it('« Unilatéral » touché par erreur puis retiré : « Autre machine » revient', () => {
    render(<Page weights={[40, 40, 40, 55, 100]} equipment={null} />);
    click(/Leg press/);
    const last = () => screen.getAllByRole('button', { name: 'Unilatéral' })[2];
    fireEvent.click(last());
    expect(screen.getByLabelText('Matériel, 100 kg')).toHaveValue('machine');
    fireEvent.click(last());
    expect(screen.getByLabelText('Matériel, 100 kg')).toHaveValue('machine+');
  });

  it('même machine choisie sans rien dire de l’écart : la question vient ensuite', () => {
    render(<Page weights={[40, 55, 40]} equipment={null} />);
    click(/Leg press/);
    choose('55 kg', 'smith');
    choose('55 kg', 'machine');
    click('Suivant');
    expect(screen.getByRole('radio', { name: /Autre machine/ })).toHaveTextContent('55 kg');
    click('Enregistrer');
    expect(marks()).toEqual([false, true, false]);
  });

  it('déplacer une séance dans son propre groupe', () => {
    render(<Page weights={[40, 40, 42.5]} equipment={null} />);
    click(/Leg press/);
    click('40 à 42,5 kg : voir 3 séances');
    click(/12 nov/);
    click('À part');
    choose('42,5 kg', 'smith');
    click('Enregistrer');
    expect(tags().map(t => t[0])).toEqual(['machine', 'machine', 'smith']);
  });

  it('« Je ne sais plus » : plus proposé, rien d’inventé', () => {
    render(<Page weights={[40, 80, 40]} equipment={null} />);
    click(/Leg press/);
    click('Je ne sais plus');
    expect(tags().map(t => t[0])).toEqual([undefined, undefined, undefined]);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
  });

  it('tout « À choisir » : impossible d’enregistrer', () => {
    render(<Page weights={[40, 42.5]} equipment={null} />);
    click(/Leg press/);
    choose('40 à 42,5 kg', '');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  it('le matériel va aussi dans le programme, sauf décoché ; « Annuler » le retire', () => {
    const program = [{ id: 't', name: 'Jambes', color: '', exercises: [{ id: 'e', name: 'Leg press', sets: 3, reps: 10 }, { id: 'f', name: 'Squat', sets: 3, reps: 5 }] }];
    const inProgram = () => savedTypes[0].exercises.map(e => e.equipment);
    render(<Page weights={[40, 42.5]} equipment={null} program={program} />);
    click(/Leg press/);
    expect(screen.getByRole('checkbox', { name: /Machine.*dans mon programme/ })).toBeChecked();
    click('Enregistrer');
    expect(inProgram()).toEqual(['machine', undefined]);
    click('Annuler');
    expect(inProgram()).toEqual([undefined, undefined]);
    click(/Leg press/);
    fireEvent.click(screen.getByRole('checkbox', { name: /dans mon programme/ }));
    click('Enregistrer');
    expect(inProgram()).toEqual([undefined, undefined]);
  });
});

describe('Trier mes anciennes séances : cas rares', () => {
  it('« Annuler » pendant que l’exercice est rouvert : les séances reviennent dans la liste', () => {
    render(<Page weights={[40, 80]} equipment={null} />);
    click(/Leg press/);
    fireEvent.change(screen.getByLabelText('Matériel, 80 kg'), { target: { value: 'smith' } });
    fireEvent.change(screen.getByLabelText('Matériel, 40 kg'), { target: { value: '' } });
    click('Enregistrer');
    click(/Leg press/);
    click('Annuler');
    expect(screen.getByLabelText('Matériel, 80 kg')).toHaveValue('machine');
    expect(screen.getByLabelText('Matériel, 40 kg')).toHaveValue('machine+');
  });

  it('« Mettre partout » garde un groupe déjà en unilatéral', () => {
    render(<Page weights={[40, 20]} equipment={null} />);
    click(/Leg press/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Unilatéral' })[1]);
    fireEvent.change(screen.getByLabelText('Matériel, 40 kg'), { target: { value: 'barre' } });
    click('Mettre « Barre » partout');
    expect(screen.getAllByRole('button', { name: 'Unilatéral' }).map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });
});

describe('Trier mes anciennes séances : plusieurs questions pour un exercice', () => {
  const Two = () => {
    const rows = [[80], [40, true], [45], [52, true], [80]] as [number, boolean?][];
    const [sessions, setSessions] = useState<SessionLog[]>(() => rows.map(([weight, unilateral], i) => ({
      id: `s${i}`, date: `2026-11-${10 + i}`, workoutTypeId: 't', workoutTypeName: 'Jambes', startTime: i,
      sets: [{ exerciseId: 'e', exerciseName: 'Leg press', setNumber: 1, reps: 10, weight, completed: true, equipment: 'machine', unilateral }],
    })));
    saved = sessions;
    return <SortSessions sessions={sessions} workoutTypes={[]} onChange={p => p.sessions && setSessions(p.sessions)} />;
  };
  it('une réponse qui règle aussi la suivante enregistre tout de suite, sans page vide', () => {
    render(<Two />);
    click(/Leg press/);
    click('Oui, unilatéral');
    click('Suivant');
    expect(saved[2].sets[0].unilateral).toBe(true);
    expect(screen.getByText('Tout est trié.')).toBeInTheDocument();
  });
});

describe('Trier mes anciennes séances : barre et haltères le même jour', () => {
  const Both = () => {
    const [sessions, setSessions] = useState<SessionLog[]>(() => [10, 11].map((d, i) => ({
      id: `s${i}`, date: `2026-11-${d}`, workoutTypeId: 't', workoutTypeName: 'Haut', startTime: i,
      sets: [['e', 15], ['f', 10]].map(([id, weight]) => ({ exerciseId: id as string, exerciseName: 'Développé militaire', setNumber: 1, reps: 8, weight: weight as number, completed: true })),
    })));
    const [types, setTypes] = useState<WorkoutType[]>([{ id: 't', name: 'Haut', color: '', exercises: ['e', 'f'].map(id => ({ id, name: 'Développé militaire', sets: 3, reps: 8 })) }]);
    saved = sessions;
    savedTypes = types;
    return <SortSessions sessions={sessions} workoutTypes={types} onChange={p => { if (p.sessions) setSessions(p.sessions); if (p.workoutTypes) setTypes(p.workoutTypes); }} />;
  };
  it('déjà séparés : il n’y a qu’à enregistrer, et chaque ligne du programme prend le sien', () => {
    render(<Both />);
    click(/Développé militaire/);
    expect(screen.getByLabelText('Matériel, 15 kg')).toHaveValue('barre');
    expect(screen.getByLabelText('Matériel, 10 kg')).toHaveValue('halteres');
    expect(screen.getByRole('checkbox', { name: 'Mettre aussi « Barre » et « Haltères » dans mon programme' })).toBeChecked();
    click('Enregistrer');
    expect(saved.map(s => s.sets.map(x => x.equipment))).toEqual([['barre', 'halteres'], ['barre', 'halteres']]);
    expect(savedTypes[0].exercises.map(e => e.equipment)).toEqual(['barre', 'halteres']);
  });
});

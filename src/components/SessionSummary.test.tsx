import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SessionSummary from './SessionSummary';
import { SessionLog, SetLog, WorkoutType } from '@/lib/types';

const bench = (weight: number, failed?: boolean): SetLog =>
  ({ exerciseId: 'b', exerciseName: 'Développé couché', setNumber: 1, reps: 1, weight, completed: true, failed });
const session = (id: string, date: string, sets: SetLog[]): SessionLog =>
  ({ id, date, workoutTypeId: 't1', workoutTypeName: 'Push', startTime: 1788278400000, duration: 60, sets });

const finish = (previous: SetLog[], today: SetLog[]) => render(
  <SessionSummary
    session={session('s2', '2026-09-08', today)}
    previousSessions={[session('s1', '2026-09-01', previous)]}
    workoutTypes={[]}
    gender="F"
    bodyWeightLogs={[{ date: '2026-08-01', weight: 60 }]}
    onSave={vi.fn()}
    onBack={vi.fn()}
  />,
);

describe('récap — « Nouveau niveau ! » ignore les tentatives ratées', () => {
  it('ne célèbre pas une barre ratée', () => {
    finish([bench(35)], [bench(36), bench(60, true)]);
    expect(screen.queryByText('Nouveau niveau !')).not.toBeInTheDocument();
  });

  it('célèbre toujours une vraie barre, même après un ancien échec plus lourd', () => {
    finish([bench(35), bench(80, true)], [bench(50)]);
    expect(screen.getByText('Nouveau niveau !')).toBeInTheDocument();
  });
});

describe('récap — la méthode suit l’exercice, pas son nom', () => {
  const types: WorkoutType[] = [
    { id: 't0', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] },
    { id: 't1', name: 'B', color: '0 0% 0%', exercises: [{ id: 'libre', name: 'Tractions lestées', sets: 4, reps: 5 }] },
  ];
  const series = (exerciseId: string) => [1, 2, 3, 4].map((n): SetLog =>
    ({ exerciseId, exerciseName: 'Tractions lestées', setNumber: n, reps: 5, weight: 5, completed: true }));
  const recap = (sets: SetLog[]) => render(
    <SessionSummary session={session('s2', '2026-09-08', sets)} previousSessions={[]} workoutTypes={types} onSave={vi.fn()} onBack={vi.fn()} />,
  );
  const compte = () => screen.getByText('Séries faites').previousElementSibling;

  it('compte 4 séries classiques, sans mention EMOM', () => {
    recap(series('libre'));
    expect(compte()).toHaveTextContent(/^4$/);
    expect(screen.queryByText(/EMOM/)).not.toBeInTheDocument();
  });

  it('compte toujours un EMOM comme un seul bloc', () => {
    recap(series('emom'));
    expect(compte()).toHaveTextContent(/^1$/);
    expect(screen.getByText(/EMOM/)).toBeInTheDocument();
  });
});

describe('récap — la progression ignore les tentatives ratées', () => {
  it('compare les meilleures barres réussies, aujourd’hui comme la dernière fois', () => {
    finish([bench(40), bench(60, true)], [bench(42), bench(70, true)]);
    expect(screen.getByText('+2kg')).toBeInTheDocument();
  });

  it('n’affiche aucune progression quand tout est raté aujourd’hui', () => {
    finish([bench(40)], [bench(70, true)]);
    expect(screen.queryByText(/kg$/, { selector: 'span.text-xs.font-medium' })).not.toBeInTheDocument();
    expect(screen.getByText('70 kg × 1')).toBeInTheDocument();
  });
});

describe('récap — une séance saisie après coup', () => {
  it('se compare à la séance qui la précède, pas à une plus récente', () => {
    render(
      <SessionSummary
        session={session('s2', '2026-09-08', [bench(40)])}
        previousSessions={[session('s1', '2026-09-01', [bench(35)]), session('s3', '2026-09-15', [bench(60)])]}
        workoutTypes={[]}
        onSave={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(screen.getByText('+5kg')).toBeInTheDocument();
  });
});

describe('récap — les séries ratées', () => {
  it('sont étiquetées « Raté », et elles seules', () => {
    finish([bench(35)], [bench(36), bench(60, true)]);
    const badges = screen.getAllByText('Raté');
    expect(badges).toHaveLength(1);
    expect(badges[0].parentElement!.parentElement).toHaveTextContent('60 kg × 1');
  });
});

describe('récap — série ratée en gris', () => {
  it('la charge d’une série ratée est en gris, celle d’une série réussie en blanc', () => {
    finish([bench(35)], [bench(36), bench(60, true)]);
    expect(screen.getByText('60 kg × 1')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('36 kg × 1')).toHaveClass('text-foreground');
  });
});

describe('récap — un test 1RM sur un exercice EMOM', () => {
  const types: WorkoutType[] = [{ id: 't1', name: 'A', color: '0 0% 0%', exercises: [{ id: 'emom', name: 'Tractions lestées', sets: 8, reps: 2, method: { type: 'emom', trainingMax: 15 } }] }];
  const palier = (n: number): SetLog => ({ exerciseId: 'emom', exerciseName: 'Tractions lestées', setNumber: n, reps: 1, weight: 5 * n, completed: true, isTestMax: true });

  it('compte chaque palier et n’affiche pas « EMOM »', () => {
    render(<SessionSummary session={session('s2', '2026-09-08', [palier(1), palier(2), palier(3)])} previousSessions={[]} workoutTypes={types} onSave={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText('Séries faites').previousElementSibling).toHaveTextContent(/^3$/);
    expect(screen.queryByText(/EMOM —/)).not.toBeInTheDocument();
  });
});

describe('récap — le volume se compare à la séance qui précède', () => {
  it('ignore une séance plus récente, même enregistrée plus tôt', () => {
    render(
      <SessionSummary
        session={session('s2', '2026-09-08', [bench(40)])}
        previousSessions={[session('s3', '2026-09-15', [bench(60)]), session('s1', '2026-09-01', [bench(35)])]}
        workoutTypes={[]}
        onSave={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(screen.getByText(/vs dernière séance/)).toHaveTextContent('(35 kg)');
    expect(screen.getByText(/Moyenne/)).toHaveTextContent('sur 1 séance');
  });
});

describe('récap — mode Simple', () => {
  const recap = (simple: boolean) => render(
    <SessionSummary
      session={session('s2', '2026-09-08', [bench(40)])}
      previousSessions={[]}
      workoutTypes={[]}
      onSave={vi.fn()}
      onBack={vi.fn()}
      simple={simple}
    />,
  );

  it('garde le ressenti mais masque la note d\'effort par exercice', () => {
    recap(true);
    expect(screen.getByRole('group', { name: 'Comment tu t’es senti·e ?' })).toBeInTheDocument();
    expect(screen.queryByText(/sans note \(facultatif\)/)).not.toBeInTheDocument();
  });

  it('en Complet, le ressenti est bien là aussi', () => {
    recap(false);
    expect(screen.getByRole('group', { name: 'Comment tu t’es senti·e ?' })).toBeInTheDocument();
  });
});

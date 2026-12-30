import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import FriendsDemo from './FriendsDemo';
import { DEFAULT_APP_DATA, type AppData, type SetLog } from '@/lib/types';

const s = (exerciseName: string, weight: number): SetLog => ({ exerciseId: exerciseName, exerciseName, setNumber: 1, weight, reps: 1, completed: true });
const data = {
  ...DEFAULT_APP_DATA, gender: 'F', bodyWeightLogs: [{ date: '2026-01-01', weight: 60 }],
  sessions: [{ id: 'a', date: '2026-12-01', workoutTypeId: 'w', workoutTypeName: 'W', startTime: 1, sets: [s('Squat', 110), s('Développé couché', 46)] }],
} as AppData;
const show = (own: AppData, meRoot = true) => {
  render(<FriendsDemo withMe meRoot={meRoot} mine={{ data: own, onUpdate: vi.fn() }} />);
  if (meRoot) fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
};

describe('Moi : mes niveaux', () => {
  const cards = () => within(within(screen.getByRole('region', { name: 'Mes niveaux' })).getByRole('list')).getAllByRole('button');

  it('une carte par record, d’Élite à Novice, sans le poids à atteindre ; matériel en étiquette', () => {
    show(data);
    expect(cards().map((c) => c.textContent)).toEqual([expect.stringMatching(/^SquatBarre1 × 110 kgÉlite$/), expect.stringMatching(/^Développé couchéBarre1 × 46 kgAvancé$/)]);
    expect(screen.getByText('Barre', { selector: 'li:first-child span' })).toHaveClass('rounded-full');
    expect(screen.queryByText(/58 kg/)).toBeNull();
    const source = screen.getByRole('link', { name: 'Official Streetlifting' });
    expect(source).toHaveAttribute('href', 'https://ranking.officialstreetlifting.com');
    expect(source).toHaveClass('text-muted-foreground');
  });

  it('tri par date : le dernier record en haut ; retour au tri par niveau', () => {
    show({ ...data, sessions: [...data.sessions, { ...data.sessions[0], id: 'b', date: '2026-12-20', sets: [s('Développé couché', 47)] }] });
    fireEvent.click(screen.getByRole('button', { name: 'Date' }));
    expect(cards()[0]).toHaveTextContent('Développé couché');
    fireEvent.click(screen.getByRole('button', { name: 'Niveau' }));
    expect(cards()[0]).toHaveTextContent('Squat');
  });

  it('la carte s’ouvre en grand, avec le poids à atteindre au-dessus de la dernière barre verte, puis se partage en image', async () => {
    show(data);
    fireEvent.click(cards()[1]);
    const big = screen.getByRole('article', { name: 'Record · Développé couché' });
    expect(big).toHaveTextContent(/1 × 46 kg.*Avancé.*Élite à 58 kg/);
    expect(within(big).getByText('58 kg', { exact: false, selector: 'p[style*="grid-column"]' })).toHaveStyle({ gridColumn: '4' });
    fireEvent.click(screen.getByRole('button', { name: 'Partager' }));
    const share = await screen.findByRole('dialog', { name: 'Partager mon record' });
    expect(within(share).getByRole('button', { name: 'Partager ou enregistrer' })).toBeInTheDocument();
    fireEvent.click(within(share).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir l’exercice' }));
    expect(screen.getAllByRole('tab', { name: 'Records' }).pop()).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: /Voir tous les niveaux/ })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Retour' }).pop()!);
    expect(screen.getByRole('article', { name: 'Record · Développé couché' })).toBeInTheDocument();
  });

  it('un exercice assisté : l’aide en négatif, sans 1RM estimé', () => {
    show({ ...data, sessions: [{ ...data.sessions[0], sets: [...data.sessions[0].sets, { ...s('Tractions', 20), equipment: 'elastique' }] }] });
    fireEvent.click(within(screen.getByRole('region', { name: 'Autres records' })).getByRole('button'));
    const big = screen.getByRole('article', { name: 'Record · Tractions' });
    expect(big).toHaveTextContent(/1 × pdc -20 kg/);
    expect(big).not.toHaveTextContent(/1RM/);
  });

  it('autres records : mêmes cartes sans niveau, cliquables et partageables  ; machines comprises ; les sources tout en bas', async () => {
    show({ ...data, sessions: [{ ...data.sessions[0], sets: [...data.sessions[0].sets, s('Arraché', 30), s('Leg press', 100)] }] });
    const others = screen.getByRole('region', { name: 'Autres records' });
    expect(within(others).getAllByRole('button').map((b) => b.textContent)).toEqual(['Arraché1 × 30 kg', 'Leg pressMachine1 × 100 kg']);
    expect(screen.queryByRole('heading', { name: 'Derniers records' })).toBeNull();
    expect(others.compareDocumentPosition(screen.getByRole('link', { name: 'OpenPowerlifting' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(within(others).getAllByRole('button')[0]);
    const big = screen.getByRole('article', { name: 'Record · Arraché' });
    expect(big).toHaveTextContent(/1 × 30 kg/);
    expect(big).not.toHaveTextContent(/Niveau/);
    fireEvent.click(screen.getByRole('button', { name: 'Partager' }));
    expect(await screen.findByRole('dialog', { name: 'Partager mon record' })).toBeInTheDocument();
  });

  it('Élite : rien à atteindre au-dessus des barres', () => {
    show(data);
    fireEvent.click(cards()[0]);
    expect(screen.getByRole('article', { name: 'Record · Squat' })).not.toHaveTextContent(/(Élite|Avancé) à/);
  });

  it('sexe manquant : le dit ; aucun exercice à niveau : pas de carte', () => {
    show({ ...data, gender: null });
    expect(screen.getByRole('region', { name: 'Mes niveaux' })).toHaveTextContent('Renseigne ton sexe et ton poids');
  });

  it('jamais sur le profil d’un ami ni dans l’onglet Amis', () => {
    show(data, false);
    fireEvent.click(screen.getAllByRole('button', { name: /Alice/ })[0]);
    const tab = screen.queryByRole('tab', { name: 'Records' });
    if (tab) fireEvent.click(tab);
    expect(tab).not.toBeNull();
    expect(screen.queryByText('Mes niveaux')).toBeNull();
  });
});

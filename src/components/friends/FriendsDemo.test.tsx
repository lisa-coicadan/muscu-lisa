import { openTarget } from '@/lib/notifOpen';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FriendsDemo from './FriendsDemo';
import FriendsTab from '@/components/FriendsTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

const click = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
const svc = { getSession: async () => null, onSessionChange: () => () => {} } as unknown as CloudAccountService;

describe('onglet Amis en essai', () => {
  it('visible sur la version d’essai seulement', () => {
    const { unmount } = render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} channel="prod" />);
    expect(screen.queryByText('Classement de la semaine')).not.toBeInTheDocument();
    unmount();
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} channel="dev" />);
    expect(screen.getByText('Classement de la semaine')).toBeInTheDocument();
    expect(screen.getByText(/sont inventées/)).toBeInTheDocument();
  });

  it('une motivation fermée reste dans la liste, et on peut y répondre', () => {
    render(<FriendsDemo />);
    click('Fermer');
    expect(screen.queryByText('Sam te motive')).not.toBeInTheDocument();
    click('Notifications');
    expect(screen.getByText('Sam te motive')).toBeInTheDocument();
    click('Répondre');
    fireEvent.change(screen.getByLabelText('Ton message'), { target: { value: 'Ok pour jeudi' } });
    click('Envoyer');
    expect(screen.getByText('Réponse envoyée ✓')).toBeInTheDocument();
  });

  it('une séance d’ami : ni RPE ni 1RM par exercice, et un commentaire s’ajoute', async () => {
    render(<FriendsDemo />);
    click(/Full body/);
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
    fireEvent.change(screen.getAllByLabelText('Commentaire')[0], { target: { value: 'Joli' } });
    click('Envoyer');
    expect((await screen.findAllByText('« Joli »')).length).toBeGreaterThan(0);
  });

  it('accepter une demande retire le bouton des demandes', () => {
    render(<FriendsDemo />);
    click(/Demandes d’ami/);
    click('Accepter');
    expect(screen.getByText('Aucune demande en attente.')).toBeInTheDocument();
    click('Retour');
    expect(screen.queryByRole('button', { name: /Demandes d’ami/ })).not.toBeInTheDocument();
  });

  it('semaine dernière : le nom de la personne qui a gagné', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    click('Période précédente');
    expect(screen.getByText(/^Semaine dernière · /)).toBeInTheDocument();
    expect(screen.getByText("Tu as gagné")).toBeInTheDocument();
  });

  it('classement : Semaine ou Mois, avec une flèche pour reculer et une pour revenir', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    expect(screen.getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/^Cette semaine · /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Période suivante' })).toBeDisabled();
    click('Mois');
    expect(screen.getByText(/^Ce mois · /)).toBeInTheDocument();
    click('Période précédente');
    expect(screen.getByText(/^Mois dernier · /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Période précédente' })).toBeDisabled();
    click('Période suivante');
    expect(screen.getByText(/^Ce mois · /)).toBeInTheDocument();
    click('Semaine');
    expect(screen.getByText(/^Cette semaine · /)).toBeInTheDocument();
  });

  it('« Notifications » sous « Mes épingles » : un interrupteur par type, tout activé au départ, le choix se garde', () => {
    localStorage.removeItem('notif-prefs');
    render(<FriendsDemo accountReady account={(extra) => <div>{extra}</div>} />);
    click('Mon compte');
    expect(screen.queryByText(/Notifications activées/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Notifications', { selector: 'span' }).closest('button')!);
    expect(screen.getByText('Tout est activé au départ.')).toBeInTheDocument();
    for (const label of ['Demandes d’ami', 'J’aime sur mes séances', 'Commentaires', 'Messages de motivation']) {
      expect(screen.getByRole('switch', { name: label })).toHaveAttribute('aria-checked', 'true');
    }
    fireEvent.click(screen.getByRole('switch', { name: 'Commentaires' }));
    expect(screen.getByRole('switch', { name: 'Commentaires' })).toHaveAttribute('aria-checked', 'false');
    expect(JSON.parse(localStorage.getItem('notif-prefs')!)).toMatchObject({ comments: false, likes: true });
  });

  it('page Moi : sans bouton Retour, titre « Moi », et les réglages avancés s’ouvrent d’ici', () => {
    const advanced = vi.fn();
    render(<FriendsDemo meRoot withMe onAdvanced={advanced} accountReady account={(extra) => <div>{extra}</div>} />);
    expect(screen.getByRole('heading', { name: 'Moi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument();
    expect(screen.getByText(/Mes amis ·/)).toBeInTheDocument();
    click('Réglages avancés');
    expect(advanced).toHaveBeenCalledTimes(1);
  });

  it('avec l’onglet Moi, Amis n’a plus de bouton « Mon compte »', () => {
    render(<FriendsDemo withMe />);
    expect(screen.queryByRole('button', { name: 'Mon compte' })).not.toBeInTheDocument();
  });

  it('« Mon compte » réunit les amis et le vrai compte', () => {
    render(<FriendsDemo accountReady account={(extra) => <div><p>page du compte</p>{extra}</div>} />);
    click('Mon compte');
    expect(screen.getByText(/Mes amis ·/)).toBeInTheDocument();
    expect(screen.getByText('page du compte')).toBeInTheDocument();
  });

  it('on voit qui a aimé, et les notifications le disent', () => {
    render(<FriendsDemo />);
    click('Aimé par Sam et Noa');
    expect(screen.getByRole('dialog', { name: 'Qui a aimé' })).toHaveTextContent('Noa');
    click('Fermer');
    click('Notifications');
    expect(screen.getAllByText(/a aimé ta séance « Jambes »/).length).toBe(2);
  });

  it('ma séance se distingue ; les commentaires sont visibles dans le fil', () => {
    render(<FriendsDemo />);
    expect(screen.getByText('Ta séance')).toBeInTheDocument();
    expect(screen.getByText('« Le développé couché monte bien ! »')).toBeInTheDocument();
  });
});

describe('j’aime', () => {
  it('ne recrée pas les commentaires (leur animation ne rejoue pas)', async () => {
    render(<FriendsDemo />);
    const list = screen.getAllByRole('list', { name: 'Commentaires' })[0];
    fireEvent.click(screen.getAllByRole('button', { name: 'J’aime' })[0]);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'J’aime' })[0]).toHaveAttribute('aria-pressed', 'true'));
    expect(list.isConnected).toBe(true);
  });
});

describe('exercices non faits, vue amis', () => {
  it('la ligne n’apparaît qu’une fois par séance', () => {
    render(<FriendsDemo />);
    fireEvent.click(screen.getByText('Full body').closest('button')!);
    expect(screen.getAllByText('1 exercice non fait')).toHaveLength(1);
  });
});

describe('j’aime et podium', () => {
  it('le cœur s’anime à l’appui seulement', () => {
    render(<FriendsDemo />);
    expect(document.querySelector('.motion-safe\\:animate-like')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'J’aime', pressed: false })[0]);
    expect(document.querySelectorAll('.motion-safe\\:animate-like')).toHaveLength(1);
  });
});

describe('phrase du classement', () => {
  it('reste courte pour tenir sur une ligne', () => {
    render(<FriendsDemo />);
    const line = screen.getByText(/pour passer devant/);
    expect(line.textContent).not.toContain('de muscu');
  });
});

describe('notification touchée', () => {
  it('ouvre directement les demandes d’ami', () => {
    openTarget('requests');
    render(<FriendsDemo />);
    expect(screen.getByRole('button', { name: 'Accepter' })).toBeInTheDocument();
  });
});

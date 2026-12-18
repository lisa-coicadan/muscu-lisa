import { openTarget } from '@/lib/notifOpen';
import { describe, it, expect } from 'vitest';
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
    click('Semaine dernière');
    expect(screen.getByText("Tu as gagné")).toBeInTheDocument();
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

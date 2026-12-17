import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
    render(<FriendsDemo onAccount={() => {}} />);
    click('Fermer');
    expect(screen.queryByText('Sam te motive')).not.toBeInTheDocument();
    click('Messages de motivation');
    expect(screen.getByText('Sam te motive')).toBeInTheDocument();
    click('Répondre');
    fireEvent.change(screen.getByLabelText('Ton message'), { target: { value: 'Ok pour jeudi' } });
    click('Envoyer');
    expect(screen.getByText('Réponse envoyée ✓')).toBeInTheDocument();
  });

  it('les amis ne voient ni RPE ni 1RM par exercice', () => {
    render(<FriendsDemo onAccount={() => {}} />);
    click('Commentaires');
    expect(screen.queryByText('RPE 9')).not.toBeInTheDocument();
    expect(screen.queryByText(/-3 %/)).not.toBeInTheDocument();
    click('Vu par moi');
    expect(screen.getAllByText('RPE 9').length).toBeGreaterThan(0);
    expect(screen.getByText(/-3 %/)).toBeInTheDocument();
  });

  it('accepter une demande retire le bouton des demandes', () => {
    render(<FriendsDemo onAccount={() => {}} />);
    click(/Demandes d’ami/);
    click('Accepter');
    expect(screen.getByText('Aucune demande en attente.')).toBeInTheDocument();
    click('Retour');
    expect(screen.queryByRole('button', { name: /Demandes d’ami/ })).not.toBeInTheDocument();
  });

  it('semaine dernière : le nom de la personne qui a gagné', () => {
    render(<FriendsDemo onAccount={() => {}} />);
    click(/Classement de la semaine/);
    click('Semaine dernière');
    expect(screen.getByText(/a gagné$/)).toBeInTheDocument();
  });

  it('« Mon compte » mène au vrai compte', () => {
    let opened = 0;
    render(<FriendsDemo onAccount={() => { opened++; }} />);
    click('Mon compte');
    click(/Mes données et mon compte réel/);
    expect(opened).toBe(1);
  });
});

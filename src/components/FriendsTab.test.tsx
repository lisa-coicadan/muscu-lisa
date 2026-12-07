import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FriendsTab from './FriendsTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

const svc = { getSession: async () => null, onSessionChange: () => () => {} } as unknown as CloudAccountService;

describe('onglet Amis', () => {
  it('icône « Mon compte » en haut à droite ; la page « Mon compte » propose de se connecter et, une fois le compte supprimé, d’en créer un', async () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.queryByRole('button', { name: /J’ai déjà un compte/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    expect(await screen.findByRole('button', { name: /J’ai déjà un compte/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Créer mon compte/ })).toBeInTheDocument();
  });

  it('une seule ligne d’annonce', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.getByText('À venir : mise à jour en cours…')).toBeInTheDocument();
  });

  it('l’icône du compte reste au-dessus du bloc centré (qui est remonté et la recouvrait)', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.getByRole('button', { name: 'Mon compte' }).parentElement).toHaveClass('relative', 'z-10');
  });

  it('sans comptes disponibles : l’écran « à venir » comme avant', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} available={false} />);
    expect(screen.getByText(/Onglet à venir/)).toBeInTheDocument();
  });
});

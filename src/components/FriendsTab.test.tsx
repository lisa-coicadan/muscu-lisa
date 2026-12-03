import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FriendsTab from './FriendsTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

const svc = { getSession: async () => null, onSessionChange: () => () => {} } as unknown as CloudAccountService;

describe('onglet Amis', () => {
  it('icône « Mon compte » en haut à droite ; la feuille ne propose jamais de créer un compte, seulement se connecter', async () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(screen.queryByRole('button', { name: 'Me connecter' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mon compte' }));
    expect(await screen.findByRole('button', { name: 'Me connecter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Créer mon compte/ })).not.toBeInTheDocument();
  });

  it('sans comptes disponibles : l’écran « à venir » comme avant', () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} available={false} />);
    expect(screen.getByText(/Onglet à venir/)).toBeInTheDocument();
  });
});

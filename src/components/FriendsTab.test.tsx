import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import FriendsTab from './FriendsTab';
import { DEFAULT_APP_DATA } from '@/lib/types';
import type { CloudAccountService } from '@/lib/cloudSync/account';

const svc = { getSession: async () => null, onSessionChange: () => () => {} } as unknown as CloudAccountService;

describe('onglet Amis', () => {
  it('ne propose jamais de créer un compte : seulement se connecter', async () => {
    render(<FriendsTab data={DEFAULT_APP_DATA} service={svc} />);
    expect(await screen.findByRole('button', { name: 'Me connecter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Créer mon compte/ })).not.toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotifPrompt from './NotifPrompt';
import * as channel from '@/lib/appChannel';
import * as client from '@/lib/cloudSync/client';
import * as shared from '@/lib/cloudSync/sharedService';
import * as push from '@/lib/social/push';

describe('rappel des notifications', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(channel, 'currentChannel').mockReturnValue('dev');
    vi.spyOn(client, 'cloudAccountsAvailable').mockReturnValue(true);
    vi.spyOn(shared, 'hasStoredAccountSession').mockReturnValue(true);
    vi.spyOn(push, 'pushState').mockResolvedValue('off');
  });

  it('revient tant que ce n’est pas activé, sauf refus choisi', async () => {
    const first = render(<NotifPrompt />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    first.unmount();
    render(<NotifPrompt />);
    fireEvent.click(await screen.findByRole('button', { name: 'Je n’en veux pas' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('notif-optout')).toBe('1');
  });

  it('déjà autorisé sur l’iPhone mais abonnement perdu : se réabonne sans fenêtre', async () => {
    vi.stubGlobal('Notification', { permission: 'granted' });
    const enable = vi.spyOn(push, 'enablePush').mockResolvedValue('on');
    render(<NotifPrompt />);
    await waitFor(() => expect(enable).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('pas encore autorisé : la fenêtre s’affiche et rien n’est demandé à l’iPhone', async () => {
    vi.stubGlobal('Notification', { permission: 'default' });
    const enable = vi.spyOn(push, 'enablePush').mockResolvedValue('on');
    render(<NotifPrompt />);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(enable).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

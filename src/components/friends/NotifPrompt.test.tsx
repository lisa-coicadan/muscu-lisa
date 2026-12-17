import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
});

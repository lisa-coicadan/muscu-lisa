import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AutoSyncBadge from './AutoSyncBadge';

describe('pastille de sauvegarde en ligne', () => {
  it('ne montre rien sans compte ni quand tout est à jour', () => {
    const { rerender } = render(<AutoSyncBadge state="off" />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    rerender(<AutoSyncBadge state="idle" />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('dit clairement « en cours », « sauvegardée » et « en attente »', () => {
    const { rerender } = render(<AutoSyncBadge state="syncing" />);
    expect(screen.getByRole('status')).toHaveTextContent('Sauvegarde en ligne');
    rerender(<AutoSyncBadge state="saved" />);
    expect(screen.getByRole('status')).toHaveTextContent('Séance sauvegardée en ligne');
    rerender(<AutoSyncBadge state="waiting" />);
    expect(screen.getByRole('status')).toHaveTextContent(/en attente.*gardé sur ton téléphone/);
    rerender(<AutoSyncBadge state="attention" />);
    expect(screen.getByRole('status')).toHaveTextContent('à vérifier');
  });
  it('« sauvegardée » disparaît tout seul', async () => {
    render(<AutoSyncBadge state="saved" hideMs={30} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});

describe('la pastille ne reste pas devant les boutons', () => {
  it.each(['waiting', 'attention'] as const)('« %s » s\'efface tout seul', async state => {
    render(<AutoSyncBadge state={state} hideMs={30} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});

describe('la pastille dit où aller', () => {
  it('renvoie vers « Mon compte »', () => {
    render(<AutoSyncBadge state="attention" />);
    expect(screen.getByRole('status')).toHaveTextContent('ouvre « Mon compte »');
  });
});

describe('mise à jour depuis le compte', () => {
  it('le dit quand le compte vient de mettre le téléphone à jour', () => {
    render(<AutoSyncBadge state="off" pulled />);
    expect(screen.getByRole('status')).toHaveTextContent('Mis à jour depuis ton compte');
  });
});

describe('connexion perdue', () => {
  it('le dit, et un toucher mène à la reconnexion', () => {
    let n = 0;
    render(<AutoSyncBadge state="signed-out" onReconnect={() => { n++; }} />);
    screen.getByRole('button', { name: 'Reconnecte-toi pour sauvegarder' }).click();
    expect(n).toBe(1);
  });
});

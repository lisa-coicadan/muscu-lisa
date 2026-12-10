import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import MigrationNotice from './MigrationNotice';
import WorkoutTab from './WorkoutTab';
import { announceSessionStart, setSessionInProgress } from '@/lib/migration';
import { AppData, DEFAULT_APP_DATA } from '@/lib/types';

const KEY = 'fitness-tracker-data';
const dialog = () => screen.queryByRole('dialog');
const banner = () => screen.queryByRole('region', { name: 'Changement d\'adresse' });
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => setSessionInProgress(false));
  vi.useRealTimers();
});

describe('annonce du changement d\'adresse', () => {
  it('éteinte : n\'affiche rien, même au démarrage d\'une séance, et ne touche pas aux données', () => {
    const { container } = render(<MigrationNotice />);
    act(() => announceSessionStart());
    expect(container).toBeEmptyDOMElement();
    expect(dialog()).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it('s\'ouvre au lancement avec les étapes, et se ferme à la main en gardant le bandeau', () => {
    render(<MigrationNotice announce />);
    expect(dialog()).toHaveTextContent('muscu-lisa.fr');
    expect(dialog()).toHaveTextContent('Sur l’écran d’accueil');
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(dialog()).toBeInTheDocument();
    close();
    expect(dialog()).not.toBeInTheDocument();
    expect(banner()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les étapes' }));
    expect(dialog()).toBeInTheDocument();
  });

  it('rend la nouvelle adresse cliquable, dans le bandeau comme dans la fenêtre', () => {
    render(<MigrationNotice announce />);
    const links = () => screen.getAllByRole('link', { name: 'muscu-lisa.fr' });
    // Fenêtre ouverte : seuls ses deux liens comptent, le bandeau derrière est masqué.
    expect(links()).toHaveLength(2);
    links().forEach(link => {
      expect(link).toHaveAttribute('href', 'https://muscu-lisa.fr');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });
    close();
    expect(links()).toHaveLength(1);
  });

  it('ne demande pas de répondre « OK »', () => {
    render(<MigrationNotice announce />);
    expect(dialog()).not.toHaveTextContent(/« OK »/);
    expect(dialog()).toHaveTextContent('Vérifie tes séances, et n’enregistre plus rien ici.');
  });

  it('revient au démarrage d\'une séance, puis laisse l\'écran de séance libre', () => {
    render(<MigrationNotice announce />);
    close();
    act(() => { announceSessionStart(); setSessionInProgress(true); });
    expect(dialog()).toBeInTheDocument();
    close();
    expect(banner()).not.toBeInTheDocument();
  });

  it('revient après une longue absence, jamais pendant une séance', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T10:00:00Z'));
    render(<MigrationNotice announce />);
    close();
    const away = (minutes: number) => {
      setHidden(true);
      vi.setSystemTime(Date.now() + minutes * 60_000);
      setHidden(false);
    };
    away(5);
    expect(dialog()).not.toBeInTheDocument();
    act(() => setSessionInProgress(true));
    away(45);
    expect(dialog()).not.toBeInTheDocument();
    act(() => setSessionInProgress(false));
    away(45);
    expect(dialog()).toBeInTheDocument();
  });

  it('ne s\'ouvre pas au lancement si une séance a été interrompue il y a peu', () => {
    localStorage.setItem(KEY, JSON.stringify({
      ...DEFAULT_APP_DATA, setupComplete: true,
      draftSession: { workoutTypeId: 'wt1', sets: [], startTime: Date.now() - 600_000, selectedWeeks: {}, exerciseDifficulty: {} },
    }));
    render(<MigrationNotice announce />);
    expect(dialog()).not.toBeInTheDocument();
    expect(banner()).toBeInTheDocument();
  });

  it('exporte depuis la fenêtre et dit ce qui s\'est passé', async () => {
    Object.assign(navigator, { canShare: () => true, share: vi.fn(async () => {}) });
    render(<MigrationNotice announce />);
    fireEvent.click(screen.getByRole('button', { name: 'Exporter ma sauvegarde' }));
    expect(await screen.findByText(/Sauvegarde envoyée/)).toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });

  it('propose d\'installer l\'app dans un pop-up, avec trois étapes lisibles', () => {
    render(<MigrationNotice advise />);
    const popup = screen.getByRole('dialog');
    expect(popup).toHaveTextContent('Bienvenue ! Commence par installer l’app sur ton écran d’accueil');
    expect(popup.querySelectorAll('li')).toHaveLength(3);
    expect(popup).toHaveTextContent('à gauche de l’adresse');
    expect(popup).toHaveTextContent('puis Partager');
    expect(popup).toHaveTextContent('Sur l’écran d’accueil');
    expect(popup).toHaveTextContent('nouvelle icône');
    expect(popup).toHaveTextContent('muscu');
    expect(popup).toHaveTextContent('lisa');
    expect(popup).not.toHaveTextContent('plus ancien');
    expect(popup).not.toHaveTextContent('qu’il faut utiliser');
    // Pas de bandeau fixe : l'écran Séance reste libre une fois le pop-up fermé.
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('se ferme avec la croix et ne revient pas pendant la visite', () => {
    const { rerender } = render(<MigrationNotice advise />);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    expect(dialog()).not.toBeInTheDocument();
    rerender(<MigrationNotice advise />);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('ne s\'ouvre pas quand le conseil ne s\'applique pas', () => {
    render(<MigrationNotice advise={false} announce={false} />);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('est prévenue par le vrai bouton « Démarrer la séance »', () => {
    const data: AppData = { ...DEFAULT_APP_DATA, workoutTypes: [{ id: 'wt1', name: 'Push', color: '189 94% 55%', exercises: [{ id: 'ex1', name: 'Curl pupitre', sets: 2, reps: 10 }] }] };
    render(<><MigrationNotice announce /><WorkoutTab data={data} onSaveSession={vi.fn()} onUpdateData={vi.fn()} /></>);
    close();
    fireEvent.click(screen.getByRole('button', { name: /démarrer la séance/i }));
    expect(dialog()).toBeInTheDocument();
    close();
    expect(banner()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Curl pupitre' })).toBeInTheDocument();
  });
});

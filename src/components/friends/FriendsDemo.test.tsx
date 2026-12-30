import { openTarget } from '@/lib/notifOpen';
import FriendsScreens from './FriendsScreens';
import type { SocialActions } from '@/lib/social/model';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FriendsDemo from './FriendsDemo';
import FriendsLive from './FriendsLive';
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

  it('une motivation fermée reste dans la liste, et on peut y répondre une seule fois, sans quitter la page', async () => {
    render(<FriendsDemo />);
    click('Fermer');
    expect(screen.queryByText('Raph te motive')).not.toBeInTheDocument();
    click('Notifications');
    expect(screen.getByText('Raph te motive')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Répondre à Raph'), { target: { value: 'Ok pour jeudi' } });
    click('Envoyer');
    expect(await screen.findByText('Ok pour jeudi')).toBeInTheDocument();
    expect(screen.queryByLabelText('Répondre à Raph')).not.toBeInTheDocument();
    expect(screen.getByText('Réponse envoyée ✓')).toBeInTheDocument();
  });

  it('on retire son commentaire ou un commentaire sous sa propre séance, pas celui d’un autre sous la séance d’un ami', async () => {
    render(<FriendsDemo />);
    // Sous « Jambes » (ma séance), le commentaire de Léa se retire.
    expect(screen.getByText('Ça reste solide !')).toBeInTheDocument();
    click('Supprimer ce commentaire');
    await waitFor(() => expect(screen.queryByText('Ça reste solide !')).not.toBeInTheDocument());
    expect(screen.getByText('Commentaire supprimé')).toBeInTheDocument();
    // « Annuler » le remet.
    click('Annuler');
    expect(screen.getByText('Ça reste solide !')).toBeInTheDocument();
  });

  it('aimer un commentaire : le cœur se remplit et le compteur monte, un second appui le retire', async () => {
    render(<FriendsDemo />);
    // Sous « Jambes », personne n'a encore aimé son commentaire.
    const row = screen.getByText('Ça reste solide !').closest('li')!;
    const button = () => row.querySelector('button[aria-label^="Aimer le commentaire"]')!;
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button());
    await waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'true'));
    expect(row.querySelector('button[aria-label^="Voir qui a aimé"]')).toHaveTextContent('1');
    fireEvent.click(button());
    await waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'false'));
    expect(row.querySelector('button[aria-label^="Voir qui a aimé"]')).toBeNull();
  });

  it('fil : une séance de muscu de plus d’une heure s’écrit en heures (choix de Lisa)', () => {
    render(<FriendsDemo />);
    expect(screen.getAllByText('1h 14min').length).toBeGreaterThan(0);
  });

  it('le nombre de j’aime garde sa zone de 44 px mais ne prend que la largeur du chiffre', () => {
    render(<FriendsDemo />);
    click(/Full body/);
    const row = screen.getAllByText('Tu me motives à y retourner.')[0].closest('li')!;
    expect(row.querySelector('button[aria-label^="Voir qui a aimé"]')).toHaveClass('min-h-11', 'min-w-11', '-ml-8');
  });

  it('mon propre commentaire ne s’aime pas : pas de bouton cœur ; le nombre de j’aime reçus ouvre la liste', () => {
    render(<FriendsDemo />);
    const row = screen.getByText('Merci Léa !').closest('li')!;
    expect(row.querySelector('button[aria-label^="Aimer le commentaire"]')).toBeNull();
    fireEvent.click(row.querySelector('button[aria-label^="Voir qui a aimé"]')!);
    const list = screen.getByRole('dialog', { name: 'Qui a aimé' });
    expect(list).toHaveTextContent('Léa');
    expect(list).not.toHaveTextContent('Raph');
  });

  it('commentaire d’un ami : le nombre de j’aime montre qui a aimé, sans aimer à ma place', () => {
    render(<FriendsDemo />);
    click(/Full body/);
    const row = screen.getAllByText('Tu me motives à y retourner.')[0].closest('li')!;
    fireEvent.click(row.querySelector('button[aria-label^="Voir qui a aimé"]')!);
    const list = screen.getByRole('dialog', { name: 'Qui a aimé' });
    expect(list).toHaveTextContent('Raph');
    expect(list).toHaveTextContent('Alice');
    expect(row.querySelector('button[aria-label^="Aimer"]')).toHaveAttribute('aria-pressed', 'false');
  });

  it('Notifications : toutes les lignes écrivent l’heure de la même façon (jour et heure), jamais « il y a … »', () => {
    render(<FriendsDemo />);
    click('Notifications');
    const page = screen.getByRole('heading', { name: 'Notifications' }).parentElement!.parentElement!;
    // Motivation, réponse et mon message d'origine, les j'aime d'une séance (une seule ligne), 1 commentaire, 1 j'aime de commentaire.
    expect(page.textContent!.match(/(aujourd’hui|hier|dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi) à \d+h/g)).toHaveLength(6);
    expect(page).not.toHaveTextContent(/il y a|à l’instant/);
  });

  it('Notifications : qui a aimé mon commentaire, et à quelle heure ; toucher ouvre la séance', () => {
    render(<FriendsDemo />);
    click('Notifications');
    const line = screen.getByText(/a aimé ton commentaire « Merci Léa ! »/).closest('button')!;
    expect(line).toHaveTextContent(/^Léa a aimé ton commentaire/);
    expect(line).toHaveTextContent(/(aujourd’hui|hier) à \d+h/);
    fireEvent.click(line);
    expect(screen.getByRole('heading', { name: 'Jambes' })).toBeInTheDocument();
  });

  it('classement : la semaine va du lundi au dimanche, et repart le lundi même si l’app est restée ouverte', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 11, 20, 22, 0)); // dimanche soir
      render(<FriendsDemo />);
      click(/Classement de la semaine/);
      expect(screen.getByText('Cette semaine')).toBeInTheDocument();
      expect(screen.getByText(/^14 au 20 déc\. · 0 j restants$/)).toBeInTheDocument();
      vi.setSystemTime(new Date(2026, 11, 21, 8, 0)); // lundi matin, app reprise
      fireEvent(document, new Event('visibilitychange'));
      expect(screen.getByText(/^21 au 27 déc/)).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('refermer une séance ramène le fil là où on en était, pas tout en haut', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<FriendsDemo />);
    Object.defineProperty(window, 'scrollY', { value: 420, configurable: true });
    fireEvent.scroll(window);
    click(/Full body/);
    // L'ouverture de la séance remet la page du dessous en haut.
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    fireEvent.scroll(window);
    scrollTo.mockClear();
    click('Retour');
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 420));
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    scrollTo.mockRestore();
  });

  it('une séance d’ami : ni RPE ni 1RM par exercice, et un commentaire s’ajoute', async () => {
    render(<FriendsDemo />);
    click(/Full body/);
    expect(screen.queryByText(/RPE/)).not.toBeInTheDocument();
    fireEvent.change(screen.getAllByLabelText('Commentaire')[0], { target: { value: 'Joli' } });
    click('Envoyer');
    expect((await screen.findAllByText('Joli')).length).toBeGreaterThan(0);
  });

  it('le fil compte les séries de chaque séance, plus les répétitions', () => {
    render(<FriendsDemo />);
    expect(screen.getAllByText('séries').length).toBeGreaterThan(0);
    expect(screen.queryByText('répétitions')).not.toBeInTheDocument();
  });

  it('cœur et « Commenter » côte à côte, teinté de rose seulement si j’aime, et « Aimé par … » en dessous', () => {
    render(<FriendsDemo />);
    const heart = screen.getAllByRole('button', { name: 'J’aime' })[0];
    const bubble = screen.getAllByRole('button', { name: /^Commenter/ })[0];
    expect(heart.parentElement).toBe(bubble.parentElement);
    expect(heart.className).not.toMatch(/bg-primary/);
    const likers = screen.getAllByRole('button', { name: /^Aimé par/ })[0];
    expect(heart.parentElement!.nextElementSibling).toBe(likers.parentElement);
    fireEvent.click(heart);
    expect(heart.className).toMatch(/bg-primary/);
  });

  it('une durée de cardio à virgule (31,333… min) s’affiche en minutes et secondes', () => {
    render(<FriendsDemo />);
    expect(screen.getByText('31min20')).toBeInTheDocument();
    expect(screen.queryByText(/31\.3/)).not.toBeInTheDocument();
  });

  it('une course montre son allure, entre la distance et la durée', () => {
    render(<FriendsDemo />);
    const value = screen.getByText('6:02 /km');
    expect(value.nextElementSibling).toHaveTextContent('allure');
    expect(value.closest('[data-facts]')).toHaveTextContent(/5,2 km.*6:02 \/km.*31min20/);
  });

  it('le tonnage du fil tient sur une ligne (« 10 848 kg » jamais coupé)', () => {
    render(<FriendsDemo />);
    expect(screen.getAllByText(/^10\s?848$/)[0]).toHaveClass('whitespace-nowrap');
  });

  it('accepter une demande retire le bouton des demandes', () => {
    render(<FriendsDemo />);
    click(/Demandes d’ami/);
    click('Accepter');
    expect(screen.getByText('Aucune demande en attente.')).toBeInTheDocument();
    click('Retour');
    expect(screen.queryByRole('button', { name: /Demandes d’ami/ })).not.toBeInTheDocument();
  });

  it('me désigner s’écrit toujours « Moi » : podium, classement et j’aime, jamais « Toi » ni « (moi) »', () => {
    const { container } = render(<FriendsDemo />);
    const never = () => {
      expect(container.textContent).not.toMatch(/\bToi\b|\(moi\)/);
      expect(screen.queryByRole('button', { name: /\bToi\b/ })).not.toBeInTheDocument();
    };
    expect(screen.getByRole('button', { name: /^Profil de Moi, \de/ })).toHaveTextContent('Moi');
    fireEvent.click(screen.getAllByRole('button', { name: 'J’aime', pressed: false })[1]); // séance de Léa, aimée par Raph et Alice
    never();
    click(/Classement de la semaine/);
    expect(screen.getAllByRole('button', { name: 'Profil de Moi' }).some((b) => b.closest('ol') && /Moi.*\d+\/\d+/.test(b.textContent!))).toBe(true);
    never();
  });

  it('j’aime : une séance que j’aime seule affiche « Aimé par moi »', () => {
    render(<FriendsDemo />);
    fireEvent.click(screen.getAllByRole('button', { name: 'J’aime' }).find((b) => !b.closest('.mt-2')!.textContent!.includes('Aimé par'))!);
    expect(screen.getByRole('button', { name: 'Aimé par moi' })).toBeInTheDocument();
  });

  it('semaine dernière : le nom de la personne qui a gagné', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    click('Période précédente');
    expect(screen.getByText('Semaine dernière')).toBeInTheDocument();
    expect(screen.getByText("Tu as gagné avec Léa")).toBeInTheDocument();
  });

  it('classement : Semaine ou Mois, avec une flèche pour reculer et une pour revenir', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    expect(screen.getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Cette semaine')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Période suivante' })).toBeDisabled();
    click('Période précédente');
    expect(screen.getByText('Semaine dernière')).toBeInTheDocument();
    // Les amis inventés n'ont que deux semaines d'historique : on ne peut pas reculer plus.
    expect(screen.getByRole('button', { name: 'Période précédente' })).toBeDisabled();
    click('Période suivante');
    expect(screen.getByText('Cette semaine')).toBeInTheDocument();
    click('Mois');
    const month = new Date().toLocaleDateString('fr-FR', { month: 'long' });
    expect(screen.getByText(month[0].toUpperCase() + month.slice(1))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Période suivante' })).toBeDisabled();
  });

  it('classement épuré : jours restants avec les dates, Motiver discret (jamais en rose), une icône par personne dans la liste', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    expect(screen.getByText(/j restants/).previousElementSibling?.textContent).toBe('Cette semaine');
    const motiver = screen.getAllByRole('button', { name: /^Motiver / });
    expect(motiver.length).toBeGreaterThan(0);
    for (const b of motiver) { expect(b).toHaveTextContent('Motiver'); expect(b.innerHTML + b.className).not.toContain('primary'); }
    // Décision de Lisa (20/12) : chaque ligne a maintenant l'icône de la personne, qui ouvre son profil.
    const rows = document.querySelectorAll('ol > li');
    for (const r of rows) expect(r.querySelector('button[aria-label^="Profil de"]')).not.toBeNull();
  });

  it('classement : les trois premiers en or, argent et bronze, rien de répétitif au-dessus du gagnant, Motiver aussi sur le mois', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    expect(screen.getAllByText('1').find((e) => e.closest('ol'))).toHaveStyle({ color: '#f5c542' });
    click('Mois');
    expect(screen.getAllByRole('button', { name: /^Motiver / }).length).toBeGreaterThan(0);
    click('Période précédente');
    expect(screen.queryByText(/semaine-là|mois-là/i)).not.toBeInTheDocument();
  });

  it('notifications : pas de phrase « Activées sur ce téléphone »', () => {
    render(<FriendsDemo accountReady account={(extra) => <div>{extra}</div>} />);
    click('Mon compte');
    fireEvent.click(screen.getByText('Notifications', { selector: 'span' }).closest('button')!);
    expect(screen.queryByText(/Activées sur ce téléphone/)).not.toBeInTheDocument();
  });

  it('« Notifications » sous « Mes épingles » : un interrupteur par type, tout activé au départ, le choix se garde', () => {
    localStorage.removeItem('notif-prefs');
    render(<FriendsDemo accountReady account={(extra) => <div>{extra}</div>} />);
    click('Mon compte');
    expect(screen.queryByText(/Notifications activées/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Notifications', { selector: 'span' }).closest('button')!);
    expect(screen.queryByText(/Tout est activé/)).not.toBeInTheDocument();
    expect(screen.queryByText(/touche la cloche/)).not.toBeInTheDocument();
    for (const label of ['Demandes d’ami', 'J’aime sur mes séances', 'Commentaires', 'Messages de motivation']) {
      expect(screen.getByRole('switch', { name: label })).toHaveAttribute('aria-checked', 'true');
    }
    fireEvent.click(screen.getByRole('switch', { name: 'Commentaires' }));
    expect(screen.getByRole('switch', { name: 'Commentaires' })).toHaveAttribute('aria-checked', 'false');
    expect(JSON.parse(localStorage.getItem('notif-prefs')!)).toMatchObject({ comments: false, likes: true });
  });

  it('page Moi : mon profil d’abord (amis, épingles, séances), la roue ouvre les réglages rangés en groupes', () => {
    const advanced = vi.fn();
    const sections: [string, [string, string][]][] = [['Mon profil', [['profile', 'Profil'], ['goals', 'Objectifs']]], ['Application', [['backup', 'Sauvegarde et mise à jour']]]];
    render(<FriendsDemo meRoot withMe onAdvanced={advanced} advancedSections={sections} accountReady account={(extra) => <div>{extra}</div>} />);
    expect(screen.getByRole('heading', { name: 'Moi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument();
    // La même page que le profil d'un ami (demande de Lisa) : amis, puis onglets Séances, Records, Muscles.
    expect(screen.getByRole('button', { name: /^\d+\s*amis$/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Séances' })).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getByRole('tabpanel')).getByRole('button', { name: /Jambes/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    expect(screen.getByRole('heading', { name: 'Épinglé' })).toBeInTheDocument();
    expect(screen.queryByText('Réglages avancés')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Réglages' }));
    expect(screen.getByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
    // Retirées des réglages (demande du 30/12) : les épingles sont sur le profil, les notifications dans Amis.
    expect(screen.queryByText('Mes épingles')).not.toBeInTheDocument();
    expect(screen.queryByText('Notifications', { selector: 'span' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Application' })).toBeInTheDocument();
    click('Objectifs');
    expect(advanced).toHaveBeenCalledWith('goals');
  });

  it('les pastilles de profil ne sont jamais roses ni bleues', () => {
    render(<FriendsDemo />);
    const avatars = [...document.querySelectorAll('span[aria-hidden="true"].rounded-full')].filter((e) => /^[A-Z]$/.test(e.textContent ?? ''));
    expect(avatars.length).toBeGreaterThan(0);
    for (const a of avatars) expect(a.className).not.toMatch(/bg-primary|bg-accent/);
  });

  it('la phrase du défi, sous le podium, ouvre le classement', () => {
    render(<FriendsDemo />);
    const tip = screen.getByRole('button', { name: /pour passer devant/ });
    fireEvent.click(tip);
    expect(screen.getByRole('heading', { name: 'Classement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true');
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
    click('Aimé par Raph et Léa');
    expect(screen.getByRole('dialog', { name: 'Qui a aimé' })).toHaveTextContent('Léa');
    click('Fermer');
    click('Notifications');
    expect(screen.getAllByText((_, e) => e?.textContent === 'Raph et Léa ont aimé ta séance Jambes').length).toBeGreaterThan(0);
  });

  it('ma séance se distingue ; les commentaires sont visibles dans le fil', () => {
    render(<FriendsDemo />);
    expect(screen.getByText('Ta séance')).toBeInTheDocument();
    expect(screen.getByText('Le développé couché monte bien !')).toBeInTheDocument();
  });

  it('commentaires dans une bulle grise, sans guillemets', () => {
    render(<FriendsDemo />);
    const text = screen.getByText('Le développé couché monte bien !');
    expect(text.closest('[class*="rounded-2xl"]')).not.toBeNull();
    expect(text.closest('li')!.textContent).not.toMatch(/[«»]/);
  });

  it('le cœur se remplit dès le toucher, sans attendre le serveur', async () => {
    const { default: FriendsScreens } = await import('./FriendsScreens');
    const { useDemoSocial } = await import('./demoFriends');
    // Un serveur qui ne répond jamais : le cœur doit quand même se remplir.
    const like = vi.fn(() => new Promise<void>(() => {}));
    const Slow = () => {
      const { model, actions } = useDemoSocial();
      return <FriendsScreens model={model} actions={{ ...actions, like }} pinChoices={[]} pins={[]} onPins={() => {}} />;
    };
    render(<Slow />);
    const heart = screen.getAllByRole('button', { name: 'J’aime' }).find((b) => b.getAttribute('aria-pressed') === 'false')!;
    fireEvent.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(like).toHaveBeenCalledTimes(1);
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

describe('podium : toucher une personne ouvre son profil', () => {
  it('sur le podium, l’icône ouvre le profil ; le titre ouvre le classement', () => {
    render(<FriendsDemo />);
    click(/^Profil de Raph, 1er/);
    expect(screen.getByRole('heading', { name: 'Raph' })).toBeInTheDocument();
  });

  it('dans le classement, toucher l’icône ou le nom ouvre le profil', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    const row = screen.getAllByRole('button', { name: 'Profil de Alice' })[0];
    expect(row.textContent).toContain('Alice');
    fireEvent.click(row);
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument();
  });

  it('le titre du podium ouvre toujours le classement', () => {
    render(<FriendsDemo />);
    click(/Classement de la semaine/);
    expect(screen.getByText('Tous ensemble')).toBeInTheDocument();
  });
});

describe('profil d’un ami : objectif du mois', () => {
  it('montre le pourcentage et les séances du mois sous le nom', () => {
    render(<FriendsDemo />);
    click(/^Profil de Alice, 2e/);
    expect(screen.getByRole('group', { name: /^Objectif du mois : \d+ %, \d+ séances sur \d+$/ })).toBeInTheDocument();
    expect(screen.getByText('Objectif du mois')).toBeInTheDocument();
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

describe('Moi > Réglages : une icône par ligne', () => {
  // Épingles et notifications ne sont plus dans Réglages (demande de Lisa, 30/12) : les autres lignes gardent leur pastille.
  it('épingles, notifications et réglages avancés ont leur pastille', async () => {
    const { default: FriendsDemo } = await import('./FriendsDemo');
    const { render, screen, fireEvent } = await import('@testing-library/react');
    render(<FriendsDemo withMe meRoot advancedSections={[['Mon profil', [['profile', 'Mon poids'], ['goals', 'Objectifs'], ['mode', 'Mode d’utilisation']]], ['Entraînement', [['force', 'Exercices en Force']]]]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Réglages' }));
    for (const name of ['Mon poids', 'Objectifs', 'Mode d’utilisation', 'Exercices en Force']) {
      expect(screen.getByRole('button', { name }).querySelector('span[aria-hidden="true"].rounded-lg svg')).not.toBeNull();
    }
  });
});

describe('début de semaine, personne n’a commencé', () => {
  it('aucune médaille, et le titre invite à ouvrir le bal', () => {
    const none = { muscuGoal: 3, cardioGoal: 0, sessions: 0, tonnage: 0, distanceKm: 0, done: [], pins: [] };
    const model = { me: 'moi', posts: [], bells: [], notes: [], programNotes: [], people: [
      { id: 'moi', name: 'Moi', friendCount: 1, relation: 'me' as const, stats: none },
      { id: 'sam', name: 'Raph', friendCount: 1, relation: 'friend' as const, stats: { ...none, muscuGoal: 6 } },
    ] };
    render(<FriendsScreens model={model} actions={{} as SocialActions} pinChoices={[]} pins={[]} onPins={() => {}} />);
    expect(screen.getByRole('button', { name: 'Profil de Raph' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Classement de la semaine/ }));
    expect(screen.getAllByText('La semaine commence, qui ouvre le bal ?').length).toBeGreaterThan(0);
    expect(screen.queryByText('1er')).not.toBeInTheDocument();
    // La ligne commence directement par la personne, sans colonne vide à gauche.
    for (const row of document.querySelectorAll('ol > li')) expect(row.firstElementChild!.tagName).toBe('BUTTON');
  });
});

describe('nouvelle page Amis', () => {
  const open = (name: RegExp | string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);

  it('la légende n’a plus de guillemets', () => {
    render(<FriendsDemo />);
    expect(screen.getByText('Enfin les 80 au couché')).toBeInTheDocument();
  });

  it('retirer un ami : dans le menu « … », avec une confirmation', async () => {
    render(<FriendsDemo />);
    open(/^Profil de Raph/); open('Plus d’options'); open('Retirer de mes amis');
    expect(screen.getByRole('dialog', { name: 'Retirer Raph de tes amis ?' })).toBeInTheDocument();
    open('Annuler');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Raph' })).toBeInTheDocument();
  });

  it('profil : séances d’abord, puis records et muscles dans leurs onglets', () => {
    render(<FriendsDemo />);
    open(/^Profil de Raph/);
    expect(screen.getByRole('tab', { name: 'Séances' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Épinglé')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    expect(screen.getByText('Épinglé')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));
    expect(screen.getByText('Muscles travaillés sur 30 jours')).toBeInTheDocument();
  });

  it('bouton + : la carte pour envoyer mon lien', () => {
    render(<FriendsDemo />);
    open('Ajouter des amis');
    expect(screen.getByText('Vous serez amis dès son arrivée')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Envoyer mon lien/ })).toBeInTheDocument();
  });
});

describe('retouches du fil et du classement', () => {
  it('Commenter : le champ s’ouvre sous la séance et prend le clavier sans faire sauter la page', () => {
    render(<FriendsDemo />);
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    fireEvent.click(screen.getAllByRole('button', { name: /^Commenter/ })[0]);
    expect(document.activeElement).toBe(screen.getByLabelText('Commentaire'));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
  });

  it('« Tous ensemble » donne le pourcentage, et la légende ne garde que « prévu »', () => {
    render(<FriendsDemo />);
    fireEvent.click(screen.getAllByRole('button', { name: /Classement de la semaine/ })[0]);
    expect(screen.getByText('Tous ensemble').parentElement).toHaveTextContent(/\d+\/\d+ · \d+ %/);
    expect(screen.getByText('prévu')).toBeInTheDocument();
    expect(screen.queryByText('fait')).not.toBeInTheDocument();
  });

  it('profil : l’épinglé passe avant les derniers records', () => {
    render(<FriendsDemo />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Profil de Raph/ })[0]);
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    const pinned = screen.getByText('Épinglé');
    expect(pinned.compareDocumentPosition(screen.getByText('Derniers records')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('onglet Moi : mon profil comme celui d’un ami', () => {
  const shape = () => ({
    tabs: screen.getAllByRole('tab').map((b) => b.textContent),
    goal: !!screen.getByRole('group', { name: /^Objectif du mois/ }),
    facts: ['séances', 'soulevées', 'parcourus'].every((l) => screen.getAllByText(l).length > 0),
  });
  it('mêmes chiffres, même objectif du mois, mêmes onglets', () => {
    const { unmount } = render(<FriendsDemo withMe />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Profil de Raph/ })[0]);
    const friend = shape();
    unmount();
    render(<FriendsDemo withMe meRoot />);
    expect(shape()).toEqual(friend);
    expect(screen.getByRole('button', { name: 'Mon programme' })).toBeInTheDocument();
  });

  it('jamais Motiver, Féliciter ni « Le plus fort ? » pour moi ; mes épingles se modifient sur place', () => {
    render(<FriendsDemo withMe meRoot />);
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    expect(screen.getByRole('heading', { name: 'Derniers records' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Motiver|Féliciter|Qui est le plus fort/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    expect(screen.getByRole('heading', { name: 'Mes épingles' })).toBeInTheDocument();
  });

  it('mon programme : pas de question à m’envoyer à moi-même ; mes amis s’ouvrent depuis leur nombre', () => {
    render(<FriendsDemo withMe meRoot />);
    fireEvent.click(screen.getByRole('button', { name: 'Mon programme' }));
    expect(screen.getByText(/^Mon programme · semaine/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Question ou conseil' })).not.toBeInTheDocument();
  });

  it('sans compte connecté : ni chiffres inventés ni erreur, et les réglages restent là', () => {
    render(<FriendsLive data={DEFAULT_APP_DATA} service={null} invented={false} withMe meRoot />);
    expect(screen.getByText('Pas encore de séance partagée.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réglages' })).toBeInTheDocument();
  });
});

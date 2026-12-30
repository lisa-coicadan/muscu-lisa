import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FriendsScreens from './FriendsScreens';
import { Duel } from './FriendProfileParts';
import type { SocialActions, SocialModel, Stats } from '@/lib/social/model';

const stats = (more: Partial<Stats>): Stats => ({ muscuGoal: 3, cardioGoal: 0, sessions: 5, tonnage: 1, distanceKm: 0, done: [], pins: [], ...more });
const model: SocialModel = {
  me: 'moi', posts: [], bells: [],
  people: [
    { id: 'moi', name: 'Moi', friendCount: 1, relation: 'me', stats: stats({ lifts: [{ key: 'Squat', w: 72.5, r: 5, level: 'avance', note: 75 }, { key: 'Hip thrust Barre', w: 110, r: 8 }] }) },
    { id: 'sam', name: 'Sam', friendCount: 1, relation: 'friend', stats: stats({
      lifts: [{ key: 'Squat', w: 105, r: 5, level: 'intermediaire', note: 60 }, { key: 'Hip thrust Barre', w: 100, r: 8 }],
      program: { name: 'Force hiver', week: 6, sessions: [{ name: 'Haut', exercises: [{ name: 'Rowing', plan: '4 × 10' }, { name: 'Curl', plan: '3 × 12', superset: 1 }, { name: 'Dips', plan: '3 × 8', superset: 1, method: 'EMOM', dropset: true, unilateral: true, equipment: 'Machine' }] }] },
      records: [{ id: 's1:Squat', name: 'Squat', line: '5 reps à 105 kg', date: '2026-12-20' }], muscles: { Dos: 4, Biceps: 2 } }) },
  ],
  notes: [
    { id: 'b', userId: 'sam', kind: 'bravo', text: 'Squat, 5 reps à 70 kg', at: 2 },
    { id: 'r', userId: 'sam', kind: 'reply', text: 'Deux minutes', at: 1, original: { text: 'Combien de repos ?', program: true } },
    { id: 'p', userId: 'sam', kind: 'program', text: 'Pourquoi 5 × 5 ?', at: 1 },
  ],
  programNotes: [{ id: 'q', from: 'moi', to: 'sam', text: 'Combien de repos ?', at: 1, reply: { text: 'Deux minutes', at: 2 } }],
};
const setup = (more: Partial<SocialActions> = {}) => {
  const ok = () => vi.fn(async () => {});
  const actions = { ask: ok(), accept: ok(), remove: ok(), like: ok(), comment: ok(), motivate: ok(), askProgram: ok(), cheer: ok(), uncheer: ok(), bell: ok(), compare: vi.fn(async () => ({ Squat: 40, 'Hip thrust Barre': 95 })), friendsOf: async () => [], ...more } as SocialActions;
  render(<FriendsScreens model={model} actions={actions} pinChoices={[]} pins={[]} onPins={() => {}} bells />);
  return actions;
};
const openSam = () => {

  fireEvent.click(screen.getByRole('button', { name: /^Profil de Sam/ }));
};

describe('bouton « + »', () => {
  const people = [...model.people,
    { id: 'max', name: 'Max', friendCount: 3, relation: 'none' as const }, { id: 'rob', name: 'Robin', friendCount: 1, relation: 'sent' as const },
    { id: 'cha', name: 'Charlie', friendCount: 2, relation: 'incoming' as const }];
  const open = () => {
    const ok = () => vi.fn(async () => {});
    const none = (id: string, name: string) => ({ id, name, friendCount: 4, relation: 'none' as const });
    const search = vi.fn(async (q: string) => {
      if (q === 'trop') throw new Error('too_many_searches');
      if (q === 'panne') throw new Error('search');
      return q === 'zzz' ? [] : [none('max', 'Max'), none('rob', 'Robin'), none('sam', 'Sam'), none('zoe', 'Zoé')];
    });
    const actions = { ask: ok(), accept: ok(), remove: ok(), search, friendsOf: async () => [] } as unknown as SocialActions;
    render(<FriendsScreens model={{ ...model, people }} actions={actions} pinChoices={[]} pins={[]} onPins={() => {}} withMe />);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter des amis' }));
    return { actions, page: screen.getByRole('heading', { name: 'Ajouter des amis' }).parentElement!.parentElement as HTMLElement };
  };
  const typeIn = (page: HTMLElement, value: string) => fireEvent.change(within(page).getByRole('searchbox', { name: 'Rechercher' }), { target: { value } });
  it('sans rien taper : personne, pas même ceux que l’app connaît', () => {
    const { actions, page } = open();
    for (const name of ['Sam', 'Max', 'Robin']) expect(within(page).queryByText(name)).toBeNull();
    expect(within(page).queryByRole('button', { name: 'Ajouter' })).toBeNull();
    expect(actions.search).not.toHaveBeenCalled();
  });
  it('recherche par pseudo : demander, annuler, et reconnaître un ami', async () => {
    const { actions, page } = open();
    typeIn(page, 'MA');
    typeIn(page, 'MAX ');
    expect(within(page).getByText('Recherche…')).toBeInTheDocument();
    expect(await within(page).findByText('Zoé')).toBeInTheDocument();
    expect(actions.search).toHaveBeenCalledTimes(1);
    expect(actions.search).toHaveBeenCalledWith('MAX');
    expect(within(page).getByText('Amis ✓')).toBeInTheDocument();
    fireEvent.click(within(page).getAllByRole('button', { name: 'Ajouter' })[0]);
    expect(actions.ask).toHaveBeenCalledWith('max');
    fireEvent.click(within(page).getByRole('button', { name: 'Demande envoyée' }));
    expect(actions.remove).toHaveBeenCalledWith('rob');
  });
  it('ouvre le profil d’une personne trouvée, sans ses séances', async () => {
    const { page } = open();
    typeIn(page, 'zo');
    fireEvent.click(await within(page).findByText('Zoé'));
    expect(screen.getByRole('heading', { name: 'Zoé' })).toBeInTheDocument();
    expect(screen.getByText('Ses séances apparaîtront quand vous serez amis.')).toBeInTheDocument();
  });
  it('dit clairement : personne, trop de recherches, ou panne', async () => {
    const { page } = open();
    typeIn(page, 'zzz');
    expect(await within(page).findByText('Personne avec ce pseudo.')).toBeInTheDocument();
    typeIn(page, 'trop');
    expect(await within(page).findByText(/Trop de recherches/)).toBeInTheDocument();
    typeIn(page, 'panne');
    expect(await within(page).findByText(/La recherche ne répond pas/)).toBeInTheDocument();
  });
  it('les demandes reçues sont en haut : accepter ou refuser', () => {
    const { actions, page } = open();
    fireEvent.click(within(page).getByRole('button', { name: 'Accepter' }));
    expect(actions.accept).toHaveBeenCalledWith('cha');
    fireEvent.click(within(page).getByRole('button', { name: 'Refuser Charlie' }));
    expect(actions.remove).toHaveBeenCalledWith('cha');
  });
});

describe('profil d’un ami', () => {
  it('la cloche est en haut de la page, à côté du menu « … »', () => {
    const a = setup(); openSam();
    const bell = screen.getByRole('switch', { name: 'Notifications des séances de Sam' });
    expect(bell.parentElement).toContainElement(screen.getByRole('button', { name: 'Plus d’options' }));
    fireEvent.click(bell);
    expect(a.bell).toHaveBeenCalledWith('sam', true);
  });

  it('féliciter en un appui, annuler en rappuyant', async () => {
    const a = setup(); openSam();
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    fireEvent.click(screen.getByRole('button', { name: 'Féliciter pour Squat' }));
    expect(a.cheer).toHaveBeenCalledWith('sam', expect.objectContaining({ id: 's1:Squat' }));
    expect(screen.getByText('✓ Félicité')).toBeInTheDocument();
    // Second appui avant la fin de l'envoi : ignoré. Après : annule.
    fireEvent.click(screen.getByRole('button', { name: 'Féliciter pour Squat' }));
    expect(a.uncheer).not.toHaveBeenCalled();
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Féliciter pour Squat' }));
    expect(a.uncheer).toHaveBeenCalledWith('sam', expect.objectContaining({ id: 's1:Squat' }));
    expect(a.cheer).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Féliciter')).toBeInTheDocument();
  });
  it('envoi raté : on peut réessayer', async () => {
    setup({ cheer: vi.fn(async () => { throw new Error('non'); }) }); openSam();
    fireEvent.click(screen.getByRole('tab', { name: 'Records' }));
    fireEvent.click(screen.getByRole('button', { name: 'Féliciter pour Squat' }));
    expect(await screen.findByText('Féliciter')).toBeInTheDocument();
  });

  it('programme : séances dépliables, question envoyée, échange visible', async () => {
    const a = setup(); openSam();
    fireEvent.click(screen.getByRole('button', { name: /Son programme/ }));
    const row = screen.getByRole('button', { name: /Haut/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('4 × 10')).toBeInTheDocument();
    expect(screen.getByText('Deux minutes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Question ou conseil' }));
    const box = screen.getByRole('dialog', { name: 'Question ou conseil à Sam' });
    fireEvent.change(within(box).getByRole('textbox'), { target: { value: 'Et le cardio ?' } });
    fireEvent.click(within(box).getByRole('button', { name: 'Envoyer' }));
    expect(a.askProgram).toHaveBeenCalledWith('sam', 'Et le cardio ?');
    expect(a.motivate).not.toHaveBeenCalled();
  });

  it('programme : un superset compte pour un exercice, les étiquettes sont affichées', () => {
    setup(); openSam();
    fireEvent.click(screen.getByRole('button', { name: /Son programme/ }));
    fireEvent.click(screen.getByRole('button', { name: /Haut.*2 exercices/ }));
    const pair = screen.getByText(/Curl/).closest('li') as HTMLElement;
    expect(pair).toHaveTextContent('3 × 12Curl+3 × 8DipsMachineEMOMDropsetUnilatéral');
    expect(within(pair).getAllByText('+')).toHaveLength(1);
    expect(within(pair).getByText('EMOM')).toHaveClass('text-primary');
    expect(within(pair).getByText('Dropset')).toHaveClass('text-accent-blue');
    for (const t of ['EMOM', 'Dropset', 'Unilatéral', 'Machine']) expect(within(pair).getByText(t)).toBeInTheDocument();
    expect(within(pair).queryByText('Rowing')).toBeNull();
  });

  it('réponse reçue : mon message d’origine est rappelé', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    const reply = screen.getByText(/t’a répondu/).closest('[data-note]') as HTMLElement;
    expect(within(reply).getByText('Ton message sur son programme')).toBeInTheDocument();
    expect(within(reply).getByText(/Combien de repos/)).toBeInTheDocument();
    expect(within(reply).getByText(/Deux minutes/)).toBeInTheDocument();
  });

  it('qui est le plus fort : vert du côté du plus fort, à la charge puis à gabarit égal', async () => {
    setup(); openSam();
    fireEvent.click(screen.getByRole('button', { name: /Qui est le plus fort/ }));
    expect(await screen.findByRole('group', { name: 'À gabarit égal : toi 2, Sam 0' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'À la charge : toi 1, Sam 1' })).toBeInTheDocument();
    // Le vert va au plus de kilos vraiment soulevés, même si je suis devant à gabarit égal.
    expect(screen.getByText('147 kg')).toHaveClass('text-foreground');
    expect(screen.getByText('105 kg')).toHaveClass('text-success');
    expect(screen.getByText('72,5 kg')).not.toHaveClass('text-success');
    expect(screen.getByText('devant de 40 %')).toHaveClass('text-success');
    expect(screen.getByText('devant de 95 %')).toHaveClass('text-success');
    expect(screen.getByRole('list', { name: 'Là où tu es devant' })).toHaveTextContent('Hip thrust Barre');
    expect(screen.queryByRole('list', { name: 'Là où Sam est devant' })).toBeNull();
  });
  it('à partir du double : « 2× plus fort »', async () => {
    setup({ compare: async () => ({ 'Hip thrust Barre': -150 }) }); openSam();
    fireEvent.click(screen.getByRole('button', { name: /Qui est le plus fort/ }));
    expect(await screen.findByText('Sam devant, ×2,5')).toHaveClass('text-muted-foreground');
  });
  it('comparaison injoignable : les charges restent affichées', async () => {
    setup({ compare: async () => { throw new Error('non'); } }); openSam();
    fireEvent.click(screen.getByRole('button', { name: /Qui est le plus fort/ }));
    expect(await screen.findByText('105 kg')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Là où Sam est devant' })).toHaveTextContent('Squat');
    expect(screen.queryByText('À gabarit égal')).toBeNull();
  });

  it('aucun exercice en commun : égalité parfaite', () => {
    render(<Duel mine={[]} theirs={[{ key: 'Squat', w: 105, r: 5 }]} name="Sam" me={null} them={null} />);
    expect(screen.getByText(/Rien en commun, à part la salle/)).toBeInTheDocument();
    expect(screen.getByText('Aucun exercice en commun pour l’instant.')).toBeInTheDocument();
  });

  it('matériel à préciser : bouton vers les réglages, avec ou sans exercice en commun', () => {
    const go = vi.fn(), l = [{ key: 'Squat', w: 70, r: 5 }];
    for (const mine of [l, []]) {
      const { unmount } = render(<Duel mine={mine} theirs={l} name="Sam" me={null} them={null} specify={['Hip thrust']} onSpecify={go} />);
      expect(screen.getByText('Hip thrust : matériel non précisé, impossible à comparer')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Préciser le matériel' }));
      unmount();
    }
    expect(go).toHaveBeenCalledTimes(2);
    render(<Duel mine={l} theirs={l} name="Sam" me={null} them={null} specify={[]} onSpecify={go} />);
    expect(screen.queryByRole('button', { name: 'Préciser le matériel' })).toBeNull();
  });
  it('traction aidée : l’aide est affichée', () => {
    render(<Duel mine={[{ key: 'Tractions lestées', w: -20, r: 5 }]} theirs={[{ key: 'Tractions lestées', w: 0, r: 5 }]} name="Sam" me={null} them={null} />);
    expect(screen.getByText('aide 20 kg')).toBeInTheDocument();
    expect(screen.getByText('sans lest')).toHaveClass('text-success');
  });

  it('clin d’œil accordé : « plus forte » pour une femme', () => {
    vi.useFakeTimers({ now: 86400000 * 2 });
    try {
      render(<Duel female mine={[{ key: 'Squat', w: 105, r: 5 }]} theirs={[{ key: 'Squat', w: 70, r: 5 }]} name="Sam" me={null} them={null} />);
      expect(screen.getByText('Tu es devant. Fais semblant d’être surprise 🎭')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
  it('mes victoires d’abord et en grand, le reste plus petit avec les kilos restants ; un score perdu s’affiche aussi', async () => {
    const l = (key: string, w: number) => ({ key, w, r: 5 });
    render(<Duel bodyweight={60} mine={[l('Squat', 60), l('Développé couché', 20), l('Tractions lestées', -20), l('Hip thrust Barre', 80)]}
      theirs={[l('Squat', 105), l('Développé couché', 80), l('Tractions lestées', 0), l('Hip thrust Barre', 120)]} name="Sam" me={null} them={null}
      compare={async () => ({ Squat: -5, 'Développé couché': -80, 'Tractions lestées': -30, 'Hip thrust Barre': 10, _tranche: 80 })} />);
    expect(screen.getByRole('status')).toHaveTextContent('Comparaison en cours…');
    const mine = await screen.findByRole('list', { name: 'Là où tu es devant' }), rest = screen.getByRole('list', { name: 'Là où Sam est devant' });
    expect(mine.compareDocumentPosition(rest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(mine).getByText('Hip thrust Barre')).toHaveClass('text-lg');
    expect(within(mine).getByText('devant de 10 %')).toHaveClass('text-success');
    const [first, second, third] = within(rest).getAllByRole('listitem');
    expect(first).toHaveTextContent('SquatSam devant de 5 %Ton record60 kg5 repsÀ son gabarit100 kg5 repsSam105 kg5 repsEncore 5 kg pour passer devant');
    expect(second).toHaveTextContent('Tractions lestéesSam devant de 30 %Ton recordaide 20 kg5 repsÀ son gabaritaide 20 kg5 repsSamsans lest5 repsProchain objectif : aide 17,5 kg');
    expect(third).toHaveTextContent('Prochain objectif : 22,5 kg');
    expect(within(first).getByText('Squat')).toHaveClass('text-[15px]');
    expect(within(first).getByText('Sam devant de 5 %')).toHaveClass('text-muted-foreground');
    // Pas de contour vert ; la carte où je suis devant reste plus grande que l’autre.
    expect(within(mine).getAllByRole('listitem')[0]).not.toHaveClass('ring-success/50');
    expect(within(mine).getByText('120 kg')).toHaveClass('text-2xl', 'text-success');
    expect(within(first).getByText('105 kg')).toHaveClass('text-lg', 'text-success');
    expect(within(first).getByText('60 kg')).toHaveClass('text-foreground');
    const lost = screen.getByRole('group', { name: 'À gabarit égal : toi 1, Sam 3' });
    expect(within(lost).getByText('1')).toHaveClass('text-muted-foreground');
    expect(within(lost).getByText('3')).toHaveClass('text-success');
    expect(screen.getByRole('group', { name: 'À la charge : toi 0, Sam 4' })).toBeInTheDocument();
  });
  it('sous les noms : le genre, et qui est le plus lourd sans dire de combien', async () => {
    const l = [{ key: 'Squat', w: 70, r: 5 }];
    const show = (w?: number, more = {}) => render(<Duel mine={l} theirs={l} name="Sam" me={null} them={null} compare={async () => ({ Squat: 5, ...(w === undefined ? {} : { _poids: w }) })} {...more} />);
    const under = async (n: string) => (await screen.findByRole('group', { name: `Profil : ${n}` })).textContent;
    let v = show(-1, { gender: 'F', theirGender: 'H' });
    expect(await under('Toi')).toBe('ToiFemmePlus petit gabarit');
    expect(await under('Sam')).toBe('SamHommePlus grand gabarit');
    v.unmount(); v = show(0);
    expect(await under('Sam')).toBe('SamMême gabarit');
    v.unmount(); show();
    expect(await under('Sam')).toBe('Sam');
  });
  it('réponse trop longue : les charges s’affichent quand même', () => {
    vi.useFakeTimers();
    try {
      render(<Duel mine={[{ key: 'Squat', w: 70, r: 5 }]} theirs={[{ key: 'Squat', w: 105, r: 5 }]} name="Sam" me={null} them={null} compare={() => new Promise(() => {})} />);
      expect(screen.queryByText('105 kg')).toBeNull();
      act(() => { vi.advanceTimersByTime(2600); });
      expect(screen.getByText('105 kg')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('notifications : on répond à une question, jamais à des félicitations', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Notifications/ }));
    const bravo = screen.getByText(/te félicite/).closest('[data-note]') as HTMLElement;
    expect(within(bravo).queryByRole('textbox')).toBeNull();
    const ask = screen.getByText(/t’a écrit sur ton programme/).closest('[data-note]') as HTMLElement;
    expect(within(ask).getByRole('textbox', { name: 'Répondre à Sam' })).toBeInTheDocument();
  });
});

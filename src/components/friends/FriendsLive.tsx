// Vrais comptes quand on est connecté ; sinon (ou tant que la base n'est pas prête), les personnes inventées.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppData } from '@/lib/types';
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { readPins, writePins } from '@/lib/social/pinChoice';
import { availablePins } from '@/lib/social/publish';
import { enablePush, pushState, type PushState } from '@/lib/social/push';
import { withTimeout } from '@/lib/social/withTimeout';
import { createSocialService, type SocialService } from '@/lib/social/service';
import type { SocialActions, SocialModel } from '@/lib/social/model';
import FriendsDemo, { type AccountProps } from './FriendsDemo';
import type { SessionEdits } from './FriendsScreens';
import FriendsScreens from './FriendsScreens';
import { strengthOf } from '@/lib/social/profile';
import { sessionsToSort } from '@/lib/sortSessions';
import { todayIso } from '@/lib/today';
import { resolveBodyWeightAtDate } from '@/lib/tonnage';

const defaultService = () => (cloudAccountsAvailable() && hasStoredAccountSession() ? createSocialService(() => getSupabase()) : null);

// Dernier affichage gardé sur le téléphone : l'onglet s'ouvre tout de suite, puis se met à jour.
const CACHE_KEY = 'friends-cache';
const readCache = (): SocialModel | null => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '') as SocialModel; } catch { return null; }
};
const writeCache = (model: SocialModel | null) => {
  try { if (model) localStorage.setItem(CACHE_KEY, JSON.stringify(model)); else localStorage.removeItem(CACHE_KEY); } catch { /* stockage plein */ }
};

const latestWeight = (data: AppData) => resolveBodyWeightAtDate(data.bodyWeightLogs, todayIso());

type Props = Omit<AccountProps, 'onAccountClosed'> & { data: AppData; service?: SocialService | null; /** Version d'essai : personnes inventées hors connexion. */ invented?: boolean; /** Modifier ou supprimer une séance depuis mon profil. */ sessionEdits?: SessionEdits };

// Vraie app, hors connexion ou base muette : un écran vide, jamais de personnes inventées.
const EMPTY: SocialModel = { me: 'me', people: [{ id: 'me', name: 'Moi', friendCount: 0, relation: 'me' }], posts: [], notes: [] };
const nothing = async () => {};
const NO_ACTIONS: SocialActions = { ask: nothing, accept: nothing, remove: nothing, like: nothing, comment: nothing, motivate: nothing, friendsOf: async () => [] };

const FriendsLive = ({ data, service: given, invented = true, sessionEdits, ...account }: Props) => {
  // Recréé à la fermeture de « Mon compte » : on vient peut-être de se connecter ou déconnecter.
  const [visit, setVisit] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const service = useMemo(() => (given !== undefined ? given : defaultService()), [given, visit]);
  const unsorted = useMemo(() => (account.onSpecify ? sessionsToSort(data.sessions, data.workoutTypes).filter((i) => i.missing.length).map((i) => i.base) : []),
    [account.onSpecify, data.sessions, data.workoutTypes]);
  const boost = useMemo(() => strengthOf(data).boost, [data]);
  const save = account.myAvatar?.onChange;
  const planned = save && { hidden: !!data.hidePlanned, onChange: (hidePlanned: boolean) => save({ hidePlanned }) };
  const accountProps = { ...account, unsorted, bodyweight: latestWeight(data), boost, planned, mine: save && { data, onUpdate: save, ...sessionEdits }, onAccountClosed: () => setVisit((v) => v + 1) };
  // Où se connecter : « Réglages » dans l'onglet Moi, « Mon compte » sinon.
  const where = account.withMe ? 'Réglages' : 'Mon compte';
  const [model, setModel] = useState<SocialModel | null>(() => (service ? readCache() : null));
  const [state, setState] = useState<'loading' | 'ready' | 'out' | 'error'>(service ? 'loading' : 'out');
  const [phonePins, setPhonePins] = useState(readPins);
  const pins = data.profilePins ?? phonePins;
  const [push, setPush] = useState<PushState>();
  useEffect(() => {
    if (state !== 'ready' || !service?.client) return;
    pushState().then(async (s) => {
      // Déjà autorisé : on rattache l'appareil au compte connecté.
      setPush(s === 'on' ? await enablePush(() => service.client()) : s);
    }).catch(() => setPush(undefined));
  }, [state, service]);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Une seule lecture à la fois : une demande qui arrive pendant une lecture en déclenche une autre juste après,
  // pour qu'une réponse ancienne ne remplace jamais une plus récente.
  const prefWrites = useRef(0);
  const reading = useRef<{ now: Promise<void>; next?: Promise<void> } | null>(null);
  const refresh = useCallback((): Promise<void> => {
    if (!service) return Promise.resolve();
    const read = async () => {
      const writes = prefWrites.current;
      let next = await withTimeout(service.load());
      // Réglage de notification touché pendant la lecture : la réponse date d'avant, on garde le choix à l'écran.
      if (writes !== prefWrites.current) next = { ...next, prefs: undefined };
      writeCache(next);
      setModel(next);
      setState('ready');
    };
    const start = (): Promise<void> => {
      const slot: { now: Promise<void>; next?: Promise<void> } = { now: read().finally(() => { if (reading.current === slot && !slot.next) reading.current = null; }) };
      reading.current = slot;
      return slot.now;
    };
    const slot = reading.current;
    if (!slot) return start();
    slot.next ??= slot.now.catch(() => {}).then(start);
    return slot.next;
  }, [service]);

  // En direct tant que l'onglet est à l'écran. App en arrière-plan : on coupe. Retour ou réseau revenu : on relit et on rouvre.
  const connected = state !== 'out';
  useEffect(() => {
    if (!service?.watch || !connected) return;
    let stop: (() => void) | undefined;
    const pull = () => { void refresh().catch(() => {}); };
    const sync = (catchUp: boolean) => {
      stop?.();
      stop = undefined;
      if (document.visibilityState === 'hidden') return;
      if (catchUp) pull();
      stop = service.watch(pull);
    };
    const wake = () => sync(true);
    sync(false);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); stop?.(); };
  }, [service, refresh, connected]);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!service || !(await service.signedIn())) { writeCache(null); if (live) { setModel(null); setState('out'); } return; }
      await refresh();
      // L'envoi de mes séances ne retarde plus l'affichage.
      // Ne retire rien : une séance inconnue ici vient peut-être d'un autre appareil. Les suppressions passent
      // par useAutoPublish, une par une.
      await service.publish(dataRef.current, pins);
      if (live) await refresh();
    })().catch(() => { if (live && !readCache()) setState('error'); });
    return () => { live = false; };
  }, [service, refresh, pins, data.sessions, data.cardioSessions, data.profileIcon, data.profileColor, data.plannedSessions, data.hidePlanned]);

  const actions = useMemo<SocialActions | null>(() => {
    if (!service) return null;
    const a = service.actions;
    const then = <T extends unknown[]>(fn: (...args: T) => Promise<void>) => async (...args: T) => {
      await fn(...args);
      // C'est envoyé : une relecture ratée ne doit pas faire croire à un échec (et faire envoyer deux fois).
      await refresh().catch(() => {});
    };
    return {
      ask: then(a.ask), accept: then(a.accept), remove: then(a.remove), like: then(a.like),
      comment: then(a.comment), removeComment: a.removeComment && then(a.removeComment), likeComment: a.likeComment && then(a.likeComment), motivate: then(a.motivate), askProgram: a.askProgram && then(a.askProgram), cheer: a.cheer && then(a.cheer), uncheer: a.uncheer && then(a.uncheer), compare: a.compare, friendsOf: a.friendsOf, postsOf: a.postsOf, invite: a.invite, search: a.search, bell: a.bell && then(a.bell), 
      rename: a.rename && then(a.rename), pseudoFree: a.pseudoFree,
      notifPref: a.notifPref && (async (kind, on) => {
        prefWrites.current++;
        try { await a.notifPref!(kind, on); } finally { prefWrites.current++; }
      }),
    };
  }, [service, refresh]);

  if (!invented && (state === 'out' || state === 'error')) {
    return (
      <FriendsScreens model={EMPTY} actions={NO_ACTIONS} pinChoices={[]} pins={[]} onPins={() => {}} {...accountProps}
        notice={state === 'out' ? `Connecte-toi dans « ${where} » pour retrouver tes amis.` : 'Le partage ne répond pas. Réessaie plus tard.'} />
    );
  }
  if (state === 'out') return <FriendsDemo {...accountProps} notice={account.meRoot ? `Pas de compte connecté : tes séances sont les vraies, tes amis sont inventés. Connecte-toi dans «\u00a0${where}\u00a0».` : `Essai : ces personnes sont inventées. Connecte-toi dans « ${where} » pour le vrai partage.`} />;
  if (state === 'error') return <FriendsDemo {...accountProps} notice="Le vrai partage ne répond pas : voici des personnes inventées." />;
  if (!model || !actions) return <p className="px-4 pt-screen text-center text-sm text-muted-foreground">Chargement…</p>;
  return (
    <FriendsScreens model={model} actions={actions} pinChoices={availablePins(data)} pins={pins} {...accountProps} bells
      push={push && { state: push, enable: async () => setPush(await enablePush(() => service!.client())) }}
      onPins={(next) => { writePins(next); setPhonePins(next); account.myAvatar?.onChange({ profilePins: next }); }} />
  );
};

export default FriendsLive;

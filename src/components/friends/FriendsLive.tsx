// Vrais comptes quand on est connecté ; sinon (ou tant que la base n'est pas prête), les personnes inventées.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppData } from '@/lib/types';
import { cloudAccountsAvailable, getSupabase } from '@/lib/cloudSync/client';
import { hasStoredAccountSession } from '@/lib/cloudSync/sharedService';
import { availablePins } from '@/lib/social/publish';
import { enablePush, pushState, type PushState } from '@/lib/social/push';
import { createSocialService, type SocialService } from '@/lib/social/service';
import type { SocialActions, SocialModel } from '@/lib/social/model';
import FriendsDemo, { type AccountProps } from './FriendsDemo';
import FriendsScreens from './FriendsScreens';

const PINS_KEY = 'friends-pins';
const DEFAULT_PINS = ['Meilleur 1RM estimé', 'Dernier record', 'Exercice favori'];
const readPins = (): string[] => {
  try { return JSON.parse(localStorage.getItem(PINS_KEY) ?? '') as string[]; } catch { return DEFAULT_PINS; }
};
const defaultService = () => (cloudAccountsAvailable() && hasStoredAccountSession() ? createSocialService(() => getSupabase()) : null);

// Dernier affichage gardé sur le téléphone : l'onglet s'ouvre tout de suite, puis se met à jour.
const CACHE_KEY = 'friends-cache';
const readCache = (): SocialModel | null => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '') as SocialModel; } catch { return null; }
};
const writeCache = (model: SocialModel | null) => {
  try { if (model) localStorage.setItem(CACHE_KEY, JSON.stringify(model)); else localStorage.removeItem(CACHE_KEY); } catch { /* stockage plein */ }
};

type Props = Omit<AccountProps, 'onAccountClosed'> & { data: AppData; service?: SocialService | null };

const FriendsLive = ({ data, service: given, ...account }: Props) => {
  // Recréé à la fermeture de « Mon compte » : on vient peut-être de se connecter ou déconnecter.
  const [visit, setVisit] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const service = useMemo(() => (given !== undefined ? given : defaultService()), [given, visit]);
  const accountProps = { ...account, onAccountClosed: () => setVisit((v) => v + 1) };
  const [model, setModel] = useState<SocialModel | null>(() => (service ? readCache() : null));
  const [state, setState] = useState<'loading' | 'ready' | 'out' | 'error'>(service ? 'loading' : 'out');
  const [pins, setPins] = useState(readPins);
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

  const refresh = useCallback(async () => {
    if (!service) return;
    const next = await service.load();
    writeCache(next);
    setModel(next);
    setState('ready');
  }, [service]);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!service || !(await service.signedIn())) { writeCache(null); if (live) { setModel(null); setState('out'); } return; }
      await refresh();
      // L'envoi de mes séances ne retarde plus l'affichage.
      await service.publish(dataRef.current, pins);
      if (live) await refresh();
    })().catch(() => { if (live && !readCache()) setState('error'); });
    return () => { live = false; };
  }, [service, refresh, pins, data.sessions, data.cardioSessions]);

  const actions = useMemo<SocialActions | null>(() => {
    if (!service) return null;
    const a = service.actions;
    const then = <T extends unknown[]>(fn: (...args: T) => Promise<void>) => async (...args: T) => { await fn(...args); await refresh(); };
    return {
      ask: then(a.ask), accept: then(a.accept), remove: then(a.remove), like: then(a.like),
      comment: then(a.comment), motivate: then(a.motivate), friendsOf: a.friendsOf, bell: a.bell && then(a.bell),
    };
  }, [service, refresh]);

  if (state === 'out') return <FriendsDemo {...accountProps} notice="Essai : ces personnes sont inventées. Connecte-toi dans « Mon compte » pour le vrai partage." />;
  if (state === 'error') return <FriendsDemo {...accountProps} notice="Le vrai partage ne répond pas : voici des personnes inventées." />;
  if (!model || !actions) return <p className="px-4 pt-screen text-center text-sm text-muted-foreground">Chargement…</p>;
  return (
    <FriendsScreens model={model} actions={actions} pinChoices={availablePins(data)} pins={pins} {...accountProps} bells
      push={push && { state: push, enable: async () => setPush(await enablePush(() => service!.client())) }}
      onPins={(next) => { try { localStorage.setItem(PINS_KEY, JSON.stringify(next)); } catch { /* stockage plein */ } setPins(next); }} />
  );
};

export default FriendsLive;

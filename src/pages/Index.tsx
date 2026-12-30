import { onTarget } from '@/lib/notifOpen';
import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import NotifPrompt from '@/components/friends/NotifPrompt';
import InvitePrompt from '@/components/InvitePrompt';
import { AppData, SessionLog, CardioSession, PlannedSession } from '@/lib/types';
import { loadData, saveData } from '@/lib/storage';
import { generateDemoData } from '@/lib/demoData';
import Onboarding from '@/components/Onboarding';
import { opensKeyboard } from '@/lib/keyboardFocus';
import BottomTabBar from '@/components/BottomTabBar';
import { returnToTabBase } from '@/lib/tabReturn';
import CalendarTab from '@/components/CalendarTab';
import WorkoutTab from '@/components/WorkoutTab';
import StatsTab from '@/components/StatsTab';
import { withGoalHistory } from '@/lib/goalHistory';
import { noteRemovals } from '@/lib/keepChoices';
import { todayIso } from '@/lib/statsPage';
import FriendsTab from '@/components/FriendsTab';
import SettingsPanel from '@/components/SettingsPanel';
import { friendsEnabled } from '@/lib/friendsLaunch';
import AutoSyncBadge from '@/components/AutoSyncBadge';
import { useAutoSync } from '@/hooks/useAutoSync';
import { useAutoPublish } from '@/hooks/useAutoPublish';
import { useStartupPull } from '@/hooks/useStartupPull';
import { useGarminRuns } from '@/hooks/useGarminRuns';
import { clearOnboardingDraft } from '@/lib/onboardingDraft';
import { Briefcase, X } from 'lucide-react';
import { advancedSections } from '@/lib/settingsSections';
import { sessionsToSort } from '@/lib/sortSessions';
import { trackUsage, setUsageLogEnabled } from '@/lib/usageLog';
import { sessionFeatures } from '@/lib/usageFeatures';


const Index = () => {
  const [data, setData] = useState<AppData>(loadData);
  // Mode démo (bouton recruteur sur l'écran d'accueil) : `data` contient alors un jeu de
  // données 100% fictif généré en mémoire (voir src/lib/demoData.ts) — jamais persisté,
  // pour ne jamais risquer les vraies séances de l'utilisatrice ou de ses amis. Le
  // useEffect de sauvegarde ci-dessous est explicitement coupé tant que ce flag est actif.
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [activeTab, setActiveTab] = useState(1);
  const [addOnDay, setAddOnDay] = useState<string | null>(null);
  // Version d'essai : onglet Moi (compte, notifications, réglages avancés) à côté d'Amis.
  const withMe = friendsEnabled();
  const [advanced, setAdvanced] = useState<string | null>(null);
  const openSort = useCallback(() => setAdvanced('machines'), []);
  // Venue de « Reconnecte-toi » : l'onglet Amis s'ouvre directement sur la connexion.
  const [reconnect, setReconnect] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [sessionProgress, setSessionProgress] = useState<number | null>(null);
  // Hides BottomTabBar whenever a text field is focused anywhere in the app (not just one
  // specific modal) — on iOS the bar sits at z-50 above everything else, so with the
  // keyboard up it visually collides with whatever modal buttons happen to land near the
  // bottom of the shrunk viewport. Tracked globally via focus events rather than per-modal
  // state so any current or future text input gets this for free.
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Une notification touchée ouvre l'onglet Amis.
  useEffect(() => onTarget(() => setActiveTab(3)), []);

  // Un autre onglet s'ouvre en haut. En effet (pas au clic) pour que la page quittée soit
  // mémorisée avec son vrai défilement avant qu'on remonte.
  useLayoutEffect(() => {
    // Un réglage ouvert depuis Moi se ferme quand on change d'onglet : il resterait sinon par-dessus.
    setAdvanced(null);
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Journal d'usage (comptes seulement, jamais en démo) : ouverture de l'appli et onglet consulté.
  useEffect(() => { setUsageLogEnabled(!isDemoMode); }, [isDemoMode]);
  useEffect(() => { trackUsage('app_open'); }, []);
  // L'onglet affiché au lancement n'est pas compté : seul un vrai changement d'onglet l'est (sinon « Séance » était gonflé).
  const firstTab = useRef(true);
  useEffect(() => {
    if (firstTab.current) { firstTab.current = false; return; }
    trackUsage('tab_view', ['calendrier', 'seance', 'stats', 'amis', 'moi'][activeTab]);
  }, [activeTab]);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (isDemoMode) return;
    saveData(data);
  }, [data, isDemoMode]);

  // Envoi automatique vers le compte en ligne (s'il y en a un), après l'enregistrement local ci-dessus.
  const autoSyncState = useAutoSync(data, isDemoMode);
  // Séance validée : publiée aux amis tout de suite, sans passer par l'onglet Amis.
  const unpublish = useAutoPublish(data, isDemoMode);
  // À l'ouverture, le compte met le téléphone à jour (jamais tant que des séances attendent d'être envoyées).
  const [accountRead, setAccountRead] = useState(false);
  const pulledFromAccount = useStartupPull(data, isDemoMode, setData, undefined, () => setAccountRead(true));
  // Essai (version dev) : les courses de la montre, une fois le compte lu.
  useGarminRuns(accountRead && !isDemoMode && !!data.setupComplete && !data.draftSession, setData);

  const handleDemoRequest = useCallback(() => {
    setData(generateDemoData());
    setIsDemoMode(true);
  }, []);

  const handleExitDemo = useCallback(() => {
    setIsDemoMode(false);
    setData(loadData());
    setActiveTab(1);
  }, []);

  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => { if (opensKeyboard(e.target)) setKeyboardOpen(true); };
    const handleFocusOut = (e: FocusEvent) => { if (opensKeyboard(e.target)) setKeyboardOpen(false); };
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // Quand le premier démarrage se termine, le champ qui avait le focus disparaît sans événement « focusout » (surtout sur
  // iPhone) : « clavier ouvert » restait vrai et cachait les 4 onglets jusqu'à la fermeture de l'app. On relit l'état réel.
  useEffect(() => {
    setKeyboardOpen(opensKeyboard(document.activeElement));
  }, [data.setupComplete]);

  // Le brouillon du premier démarrage n'a plus d'objet une fois l'app prête (y compris après une reprise depuis le compte).
  useEffect(() => {
    if (data.setupComplete) clearOnboardingDraft();
  }, [data.setupComplete]);

  const handleSetupComplete = useCallback((partial: Partial<AppData>) => {
    setData(prev => ({ ...prev, ...withGoalHistory(prev, noteRemovals(partial), todayIso()) }));
  }, []);

  const handleSaveSession = useCallback((session: SessionLog) => {
    trackUsage('session_saved');
    for (const f of sessionFeatures(session, dataRef.current.workoutTypes)) trackUsage('feature_use', f);
    setData(prev => ({
      ...prev,
      sessions: [...prev.sessions, session],
    }));
  }, []);

  // « Démarrer la séance » depuis le Calendrier : l'onglet Séance la lance directement.
  const [startRequest, setStartRequest] = useState<PlannedSession | null>(null);
  const handleStartPlanned = useCallback((plan: PlannedSession) => {
    setSelectedDate(null);
    setStartRequest({ ...plan });
    setActiveTab(1);
  }, []);

  const handleDaySelect = useCallback((date: string) => {
    setSelectedDate(date);
    setActiveTab(1);
  }, []);

  // `selectedDate` targets the session she's about to log at a specific past date (logging
  // retroactively from Calendar) — it must not silently keep applying to every session she
  // starts afterwards from the Séance tab directly, so it's cleared once actually consumed.
  const handleClearSelectedDate = useCallback(() => {
    setSelectedDate(null);
  }, []);

  const handleUpdateSession = useCallback((updated: SessionLog) => {
    setData(prev => ({
      ...prev,
      sessions: prev.sessions.map(s => s.id === updated.id ? updated : s),
    }));
  }, []);

  const handleDeleteSession = useCallback((sessionId: string) => {
    unpublish(sessionId);
    setData(prev => ({
      ...prev,
      sessions: prev.sessions.filter(s => s.id !== sessionId),
    }));
  }, [unpublish]);

  const handleDeleteCardioSession = useCallback((cardioSessionId: string) => {
    unpublish(cardioSessionId);
    setData(prev => ({
      ...prev,
      cardioSessions: (prev.cardioSessions || []).filter(s => s.id !== cardioSessionId),
    }));
  }, [unpublish]);

  const handleUpdateCardioSession = useCallback((updated: CardioSession) => {
    setData(prev => ({
      ...prev,
      cardioSessions: (prev.cardioSessions || []).map(s => s.id === updated.id ? updated : s),
    }));
  }, []);

  const handleUpdateData = useCallback((partial: Partial<AppData>) => {
    const before = dataRef.current;
    if (partial.bodyWeightLogs && partial.bodyWeightLogs.length > (before.bodyWeightLogs?.length ?? 0)) trackUsage('feature_use', 'weigh_in');
    if (partial.weeklyGoal != null && partial.weeklyGoal !== before.weeklyGoal) trackUsage('feature_use', 'goal_change');
    if (partial.cardioSessions && partial.cardioSessions.length > (before.cardioSessions?.length ?? 0)) trackUsage('feature_use', 'cardio_saved');
    // Un nouvel objectif vaut dès cette semaine : les semaines passées gardent le leur.
    setData(prev => ({ ...prev, ...withGoalHistory(prev, noteRemovals(partial), todayIso()) }));
  }, []);

  const toSort = useMemo(() => activeTab === 4 && sessionsToSort(data.sessions, data.workoutTypes).length > 0, [activeTab, data.sessions, data.workoutTypes]);

  if (!data.setupComplete) {
    return <Onboarding onComplete={handleSetupComplete} onDemoRequest={handleDemoRequest} />;
  }

  return (
    <div className="app-shell min-h-screen bg-background max-w-lg mx-auto relative overflow-x-hidden">
      {isDemoMode && (
        <div data-demo-bar className="sticky top-0 z-40 flex items-center gap-2 bg-accent-blue text-primary-foreground px-4 pb-2.5 pt-banner text-sm font-medium">
          <Briefcase size={14} className="shrink-0" />
          <span className="flex-1 min-w-0">Demo mode — fictional data, nothing is saved</span>
          <button
            onClick={handleExitDemo}
            className="flex items-center gap-1 shrink-0 bg-black/15 rounded-full px-2.5 py-1 text-xs font-semibold touch-target active:scale-95 transition-transform"
          >
            <X size={12} /> Exit
          </button>
        </div>
      )}
      {activeTab === 0 && (
        <CalendarTab data={data} addOnDay={addOnDay} onDayOpened={() => setAddOnDay(null)} onDaySelect={handleDaySelect} onStartPlanned={handleStartPlanned} onUpdateSession={handleUpdateSession} onDeleteSession={handleDeleteSession} onDeleteCardioSession={handleDeleteCardioSession} onUpdateCardioSession={handleUpdateCardioSession} onUpdateData={handleUpdateData} />
      )}
      {/* WorkoutTab always mounted to preserve session state (timer, entered sets) across tab navigation */}
      <div style={{ display: activeTab === 1 ? 'block' : 'none' }}>
        <WorkoutTab
          data={data}
          onSaveSession={handleSaveSession}
          onUpdateData={handleUpdateData}
          selectedDate={selectedDate}
          startRequest={startRequest}
          onClearSelectedDate={handleClearSelectedDate}
          onProgressChange={setSessionProgress}
          settingsSplit={withMe}
        />
      </div>
      {!isDemoMode && <InvitePrompt recheck={activeTab} />}
      {!isDemoMode && <NotifPrompt recheck={activeTab} />}
      {activeTab === 2 && <StatsTab data={data} onUpdateSession={handleUpdateSession} onDeleteSession={handleDeleteSession} onUpdateData={handleUpdateData} />}
      {activeTab === 3 && <FriendsTab data={data} isDemoMode={isDemoMode} reconnect={!withMe && reconnect} withMe={withMe} onUpdateData={handleUpdateData} onOpenMe={() => setActiveTab(4)} onSpecify={openSort} />}
      {activeTab === 4 && withMe && <FriendsTab me withMe data={data} sessionEdits={{ onUpdateSession: handleUpdateSession, onDeleteSession: handleDeleteSession, onUpdateCardioSession: handleUpdateCardioSession, onDeleteCardioSession: handleDeleteCardioSession, onAddOnDay: (date) => { setAddOnDay(date); setActiveTab(0); } }} isDemoMode={isDemoMode} reconnect={reconnect} onUpdateData={handleUpdateData} onAdvanced={setAdvanced} advancedSections={advancedSections(data.experienceMode === 'simple', toSort)} />}
      {advanced && <SettingsPanel data={data} onUpdateData={handleUpdateData} only="advanced" startSection={advanced} onClose={() => setAdvanced(null)} />}
      {!keyboardOpen && !isDemoMode && !((activeTab === 3 || activeTab === 4) && autoSyncState === 'signed-out') && (
        <AutoSyncBadge state={autoSyncState} pulled={pulledFromAccount} onReconnect={() => { setReconnect(true); setActiveTab(withMe ? 4 : 3); }} />
      )}
      {!keyboardOpen && (
        <BottomTabBar
          activeTab={activeTab}
          // Retoucher l'onglet affiché ramène à sa page de base, en haut.
          onTabChange={(tab) => {
            setReconnect(false);
            if (tab === activeTab) {
              returnToTabBase();
              window.scrollTo(0, 0);
              // Amis remet son fil où on l'avait laissé juste après la fermeture : on repasse derrière.
              requestAnimationFrame(() => window.scrollTo(0, 0));
            }
            setActiveTab(tab);
          }}
          sessionProgress={sessionProgress}
          withMe={withMe}
        />
      )}
    </div>
  );
};

export default Index;

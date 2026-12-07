import EquipmentReview from '@/components/EquipmentReview';
import { exercisesMissingEquipment } from '@/lib/equipment';
import { useState, useEffect, useLayoutEffect, useCallback } from 'react';
import { AppData, SessionLog, CardioSession } from '@/lib/types';
import { loadData, saveData } from '@/lib/storage';
import { generateDemoData } from '@/lib/demoData';
import Onboarding from '@/components/Onboarding';
import { opensKeyboard } from '@/lib/keyboardFocus';
import BottomTabBar from '@/components/BottomTabBar';
import CalendarTab from '@/components/CalendarTab';
import WorkoutTab from '@/components/WorkoutTab';
import StatsTabNew from '@/components/StatsTab';
import { withGoalHistory } from '@/lib/goalHistory';
import { todayIso } from '@/lib/statsPage';
import StatsSoon from '@/components/StatsSoon';
import { currentChannel } from '@/lib/appChannel';
import FriendsTab from '@/components/FriendsTab';
import AutoSyncBadge from '@/components/AutoSyncBadge';
import { useAutoSync } from '@/hooks/useAutoSync';
import { useStartupPull } from '@/hooks/useStartupPull';
import { Briefcase, X } from 'lucide-react';

// La nouvelle page Statistiques n'est pas terminée : « Muscu DEV » seulement, l’ancienne page pour les autres (voir StatsSoon).
const StatsTab = currentChannel() === 'dev' ? StatsTabNew : StatsSoon;

const Index = () => {
  const [data, setData] = useState<AppData>(loadData);
  // Mode démo (bouton recruteur sur l'écran d'accueil) : `data` contient alors un jeu de
  // données 100% fictif généré en mémoire (voir src/lib/demoData.ts) — jamais persisté,
  // pour ne jamais risquer les vraies séances de l'utilisatrice ou de ses amis. Le
  // useEffect de sauvegarde ci-dessous est explicitement coupé tant que ce flag est actif.
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [activeTab, setActiveTab] = useState(1);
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

  // Un autre onglet s'ouvre en haut. En effet (pas au clic) pour que la page quittée soit
  // mémorisée avec son vrai défilement avant qu'on remonte.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  useEffect(() => {
    if (isDemoMode) return;
    saveData(data);
  }, [data, isDemoMode]);

  // Envoi automatique vers le compte en ligne (s'il y en a un), après l'enregistrement local ci-dessus.
  const autoSyncState = useAutoSync(data, isDemoMode);
  // À l'ouverture, le compte met le téléphone à jour (jamais tant que des séances attendent d'être envoyées).
  const pulledFromAccount = useStartupPull(data, isDemoMode, setData);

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

  const handleSetupComplete = useCallback((partial: Partial<AppData>) => {
    setData(prev => ({ ...prev, ...withGoalHistory(prev, partial, todayIso()) }));
  }, []);

  const handleSaveSession = useCallback((session: SessionLog) => {
    setData(prev => ({
      ...prev,
      sessions: [...prev.sessions, session],
    }));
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
    setData(prev => ({
      ...prev,
      sessions: prev.sessions.filter(s => s.id !== sessionId),
    }));
  }, []);

  const handleDeleteCardioSession = useCallback((cardioSessionId: string) => {
    setData(prev => ({
      ...prev,
      cardioSessions: (prev.cardioSessions || []).filter(s => s.id !== cardioSessionId),
    }));
  }, []);

  const handleUpdateCardioSession = useCallback((updated: CardioSession) => {
    setData(prev => ({
      ...prev,
      cardioSessions: (prev.cardioSessions || []).map(s => s.id === updated.id ? updated : s),
    }));
  }, []);

  const handleUpdateData = useCallback((partial: Partial<AppData>) => {
    setData(prev => ({ ...prev, ...partial }));
  }, []);

  const reviewEquipment = data.setupComplete && !isDemoMode && !data.equipmentReviewDone
    && exercisesMissingEquipment(data.workoutTypes).length > 0;

  if (!data.setupComplete) {
    return <Onboarding onComplete={handleSetupComplete} onDemoRequest={handleDemoRequest} />;
  }

  return (
    <div className="min-h-screen bg-background max-w-lg mx-auto relative overflow-x-hidden">
      {isDemoMode && (
        <div className="sticky top-0 z-40 flex items-center gap-2 bg-accent-blue text-primary-foreground px-4 pb-2.5 pt-banner text-sm font-medium">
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
      {reviewEquipment && (
        <EquipmentReview
          types={data.workoutTypes}
          onDone={types => handleUpdateData({ equipmentReviewDone: true, ...(types ? { workoutTypes: types } : {}) })}
        />
      )}
      {activeTab === 0 && (
        <CalendarTab data={data} onDaySelect={handleDaySelect} onUpdateSession={handleUpdateSession} onDeleteSession={handleDeleteSession} onDeleteCardioSession={handleDeleteCardioSession} onUpdateCardioSession={handleUpdateCardioSession} onUpdateData={handleUpdateData} />
      )}
      {/* WorkoutTab always mounted to preserve session state (timer, entered sets) across tab navigation */}
      <div style={{ display: activeTab === 1 ? 'block' : 'none' }}>
        <WorkoutTab
          data={data}
          onSaveSession={handleSaveSession}
          onUpdateData={handleUpdateData}
          selectedDate={selectedDate}
          onClearSelectedDate={handleClearSelectedDate}
          onProgressChange={setSessionProgress}
        />
      </div>
      {activeTab === 2 && <StatsTab data={data} onUpdateSession={handleUpdateSession} onDeleteSession={handleDeleteSession} onUpdateData={handleUpdateData} />}
      {activeTab === 3 && <FriendsTab data={data} isDemoMode={isDemoMode} reconnect={reconnect} />}
      {!keyboardOpen && !isDemoMode && !(activeTab === 3 && autoSyncState === 'signed-out') && (
        <AutoSyncBadge state={autoSyncState} pulled={pulledFromAccount} onReconnect={() => { setReconnect(true); setActiveTab(3); }} />
      )}
      {!keyboardOpen && (
        <BottomTabBar
          activeTab={activeTab}
          // Retoucher l'onglet affiché remonte aussi en haut.
          onTabChange={(tab) => { setReconnect(false); if (tab === activeTab) window.scrollTo(0, 0); setActiveTab(tab); }}
          sessionProgress={sessionProgress}
        />
      )}
    </div>
  );
};

export default Index;

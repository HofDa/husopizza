import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Moon,
  Share,
  Sparkles,
  Sun,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import { RecipeCalculator } from './components/RecipeCalculator';
import { RecipeGallery } from './components/RecipeGallery';
import { ScheduleModal } from './components/ScheduleModal';
import { SharedRecipeModal } from './components/SharedRecipeModal';
import { TimelineView } from './components/TimelineView';
import { PRESET_RECIPES } from './data/presets';
import type { PizzaTopping } from './data/toppings';
import type { BakeLogEntry, BakeSession, PizzaRecipe, ScheduleMode } from './types/pizza';
import {
  playReminderChime,
  sendBrowserNotification,
  triggerVibration,
} from './utils/notifications';
import {
  getAllToppings,
  loadCustomToppings,
  loadToppingCounts,
  reconcileToppingCounts,
  saveCustomToppings,
} from './utils/shopping';
import {
  buildFullBackup,
  loadActiveSessionId,
  loadBakeLogs,
  loadRecipes,
  loadSessions,
  loadSoundEnabled,
  saveActiveSessionId,
  saveBakeLogs,
  saveRecipes,
  saveSessions,
  saveSoundEnabled,
  type ParsedImport,
} from './utils/storage';
import { createBakeSession, formatTimeShort, snoozeSessionStep } from './utils/timeline';
import {
  getPushAvailability,
  reminderNotification,
  scheduleTestPush,
  syncPushReminders,
  type PushStatus,
} from './utils/push';
import { applyUpdate, isIos, isStandalone, onUpdateAvailable } from './utils/pwa';
import {
  decodeSharedRecipe,
  getSharePayloadFromHash,
  recipeFingerprint,
  shareRecipe,
} from './utils/share';

const IOS_HINT_KEY = 'husopizza_ios_hint_dismissed_v1';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    /* storage unavailable – hint simply shows again next time */
  }
}

type Tab = 'recipes' | 'calculator' | 'timeline';

const TAB_HASH: Record<Tab, string> = {
  recipes: '#rezepte',
  calculator: '#teig',
  timeline: '#backplan',
};

function hashToTab(hash: string): Tab {
  const base = hash.split('?')[0];
  if (base === TAB_HASH.calculator) return 'calculator';
  if (base === TAB_HASH.timeline) return 'timeline';
  return 'recipes';
}

function parseNotifTag(tag: string): { sessionId: string; stepIndex: number } | null {
  const match = /^husopizza-(.+)-(\d+)$/.exec(tag);
  if (!match) return null;
  const stepIndex = Number(match[2]);
  if (!Number.isInteger(stepIndex) || stepIndex < 0) return null;
  return { sessionId: match[1], stepIndex };
}

interface ActiveAlarm {
  sessionId: string;
  stepIndex: number;
  recipeName: string;
  stepTitle: string;
  scheduledAt: string;
}

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const App: React.FC = () => {
  const [tab, setTab] = useState<Tab>(() => hashToTab(window.location.hash));
  const [recipes, setRecipes] = useState<PizzaRecipe[]>(() => loadRecipes());
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    () => loadRecipes()[0]?.id ?? PRESET_RECIPES[0].id,
  );
  const [sessions, setSessions] = useState<BakeSession[]>(() => loadSessions());
  const [bakeLogs, setBakeLogs] = useState<BakeLogEntry[]>(() => loadBakeLogs());
  const [customToppings, setCustomToppings] = useState<PizzaTopping[]>(() => loadCustomToppings());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const saved = loadActiveSessionId();
    const list = loadSessions();
    if (saved && list.some((s) => s.id === saved)) return saved;
    return list[0]?.id ?? null;
  });

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarm | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [incomingRecipe, setIncomingRecipe] = useState<PizzaRecipe | null>(null);
  const iosNeedsInstall = useMemo(() => isIos() && !isStandalone(), []);
  const [showIosHint, setShowIosHint] = useState(() => iosNeedsInstall && !readFlag(IOS_HINT_KEY));

  const showToast = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, actionLabel, onAction });
    toastTimer.current = window.setTimeout(() => setToast(null), actionLabel ? 6000 : 3000);
  }, []);

  const changeTab = (next: Tab) => {
    if (next !== tab) window.history.pushState(null, '', TAB_HASH[next]);
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Browser / Android back button navigates between tabs
  useEffect(() => {
    const onPop = () => setTab(hashToTab(window.location.hash));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // New app version downloaded in the background → offer a one-tap update
  useEffect(() => onUpdateAvailable(() => setUpdateReady(true)), []);

  // Opened via a shared-recipe link (#rezept=…)
  useEffect(() => {
    const check = async () => {
      const payload = getSharePayloadFromHash(window.location.hash);
      if (!payload) return;
      window.history.replaceState(null, '', TAB_HASH.recipes);
      setTab('recipes');
      const recipe = await decodeSharedRecipe(payload);
      if (recipe) setIncomingRecipe(recipe);
      else showToast('😕 Dieser Rezept-Link ist leider unvollständig oder kaputt.');
    };
    void check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [showToast]);

  // Dark / light theme
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('husopizza_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // Wake Lock state
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('husopizza_theme', theme);
  }, [theme]);

  useEffect(() => {
    saveRecipes(recipes);
  }, [recipes]);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId]);

  useEffect(() => {
    saveSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    saveBakeLogs(bakeLogs);
  }, [bakeLogs]);

  useEffect(() => {
    saveCustomToppings(customToppings);
  }, [customToppings]);

  // Offline / Online indicator
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Capture PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // 1-second clock tick for live countdowns & reminder checks
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Live Reminder Checker across all active sessions
  useEffect(() => {
    let changed = false;
    const triggered: ActiveAlarm[] = [];

    const nextSessions = sessions.map((session) => {
      const leadMs = Math.max(0, session.reminderLeadMinutes) * 60_000;
      let sessionChanged = false;

      const updatedSteps = session.steps.map((step, idx) => {
        if (step.completedAt || !step.reminderEnabled || step.notifiedAt) {
          return step;
        }
        const scheduledMs = new Date(step.scheduledAt).getTime();
        const triggerMs = scheduledMs - leadMs;
        // Fire if we're within [triggerMs, scheduledMs + 30 min] so we don't blast very old stale alarms
        if (nowMs >= triggerMs && nowMs <= scheduledMs + 30 * 60_000) {
          sessionChanged = true;
          changed = true;
          triggered.push({
            sessionId: session.id,
            stepIndex: idx,
            recipeName: session.recipeName,
            stepTitle: step.title,
            scheduledAt: step.scheduledAt,
          });
          return { ...step, notifiedAt: new Date(nowMs).toISOString() };
        }
        return step;
      });

      return sessionChanged ? { ...session, steps: updatedSteps } : session;
    });

    if (changed && triggered.length > 0) {
      setSessions(nextSessions);
      const latest = triggered[triggered.length - 1];
      setActiveAlarm(latest);
      if (soundEnabled) playReminderChime();
      triggerVibration();

      triggered.forEach((alarm) => {
        const n = reminderNotification(
          alarm.sessionId,
          alarm.stepIndex,
          alarm.recipeName,
          alarm.stepTitle,
          alarm.scheduledAt,
        );
        sendBrowserNotification(n.title, n.body, n.tag);
      });
    }
  }, [nowMs, sessions, soundEnabled]);

  // Server push: keep the worker's copy of upcoming reminders in sync, so they arrive
  // even when the phone is locked or the app is closed
  const [pushStatus, setPushStatus] = useState<PushStatus>(() => getPushAvailability());
  const [pushNonce, setPushNonce] = useState(0);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => {
      syncPushReminders(sessionsRef.current).then((status) => {
        if (!cancelled) setPushStatus(status);
      });
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [sessions, pushNonce]);

  // Retry after network errors and re-check when the app comes back to the foreground
  useEffect(() => {
    const kick = () => {
      if (document.visibilityState === 'visible') setPushNonce((n) => n + 1);
    };
    document.addEventListener('visibilitychange', kick);
    window.addEventListener('online', kick);
    const retry = pushStatus === 'error' ? window.setInterval(kick, 60_000) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', kick);
      window.removeEventListener('online', kick);
      if (retry) window.clearInterval(retry);
    };
  }, [pushStatus]);

  const handleTestPush = useCallback((recipeName: string) => {
    scheduleTestPush(15_000, recipeName);
    setPushNonce((n) => n + 1);
  }, []);

  // Wake Lock management
  const acquireWakeLock = useCallback(async () => {
    if (!wakeLockSupported) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
      setWakeLockActive(true);
      wakeLockRef.current.addEventListener('release', () => {
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
    }
  }, [wakeLockSupported]);

  const toggleWakeLock = async () => {
    if (wakeLockActive && wakeLockRef.current) {
      await wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
    } else {
      await acquireWakeLock();
    }
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && wakeLockActive && !wakeLockRef.current) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      wakeLockRef.current?.release().catch(() => {});
    };
  }, [wakeLockActive, acquireWakeLock]);

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0],
    [recipes, selectedRecipeId],
  );

  const openSessionCount = useMemo(
    () => sessions.filter((s) => s.steps.some((st) => !st.completedAt)).length,
    [sessions],
  );

  // Sync home-screen App Badge with number of currently due/overdue steps
  const dueStepCount = useMemo(() => {
    let count = 0;
    for (const s of sessions) {
      for (const st of s.steps) {
        if (!st.completedAt && new Date(st.scheduledAt).getTime() <= nowMs) {
          count += 1;
          break; // at most 1 badge count per active Backplan
        }
      }
    }
    return count;
  }, [sessions, nowMs]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (typeof nav.setAppBadge !== 'function') return;
    if (dueStepCount > 0) {
      nav.setAppBadge(dueStepCount).catch(() => {});
    } else if (typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  }, [dueStepCount]);

  // Handle lock-screen Notification quick actions ("done" / "snooze") via SW postMessage or hash query
  const applyNotificationAction = useCallback(
    (action: string, tag: string) => {
      const parsed = parseNotifTag(tag);
      if (!parsed) return;
      if (action === 'done') {
        setSessions((prev) =>
          prev.map((s) =>
            s.id !== parsed.sessionId
              ? s
              : {
                  ...s,
                  steps: s.steps.map((st, idx) =>
                    idx === parsed.stepIndex
                      ? { ...st, completedAt: new Date().toISOString() }
                      : st,
                  ),
                },
          ),
        );
        setActiveAlarm(null);
        showToast('✅ Schritt über Benachrichtigung abgehakt');
      } else if (action === 'snooze') {
        setSessions((prev) =>
          prev.map((s) =>
            s.id !== parsed.sessionId ? s : snoozeSessionStep(s, parsed.stepIndex, 10),
          ),
        );
        setActiveAlarm(null);
        showToast('⏰ Um 10 Minuten verschoben');
      }
    },
    [showToast],
  );

  useEffect(() => {
    const onSwMessage = (event: MessageEvent) => {
      const d = event.data as { type?: string; action?: string; tag?: string } | null;
      if (d?.type === 'husopizza-notif-action' && d.action && d.tag) {
        applyNotificationAction(d.action, d.tag);
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    const checkHashAction = () => {
      const qIdx = window.location.hash.indexOf('?');
      if (qIdx < 0) return;
      const params = new URLSearchParams(window.location.hash.slice(qIdx + 1));
      const act = params.get('act');
      const tag = params.get('tag');
      if (act && tag) {
        applyNotificationAction(act, tag);
        window.history.replaceState(null, '', TAB_HASH.timeline);
        setTab('timeline');
      }
    };
    checkHashAction();
    window.addEventListener('hashchange', checkHashAction);

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('hashchange', checkHashAction);
    };
  }, [applyNotificationAction]);

  // Recipe actions
  const handleSelectRecipe = (id: string) => {
    setSelectedRecipeId(id);
    changeTab('calculator');
  };

  const handlePlanRecipe = (id: string) => {
    setSelectedRecipeId(id);
    setShowScheduleModal(true);
  };

  const handleResetRecipe = (id: string) => {
    const original = PRESET_RECIPES.find((p) => p.id === id);
    const current = recipes.find((r) => r.id === id);
    if (!original || !current) return;
    setRecipes((prev) => prev.map((r) => (r.id === id ? original : r)));
    showToast('↩️ Original-Rezept wiederhergestellt', 'Rückgängig', () =>
      setRecipes((prev) => prev.map((r) => (r.id === id ? current : r))),
    );
  };

  const handleUpdateRecipe = (updated: PizzaRecipe) => {
    setRecipes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleCreateRecipe = () => {
    const nowIso = new Date().toISOString();
    const newRecipe: PizzaRecipe = {
      id: `custom-${Date.now()}`,
      name: 'Mein eigener Pizzateig',
      subtitle: 'Individuelles Rezept',
      styleTag: 'Eigenes',
      description: 'Frei anpassbarer Pizzateig nach eigenem Geschmack.',
      isPreset: false,
      flourRecommendation: 'Tipo 00 (W280)',
      ovenTempC: 400,
      ballCount: 4,
      ballWeightG: 270,
      hydrationPct: 65,
      saltPct: 2.8,
      oilPct: 0,
      sugarPct: 0,
      yeastType: 'fresh',
      autoYeast: true,
      manualYeastPct: 0.25,
      roomTempC: 21,
      fridgeTempC: 4,
      preferment: { type: 'none', flourPct: 0, hydrationPct: 100, yeastPct: 0.2 },
      steps: PRESET_RECIPES[0].steps.map((s, idx) => ({
        ...s,
        id: `custom-step-${Date.now()}-${idx}`,
      })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setRecipes((prev) => [newRecipe, ...prev]);
    setSelectedRecipeId(newRecipe.id);
    changeTab('calculator');
    showToast('✨ Neues Rezept angelegt – leg los!');
  };

  const handleDuplicateRecipe = (recipe: PizzaRecipe) => {
    const nowIso = new Date().toISOString();
    const copy: PizzaRecipe = {
      ...recipe,
      id: `custom-${Date.now()}`,
      name: `${recipe.name} (Kopie)`,
      isPreset: false,
      steps: recipe.steps.map((s, i) => ({ ...s, id: `copy-${Date.now()}-${i}` })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setRecipes((prev) => [copy, ...prev]);
    setSelectedRecipeId(copy.id);
    changeTab('calculator');
    showToast(`📋 Kopie von „${recipe.name}“ erstellt`);
  };

  const handleDeleteRecipe = (id: string) => {
    const index = recipes.findIndex((r) => r.id === id);
    const removed = recipes[index];
    if (!removed) return;
    const next = recipes.filter((r) => r.id !== id);
    setRecipes(next.length === 0 ? PRESET_RECIPES : next);
    if (selectedRecipeId === id) setSelectedRecipeId((next[0] ?? PRESET_RECIPES[0]).id);
    showToast(`🗑️ „${removed.name}“ gelöscht`, 'Rückgängig', () =>
      setRecipes((prev) => {
        if (prev.some((r) => r.id === removed.id)) return prev;
        const copy = [...prev];
        copy.splice(Math.min(index, copy.length), 0, removed);
        return copy;
      }),
    );
  };

  const handleResetPresets = () => {
    setRecipes((prev) => {
      const custom = prev.filter((r) => !r.isPreset);
      return [...PRESET_RECIPES, ...custom];
    });
    showToast('↩️ Standard-Rezepte zurückgesetzt');
  };

  const incomingMatch = useMemo(() => {
    if (!incomingRecipe) return null;
    const fp = recipeFingerprint(incomingRecipe);
    return recipes.find((r) => recipeFingerprint(r) === fp) ?? null;
  }, [incomingRecipe, recipes]);

  const handleAcceptSharedRecipe = () => {
    if (!incomingRecipe) return;
    if (incomingMatch) {
      setSelectedRecipeId(incomingMatch.id);
      showToast(`📖 „${incomingMatch.name}“ geöffnet`);
    } else {
      const stamp = Date.now();
      const added: PizzaRecipe = {
        ...incomingRecipe,
        id: `shared-${stamp}`,
        isPreset: false,
        steps: incomingRecipe.steps.map((s, i) => ({ ...s, id: `shared-${stamp}-${i}` })),
      };
      setRecipes((prev) => [added, ...prev]);
      setSelectedRecipeId(added.id);
      showToast(`🎁 „${added.name}“ ist jetzt in deinen Rezepten`);
    }
    setIncomingRecipe(null);
    changeTab('calculator');
  };

  const handleShareRecipe = async (recipe: PizzaRecipe) => {
    const result = await shareRecipe(recipe);
    if (result === 'copied') showToast('🔗 Link kopiert – schick ihn deinen Freunden!');
    else if (result === 'failed') showToast('Teilen hat leider nicht geklappt.');
  };

  const dismissIosHint = () => {
    setShowIosHint(false);
    writeFlag(IOS_HINT_KEY);
  };

  const handleExportFullBackup = () => {
    const backup = buildFullBackup({ recipes, sessions, bakeLogs, customToppings });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `husopizza-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('💾 Voll-Backup gespeichert (Rezepte, Pläne, Tagebuch & Beläge)');
  };

  const handleImportBackup = (imported: ParsedImport) => {
    if (imported.recipes.length > 0) {
      setRecipes((prev) => {
        const existingIds = new Set(prev.map((r) => r.id));
        const additions = imported.recipes.map((r, i) =>
          existingIds.has(r.id) ? { ...r, id: `imported-${Date.now()}-${i}`, isPreset: false } : r,
        );
        return [...additions, ...prev];
      });
    }
    if (imported.customToppings && imported.customToppings.length > 0) {
      setCustomToppings((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const fresh = imported.customToppings!.filter((t) => !existingIds.has(t.id));
        return [...fresh, ...prev];
      });
    }
    if (imported.bakeLogs && imported.bakeLogs.length > 0) {
      setBakeLogs((prev) => {
        const existingIds = new Set(prev.map((l) => l.id));
        const fresh = imported.bakeLogs!.filter((l) => !existingIds.has(l.id));
        return [...fresh, ...prev];
      });
    }
    if (imported.sessions && imported.sessions.length > 0) {
      setSessions((prev) => {
        const existingIds = new Set(prev.map((s) => s.id));
        const fresh = imported.sessions!.filter((s) => !existingIds.has(s.id));
        return [...fresh, ...prev];
      });
    }
    const parts: string[] = [];
    if (imported.recipes.length > 0) parts.push(`${imported.recipes.length} Rezept(e)`);
    if (imported.customToppings?.length) parts.push(`${imported.customToppings.length} Belag/Beläge`);
    if (imported.bakeLogs?.length) parts.push(`${imported.bakeLogs.length} Tagebuch-Einträge`);
    if (imported.sessions?.length) parts.push(`${imported.sessions.length} Backpläne`);
    showToast(`📥 Importiert: ${parts.join(', ')}`);
  };

  // Session actions
  const handleConfirmSchedule = (
    mode: ScheduleMode,
    anchorDate: Date,
    reminderLeadMinutes: number,
  ) => {
    const catalogue = getAllToppings(customToppings);
    const snapshotToppings = reconcileToppingCounts(
      loadToppingCounts(selectedRecipe.id),
      selectedRecipe.ballCount,
      catalogue,
    );
    const session = createBakeSession(
      selectedRecipe,
      mode,
      anchorDate,
      reminderLeadMinutes,
      snapshotToppings,
    );
    setSessions((prev) => [session, ...prev]);
    setActiveSessionId(session.id);
    setShowScheduleModal(false);
    changeTab('timeline');
    showToast('🎉 Backplan gestartet – ich erinnere dich!');
  };

  const handleSaveBakeLog = (entry: BakeLogEntry) => {
    setBakeLogs((prev) => [entry, ...prev]);
    showToast('📓 Im Backtagebuch gespeichert!');
  };

  const handleDeleteBakeLog = (id: string) => {
    setBakeLogs((prev) => prev.filter((l) => l.id !== id));
  };

  const handleAddCustomTopping = (topping: PizzaTopping) => {
    setCustomToppings((prev) => [topping, ...prev]);
  };

  const handleDeleteCustomTopping = (id: string) => {
    setCustomToppings((prev) => prev.filter((t) => t.id !== id));
    showToast('🗑️ Eigenen Belag entfernt');
  };

  const handleUpdateSession = (updated: BakeSession) => {
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleDeleteSession = (id: string) => {
    const index = sessions.findIndex((s) => s.id === id);
    const removed = sessions[index];
    if (!removed) return;
    const next = sessions.filter((s) => s.id !== id);
    setSessions(next);
    if (activeSessionId === id) setActiveSessionId(next[0]?.id ?? null);
    showToast('🗑️ Backplan gelöscht', 'Rückgängig', () => {
      setSessions((prev) => {
        if (prev.some((s) => s.id === removed.id)) return prev;
        const copy = [...prev];
        copy.splice(Math.min(index, copy.length), 0, removed);
        return copy;
      });
      setActiveSessionId(removed.id);
    });
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleCompleteAlarmStep = () => {
    if (!activeAlarm) return;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeAlarm.sessionId) return s;
        return {
          ...s,
          steps: s.steps.map((st, idx) =>
            idx === activeAlarm.stepIndex
              ? { ...st, completedAt: new Date().toISOString() }
              : st,
          ),
        };
      }),
    );
    setActiveAlarm(null);
  };

  const handleSnoozeAlarmStep = () => {
    if (!activeAlarm) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id !== activeAlarm.sessionId ? s : snoozeSessionStep(s, activeAlarm.stepIndex, 10),
      ),
    );
    setActiveAlarm(null);
    showToast('⏰ Um 10 Minuten verschoben');
  };

  return (
    <div className="app-shell">
      {/* Sticky Top Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={() => changeTab('recipes')}>
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="brand-icon" />
            <span>
              <span className="brand-title">HusoPizza</span>
              <span className="brand-sub">Teigrechner & Backplan</span>
            </span>
          </button>

          <nav className="desktop-nav" aria-label="Hauptnavigation">
            <button
              type="button"
              className={`nav-pill ${tab === 'recipes' ? 'active' : ''}`}
              onClick={() => changeTab('recipes')}
            >
              <BookOpen size={16} />
              Rezepte
            </button>
            <button
              type="button"
              className={`nav-pill ${tab === 'calculator' ? 'active' : ''}`}
              onClick={() => changeTab('calculator')}
            >
              <UtensilsCrossed size={16} />
              Teig
            </button>
            <button
              type="button"
              className={`nav-pill ${tab === 'timeline' ? 'active' : ''}`}
              onClick={() => changeTab('timeline')}
            >
              <CalendarClock size={16} />
              Backplan
              {openSessionCount > 0 && <span className="badge-dot">{openSessionCount}</span>}
            </button>
          </nav>

          <div className="topbar-actions">
            {iosNeedsInstall && !showIosHint && (
              <button type="button" className="btn btn-sm btn-soft" onClick={() => setShowIosHint(true)}>
                <Download size={14} />
                <span className="install-label">App installieren</span>
              </button>
            )}
            {installPrompt && (
              <button type="button" className="btn btn-sm btn-soft" onClick={handleInstallPwa}>
                <Download size={14} />
                <span className="install-label">App installieren</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title={theme === 'light' ? 'Dunkler Modus' : 'Heller Modus'}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {!isOnline && (
          <div className="offline-pill" role="status">
            <WifiOff size={15} />
            <span>Offline-Modus – Rezepte, Rechner & lokale Timer laufen normal weiter.</span>
          </div>
        )}

        {showIosHint && (
          <div className="ios-hint" role="note">
            <span className="ios-hint-emoji" aria-hidden="true">📲</span>
            <div>
              <strong>Hol dir HusoPizza auf den Home-Bildschirm</strong>
              <ol>
                <li>
                  Unten in Safari auf <Share size={14} className="inline-icon" aria-label="Teilen" /> tippen
                </li>
                <li>„Zum Home-Bildschirm“ wählen</li>
              </ol>
              <small>Nur als App kann HusoPizza dich auf dem iPhone an Teig-Schritte erinnern.</small>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={dismissIosHint} aria-label="Hinweis schließen">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Prominent In-App Reminder Banner */}
        {activeAlarm && (
          <div className="alarm-banner" role="alert">
            <div className="alarm-banner-info">
              <BellRing size={24} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                  Erinnerung: {activeAlarm.stepTitle}
                </div>
                <div style={{ fontSize: '0.84rem', opacity: 0.92 }}>
                  {activeAlarm.recipeName} · Geplant für {formatTimeShort(activeAlarm.scheduledAt)}{' '}
                  Uhr
                </div>
              </div>
            </div>
            <div className="alarm-banner-actions">
              <button
                type="button"
                className="btn btn-sm btn-white"
                onClick={handleCompleteAlarmStep}
              >
                <CheckCircle2 size={15} />
                Erledigt
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  borderColor: 'transparent',
                  color: '#fff',
                }}
                onClick={handleSnoozeAlarmStep}
              >
                <Clock size={14} />
                +10 Min.
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  borderColor: 'transparent',
                  color: '#fff',
                }}
                onClick={() => {
                  setActiveSessionId(activeAlarm.sessionId);
                  changeTab('timeline');
                  setActiveAlarm(null);
                }}
              >
                Anzeigen
              </button>
              <button
                type="button"
                className="btn btn-icon"
                style={{
                  background: 'transparent',
                  borderColor: 'transparent',
                  color: '#fff',
                }}
                onClick={() => setActiveAlarm(null)}
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        )}

        {tab === 'recipes' && (
          <RecipeGallery
            recipes={recipes}
            bakeLogs={bakeLogs}
            selectedRecipeId={selectedRecipe.id}
            onSelectRecipe={handleSelectRecipe}
            onPlanRecipe={handlePlanRecipe}
            onNotify={(m) => showToast(m)}
            onCreateRecipe={handleCreateRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onResetPresets={handleResetPresets}
            onExportFullBackup={handleExportFullBackup}
            onImportBackup={handleImportBackup}
            onShareRecipe={handleShareRecipe}
          />
        )}

        {tab === 'calculator' && (
          <RecipeCalculator
            recipe={selectedRecipe}
            bakeLogs={bakeLogs}
            customToppings={customToppings}
            onAddCustomTopping={handleAddCustomTopping}
            onDeleteCustomTopping={handleDeleteCustomTopping}
            onUpdateRecipe={handleUpdateRecipe}
            onDuplicateRecipe={handleDuplicateRecipe}
            onResetRecipe={handleResetRecipe}
            onStartSchedule={() => setShowScheduleModal(true)}
            onShareRecipe={handleShareRecipe}
            onNotify={(m) => showToast(m)}
          />
        )}

        {tab === 'timeline' && (
          <TimelineView
            sessions={sessions}
            activeSessionId={activeSessionId}
            bakeLogs={bakeLogs}
            customToppings={customToppings}
            nowMs={nowMs}
            soundEnabled={soundEnabled}
            wakeLockActive={wakeLockActive}
            wakeLockSupported={wakeLockSupported}
            onSelectSession={setActiveSessionId}
            onUpdateSession={handleUpdateSession}
            onDeleteSession={handleDeleteSession}
            onSaveBakeLog={handleSaveBakeLog}
            onDeleteBakeLog={handleDeleteBakeLog}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onToggleWakeLock={toggleWakeLock}
            onEnsureWakeLock={acquireWakeLock}
            onGoToRecipes={() => changeTab('recipes')}
            pushStatus={pushStatus}
            onPushPermissionChanged={() => setPushNonce((n) => n + 1)}
            onTestPush={handleTestPush}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'recipes' ? 'active' : ''}`}
          onClick={() => changeTab('recipes')}
        >
          <BookOpen size={20} />
          <span>Rezepte</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'calculator' ? 'active' : ''}`}
          onClick={() => changeTab('calculator')}
        >
          <UtensilsCrossed size={20} />
          <span>Teig</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
          onClick={() => changeTab('timeline')}
        >
          <CalendarClock size={20} />
          <span>Backplan</span>
          {openSessionCount > 0 && <span className="badge-dot">{openSessionCount}</span>}
        </button>
      </nav>

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {updateReady && (
        <div className="update-bar" role="status">
          <Sparkles size={16} />
          <span>Neue Version da</span>
          <button type="button" className="toast-action" onClick={applyUpdate}>
            Aktualisieren
          </button>
          <button
            type="button"
            className="update-bar-close"
            onClick={() => setUpdateReady(false)}
            aria-label="Später"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {incomingRecipe && (
        <SharedRecipeModal
          recipe={incomingRecipe}
          alreadyExists={Boolean(incomingMatch)}
          onAccept={handleAcceptSharedRecipe}
          onClose={() => setIncomingRecipe(null)}
        />
      )}

      {/* Schedule Launch Modal */}
      {showScheduleModal && (
        <ScheduleModal
          recipe={selectedRecipe}
          onClose={() => setShowScheduleModal(false)}
          onConfirm={handleConfirmSchedule}
        />
      )}
    </div>
  );
};
export default App;

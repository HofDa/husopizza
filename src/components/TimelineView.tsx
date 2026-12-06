import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Eye,
  Flame,
  Moon,
  Plus,
  RefreshCw,
  Snowflake,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PizzaTopping } from '../data/toppings';
import type { BakeLogEntry, BakeSession, StepCategory } from '../types/pizza';
import type { PushStatus } from '../utils/push';
import { formatWeight, formatYeastWeight, getYeastLabel } from '../utils/doughMath';
import { downloadSessionIcs } from '../utils/icsExport';
import {
  getNotificationStatus,
  playReminderChime,
  requestNotificationPermission,
  isNotificationContextSecure,
  sendBrowserNotification,
  triggerVibration,
  type NotificationStatus,
} from '../utils/notifications';
import {
  formatCountdown,
  formatDayAndTime,
  formatDuration,
  getCategoryLabel,
  shiftSessionFromStep,
  updateSessionStepDuration,
} from '../utils/timeline';
import { formatDurationCompact, getRecipeEmoji, isNightTime } from '../utils/ui';
import { BakeJournalCard } from './BakeJournalCard';
import { BakeModeModal } from './BakeModeModal';
import { Confetti } from './Confetti';
import { PizzaProgress } from './PizzaProgress';
import { ToppingCheatSheet } from './ToppingCheatSheet';

interface TimelineViewProps {
  sessions: BakeSession[];
  activeSessionId: string | null;
  bakeLogs: BakeLogEntry[];
  customToppings: PizzaTopping[];
  nowMs: number;
  soundEnabled: boolean;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  onSelectSession: (id: string) => void;
  onUpdateSession: (updated: BakeSession) => void;
  onDeleteSession: (id: string) => void;
  onSaveBakeLog: (entry: BakeLogEntry) => void;
  onDeleteBakeLog: (id: string) => void;
  onToggleSound: () => void;
  onToggleWakeLock: () => void;
  onEnsureWakeLock: () => void;
  onGoToRecipes: () => void;
  /** Server push state for this device (reminders with locked phone / closed app) */
  pushStatus: PushStatus;
  onPushPermissionChanged: () => void;
  onTestPush: (recipeName: string) => void;
}

function getCategoryIcon(category: StepCategory) {
  switch (category) {
    case 'ferment_ct':
      return <Snowflake size={14} />;
    case 'preheat':
    case 'bake':
      return <Flame size={14} />;
    case 'preferment':
    case 'mix':
    case 'fold':
      return <ChefHat size={14} />;
    default:
      return <Clock size={14} />;
  }
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  sessions,
  activeSessionId,
  bakeLogs,
  customToppings,
  nowMs,
  soundEnabled,
  wakeLockActive,
  wakeLockSupported,
  onSelectSession,
  onUpdateSession,
  onDeleteSession,
  onSaveBakeLog,
  onDeleteBakeLog,
  onToggleSound,
  onToggleWakeLock,
  onEnsureWakeLock,
  onGoToRecipes,
  pushStatus,
  onPushPermissionChanged,
  onTestPush,
}) => {
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationStatus());
  const [showIngredients, setShowIngredients] = useState<boolean | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [showBakeMode, setShowBakeMode] = useState(false);
  const [showJournalOverride, setShowJournalOverride] = useState(false);
  const [editingDurationIdx, setEditingDurationIdx] = useState<number | null>(null);
  const [shiftPrompt, setShiftPrompt] = useState<{
    stepIndex: number;
    diffMinutes: number;
  } | null>(null);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const session = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null,
    [sessions, activeSessionId],
  );

  useEffect(() => {
    setNotifStatus(getNotificationStatus());
  }, []);

  useEffect(() => {
    if (!celebrate) return;
    const t = window.setTimeout(() => setCelebrate(false), 3800);
    return () => window.clearTimeout(t);
  }, [celebrate]);

  if (!session) {
    return (
      <div className="empty-state">
        <div className="empty-emoji">🍕</div>
        <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)' }}>Noch nichts im Ofen</h2>
        <ol className="how-it-works">
          <li>
            <span>1</span>Rezept aussuchen
          </li>
          <li>
            <span>2</span>Essenszeit wählen
          </li>
          <li>
            <span>3</span>Erinnerungen folgen – fertig!
          </li>
        </ol>
        <button type="button" className="btn btn-primary btn-lg" onClick={onGoToRecipes}>
          <Plus size={16} />
          Rezept auswählen
        </button>
      </div>
    );
  }

  const completedCount = session.steps.filter((s) => Boolean(s.completedAt)).length;
  const progressPct = Math.round((completedCount / session.steps.length) * 100);
  const nextStepIdx = session.steps.findIndex((s) => !s.completedAt);
  const nextStep = nextStepIdx >= 0 ? session.steps[nextStepIdx] : null;
  const allDone = nextStep === null;
  const isNextDue =
    nextStep !== null && new Date(nextStep.scheduledAt).getTime() <= nowMs;
  const ingredientsOpen = showIngredients ?? completedCount === 0;

  const handleRequestNotifications = async () => {
    const status = await requestNotificationPermission();
    setNotifStatus(status);
    onPushPermissionChanged();
    if (status === 'granted') {
      await sendBrowserNotification(
        '🍕 HusoPizza Erinnerungen aktiv!',
        'Du wirst rechtzeitig an jeden Schritt deiner Teig-Timeline erinnert.',
        'husopizza-welcome',
      );
    }
  };

  const handleTestReminder = async () => {
    if (soundEnabled) playReminderChime();
    triggerVibration();
    if (notifStatus === 'granted') {
      await sendBrowserNotification(
        `🍕 Test-Alarm: ${session.recipeName}`,
        nextStep ? `Nächster Schritt: ${nextStep.title}` : 'Alles bereit zum Backen!',
        `husopizza-test-${Date.now()}`,
      );
      if (pushStatus === 'active') {
        onTestPush(session.recipeName);
        setTestFeedback('Test-Alarm ausgelöst. Sperr jetzt dein Handy – in 15 Sek. kommt ein Test-Push vom Server.');
        setTimeout(() => setTestFeedback(null), 15_000);
        return;
      }
      setTestFeedback('Test-Alarm & Ton ausgelöst.');
    } else {
      setTestFeedback('Ton ausgelöst (Browser-Benachrichtigungen noch nicht aktiviert).');
    }
    setTimeout(() => setTestFeedback(null), 3500);
  };

  const toggleStepCompleted = (idx: number) => {
    const target = session.steps[idx];
    const nowIso = new Date().toISOString();
    const markingDone = !target.completedAt;

    const updatedSteps = session.steps.map((s, i) =>
      i === idx ? { ...s, completedAt: markingDone ? nowIso : null } : s,
    );

    onUpdateSession({ ...session, steps: updatedSteps });

    if (markingDone && updatedSteps.every((s) => s.completedAt)) {
      setCelebrate(true);
    }

    if (markingDone && idx < session.steps.length - 1) {
      const diffMinutes = Math.round(
        (Date.now() - new Date(target.scheduledAt).getTime()) / 60_000,
      );
      if (Math.abs(diffMinutes) >= 10) {
        setShiftPrompt({ stepIndex: idx, diffMinutes });
      } else {
        setShiftPrompt(null);
      }
    } else {
      setShiftPrompt(null);
    }
  };

  const applySmartShift = () => {
    if (!shiftPrompt) return;
    const step = session.steps[shiftPrompt.stepIndex];
    const nextStart = new Date(Date.now() + step.durationMinutes * 60_000);
    const shifted = shiftSessionFromStep(session, shiftPrompt.stepIndex + 1, nextStart);
    onUpdateSession(shifted);
    setShiftPrompt(null);
  };

  const toggleStepReminder = (idx: number) => {
    const updatedSteps = session.steps.map((s, i) =>
      i === idx ? { ...s, reminderEnabled: !s.reminderEnabled } : s,
    );
    onUpdateSession({ ...session, steps: updatedSteps });
  };

  const toggleIngredientCheck = (key: string) => {
    onUpdateSession({
      ...session,
      checkedIngredients: {
        ...session.checkedIngredients,
        [key]: !session.checkedIngredients[key],
      },
    });
  };

  const calc = session.calculation;

  const ingredientChecklist: { key: string; label: string; amount: string; group: string }[] = [];
  if (calc.preferment.enabled) {
    const prefName = calc.preferment.type === 'poolish' ? 'Poolish' : 'Biga';
    ingredientChecklist.push(
      {
        key: 'pref-flour',
        label: `Mehl (${prefName})`,
        amount: formatWeight(calc.preferment.flourG),
        group: 'Vorteig',
      },
      {
        key: 'pref-water',
        label: `Wasser (${prefName})`,
        amount: formatWeight(calc.preferment.waterG),
        group: 'Vorteig',
      },
      {
        key: 'pref-yeast',
        label: `${getYeastLabel(session.yeastType)} (${prefName})`,
        amount: formatYeastWeight(calc.preferment.yeastG, session.yeastType),
        group: 'Vorteig',
      },
    );
  }
  ingredientChecklist.push(
    {
      key: 'main-flour',
      label: calc.preferment.enabled
        ? 'Restliches Hauptmehl'
        : calc.secondaryFlourG
          ? 'Hauptmehl'
          : 'Mehl',
      amount: formatWeight(
        Math.max(
          0,
          (calc.preferment.enabled || session.yeastType === 'sourdough'
            ? calc.mainDough.flourG
            : calc.totalFlourG) - (calc.secondaryFlourG ?? 0),
        ),
      ),
      group: 'Hauptteig',
    },
    ...(calc.secondaryFlourG && calc.secondaryFlourName
      ? [
          {
            key: 'main-flour-secondary',
            label: calc.secondaryFlourName,
            amount: formatWeight(calc.secondaryFlourG),
            group: 'Hauptteig',
          },
        ]
      : []),
    {
      key: 'main-water',
      label: calc.preferment.enabled ? 'Restliches Wasser' : 'Wasser',
      amount: formatWeight(calc.mainDough.waterG),
      group: 'Hauptteig',
    },
    ...((calc.kefirG ?? 0) > 0
      ? [{ key: 'main-kefir', label: 'Kefir (zimmerwarm)', amount: formatWeight(calc.kefirG), group: 'Hauptteig' }]
      : []),
    {
      key: 'main-salt',
      label: 'Salz',
      amount: formatWeight(calc.saltG),
      group: 'Hauptteig',
    },
  );
  if (calc.oilG > 0) {
    ingredientChecklist.push({
      key: 'main-oil',
      label: 'Olivenöl',
      amount: formatWeight(calc.oilG),
      group: 'Hauptteig',
    });
  }
  if (calc.sugarG > 0) {
    ingredientChecklist.push({
      key: 'main-sugar',
      label: 'Zucker / Honig',
      amount: formatWeight(calc.sugarG),
      group: 'Hauptteig',
    });
  }
  if (!calc.preferment.enabled || calc.mainDough.yeastG > 0.02) {
    ingredientChecklist.push({
      key: 'main-yeast',
      label: calc.preferment.enabled
        ? `Rest-${getYeastLabel(session.yeastType)}`
        : getYeastLabel(session.yeastType),
      amount: formatYeastWeight(
        calc.preferment.enabled ? calc.mainDough.yeastG : calc.totalYeastG,
        session.yeastType,
      ),
      group: 'Hauptteig',
    });
  }

  const checkedCount = ingredientChecklist.filter((i) => session.checkedIngredients[i.key]).length;

  return (
    <div>
      {/* Session Switcher if multiple */}
      <div className="section-head" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="section-title">
            {getRecipeEmoji(session)} {session.recipeName}
          </h1>
          <p className="section-subtitle">
            Dein Backplan · {session.ballCount} × {session.ballWeightG} g ·{' '}
            {session.hydrationPct} % Hydration · {session.ovenTempC} °C
          </p>
        </div>

        <div className="flex-wrap">
          {sessions.length > 1 && (
            <select
              className="select"
              style={{ width: 'auto', minWidth: 190 }}
              value={session.id}
              onChange={(e) => onSelectSession(e.target.value)}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.recipeName} ({formatDayAndTime(s.steps[s.steps.length - 1].scheduledAt)})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="btn btn-sm btn-soft"
            onClick={() => setShowBakeMode(true)}
            title="Ofen-Timer & Pizza-für-Pizza Belag-Assistent öffnen"
          >
            <Flame size={15} />
            Back-Modus
          </button>
          <button type="button" className="btn btn-sm" onClick={onGoToRecipes}>
            <Plus size={15} />
            Neuer Plan
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => onDeleteSession(session.id)}
            title="Diesen Backplan löschen"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {celebrate && <Confetti />}

      {!allDone && !session.calendarHintDismissed && pushStatus !== 'active' && pushStatus !== 'pending' && (
        <div className="calendar-callout">
          <div className="calendar-callout-icon" aria-hidden="true">📅</div>
          <div className="calendar-callout-text">
            <strong>Damit du keinen Schritt verschläfst</strong>
            <span>
              Bei gesperrtem Handy kann die App nicht klingeln. Trag alle {session.steps.length} Schritte mit
              Wecker in deinen Kalender ein – dauert 5 Sekunden.
            </span>
          </div>
          <div className="calendar-callout-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                downloadSessionIcs(session);
                onUpdateSession({ ...session, calendarHintDismissed: true });
              }}
            >
              <CalendarPlus size={15} />
              In den Kalender
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onUpdateSession({ ...session, calendarHintDismissed: true })}
            >
              Brauch ich nicht
            </button>
          </div>
        </div>
      )}

      {/* Hero Live Countdown Card */}
      <div className={`hero-timer-card ${allDone ? 'completed' : ''}`}>
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <span
            style={{
              fontSize: '0.78rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              opacity: 0.9,
            }}
          >
            {allDone
              ? 'Alle Schritte abgeschlossen'
              : isNextDue
                ? 'Jetzt fällig!'
                : `Nächster Schritt (${nextStepIdx + 1}/${session.steps.length})`}
          </span>

          {wakeLockSupported && (
            <button
              type="button"
              className="btn btn-sm"
              style={{
                background: wakeLockActive ? '#ffffff' : 'rgba(255,255,255,0.16)',
                color: wakeLockActive ? '#1f1a17' : '#ffffff',
                borderColor: 'transparent',
              }}
              onClick={onToggleWakeLock}
            >
              <Eye size={14} />
              {wakeLockActive ? 'Display bleibt an' : 'Display wach halten'}
            </button>
          )}
        </div>

        <div className="hero-body">
        <div style={{ minWidth: 0, flex: 1 }}>
        {allDone ? (
          <div>
            <div className="countdown-big">Guten Appetit! 🍕</div>
            <p style={{ margin: '8px 0 0', opacity: 0.9 }}>
              Alle {session.steps.length} Schritte sind erledigt. Viel Spaß beim Genießen deiner
              selbstgemachten Pizza!
            </p>
          </div>
        ) : (
          <div>
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: '1.45rem',
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              {nextStep.title}
            </div>
            <div className="countdown-big">{formatCountdown(nextStep.scheduledAt, nowMs)}</div>
            <div style={{ fontSize: '0.9rem', opacity: 0.9, marginTop: 4 }}>
              Geplant für <strong className="mono">{formatDayAndTime(nextStep.scheduledAt)}</strong>
              {nextStep.tempLabel ? ` · ${nextStep.tempLabel}` : ''}
            </div>
            <p style={{ margin: '10px 0 0', fontSize: '0.9rem', opacity: 0.92 }}>
              {nextStep.description}
            </p>
          </div>
        )}
        </div>
        <PizzaProgress total={session.steps.length} done={completedCount} size={104} />
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="flex-between" style={{ flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.84rem', opacity: 0.9 }}>
            {completedCount === 0
              ? 'Jedes erledigte Stück belegt deine Pizza 🍕'
              : `${completedCount} von ${session.steps.length} Stücken belegt`}
          </span>

          {nextStep && (
            <div className="flex-wrap" style={{ gap: 8 }}>
              {(nextStep.category === 'preheat' || nextStep.category === 'bake') && (
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: 'rgba(255,255,255,0.18)',
                    borderColor: 'rgba(255,255,255,0.35)',
                    color: '#ffffff',
                  }}
                  onClick={() => setShowBakeMode(true)}
                >
                  <Flame size={16} />
                  Back-Modus starten
                </button>
              )}
              <button
                type="button"
                className="btn btn-white"
                onClick={() => toggleStepCompleted(nextStepIdx)}
              >
                <CheckCircle2 size={17} />
                Schritt erledigt
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Smart Reschedule Offer */}
      {shiftPrompt && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: 'var(--amber)',
            background: 'var(--bg-amber-soft)',
          }}
        >
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontSize: '0.88rem' }}>
              <strong>Zeitabweichung erkannt:</strong> Du bist{' '}
              <strong>
                {formatDurationCompact(Math.abs(shiftPrompt.diffMinutes))}{' '}
                {shiftPrompt.diffMinutes > 0 ? 'später' : 'früher'}
              </strong>{' '}
              als geplant. Sollen die restlichen Schritte automatisch angepasst werden?
            </div>
            <div className="flex-wrap">
              <button type="button" className="btn btn-sm btn-primary" onClick={applySmartShift}>
                <RefreshCw size={14} />
                Restzeiten anpassen
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShiftPrompt(null)}
              >
                Original behalten
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reminder & Calendar Controls */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="flex-between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 7 }}>
              <BellRing size={17} style={{ color: 'var(--primary)' }} />
              Erinnerungen & Kalender-Sync
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
              {notifStatus === 'granted' && pushStatus === 'active'
                ? '✅ Push-Erinnerungen aktiv – sie kommen auch bei gesperrtem Handy oder geschlossener App.'
                : notifStatus === 'granted' && pushStatus === 'pending'
                ? '⏳ Push-Erinnerungen werden eingerichtet …'
                : notifStatus === 'granted' && pushStatus === 'error'
                ? '⚠️ Push-Dienst gerade nicht erreichbar (offline?). Bis dahin klingelt es nur bei offener App – wird automatisch erneut versucht.'
                : notifStatus === 'granted'
                ? '✅ Benachrichtigungen sind aktiv – solange HusoPizza offen ist (auch im Hintergrund-Tab).'
                : notifStatus === 'denied'
                  ? '🚫 Benachrichtigungen sind im Browser blockiert. Du bekommst Ton & Banner in der App – oder nutze den Kalender.'
                  : notifStatus === 'unsupported'
                    ? isNotificationContextSecure()
                      ? 'ℹ️ Dieser Browser kann keine Benachrichtigungen. Auf dem iPhone: erst „Zum Home-Bildschirm“ hinzufügen.'
                      : 'ℹ️ Benachrichtigungen gehen nur über HTTPS oder localhost. Ton & Banner in der App funktionieren trotzdem.'
                    : 'Aktiviere Benachrichtigungen, damit du keinen Schritt verpasst.'}
              {pushStatus === 'ios-install' ? (
                <>
                  <br />
                  <strong>Erinnerungen bei gesperrtem iPhone?</strong> Installiere HusoPizza über Teilen →
                  „Zum Home-Bildschirm“ und öffne es von dort – dann gehen Push-Erinnerungen.
                </>
              ) : pushStatus !== 'active' && pushStatus !== 'pending' ? (
                <>
                  <br />
                  <strong>Handy gesperrt oder App geschlossen?</strong>{' '}
                  {notifStatus === 'default'
                    ? 'Aktiviere Benachrichtigungen – dann kommen die Erinnerungen per Push, auch bei gesperrtem Handy. Oder speichere'
                    : 'Speichere'}{' '}
                  die Schritte als <strong>Kalender-Termine mit Alarm</strong>, die klingeln garantiert.
                </>
              ) : null}
            </div>
          </div>

          <div className="flex-wrap">
            {notifStatus === 'default' && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleRequestNotifications}
              >
                <Bell size={15} />
                Benachrichtigungen aktivieren
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() => downloadSessionIcs(session)}
              title="Alle Schritte mit Erinnerungs-Alarm in Apple Kalender / Google Kalender importieren"
            >
              <CalendarPlus size={15} />
              Kalender (.ics)
            </button>
            <button type="button" className="btn btn-sm" onClick={handleTestReminder}>
              <Sparkles size={14} />
              Test-Alarm
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={onToggleSound}
              title={soundEnabled ? 'Alarmton ausschalten' : 'Alarmton einschalten'}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              {soundEnabled ? 'Ton an' : 'Stumm'}
            </button>
            <select
              className="select"
              style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
              value={session.reminderLeadMinutes}
              onChange={(e) =>
                onUpdateSession({
                  ...session,
                  reminderLeadMinutes: Number(e.target.value),
                })
              }
              title="Vorlaufzeit für Erinnerungen"
            >
              <option value={0}>Pünktlich</option>
              <option value={5}>5 Min. vorher</option>
              <option value={10}>10 Min. vorher</option>
              <option value={15}>15 Min. vorher</option>
              <option value={30}>30 Min. vorher</option>
            </select>
          </div>
        </div>
        {testFeedback && (
          <div style={{ marginTop: 10, fontSize: '0.82rem', color: 'var(--green)', fontWeight: 600 }}>
            {testFeedback}
          </div>
        )}
      </div>

      {/* Mise en Place Ingredient Checklist */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="flex-between">
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
              Abwiege-Checkliste (Mise en Place)
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {checkedCount} von {ingredientChecklist.length} Zutaten abgewogen · Mehl:{' '}
              {session.flourRecommendation}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowIngredients(!ingredientsOpen)}
          >
            {ingredientsOpen ? 'Ausblenden' : 'Zutaten zeigen'}
          </button>
        </div>

        {ingredientsOpen && (
          <div style={{ marginTop: 12 }}>
            {ingredientChecklist.map((item) => {
              const isChecked = Boolean(session.checkedIngredients[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`check-item ${isChecked ? 'checked' : ''}`}
                  onClick={() => toggleIngredientCheck(item.key)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 6,
                        border: `1.5px solid ${isChecked ? 'var(--green)' : 'var(--border-strong)'}`,
                        background: isChecked ? 'var(--green)' : 'transparent',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isChecked && <Check size={13} />}
                    </span>
                    <span>
                      <strong>{item.label}</strong>
                      <span
                        style={{
                          marginLeft: 6,
                          fontSize: '0.75rem',
                          color: 'var(--text-soft)',
                        }}
                      >
                        {item.group}
                      </span>
                    </span>
                  </span>
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {item.amount}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {(allDone || showJournalOverride) && (
        <BakeJournalCard
          session={session}
          logs={bakeLogs}
          onSaveLog={(entry) => {
            onSaveBakeLog(entry);
            onUpdateSession({ ...session, journalLogged: true });
          }}
          onDeleteLog={onDeleteBakeLog}
        />
      )}

      {!allDone && !showJournalOverride && (
        <div style={{ marginBottom: 14, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowJournalOverride(true)}
          >
            📓 Backtagebuch öffnen
          </button>
        </div>
      )}

      <ToppingCheatSheet
        recipeId={session.recipeId}
        ballCount={session.ballCount}
        ballWeightG={session.ballWeightG}
        toppingCounts={session.toppingCounts}
        customToppings={customToppings}
        defaultOpen={nextStep !== null && (nextStep.category === 'preheat' || nextStep.category === 'bake')}
      />

      {/* Interactive Vertical Timeline */}
      <div className="timeline-list">
        {session.steps.map((step, idx) => {
          const isDone = Boolean(step.completedAt);
          const isCurrent = idx === nextStepIdx;
          const isDue = isCurrent && new Date(step.scheduledAt).getTime() <= nowMs;
          const isLast = idx === session.steps.length - 1;

          return (
            <div key={`${step.id}-${idx}`} className="timeline-item">
              <div className="timeline-rail">
                <button
                  type="button"
                  className={`timeline-node ${
                    isDone ? 'done' : isDue ? 'due' : isCurrent ? 'current' : ''
                  }`}
                  onClick={() => toggleStepCompleted(idx)}
                  title={isDone ? 'Als offen markieren' : 'Als erledigt abhaken'}
                >
                  {isDone ? <Check size={15} /> : getCategoryIcon(step.category)}
                </button>
                {!isLast && <div className={`timeline-line ${isDone ? 'done' : ''}`} />}
              </div>

              <div className={`timeline-card ${isDone ? 'done' : isCurrent ? 'current' : ''}`}>
                <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div className="flex-wrap" style={{ gap: 6 }}>
                    <span
                      className={`mono ${isCurrent ? 'tag tag-primary' : 'tag'}`}
                      style={{ fontSize: '0.82rem' }}
                    >
                      {formatDayAndTime(step.scheduledAt)}
                    </span>
                    <span className="tag">{getCategoryLabel(step.category)}</span>
                    {step.tempLabel && <span className="tag tag-blue">{step.tempLabel}</span>}
                    {!isDone && step.category !== 'bake' && isNightTime(new Date(step.scheduledAt)) && (
                      <span className="tag tag-night" title="Fällt in die Nacht">
                        <Moon size={11} /> Nachts
                      </span>
                    )}
                    {!isDone && (
                      <span
                        className="mono"
                        style={{
                          fontSize: '0.78rem',
                          color: isDue ? 'var(--primary)' : 'var(--text-soft)',
                          fontWeight: isDue ? 700 : 500,
                        }}
                      >
                        {formatCountdown(step.scheduledAt, nowMs)}
                      </span>
                    )}
                  </div>

                  <div className="flex-wrap" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => toggleStepReminder(idx)}
                      title={
                        step.reminderEnabled
                          ? 'Erinnerung für diesen Schritt deaktivieren'
                          : 'Erinnerung für diesen Schritt aktivieren'
                      }
                    >
                      {step.reminderEnabled ? (
                        <Bell size={15} style={{ color: 'var(--primary)' }} />
                      ) : (
                        <BellOff size={15} />
                      )}
                    </button>
                    {!isDone && (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onUpdateSession(shiftSessionFromStep(session, idx, new Date()))}
                        title="Diesen Schritt auf Jetzt setzen und Folgeschritte neu berechnen"
                      >
                        <RefreshCw size={13} />
                        Jetzt
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn btn-sm ${isDone ? '' : 'btn-soft'}`}
                      onClick={() => toggleStepCompleted(idx)}
                    >
                      <Check size={14} />
                      {isDone ? 'Erledigt' : 'Abhaken'}
                    </button>
                  </div>
                </div>

                <h3 style={{ margin: '10px 0 4px', fontSize: '1.02rem', fontWeight: 700 }}>
                  {step.title}
                </h3>
                <p style={{ margin: 0, fontSize: '0.87rem', color: 'var(--text-muted)' }}>
                  {step.description}
                </p>

                {!isLast && (
                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 8,
                      borderTop: '1px dashed var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: '0.8rem',
                      color: 'var(--text-soft)',
                    }}
                  >
                    <span>Dauer bis nächster Schritt:</span>
                    {editingDurationIdx === idx ? (
                      <div className="flex-wrap" style={{ gap: 6 }}>
                        <input
                          type="number"
                          min={0}
                          max={7200}
                          step={5}
                          className="input mono"
                          style={{ width: 86, padding: '4px 8px', fontSize: '0.82rem' }}
                          defaultValue={step.durationMinutes}
                          onBlur={(e) => {
                            onUpdateSession(
                              updateSessionStepDuration(
                                session,
                                idx,
                                Number(e.target.value) || 0,
                              ),
                            );
                            setEditingDurationIdx(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onUpdateSession(
                                updateSessionStepDuration(
                                  session,
                                  idx,
                                  Number((e.target as HTMLInputElement).value) || 0,
                                ),
                              );
                              setEditingDurationIdx(null);
                            }
                          }}
                          autoFocus
                        />
                        <span>Min.</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm mono"
                        style={{ padding: '2px 8px' }}
                        onClick={() => setEditingDurationIdx(idx)}
                        title="Dauer direkt anpassen"
                      >
                        {formatDuration(step.durationMinutes)} ✎
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showBakeMode && (
        <BakeModeModal
          session={session}
          customToppings={customToppings}
          soundEnabled={soundEnabled}
          onToggleSound={onToggleSound}
          onEnsureWakeLock={onEnsureWakeLock}
          onFinishBaking={() => {
            const nowIso = new Date().toISOString();
            const updatedSteps = session.steps.map((s) =>
              s.completedAt ? s : { ...s, completedAt: nowIso },
            );
            onUpdateSession({ ...session, steps: updatedSteps });
            setCelebrate(true);
          }}
          onClose={() => setShowBakeMode(false)}
        />
      )}
    </div>
  );
};

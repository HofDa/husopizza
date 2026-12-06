import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PizzaTopping } from '../data/toppings';
import type { BakeSession } from '../types/pizza';
import { playReminderChime, triggerVibration } from '../utils/notifications';
import {
  getAllToppings,
  getPerPizzaIngredients,
  loadToppingCounts,
  reconcileToppingCounts,
} from '../utils/shopping';

interface BakeModeModalProps {
  session: BakeSession;
  customToppings: PizzaTopping[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onEnsureWakeLock: () => void;
  onFinishBaking: () => void;
  onClose: () => void;
}

interface OvenPreset {
  label: string;
  stages: { label: string; seconds: number; turnAtSeconds?: number }[];
}

function getOvenPreset(session: BakeSession): OvenPreset {
  const nameAndTag = `${session.recipeName} ${session.styleTag}`.toLowerCase();
  if (/teglia|blech|detroit|deep|sicilian|focaccia/.test(nameAndTag)) {
    return {
      label: `Zweistufig (${session.ovenTempC} °C)`,
      stages: [
        { label: 'Vorbacken (nur Soße)', seconds: 10 * 60 },
        { label: 'Fertigbacken (Käse & Belag)', seconds: 4 * 60 },
      ],
    };
  }
  if (session.ovenTempC >= 380) {
    return {
      label: `Pizzaofen (${session.ovenTempC} °C)`,
      stages: [{ label: 'Heiß backen', seconds: 90, turnAtSeconds: 45 }],
    };
  }
  return {
    label: `Backofen (${session.ovenTempC} °C)`,
    stages: [{ label: 'Backen', seconds: 6 * 60, turnAtSeconds: 3 * 60 }],
  };
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const BakeModeModal: React.FC<BakeModeModalProps> = ({
  session,
  customToppings,
  soundEnabled,
  onToggleSound,
  onEnsureWakeLock,
  onFinishBaking,
  onClose,
}) => {
  const catalogue = useMemo(() => getAllToppings(customToppings), [customToppings]);

  const pizzaQueue = useMemo(() => {
    const counts = reconcileToppingCounts(
      session.toppingCounts ?? loadToppingCounts(session.recipeId),
      session.ballCount,
      catalogue,
    );
    const list: PizzaTopping[] = [];
    for (const topping of catalogue) {
      const n = counts[topping.id] ?? 0;
      for (let i = 0; i < n; i++) list.push(topping);
    }
    return list;
  }, [session, catalogue]);

  const preset = useMemo(() => getOvenPreset(session), [session]);

  const [pizzaIdx, setPizzaIdx] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(preset.stages[0].seconds);
  const [running, setRunning] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const turnSignaledRef = useRef(false);

  const currentStage = preset.stages[stageIdx] ?? preset.stages[0];
  const currentPizza = pizzaQueue[pizzaIdx] ?? pizzaQueue[0];
  const isLastPizza = pizzaIdx >= pizzaQueue.length - 1;
  const hasNextStage = stageIdx < preset.stages.length - 1;

  // Keep screen awake while in Bake Mode
  useEffect(() => {
    onEnsureWakeLock();
  }, [onEnsureWakeLock]);

  // Timer tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (soundEnabled) playReminderChime(2);
          triggerVibration();
          setStatusBanner(
            hasNextStage
              ? `🔔 ${currentStage.label} fertig! Jetzt Käse/Belag drauf & Phase 2 starten.`
              : '🍕 Pizza fertig – raus aus dem Ofen!',
          );
          return 0;
        }
        const next = prev - 1;
        if (
          currentStage.turnAtSeconds &&
          next === currentStage.turnAtSeconds &&
          !turnSignaledRef.current
        ) {
          turnSignaledRef.current = true;
          if (soundEnabled) playReminderChime(1);
          triggerVibration();
          setStatusBanner('🔄 Halbzeit – Pizza im Ofen um 180° drehen!');
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, soundEnabled, currentStage, hasNextStage]);

  const selectStage = (idx: number) => {
    setRunning(false);
    setStageIdx(idx);
    setRemainingSec(preset.stages[idx].seconds);
    turnSignaledRef.current = false;
    setStatusBanner(null);
  };

  const goToPizza = (idx: number) => {
    const safe = Math.max(0, Math.min(pizzaQueue.length - 1, idx));
    setPizzaIdx(safe);
    selectStage(0);
  };

  const adjustTime = (deltaSec: number) => {
    setRemainingSec((prev) => Math.max(10, prev + deltaSec));
  };

  const resetTimer = () => {
    setRunning(false);
    setRemainingSec(currentStage.seconds);
    turnSignaledRef.current = false;
    setStatusBanner(null);
  };

  const scaled = useMemo(
    () => (currentPizza ? getPerPizzaIngredients(currentPizza, session.ballWeightG) : null),
    [currentPizza, session.ballWeightG],
  );

  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((currentStage.seconds - remainingSec) / currentStage.seconds) * 100)),
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card bake-mode-card" onClick={(e) => e.stopPropagation()}>
        <div className="flex-between" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flame size={20} style={{ color: 'var(--primary)' }} />
            <div>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '1.25rem' }}>
                Back-Modus
              </h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {preset.label} · {session.recipeName}
              </div>
            </div>
          </div>
          <div className="flex-wrap" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onToggleSound}
              title={soundEnabled ? 'Ton aus' : 'Ton an'}
            >
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Schließen">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Pizza Queue Switcher */}
        {currentPizza && (
          <div className="bake-pizza-box">
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                disabled={pizzaIdx === 0}
                onClick={() => goToPizza(pizzaIdx - 1)}
              >
                <ChevronLeft size={15} />
              </button>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-soft)', textTransform: 'uppercase' }}>
                  Pizza {pizzaIdx + 1} von {pizzaQueue.length}
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem', fontWeight: 700 }}>
                  {currentPizza.emoji} {currentPizza.name}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={isLastPizza}
                onClick={() => goToPizza(pizzaIdx + 1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {scaled && (
              <div className="bake-toppings-list">
                {scaled.before.length > 0 && (
                  <div className="bake-topping-line">
                    <span className="bake-topping-badge">🔥 Ofen</span>
                    <span>{scaled.before.map((i) => `${i.amountText} ${i.name}`).join(' · ')}</span>
                  </div>
                )}
                {scaled.after.length > 0 && (
                  <div className="bake-topping-line after">
                    <span className="bake-topping-badge">❄️ Danach</span>
                    <span>{scaled.after.map((i) => `${i.amountText} ${i.name}`).join(' · ')}</span>
                  </div>
                )}
                <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {currentPizza.howTo}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Stage Selector for Two-Stage Styles */}
        {preset.stages.length > 1 && (
          <div className="segmented" style={{ marginBottom: 12 }}>
            {preset.stages.map((st, idx) => (
              <button
                key={st.label}
                type="button"
                className={`segmented-btn ${stageIdx === idx ? 'active' : ''}`}
                onClick={() => selectStage(idx)}
              >
                {idx + 1}. {st.label}
              </button>
            ))}
          </div>
        )}

        {/* Giant Flour-Friendly Oven Timer */}
        <div className={`bake-timer-box ${remainingSec === 0 ? 'done' : running ? 'running' : ''}`}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', opacity: 0.85 }}>
            {currentStage.label}
            {currentStage.turnAtSeconds ? ` · Drehen bei ${formatTimer(currentStage.turnAtSeconds)}` : ''}
          </div>
          <div className="bake-timer-digits mono">{formatTimer(remainingSec)}</div>

          <div className="progress-track" style={{ margin: '10px 0 14px' }}>
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          {statusBanner && <div className="bake-status-banner">{statusBanner}</div>}

          <div className="bake-timer-controls">
            <button type="button" className="btn btn-sm bake-ctrl-sec" onClick={() => adjustTime(-15)}>
              −15s
            </button>
            <button
              type="button"
              className="btn bake-ctrl-main"
              onClick={() => {
                if (remainingSec === 0) {
                  if (hasNextStage) {
                    selectStage(stageIdx + 1);
                    setRunning(true);
                  } else {
                    setRemainingSec(currentStage.seconds);
                    turnSignaledRef.current = false;
                    setStatusBanner(null);
                    setRunning(true);
                  }
                } else {
                  setStatusBanner(null);
                  setRunning((r) => !r);
                }
              }}
            >
              {running ? (
                <>
                  <Pause size={20} /> Pause
                </>
              ) : remainingSec === 0 && hasNextStage ? (
                <>
                  <Play size={20} /> Phase 2 starten
                </>
              ) : (
                <>
                  <Play size={20} /> {remainingSec === currentStage.seconds ? 'Timer starten' : 'Weiter'}
                </>
              )}
            </button>
            <button type="button" className="btn btn-sm bake-ctrl-sec" onClick={() => adjustTime(15)}>
              +15s
            </button>
            <button
              type="button"
              className="btn btn-icon bake-ctrl-sec"
              onClick={resetTimer}
              title="Timer zurücksetzen"
              aria-label="Timer zurücksetzen"
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>

        <div className="flex-between" style={{ marginTop: 14, gap: 10 }}>
          {!isLastPizza ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => goToPizza(pizzaIdx + 1)}
            >
              Nächste Pizza ({pizzaIdx + 2}/{pizzaQueue.length}) →
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => {
                onFinishBaking();
                onClose();
              }}
            >
              <CheckCircle2 size={17} />
              Alle Pizzen gebacken – abschließen!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

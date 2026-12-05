import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Moon, Play, X } from 'lucide-react';
import type { PizzaRecipe, ScheduleMode } from '../types/pizza';
import {
  buildScheduledSteps,
  formatDayAndTime,
  getSuggestedBakeDate,
  getTotalDurationMinutes,
  toDateTimeLocalValue,
} from '../utils/timeline';
import { formatDurationCompact, getCategoryColor, getQuickTargetOptions, getRecipeEmoji, isNightTime } from '../utils/ui';
import { PhaseBar } from './PhaseBar';

interface ScheduleModalProps {
  recipe: PizzaRecipe;
  onClose: () => void;
  onConfirm: (mode: ScheduleMode, anchorDate: Date, reminderLeadMinutes: number) => void;
}

const LEAD_OPTIONS = [
  { value: 0, label: 'Pünktlich' },
  { value: 5, label: '5 Min.' },
  { value: 10, label: '10 Min.' },
  { value: 15, label: '15 Min.' },
];

export const ScheduleModal: React.FC<ScheduleModalProps> = ({ recipe, onClose, onConfirm }) => {
  const totalMinutes = useMemo(() => getTotalDurationMinutes(recipe.steps), [recipe.steps]);
  const quickOptions = useMemo(() => getQuickTargetOptions(totalMinutes), [totalMinutes]);
  const [mode, setMode] = useState<ScheduleMode>('target_end');
  const [targetValue, setTargetValue] = useState<string>(() =>
    toDateTimeLocalValue(quickOptions[0]?.date ?? getSuggestedBakeDate(totalMinutes)),
  );
  const [customStartValue, setCustomStartValue] = useState<string>(() =>
    toDateTimeLocalValue(new Date()),
  );
  const [leadMinutes, setLeadMinutes] = useState<number>(5);
  const [showAllSteps, setShowAllSteps] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const anchorDate = useMemo(() => {
    if (mode === 'start_now') return new Date();
    const raw = mode === 'target_end' ? targetValue : customStartValue;
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [mode, targetValue, customStartValue]);

  const previewSteps = useMemo(
    () => buildScheduledSteps(recipe, mode, anchorDate),
    [recipe, mode, anchorDate],
  );

  const firstStep = previewSteps[0];
  const lastStep = previewSteps[previewSteps.length - 1];
  const startsInPast = firstStep && new Date(firstStep.scheduledAt).getTime() < Date.now() - 60_000;
  const earliestBake = new Date(Date.now() + totalMinutes * 60_000);
  const earliestRounded = new Date(Math.ceil((earliestBake.getTime() + 5 * 60_000) / 900_000) * 900_000);
  // Steps you actually have to do something for at night (fridge phases just run)
  const nightSteps = previewSteps.filter(
    (s) => s.category !== 'bake' && isNightTime(new Date(s.scheduledAt)),
  );
  const visibleSteps = showAllSteps ? previewSteps : previewSteps.slice(0, 4);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-title"
      >
        <div className="flex-between" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="modal-emoji">{getRecipeEmoji(recipe)}</span>
            <div>
              <h2 id="schedule-title" className="modal-title">
                Wann gibt’s Pizza?
              </h2>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {recipe.name} · {recipe.ballCount} × {recipe.ballWeightG} g · {formatDurationCompact(totalMinutes)}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>

        <div className="segmented" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`segmented-btn ${mode === 'target_end' ? 'active' : ''}`}
            onClick={() => setMode('target_end')}
          >
            🍽️ Essenszeit
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'start_now' ? 'active' : ''}`}
            onClick={() => setMode('start_now')}
          >
            ▶️ Jetzt
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'custom_start' ? 'active' : ''}`}
            onClick={() => setMode('custom_start')}
          >
            🕐 Startzeit
          </button>
        </div>

        {mode === 'target_end' && (
          <div className="field" style={{ marginBottom: 14 }}>
            {(
              <div className="chip-row" style={{ marginBottom: 4 }}>
                <button
                  type="button"
                  className={`chip ${targetValue === toDateTimeLocalValue(earliestRounded) ? 'active' : ''}`}
                  onClick={() => setTargetValue(toDateTimeLocalValue(earliestRounded))}
                >
                  ⚡ Frühestmöglich
                </button>
                {quickOptions.map((opt) => {
                  const value = toDateTimeLocalValue(opt.date);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={`chip ${targetValue === value ? 'active' : ''}`}
                      onClick={() => setTargetValue(value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            <label className="field-label" htmlFor="target-bake-time">
              <span>Erste Pizza fertig um …</span>
            </label>
            <input
              id="target-bake-time"
              type="datetime-local"
              className="input mono"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
            />
            <span className="hint">Frühestens möglich: {formatDayAndTime(earliestBake)}</span>
          </div>
        )}

        {mode === 'custom_start' && (
          <div className="field" style={{ marginBottom: 14 }}>
            <label className="field-label" htmlFor="custom-start-time">
              <span>Ich starte mit Schritt 1 um …</span>
            </label>
            <input
              id="custom-start-time"
              type="datetime-local"
              className="input mono"
              value={customStartValue}
              onChange={(e) => setCustomStartValue(e.target.value)}
            />
          </div>
        )}

        {/* Summary */}
        <div className={`plan-summary ${startsInPast && mode === 'target_end' ? 'warn' : ''}`}>
          <div className="plan-summary-row">
            <div>
              <span className="plan-summary-label">Los geht’s</span>
              <strong className="mono">{firstStep ? formatDayAndTime(firstStep.scheduledAt) : '—'}</strong>
            </div>
            <span className="plan-summary-arrow">→</span>
            <div style={{ textAlign: 'right' }}>
              <span className="plan-summary-label">Pizza! 🍕</span>
              <strong className="mono" style={{ color: 'var(--primary)' }}>
                {lastStep ? formatDayAndTime(new Date(Date.parse(lastStep.scheduledAt) + lastStep.durationMinutes * 60_000)) : '—'}
              </strong>
            </div>
          </div>
          <PhaseBar steps={recipe.steps} height={10} showLegend />

          {startsInPast && mode === 'target_end' && (
            <div className="notice notice-amber">
              ⏰ Dafür hättest du schon {formatDayAndTime(firstStep.scheduledAt)} starten müssen. Wähle eine
              spätere Zeit oder ein schnelleres Rezept.
            </div>
          )}
          {!startsInPast && nightSteps.length > 0 && (
            <div className="notice notice-blue">
              <Moon size={14} /> {nightSteps.length === 1 ? 'Ein Schritt fällt' : `${nightSteps.length} Schritte fallen`}{' '}
              in die Nacht (23–7 Uhr). Verschieb die Essenszeit etwas, wenn du durchschlafen willst.
            </div>
          )}
        </div>

        {/* Step preview */}
        <ol className="plan-steps">
          {visibleSteps.map((s) => {
            const night = s.category !== 'bake' && isNightTime(new Date(s.scheduledAt));
            return (
              <li key={s.id}>
                <i style={{ background: getCategoryColor(s.category) }} />
                <span className="mono plan-step-time">{formatDayAndTime(s.scheduledAt)}</span>
                <span className="plan-step-title">{s.title}</span>
                {night && <Moon size={13} className="night-icon" aria-label="Nachts" />}
              </li>
            );
          })}
        </ol>
        {previewSteps.length > 4 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ marginBottom: 12 }}
            onClick={() => setShowAllSteps((v) => !v)}
          >
            {showAllSteps ? 'Weniger anzeigen' : `Alle ${previewSteps.length} Schritte anzeigen`}
          </button>
        )}

        <div className="field" style={{ marginBottom: 18 }}>
          <span className="field-label">
            <span>
              <Bell size={14} style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }} />
              Erinnern – wie viel vorher?
            </span>
          </span>
          <div className="segmented">
            {LEAD_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`segmented-btn ${leadMinutes === o.value ? 'active' : ''}`}
                onClick={() => setLeadMinutes(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-lg"
          style={{ width: '100%' }}
          onClick={() => onConfirm(mode, anchorDate, leadMinutes)}
        >
          <Play size={18} />
          Backplan starten
        </button>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import { Clock, Droplets, Flame, Plus, X } from 'lucide-react';
import type { PizzaRecipe } from '../types/pizza';
import { getTotalDurationMinutes } from '../utils/timeline';
import { formatDurationCompact, getRecipeEmoji } from '../utils/ui';
import { PhaseBar } from './PhaseBar';

interface SharedRecipeModalProps {
  recipe: PizzaRecipe;
  alreadyExists: boolean;
  onAccept: () => void;
  onClose: () => void;
}

/** Shown when the app is opened via a shared-recipe link */
export const SharedRecipeModal: React.FC<SharedRecipeModalProps> = ({ recipe, alreadyExists, onAccept, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shared-title"
      >
        <div className="flex-between" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="modal-emoji">{getRecipeEmoji(recipe)}</span>
            <div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                🎁 Dir wurde ein Rezept geschickt
              </div>
              <h2 id="shared-title" className="modal-title">
                {recipe.name}
              </h2>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>

        {recipe.subtitle && <div className="recipe-card-sub">{recipe.subtitle}</div>}
        {recipe.description && (
          <p style={{ margin: '8px 0 14px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>{recipe.description}</p>
        )}

        <PhaseBar steps={recipe.steps} height={10} showLegend />

        <div className="recipe-metrics" style={{ margin: '14px 0 18px' }}>
          <div className="metric-box">
            <span className="metric-label">Zeit</span>
            <span className="metric-value mono">
              <Clock size={13} style={{ color: 'var(--amber)' }} />
              {formatDurationCompact(getTotalDurationMinutes(recipe.steps))}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Wasser</span>
            <span className="metric-value mono">
              <Droplets size={13} style={{ color: 'var(--blue)' }} />
              {recipe.hydrationPct}%
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Ofen</span>
            <span className="metric-value mono">
              <Flame size={13} style={{ color: 'var(--primary)' }} />
              {recipe.ovenTempC}°
            </span>
          </div>
        </div>

        <button type="button" className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={onAccept}>
          <Plus size={18} />
          {alreadyExists ? 'Rezept öffnen (hast du schon)' : 'Zu meinen Rezepten hinzufügen'}
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import type { StepCategory } from '../types/pizza';
import { getCategoryColor } from '../utils/ui';
import { formatDuration, getCategoryLabel } from '../utils/timeline';

interface PhaseBarProps {
  steps: { id: string; title: string; category: StepCategory; durationMinutes: number }[];
  showLegend?: boolean;
  height?: number;
}

const LEGEND: { label: string; category: StepCategory }[] = [
  { label: 'Arbeit', category: 'mix' },
  { label: 'Vorteig', category: 'preferment' },
  { label: 'Raumgare', category: 'ferment_rt' },
  { label: 'Kühlschrank', category: 'ferment_ct' },
  { label: 'Stückgare', category: 'ball' },
  { label: 'Ofen', category: 'preheat' },
];

/** Proportional, colour-coded overview of all fermentation phases */
export const PhaseBar: React.FC<PhaseBarProps> = ({ steps, showLegend = false, height = 8 }) => {
  const total = steps.reduce((sum, s) => sum + Math.max(0, s.durationMinutes), 0) || 1;
  const visible = steps.filter((s) => s.durationMinutes > 0);
  const usedCategories = new Set<StepCategory>(
    visible.map<StepCategory>((s) => (s.category === 'fold' ? 'mix' : s.category === 'bake' ? 'preheat' : s.category)),
  );

  return (
    <div>
      <div className="phase-bar" style={{ height }} role="img" aria-label="Gärverlauf">
        {visible.map((step) => (
          <span
            key={step.id}
            className="phase-seg"
            style={{
              flexGrow: step.durationMinutes / total,
              background: getCategoryColor(step.category),
            }}
            title={`${step.title} · ${getCategoryLabel(step.category)} · ${formatDuration(step.durationMinutes)}`}
          />
        ))}
      </div>
      {showLegend && (
        <div className="phase-legend">
          {LEGEND.filter((l) => usedCategories.has(l.category)).map((l) => (
            <span key={l.category}>
              <i style={{ background: getCategoryColor(l.category) }} />
              {l.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

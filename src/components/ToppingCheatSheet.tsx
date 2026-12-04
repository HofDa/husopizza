import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PIZZA_TOPPINGS } from '../data/toppings';
import { loadToppingCounts, reconcileToppingCounts } from '../utils/shopping';

interface ToppingCheatSheetProps {
  recipeId: string;
  ballCount: number;
  /** Open automatically when the oven is next */
  defaultOpen: boolean;
}

/** "What goes on which pizza" for the bake step – based on the choice made in the Teig tab */
export const ToppingCheatSheet: React.FC<ToppingCheatSheetProps> = ({ recipeId, ballCount, defaultOpen }) => {
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? defaultOpen;
  const counts = reconcileToppingCounts(loadToppingCounts(recipeId), ballCount);
  const chosen = PIZZA_TOPPINGS.filter((t) => counts[t.id]);

  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div className="flex-between">
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>🍕 Belag-Spickzettel</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {chosen.map((t) => `${counts[t.id]}× ${t.name}`).join(' · ')}
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setOpen(!isOpen)}>
          {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {isOpen ? 'Ausblenden' : 'Zeigen'}
        </button>
      </div>
      {isOpen && (
        <div className="cheat-list">
          {chosen.map((t) => {
            const after = t.ingredients.filter((i) => i.after);
            return (
              <div key={t.id} className="cheat-item">
                <div className="cheat-head">
                  <span aria-hidden="true">{t.emoji}</span>
                  <strong>
                    {counts[t.id]}× {t.name}
                  </strong>
                </div>
                <p>{t.howTo}</p>
                {after.length > 0 && (
                  <p className="cheat-after">❄️ Nach dem Ofen: {after.map((i) => i.name).join(', ')}</p>
                )}
              </div>
            );
          })}
          <p className="hint" style={{ margin: 0 }}>
            Sorten änderst du im Tab „Teig“ unter „Belag & Einkaufsliste“.
          </p>
        </div>
      )}
    </div>
  );
};

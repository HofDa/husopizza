import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { PizzaTopping } from '../data/toppings';
import {
  getAllToppings,
  getPerPizzaIngredients,
  loadToppingCounts,
  reconcileToppingCounts,
} from '../utils/shopping';

interface ToppingCheatSheetProps {
  recipeId: string;
  ballCount: number;
  ballWeightG: number;
  /** Snapshotted topping counts saved on the Backplan session */
  toppingCounts?: Record<string, number>;
  customToppings: PizzaTopping[];
  /** Open automatically when the oven is next */
  defaultOpen: boolean;
}

/** "What goes on which pizza" with exact scaled amounts per pizza */
export const ToppingCheatSheet: React.FC<ToppingCheatSheetProps> = ({
  recipeId,
  ballCount,
  ballWeightG,
  toppingCounts,
  customToppings,
  defaultOpen,
}) => {
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? defaultOpen;

  const catalogue = useMemo(() => getAllToppings(customToppings), [customToppings]);
  const counts = useMemo(
    () => reconcileToppingCounts(toppingCounts ?? loadToppingCounts(recipeId), ballCount, catalogue),
    [toppingCounts, recipeId, ballCount, catalogue],
  );
  const chosen = useMemo(() => catalogue.filter((t) => counts[t.id]), [catalogue, counts]);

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
            const { before, after } = getPerPizzaIngredients(t, ballWeightG);
            return (
              <div key={t.id} className="cheat-item">
                <div className="cheat-head">
                  <span aria-hidden="true">{t.emoji}</span>
                  <strong>
                    {counts[t.id]}× {t.name}
                  </strong>
                  <span className="cheat-per-ball">pro Pizza ({ballWeightG} g)</span>
                </div>
                {before.length > 0 && (
                  <p className="cheat-amounts">
                    🔥 In den Ofen:{' '}
                    <strong>{before.map((i) => `${i.amountText} ${i.name}`).join(' · ')}</strong>
                  </p>
                )}
                {after.length > 0 && (
                  <p className="cheat-after">
                    ❄️ Nach dem Ofen:{' '}
                    <strong>{after.map((i) => `${i.amountText} ${i.name}`).join(' · ')}</strong>
                  </p>
                )}
                <p>{t.howTo}</p>
              </div>
            );
          })}
          <p className="hint" style={{ margin: 0 }}>
            {toppingCounts
              ? 'Gespeicherte Sorten für diesen Backplan (Änderungen für neue Pläne im Tab „Teig“).'
              : 'Sorten änderst du im Tab „Teig“ unter „Belag & Einkaufsliste“.'}
          </p>
        </div>
      )}
    </div>
  );
};

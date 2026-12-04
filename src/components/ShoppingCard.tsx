import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Minus, Plus, Share2, ShoppingCart } from 'lucide-react';
import { PIZZA_TOPPINGS } from '../data/toppings';
import type { IngredientBreakdown, PizzaRecipe } from '../types/pizza';
import { shareText } from '../utils/share';
import {
  buildShoppingList,
  reconcileToppingCounts,
  shoppingListToText,
  type ShoppingGroup,
} from '../utils/shopping';
import { isTrayRecipe } from '../utils/ui';

const STORAGE_KEY = 'husopizza_toppings_v1';
const COLLAPSED_COUNT = 4;

function loadAllCounts(): Record<string, Record<string, number>> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCounts(recipeId: string, counts: Record<string, number>): void {
  try {
    const all = loadAllCounts();
    all[recipeId] = counts;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable – choice just isn't remembered */
  }
}

interface ShoppingCardProps {
  recipe: PizzaRecipe;
  calc: IngredientBreakdown;
  onNotify: (message: string) => void;
}

const GROUP_TITLES: Record<ShoppingGroup, string> = {
  Teig: '🌾 Für den Teig',
  Belag: '🍅 Für den Belag',
  Vorrat: '🧂 Hast du bestimmt da',
};

/** Topping planner + combined shopping list for dough and toppings */
export const ShoppingCard: React.FC<ShoppingCardProps> = ({ recipe, calc, onNotify }) => {
  const total = recipe.ballCount;
  const tray = isTrayRecipe(recipe);
  const unitLabel = tray ? (total === 1 ? 'Blech' : 'Bleche') : total === 1 ? 'Pizza' : 'Pizzen';

  const [stored, setStored] = useState<Record<string, number>>(() => loadAllCounts()[recipe.id] ?? {});
  const [showAll, setShowAll] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  // Switching recipes loads that recipe's topping choice
  useEffect(() => {
    setStored(loadAllCounts()[recipe.id] ?? {});
    setChecked({});
  }, [recipe.id]);

  const counts = useMemo(() => reconcileToppingCounts(stored, total), [stored, total]);
  const assigned = Object.values(counts).reduce((a, b) => a + b, 0);
  const items = useMemo(() => buildShoppingList(recipe, calc, counts), [recipe, calc, counts]);

  const update = (next: Record<string, number>) => {
    setStored(next);
    saveCounts(recipe.id, next);
  };

  const increment = (id: string) => {
    const next = { ...counts };
    if (assigned >= total) {
      // All pizzas are taken – borrow one from the most frequent other topping
      const donor = Object.entries(next)
        .filter(([k, v]) => k !== id && v > 0)
        .sort((a, b) => b[1] - a[1])[0];
      if (!donor) return;
      next[donor[0]] -= 1;
      if (next[donor[0]] === 0) delete next[donor[0]];
    }
    next[id] = (next[id] ?? 0) + 1;
    update(next);
  };

  const decrement = (id: string) => {
    if (!counts[id]) return;
    const next = { ...counts, [id]: counts[id] - 1 };
    if (next[id] === 0) delete next[id];
    // Keep at least one pizza assigned so the list never silently empties
    if (Object.keys(next).length === 0) return;
    update(next);
  };

  const ordered = useMemo(() => {
    const chosen = PIZZA_TOPPINGS.filter((t) => counts[t.id]);
    const rest = PIZZA_TOPPINGS.filter((t) => !counts[t.id]);
    return [...chosen, ...rest];
  }, [counts]);
  const chosenCount = ordered.filter((t) => counts[t.id]).length;
  const visible = showAll ? ordered : ordered.slice(0, Math.max(COLLAPSED_COUNT, chosenCount));

  const handleShare = async () => {
    const result = await shareText(
      `Einkaufsliste ${recipe.name}`,
      shoppingListToText(recipe, items, counts, unitLabel),
    );
    if (result === 'copied') onNotify('📋 Einkaufsliste kopiert');
    else if (result === 'failed') onNotify('Teilen hat leider nicht geklappt.');
  };

  const openSlots = total - assigned;

  return (
    <div className="card shopping-card">
      <div className="flex-between" style={{ marginBottom: 4, gap: 10, flexWrap: 'wrap' }}>
        <h2 className="card-title" style={{ margin: 0 }}>
          <ShoppingCart size={18} style={{ color: 'var(--primary)' }} />
          Belag & Einkaufsliste
        </h2>
        <button type="button" className="btn btn-sm btn-soft" onClick={handleShare}>
          <Share2 size={14} />
          Liste teilen
        </button>
      </div>
      <p className="hint" style={{ margin: '0 0 14px' }}>
        Welche {tray ? 'Bleche' : 'Pizzen'} gibt’s? {assigned} von {total} verteilt
        {openSlots > 0 ? ` – ${openSlots} noch frei` : ''}. Belag wird passend zur Teiggröße berechnet.
      </p>

      <div className="topping-list">
        {visible.map((t) => {
          const n = counts[t.id] ?? 0;
          return (
            <div key={t.id} className={`topping-row ${n > 0 ? 'active' : ''}`}>
              <span className="topping-emoji" aria-hidden="true">
                {t.emoji}
              </span>
              <div className="topping-text">
                <strong>{t.name}</strong>
                <small>{t.hint}</small>
              </div>
              <div className="topping-stepper">
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() => decrement(t.id)}
                  disabled={n === 0}
                  aria-label={`${t.name} weniger`}
                >
                  <Minus size={14} />
                </button>
                <span className="mono topping-count">{n}</span>
                <button
                  type="button"
                  className="stepper-btn"
                  onClick={() => increment(t.id)}
                  aria-label={`${t.name} mehr`}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {ordered.length > visible.length || showAll ? (
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} onClick={() => setShowAll((v) => !v)}>
          {showAll ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showAll ? 'Weniger Sorten' : `Alle ${PIZZA_TOPPINGS.length} Sorten zeigen`}
        </button>
      ) : null}

      <div className="shopping-list">
        {(['Teig', 'Belag', 'Vorrat'] as ShoppingGroup[]).map((group) => {
          const groupItems = items.filter((i) => i.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group}>
              <div className="ingredient-group-title">{GROUP_TITLES[group]}</div>
              {groupItems.map((item) => {
                const done = Boolean(checked[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`shopping-item ${done ? 'done' : ''}`}
                    onClick={() => setChecked((c) => ({ ...c, [item.key]: !c[item.key] }))}
                    aria-pressed={done}
                  >
                    <span className="shopping-check">{done && <Check size={13} />}</span>
                    <span className="shopping-name">
                      {item.name}
                      {item.buy && <small>{item.buy}</small>}
                    </span>
                    <span className="mono shopping-amount">{item.amount}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

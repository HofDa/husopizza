import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Dices, Minus, Plus, Share2, ShoppingCart } from 'lucide-react';
import { PIZZA_TOPPINGS, TOPPING_CATEGORIES, type PizzaTopping, type ToppingCategory } from '../data/toppings';
import type { IngredientBreakdown, PizzaRecipe } from '../types/pizza';
import { shareText } from '../utils/share';
import {
  buildShoppingList,
  loadToppingCounts,
  randomToppingMix,
  reconcileToppingCounts,
  saveToppingCounts,
  shoppingListToText,
  type ShoppingGroup,
} from '../utils/shopping';
import { isTrayRecipe } from '../utils/ui';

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

const TOPPING_BY_ID = new Map(PIZZA_TOPPINGS.map((t) => [t.id, t]));

/** Ingredient line for the detail view, e.g. "Burrata · nach dem Ofen" */
const ToppingDetails: React.FC<{ topping: PizzaTopping }> = ({ topping }) => {
  const before = topping.ingredients.filter((i) => !i.after);
  const after = topping.ingredients.filter((i) => i.after);
  return (
    <div className="topping-details">
      {topping.story && <p className="topping-story">{topping.story}</p>}
      <div className="topping-ing">
        <span className="topping-ing-label">🔥 In den Ofen</span>
        <span>{before.map((i) => i.name).join(' · ') || 'nur Teig'}</span>
      </div>
      {after.length > 0 && (
        <div className="topping-ing">
          <span className="topping-ing-label">❄️ Nach dem Backen</span>
          <span>{after.map((i) => i.name).join(' · ')}</span>
        </div>
      )}
      <p className="topping-howto">{topping.howTo}</p>
    </div>
  );
};

/** Topping planner + combined shopping list for dough and toppings */
export const ShoppingCard: React.FC<ShoppingCardProps> = ({ recipe, calc, onNotify }) => {
  const total = recipe.ballCount;
  const tray = isTrayRecipe(recipe);
  const unitLabel = tray ? (total === 1 ? 'Blech' : 'Bleche') : total === 1 ? 'Pizza' : 'Pizzen';

  const [stored, setStored] = useState<Record<string, number>>(() => loadToppingCounts(recipe.id));
  const [category, setCategory] = useState<ToppingCategory>('klassisch');
  const [openId, setOpenId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const catsRef = useRef<HTMLDivElement | null>(null);

  // Keep the active category tab visible in the horizontally scrolling row
  useEffect(() => {
    const row = catsRef.current;
    const active = row?.querySelector<HTMLElement>('.chip.active');
    if (!row || !active) return;
    row.scrollTo({ left: active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' });
  }, [category]);

  // Switching recipes loads that recipe's topping choice
  useEffect(() => {
    setStored(loadToppingCounts(recipe.id));
    setChecked({});
  }, [recipe.id]);

  const counts = useMemo(() => reconcileToppingCounts(stored, total), [stored, total]);
  const assigned = Object.values(counts).reduce((a, b) => a + b, 0);
  const items = useMemo(() => buildShoppingList(recipe, calc, counts), [recipe, calc, counts]);
  const chosen = PIZZA_TOPPINGS.filter((t) => counts[t.id]);
  const inCategory = PIZZA_TOPPINGS.filter((t) => t.category === category);

  const update = (next: Record<string, number>) => {
    setStored(next);
    saveToppingCounts(recipe.id, next);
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

  const surprise = () => {
    const mix = randomToppingMix(
      inCategory.map((t) => t.id),
      total,
    );
    update(mix);
    const names = Object.keys(mix)
      .map((id) => TOPPING_BY_ID.get(id)?.name)
      .join(', ');
    onNotify(`🎲 Heute gibt’s: ${names}`);
  };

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
      <p className="hint" style={{ margin: '0 0 12px' }}>
        {PIZZA_TOPPINGS.length} Sorten von klassisch bis verrückt. Mengen passen sich der Teiggröße an.
      </p>

      {/* Your pizzas */}
      <div className="my-pizzas">
        <div className="my-pizzas-head">
          <strong>
            Deine {tray ? 'Bleche' : 'Pizzen'}: {assigned} von {total}
          </strong>
          {openSlots > 0 && <span className="tag tag-amber">{openSlots} noch frei</span>}
        </div>
        <div className="my-pizzas-chips">
          {chosen.map((t) => (
            <button
              key={t.id}
              type="button"
              className="my-pizza-chip"
              onClick={() => {
                setCategory(t.category);
                setOpenId(t.id);
              }}
            >
              <span aria-hidden="true">{t.emoji}</span> {counts[t.id]}× {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Category tabs */}
      <div className="chip-row topping-cats" role="tablist" ref={catsRef}>
        {TOPPING_CATEGORIES.map((c) => {
          const n = PIZZA_TOPPINGS.filter((t) => t.category === c.id && counts[t.id]).length;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              className={`chip ${category === c.id ? 'active' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
              {n > 0 && <span className="chip-count">{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="topping-list">
        {inCategory.map((t) => {
          const n = counts[t.id] ?? 0;
          const open = openId === t.id;
          return (
            <div key={t.id} className={`topping-row ${n > 0 ? 'active' : ''} ${open ? 'open' : ''}`}>
              <div className="topping-main">
                <button
                  type="button"
                  className="topping-info"
                  onClick={() => setOpenId(open ? null : t.id)}
                  aria-expanded={open}
                >
                  <span className="topping-emoji" aria-hidden="true">
                    {t.emoji}
                  </span>
                  <span className="topping-text">
                    <strong>{t.name}</strong>
                    <small>{t.hint}</small>
                  </span>
                </button>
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
              {open && <ToppingDetails topping={t} />}
            </div>
          );
        })}
      </div>

      <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={surprise}>
        <Dices size={15} />
        Überrasch mich – Mix aus „{TOPPING_CATEGORIES.find((c) => c.id === category)?.label.replace(/^\S+\s/, '')}“
      </button>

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

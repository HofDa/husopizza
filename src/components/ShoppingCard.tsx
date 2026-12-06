import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Dices,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  TOPPING_CATEGORIES,
  type PizzaTopping,
  type ToppingCategory,
  type ToppingIngredient,
  type ToppingUnit,
} from '../data/toppings';
import type { IngredientBreakdown, PizzaRecipe } from '../types/pizza';
import { shareText } from '../utils/share';
import {
  buildShoppingList,
  getAllToppings,
  getPerPizzaIngredients,
  loadShoppingChecked,
  loadToppingCounts,
  matchesToppingDiet,
  randomToppingMix,
  reconcileToppingCounts,
  saveShoppingChecked,
  saveToppingCounts,
  shoppingListToText,
  type ShoppingGroup,
  type ToppingDietFilter,
} from '../utils/shopping';
import { isTrayRecipe } from '../utils/ui';

interface ShoppingCardProps {
  recipe: PizzaRecipe;
  calc: IngredientBreakdown;
  customToppings: PizzaTopping[];
  onAddCustomTopping: (topping: PizzaTopping) => void;
  onDeleteCustomTopping: (id: string) => void;
  onNotify: (message: string) => void;
}

type ActiveCategory = ToppingCategory | 'eigene';

const GROUP_TITLES: Record<ShoppingGroup, string> = {
  Teig: '🌾 Für den Teig',
  Belag: '🍅 Für den Belag',
  Vorrat: '🧂 Hast du bestimmt da',
};

const DIET_FILTERS: { id: ToppingDietFilter; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'vegetarisch', label: '🥬 Vegetarisch' },
  { id: 'vegan', label: '🌱 Vegan' },
  { id: 'scharf', label: '🌶️ Scharf' },
  { id: 'ohne-tomate', label: '⚪ Ohne Tomate' },
];

const EMOJI_CHOICES = ['🍕', '🧀', '🌶️', '🍄', '🥓', '🥬', '🫒', '🧄', '🥑', '🔥', '⭐'];

/** Ingredient line for the detail view with exact scaled amounts per pizza */
const ToppingDetails: React.FC<{ topping: PizzaTopping; ballWeightG: number }> = ({
  topping,
  ballWeightG,
}) => {
  const { before, after } = useMemo(
    () => getPerPizzaIngredients(topping, ballWeightG),
    [topping, ballWeightG],
  );

  return (
    <div className="topping-details">
      {topping.story && <p className="topping-story">{topping.story}</p>}
      <div className="topping-ing">
        <span className="topping-ing-label">🔥 In den Ofen (pro Pizza)</span>
        <span>
          {before.length > 0
            ? before.map((i) => `${i.amountText} ${i.name}`).join(' · ')
            : 'nur Teig'}
        </span>
      </div>
      {after.length > 0 && (
        <div className="topping-ing">
          <span className="topping-ing-label">❄️ Nach dem Backen (pro Pizza)</span>
          <span>{after.map((i) => `${i.amountText} ${i.name}`).join(' · ')}</span>
        </div>
      )}
      <p className="topping-howto">{topping.howTo}</p>
    </div>
  );
};

interface DraftIngredient {
  name: string;
  amount: number;
  unit: ToppingUnit;
  after: boolean;
}

/** Topping planner + combined shopping list for dough and toppings */
export const ShoppingCard: React.FC<ShoppingCardProps> = ({
  recipe,
  calc,
  customToppings,
  onAddCustomTopping,
  onDeleteCustomTopping,
  onNotify,
}) => {
  const total = recipe.ballCount;
  const tray = isTrayRecipe(recipe);
  const unitLabel = tray ? (total === 1 ? 'Blech' : 'Bleche') : total === 1 ? 'Pizza' : 'Pizzen';

  const catalogue = useMemo(() => getAllToppings(customToppings), [customToppings]);
  const toppingById = useMemo(() => new Map(catalogue.map((t) => [t.id, t])), [catalogue]);

  const [stored, setStored] = useState<Record<string, number>>(() => loadToppingCounts(recipe.id));
  const [category, setCategory] = useState<ActiveCategory>('klassisch');
  const [dietFilter, setDietFilter] = useState<ToppingDietFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    loadShoppingChecked(recipe.id),
  );
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);

  // Custom topping draft form state
  const [draftName, setDraftName] = useState('');
  const [draftEmoji, setDraftEmoji] = useState('🍕');
  const [draftHowTo, setDraftHowTo] = useState('');
  const [draftIngredients, setDraftIngredients] = useState<DraftIngredient[]>([
    { name: 'Tomatensauce', amount: 70, unit: 'g', after: false },
    { name: 'Mozzarella', amount: 90, unit: 'g', after: false },
  ]);

  const catsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const row = catsRef.current;
    const active = row?.querySelector<HTMLElement>('.chip.active');
    if (!row || !active) return;
    row.scrollTo({
      left: active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2,
      behavior: 'smooth',
    });
  }, [category]);

  useEffect(() => {
    setStored(loadToppingCounts(recipe.id));
    setChecked(loadShoppingChecked(recipe.id));
  }, [recipe.id]);

  const counts = useMemo(
    () => reconcileToppingCounts(stored, total, catalogue),
    [stored, total, catalogue],
  );
  const assigned = Object.values(counts).reduce((a, b) => a + b, 0);
  const items = useMemo(
    () => buildShoppingList(recipe, calc, counts, catalogue),
    [recipe, calc, counts, catalogue],
  );
  const chosen = useMemo(() => catalogue.filter((t) => counts[t.id]), [catalogue, counts]);

  const isSearching = searchQuery.trim().length > 0 || dietFilter !== 'all';

  const visibleToppings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = isSearching
      ? catalogue
      : category === 'eigene'
        ? customToppings
        : catalogue.filter((t) => !t.isCustom && t.category === category);

    return base.filter((t) => {
      if (!matchesToppingDiet(t, dietFilter)) return false;
      if (!q) return true;
      const hay = `${t.name} ${t.hint} ${t.howTo} ${t.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [catalogue, customToppings, category, dietFilter, searchQuery, isSearching]);

  const update = (next: Record<string, number>) => {
    setStored(next);
    saveToppingCounts(recipe.id, next);
  };

  const toggleCheckedItem = (key: string) => {
    setChecked((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next[key]) delete next[key];
      saveShoppingChecked(recipe.id, next);
      return next;
    });
  };

  const resetCheckedItems = () => {
    setChecked({});
    saveShoppingChecked(recipe.id, {});
    onNotify('✓ Einkaufsliste zurückgesetzt');
  };

  const increment = (id: string) => {
    const next = { ...counts };
    if (assigned >= total) {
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
    if (Object.keys(next).length === 0) return;
    update(next);
  };

  const surprise = () => {
    const pool = visibleToppings.length > 0 ? visibleToppings : catalogue;
    const mix = randomToppingMix(
      pool.map((t) => t.id),
      total,
    );
    update(mix);
    const names = Object.keys(mix)
      .map((id) => toppingById.get(id)?.name)
      .filter(Boolean)
      .join(', ');
    onNotify(`🎲 Heute gibt’s: ${names}`);
  };

  const handleShare = async () => {
    const result = await shareText(
      `Einkaufsliste ${recipe.name}`,
      shoppingListToText(recipe, items, counts, unitLabel, catalogue),
    );
    if (result === 'copied') onNotify('📋 Einkaufsliste kopiert');
    else if (result === 'failed') onNotify('Teilen hat leider nicht geklappt.');
  };

  const handleSaveCustomTopping = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    const cleanIngredients: ToppingIngredient[] = draftIngredients
      .filter((i) => i.name.trim().length > 0 && i.amount > 0)
      .map((i) => ({
        key: i.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9äöüß]+/gi, '-'),
        name: i.name.trim(),
        amount: Math.max(1, i.amount),
        unit: i.unit,
        after: i.after || undefined,
      }));

    if (!cleanName || cleanIngredients.length === 0) {
      onNotify('Bitte Name und mindestens eine Zutat angeben.');
      return;
    }

    const newTopping: PizzaTopping = {
      id: `custom-top-${Date.now()}`,
      name: cleanName,
      emoji: draftEmoji,
      category: 'klassisch',
      isCustom: true,
      hint: cleanIngredients.map((i) => i.name).slice(0, 3).join(', '),
      howTo:
        draftHowTo.trim() ||
        'Zutaten gleichmäßig verteilen und knusprig backen.',
      ingredients: cleanIngredients,
    };

    onAddCustomTopping(newTopping);
    setDraftName('');
    setDraftHowTo('');
    setDraftIngredients([
      { name: 'Tomatensauce', amount: 70, unit: 'g', after: false },
      { name: 'Mozzarella', amount: 90, unit: 'g', after: false },
    ]);
    setShowCustomForm(false);
    setCategory('eigene');
    setSearchQuery('');
    setDietFilter('all');
    setOpenId(newTopping.id);
    onNotify(`⭐ „${newTopping.name}“ zu deinen Belägen hinzugefügt`);
  };

  const openSlots = total - assigned;
  const checkedCount = items.filter((i) => Boolean(checked[i.key])).length;

  return (
    <div className="card shopping-card">
      <div className="flex-between" style={{ marginBottom: 4, gap: 10, flexWrap: 'wrap' }}>
        <h2 className="card-title" style={{ margin: 0 }}>
          <ShoppingCart size={18} style={{ color: 'var(--primary)' }} />
          Belag & Einkaufsliste
        </h2>
        <div className="flex-wrap" style={{ gap: 6 }}>
          <button
            type="button"
            className={`btn btn-sm ${showSearchBar || isSearching ? 'btn-soft' : ''}`}
            onClick={() => setShowSearchBar((v) => !v)}
            title="Beläge durchsuchen oder filtern (Vegetarisch, Vegan, Scharf)"
            aria-expanded={showSearchBar || isSearching}
          >
            <Search size={14} />
            Suchen
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showCustomForm ? 'btn-soft' : ''}`}
            onClick={() => setShowCustomForm((v) => !v)}
            title="Eigenen Belag anlegen"
          >
            <Plus size={14} />
            Eigener
          </button>
          <button type="button" className="btn btn-sm btn-soft" onClick={handleShare}>
            <Share2 size={14} />
            Teilen
          </button>
        </div>
      </div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        {catalogue.length} Sorten von klassisch bis verrückt. Antippen zeigt genaue Gramm-Mengen pro{' '}
        {tray ? 'Blech' : 'Pizza'} ({recipe.ballWeightG} g).
      </p>

      {/* Custom Topping Creator */}
      {showCustomForm && (
        <form className="card-subtle custom-topping-form" onSubmit={handleSaveCustomTopping}>
          <div className="flex-between" style={{ marginBottom: 10 }}>
            <strong>Neuer eigener Belag (für ~250 g Standard-Pizza)</strong>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setShowCustomForm(false)}
              aria-label="Formular schließen"
            >
              <X size={16} />
            </button>
          </div>

          <div className="form-grid form-grid-2" style={{ marginBottom: 10 }}>
            <div className="field">
              <label className="field-label" htmlFor="ct-name">
                Name
              </label>
              <input
                id="ct-name"
                className="input"
                placeholder="z. B. Meine Hauspizza"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <span className="field-label">Icon</span>
              <div className="flex-wrap" style={{ gap: 4 }}>
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={`btn btn-sm ${draftEmoji === em ? 'btn-primary' : ''}`}
                    style={{ padding: '4px 8px' }}
                    onClick={() => setDraftEmoji(em)}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 10 }}>
            <span className="field-label">Zutaten (pro Pizza)</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {draftIngredients.map((ing, idx) => (
                <div key={idx} className="custom-ing-row">
                  <input
                    className="input"
                    placeholder="Zutat, z. B. Burrata"
                    value={ing.name}
                    onChange={(e) =>
                      setDraftIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                      )
                    }
                  />
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    className="input mono"
                    style={{ width: 76 }}
                    value={ing.amount}
                    onChange={(e) =>
                      setDraftIngredients((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, amount: Number(e.target.value) || 0 } : item,
                        ),
                      )
                    }
                  />
                  <select
                    className="select"
                    style={{ width: 82 }}
                    value={ing.unit}
                    onChange={(e) =>
                      setDraftIngredients((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, unit: e.target.value as ToppingUnit } : item,
                        ),
                      )
                    }
                  >
                    <option value="g">g</option>
                    <option value="ml">ml</option>
                    <option value="Stk">Stk</option>
                    <option value="Blätter">Blätter</option>
                    <option value="Zehe">Zehe</option>
                  </select>
                  <button
                    type="button"
                    className={`btn btn-sm ${ing.after ? 'btn-soft' : ''}`}
                    title={ing.after ? 'Kommt nach dem Backen drauf' : 'Kommt mit in den Ofen'}
                    onClick={() =>
                      setDraftIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, after: !item.after } : item)),
                      )
                    }
                  >
                    {ing.after ? '❄️ Danach' : '🔥 Ofen'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    disabled={draftIngredients.length <= 1}
                    onClick={() =>
                      setDraftIngredients((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Zutat entfernen"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() =>
                  setDraftIngredients((prev) => [
                    ...prev,
                    { name: '', amount: 40, unit: 'g', after: false },
                  ])
                }
              >
                <Plus size={14} />
                Zutat hinzufügen
              </button>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="ct-howto">
              Kurze Anleitung (optional)
            </label>
            <input
              id="ct-howto"
              className="input"
              placeholder="z. B. Rucola und Parmaschinken erst nach dem Ofen drauf."
              value={draftHowTo}
              onChange={(e) => setDraftHowTo(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-sm">
            <Check size={15} />
            Belag speichern
          </button>
        </form>
      )}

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
                setSearchQuery('');
                setDietFilter('all');
                setCategory(t.isCustom ? 'eigene' : t.category);
                setOpenId(t.id);
              }}
            >
              <span aria-hidden="true">{t.emoji}</span> {counts[t.id]}× {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Diet Filter (optional toggle to keep default view clean) */}
      {(showSearchBar || isSearching) && (
        <div className="topping-search-bar">
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              className="input search-input"
              placeholder="Belag oder Zutat suchen (z. B. Salami, Burrata, Honig)…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus={showSearchBar && !isSearching}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="chip-row" style={{ marginBottom: 0 }}>
            {DIET_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip chip-sm ${dietFilter === f.id ? 'active' : ''}`}
                onClick={() => setDietFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category tabs (hidden when filtering across all categories) */}
      {!isSearching ? (
        <div className="chip-row topping-cats" role="tablist" ref={catsRef}>
          {customToppings.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={category === 'eigene'}
              className={`chip ${category === 'eigene' ? 'active' : ''}`}
              onClick={() => setCategory('eigene')}
            >
              ⭐ Eigene
              {customToppings.filter((t) => counts[t.id]).length > 0 && (
                <span className="chip-count">
                  {customToppings.filter((t) => counts[t.id]).length}
                </span>
              )}
            </button>
          )}
          {TOPPING_CATEGORIES.map((c) => {
            const n = catalogue.filter((t) => !t.isCustom && t.category === c.id && counts[t.id]).length;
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
      ) : (
        <div className="flex-between" style={{ margin: '8px 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          <span>
            {visibleToppings.length} Treffer in allen Kategorien
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSearchQuery('');
              setDietFilter('all');
            }}
          >
            Filter löschen
          </button>
        </div>
      )}

      <div className="topping-list">
        {visibleToppings.length === 0 ? (
          <div className="card-subtle" style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Keine passenden Beläge gefunden.
          </div>
        ) : (
          visibleToppings.map((t) => {
            const n = counts[t.id] ?? 0;
            const open = openId === t.id;
            return (
              <div
                key={t.id}
                className={`topping-row ${n > 0 ? 'active' : ''} ${open ? 'open' : ''}`}
              >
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
                    {t.isCustom && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        style={{ width: 28, height: 28 }}
                        onClick={() => {
                          onDeleteCustomTopping(t.id);
                          if (counts[t.id]) {
                            const next = { ...counts };
                            delete next[t.id];
                            update(next);
                          }
                        }}
                        title="Eigenen Belag löschen"
                        aria-label={`${t.name} löschen`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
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
                {open && <ToppingDetails topping={t} ballWeightG={recipe.ballWeightG} />}
              </div>
            );
          })
        )}
      </div>

      <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={surprise}>
        <Dices size={15} />
        {isSearching
          ? 'Überrasch mich – Mix aus Treffern'
          : `Überrasch mich – Mix aus „${
              category === 'eigene'
                ? 'Eigene'
                : TOPPING_CATEGORIES.find((c) => c.id === category)?.label.replace(/^\S+\s/, '') ?? ''
            }“`}
      </button>

      <div className="shopping-list">
        {checkedCount > 0 && (
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--green)', fontWeight: 600 }}>
              {checkedCount} von {items.length} erledigt (gespeichert)
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetCheckedItems}>
              <RotateCcw size={13} />
              Abgehakte leeren
            </button>
          </div>
        )}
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
                    onClick={() => toggleCheckedItem(item.key)}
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

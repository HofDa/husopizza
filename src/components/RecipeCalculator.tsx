import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Copy,
  Droplets,
  Share2,
  Flame,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Star,
  Thermometer,
  Trash2,
} from 'lucide-react';
import type { PizzaTopping } from '../data/toppings';
import type {
  BakeLogEntry,
  FlourBlend,
  PizzaRecipe,
  PrefermentType,
  StepCategory,
  TimelineStepTemplate,
  YeastType,
} from '../types/pizza';
import {
  calculateDough,
  calculateWaterTemp,
  getDoughGuardrails,
  getEffectiveFlourMix,
  syncPortionWeight,
  formatWeight,
  formatYeastWeight,
  getYeastLabel,
} from '../utils/doughMath';
import { formatDuration, getCategoryLabel } from '../utils/timeline';
import {
  SIZE_PRESETS,
  estimateDiameterCm,
  formatDurationCompact,
  getCategoryColor,
  getRecipeEmoji,
  hydrationLabel,
  isTrayRecipe,
} from '../utils/ui';
import { PhaseBar } from './PhaseBar';
import { ShoppingCard } from './ShoppingCard';

interface RecipeCalculatorProps {
  recipe: PizzaRecipe;
  bakeLogs: BakeLogEntry[];
  customToppings: PizzaTopping[];
  onAddCustomTopping: (topping: PizzaTopping) => void;
  onDeleteCustomTopping: (id: string) => void;
  onUpdateRecipe: (updated: PizzaRecipe) => void;
  onDuplicateRecipe: (recipe: PizzaRecipe) => void;
  onResetRecipe: (id: string) => void;
  onStartSchedule: () => void;
  onShareRecipe: (recipe: PizzaRecipe) => void;
  onNotify: (message: string) => void;
}

const FLOUR_MIX_PRESETS: { label: string; mix: FlourBlend[] }[] = [
  { label: '100 % Basis', mix: [] },
  { label: 'Rustikal (80/20 Vollkorn)', mix: [{ name: 'Vollkornweizen', pct: 20 }] },
  { label: 'Knusprig (85/15 Semola)', mix: [{ name: 'Semola rimacinata', pct: 15 }] },
  {
    label: 'Aroma (70/20/10)',
    mix: [
      { name: 'Tipo 1 / Type 1050', pct: 20 },
      { name: 'Vollkornweizen', pct: 10 },
    ],
  },
  {
    label: 'Pinsa-Mix (85/12/3)',
    mix: [
      { name: 'Reismehl', pct: 12 },
      { name: 'Sojamehl', pct: 3 },
    ],
  },
];

const STEP_CATEGORIES: { value: StepCategory; label: string }[] = [
  { value: 'preferment', label: 'Vorteig' },
  { value: 'mix', label: 'Mischen / Kneten' },
  { value: 'fold', label: 'Stretch & Fold' },
  { value: 'ferment_rt', label: 'Raumgare (RT)' },
  { value: 'ferment_ct', label: 'Kühlschrank (KT)' },
  { value: 'ball', label: 'Ballen / Stückgare' },
  { value: 'preheat', label: 'Ofen vorheizen' },
  { value: 'bake', label: 'Backen' },
];

export const RecipeCalculator: React.FC<RecipeCalculatorProps> = ({
  recipe,
  bakeLogs,
  customToppings,
  onAddCustomTopping,
  onDeleteCustomTopping,
  onUpdateRecipe,
  onDuplicateRecipe,
  onResetRecipe,
  onStartSchedule,
  onShareRecipe,
  onNotify,
}) => {
  const [showMetaEditor, setShowMetaEditor] = useState(false);
  const [showStepsEditor, setShowStepsEditor] = useState(false);
  const [showPro, setShowPro] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isEditedPreset = recipe.isPreset && recipe.updatedAt !== recipe.createdAt;
  const tray = isTrayRecipe(recipe);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const calc = useMemo(() => calculateDough(recipe), [recipe]);
  const extraFlours = useMemo(() => getEffectiveFlourMix(recipe), [recipe]);
  const primaryFlourPct = Math.max(0, 100 - extraFlours.reduce((s, f) => s + f.pct, 0));
  const waterTemp = useMemo(
    () =>
      calculateWaterTemp(
        recipe.roomTempC,
        recipe.mixingMethod ?? 'hand',
        recipe.preferment.type,
        recipe.fridgeTempC,
      ),
    [recipe.roomTempC, recipe.mixingMethod, recipe.preferment.type, recipe.fridgeTempC],
  );
  const guardrails = useMemo(() => getDoughGuardrails(recipe, calc), [recipe, calc]);
  const visibleGuardrails = showPro
    ? guardrails
    : guardrails.filter((g) => g.level === 'warn');
  const recipeLogs = useMemo(
    () =>
      bakeLogs
        .filter((l) => l.recipeId === recipe.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [bakeLogs, recipe.id],
  );
  const lastLog = recipeLogs[0] ?? null;

  const patch = (partial: Partial<PizzaRecipe>) => {
    onUpdateRecipe(syncPortionWeight({
      ...recipe,
      ...partial,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handlePrefermentChange = (type: PrefermentType) => {
    if (type === 'none') {
      patch({
        preferment: { ...recipe.preferment, type: 'none', flourPct: 0 },
      });
    } else if (type === 'poolish') {
      patch({
        preferment: {
          type: 'poolish',
          flourPct: recipe.preferment.flourPct || 30,
          hydrationPct: 100,
          yeastPct: 0.6,
        },
      });
    } else {
      patch({
        preferment: {
          type: 'biga',
          flourPct: recipe.preferment.flourPct || 70,
          hydrationPct: 45,
          yeastPct: 1.0,
        },
      });
    }
  };

  const handleYeastTypeChange = (yeastType: YeastType) => {
    let manualYeastPct = recipe.manualYeastPct;
    if (yeastType === 'sourdough' && manualYeastPct < 3) {
      manualYeastPct = 15;
    } else if (yeastType === 'dry' && recipe.yeastType === 'fresh') {
      manualYeastPct = Math.round((manualYeastPct / 3) * 1000) / 1000;
    } else if (yeastType === 'fresh' && recipe.yeastType === 'dry') {
      manualYeastPct = Math.round(manualYeastPct * 3 * 100) / 100;
    } else if (yeastType !== 'sourdough' && recipe.yeastType === 'sourdough') {
      manualYeastPct = yeastType === 'fresh' ? 0.25 : 0.08;
    }
    patch({ yeastType, manualYeastPct });
  };

  const updateStep = (index: number, partial: Partial<TimelineStepTemplate>) => {
    const nextSteps = recipe.steps.map((s, i) => (i === index ? { ...s, ...partial } : s));
    patch({ steps: nextSteps });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= recipe.steps.length) return;
    const nextSteps = [...recipe.steps];
    const [moved] = nextSteps.splice(index, 1);
    nextSteps.splice(target, 0, moved);
    patch({ steps: nextSteps });
  };

  const removeStep = (index: number) => {
    if (recipe.steps.length <= 1) return;
    patch({ steps: recipe.steps.filter((_, i) => i !== index) });
  };

  const addStep = () => {
    const newStep: TimelineStepTemplate = {
      id: `step-${Date.now()}`,
      title: 'Stretch & Fold',
      description: 'Teig einmal dehnen und falten, dann abgedeckt ruhen lassen.',
      durationMinutes: 30,
      category: 'fold',
      remindByDefault: true,
      tempLabel: `${recipe.roomTempC} °C`,
    };
    // Insert right before last step (baking) if possible
    const insertAt = Math.max(0, recipe.steps.length - 1);
    const nextSteps = [...recipe.steps];
    nextSteps.splice(insertAt, 0, newStep);
    patch({ steps: nextSteps });
  };

  return (
    <div>
      <div className="section-head">
        <div>
          <div className="flex-wrap" style={{ marginBottom: 6 }}>
            <span className="tag tag-primary">
              {getRecipeEmoji(recipe)} {recipe.styleTag}
            </span>
            {recipe.preferment.type !== 'none' && (
              <span className="tag tag-amber">
                {recipe.preferment.type === 'poolish' ? 'Poolish-Vorteig' : 'Biga-Vorteig'}
              </span>
            )}
            <span className="tag">
              <Flame size={12} /> {recipe.ovenTempC} °C
            </span>
            {isEditedPreset && <span className="tag tag-blue">angepasst</span>}
          </div>
          <h1 className="section-title">{recipe.name}</h1>
          <p className="section-subtitle">{recipe.description}</p>
          {lastLog && (
            <div className="calc-last-log">
              <Star size={14} fill="currentColor" style={{ color: 'var(--amber)', flexShrink: 0 }} />
              <span>
                <strong>
                  Letzter Backtag ({new Date(lastLog.date).toLocaleDateString('de-DE')}): {lastLog.rating}/5
                </strong>
                {lastLog.tags.length > 0 ? ` · ${lastLog.tags.join(', ')}` : ''}
                {lastLog.note ? ` — „${lastLog.note}“` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="flex-wrap">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onShareRecipe(recipe)}
            title="Rezept als Link an Freunde schicken"
          >
            <Share2 size={15} />
            Teilen
          </button>
          <div className="menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Weitere Rezept-Aktionen"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMetaEditor((v) => !v);
                    setMenuOpen(false);
                  }}
                >
                  <Pencil size={14} /> {showMetaEditor ? 'Infos schließen' : 'Name & Infos bearbeiten'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDuplicateRecipe(recipe);
                    setMenuOpen(false);
                  }}
                >
                  <Copy size={14} /> Als Kopie speichern
                </button>
                {isEditedPreset && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onResetRecipe(recipe.id);
                      setMenuOpen(false);
                    }}
                  >
                    <RotateCcw size={14} /> Auf Original zurücksetzen
                  </button>
                )}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-primary desktop-only" onClick={onStartSchedule}>
            <CalendarClock size={16} />
            Backen planen
          </button>
        </div>
      </div>

      {showMetaEditor && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="form-grid form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="rec-name">
                Rezeptname
              </label>
              <input
                id="rec-name"
                className="input"
                value={recipe.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="rec-tag">
                Kategorie / Stil
              </label>
              <input
                id="rec-tag"
                className="input"
                value={recipe.styleTag}
                onChange={(e) => patch({ styleTag: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="rec-flour">
                Mehlempfehlung
              </label>
              <input
                id="rec-flour"
                className="input"
                value={recipe.flourRecommendation}
                onChange={(e) => patch({ flourRecommendation: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="rec-oven">
                Ofentemperatur (°C)
              </label>
              <input
                id="rec-oven"
                type="number"
                min={180}
                max={550}
                step={5}
                className="input mono"
                value={recipe.ovenTempC}
                onChange={(e) => patch({ ovenTempC: Math.max(180, Number(e.target.value) || 250) })}
              />
            </div>
          </div>
          <div className="field" style={{ marginTop: 12 }}>
            <label className="field-label" htmlFor="rec-desc">
              Beschreibung & Notizen
            </label>
            <textarea
              id="rec-desc"
              className="textarea"
              value={recipe.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </div>
        </div>
      )}

      <div className="calc-layout">
        {/* Left column: Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Menge & Größe */}
          <div className="card">
            <div className="flex-between" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                {tray ? 'Wie viele Bleche?' : 'Wie viele Pizzen?'}
              </h2>
              <div className="ddt-toggle" role="group" aria-label="Berechnungsmodus">
                <button
                  type="button"
                  className={recipe.targetFlourG === undefined ? 'active' : ''}
                  onClick={() =>
                    patch({
                      targetFlourG: undefined,
                      ballWeightG: Math.min(
                        tray ? 1500 : 450,
                        Math.max(tray ? 450 : 150, Math.round(recipe.ballWeightG / 5) * 5),
                      ),
                    })
                  }
                >
                  Nach Größe
                </button>
                <button
                  type="button"
                  className={recipe.targetFlourG !== undefined ? 'active' : ''}
                  onClick={() => patch({ targetFlourG: Math.max(1, Math.round(calc.totalFlourG)) })}
                >
                  Nach Mehl (g)
                </button>
              </div>
            </div>
            {recipe.targetFlourG !== undefined && (
              <label className="field" style={{ marginBottom: 12 }}>
                <span className="field-label">Gesamtmehl in Gramm (inkl. Vorteig/Sauerteig)</span>
                <input key={recipe.id} type="number" className="input mono" min={1} max={100000} step={1}
                  defaultValue={recipe.targetFlourG}
                  onChange={(e) => {
                    if (e.currentTarget.validity.valid && e.currentTarget.valueAsNumber > 0) patch({ targetFlourG: e.currentTarget.valueAsNumber });
                  }}
                  onBlur={(e) => { e.currentTarget.value = String(recipe.targetFlourG); }} />
              </label>
            )}
            <div className="pizza-count">
              <button
                type="button"
                className="stepper-btn big"
                aria-label="Eine weniger"
                onClick={() => patch({ ballCount: Math.max(1, recipe.ballCount - 1) })}
              >
                −
              </button>
              <div className="pizza-count-value">
                <span className="mono">{recipe.ballCount}</span>
                <div className="pizza-count-icons" aria-hidden="true">
                  {Array.from({ length: Math.min(recipe.ballCount, 12) }, (_, i) => (
                    <span key={`${recipe.ballCount}-${i}`} style={{ animationDelay: `${i * 0.03}s` }}>
                      {tray ? '🟧' : '🍕'}
                    </span>
                  ))}
                  {recipe.ballCount > 12 && <span className="more">+{recipe.ballCount - 12}</span>}
                </div>
              </div>
              <button
                type="button"
                className="stepper-btn big"
                aria-label="Eine mehr"
                onClick={() => patch({ ballCount: Math.min(50, recipe.ballCount + 1) })}
              >
                +
              </button>
            </div>

            <div className="field" style={{ marginTop: 16 }}>
              <span className="field-label">
                <span>{tray ? 'Teig pro Blech / Form' : 'Größe'}</span>
                <span className="field-value">
                  {recipe.ballWeightG} g{tray ? '' : ` · ≈ ${estimateDiameterCm(recipe.ballWeightG)} cm`}
                </span>
              </span>
              {recipe.targetFlourG === undefined && !tray && (
                <div className="size-chips">
                  {SIZE_PRESETS.map((sz) => (
                    <button
                      key={sz.label}
                      type="button"
                      className={`size-chip ${recipe.ballWeightG === sz.weight ? 'active' : ''}`}
                      onClick={() => patch({ ballWeightG: sz.weight })}
                    >
                      <span
                        className="size-dot"
                        style={{ width: 14 + estimateDiameterCm(sz.weight) - 24, height: 14 + estimateDiameterCm(sz.weight) - 24 }}
                      />
                      <strong>{sz.label}</strong>
                      <small>
                        {sz.weight} g · {estimateDiameterCm(sz.weight)} cm
                      </small>
                    </button>
                  ))}
                </div>
              )}
              {recipe.targetFlourG === undefined && <input
                type="range"
                min={tray ? 450 : 150}
                max={tray ? 1500 : 450}
                step={5}
                value={recipe.ballWeightG}
                onChange={(e) => patch({ ballWeightG: Number(e.target.value) })}
                aria-label="Gewicht pro Ballen"
              />}
            </div>
          </div>

          {/* Profi-Einstellungen */}
          <button
            type="button"
            className={`pro-toggle ${showPro ? 'open' : ''}`}
            onClick={() => setShowPro((v) => !v)}
            aria-expanded={showPro}
          >
            <Settings2 size={18} />
            <span style={{ flex: 1, textAlign: 'left' }}>
              <strong>Profi-Einstellungen (optional)</strong>
              <small>
                {recipe.hydrationPct} % Wasser{recipe.kefirPct ? ` (${recipe.kefirPct} % Kefir)` : ''} ·{' '}
                {recipe.saltPct.toFixed(1).replace('.', ',')} % Salz ·{' '}
                {extraFlours.length > 0
                  ? `Mehl-Mix (${primaryFlourPct}/${extraFlours.map((f) => f.pct).join('/')})`
                  : getYeastLabel(recipe.yeastType).replace(' (IDY)', '').replace(' (100% Hydr.)', '')}{' '}
                ·{' '}
                {recipe.preferment.type === 'none'
                  ? 'Direktteig'
                  : recipe.preferment.type === 'poolish'
                    ? 'Poolish'
                    : 'Biga'}
              </small>
            </span>
            {showPro ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {showPro && (
          <>
          {/* Bäckerprozente */}
          <div className="card">
            <h2 className="card-title">
              Zutaten in Bäckerprozent
              <small>bezogen auf 100 % Mehl</small>
            </h2>

            <div className="form-grid form-grid-2">
              <div className="field">
                <span className="field-label">
                  <span>Wasser (Hydration)</span>
                  <span className="field-value">
                    {recipe.hydrationPct} % · {hydrationLabel(recipe.hydrationPct)}
                  </span>
                </span>
                <input
                  type="range"
                  min={52}
                  max={85}
                  step={0.5}
                  value={recipe.hydrationPct}
                  onChange={(e) => patch({ hydrationPct: Number(e.target.value) })}
                />
                <div className="flex-between" style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                  <span>52 % fest</span>
                  <span>65 % klassisch</span>
                  <span>85 % Teglia</span>
                </div>
              </div>

              <div className="field">
                <span className="field-label">
                  <span>Salz</span>
                  <span className="field-value">{recipe.saltPct.toFixed(1)} %</span>
                </span>
                <input
                  type="range"
                  min={1.5}
                  max={3.5}
                  step={0.1}
                  value={recipe.saltPct}
                  onChange={(e) => patch({ saltPct: Number(e.target.value) })}
                />
                <div className="flex-between" style={{ fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                  <span>1,5 % mild</span>
                  <span>2,8 % AVPN</span>
                  <span>3,5 % kräftig</span>
                </div>
              </div>

              <div className="field">
                <span className="field-label">
                  <span>Olivenöl</span>
                  <span className="field-value">{recipe.oilPct.toFixed(1)} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={recipe.oilPct}
                  onChange={(e) => patch({ oilPct: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <span className="field-label">
                  <span>Zucker / Honig / Malz</span>
                  <span className="field-value">{recipe.sugarPct.toFixed(1)} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={recipe.sugarPct}
                  onChange={(e) => patch({ sugarPct: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <span className="field-label">
                  <span>Kefir (ersetzt Wasser)</span>
                  <span className="field-value">{recipe.kefirPct ?? 0} %</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={recipe.kefirPct ?? 0}
                  onChange={(e) => patch({ kefirPct: Number(e.target.value) })}
                />
                <span className="hint">Zählt zu ~89 % als Wasser – macht den Teig zart & leicht säuerlich.</span>
              </div>
            </div>
          </div>

          {/* Triebmittel & Temperaturen */}
          <div className="card">
            <div className="flex-between" style={{ marginBottom: 14 }}>
              <h2 className="card-title" style={{ margin: 0 }}>
                Hefe, Temperatur & Vorteig
              </h2>
              <button
                type="button"
                className={`btn btn-sm ${recipe.autoYeast ? 'btn-soft' : ''}`}
                onClick={() => patch({ autoYeast: !recipe.autoYeast })}
              >
                <Sparkles size={14} />
                {recipe.autoYeast ? 'Hefe: automatisch' : 'Hefe: manuell'}
              </button>
            </div>

            <div className="field" style={{ marginBottom: 14 }}>
              <span className="field-label">Triebmittel</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${recipe.yeastType === 'fresh' ? 'active' : ''}`}
                  onClick={() => handleYeastTypeChange('fresh')}
                >
                  Frischhefe
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${recipe.yeastType === 'dry' ? 'active' : ''}`}
                  onClick={() => handleYeastTypeChange('dry')}
                >
                  Trockenhefe
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${recipe.yeastType === 'sourdough' ? 'active' : ''}`}
                  onClick={() => handleYeastTypeChange('sourdough')}
                >
                  Sauerteig
                </button>
              </div>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <span className="field-label">
                  <span>
                    <Thermometer size={14} style={{ display: 'inline', marginRight: 4 }} />
                    Raumtemperatur
                  </span>
                  <span className="field-value">{recipe.roomTempC} °C</span>
                </span>
                <input
                  type="range"
                  min={15}
                  max={30}
                  step={1}
                  value={recipe.roomTempC}
                  onChange={(e) => patch({ roomTempC: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <span className="field-label">
                  <span>Kühlschranktemperatur</span>
                  <span className="field-value">{recipe.fridgeTempC} °C</span>
                </span>
                <input
                  type="range"
                  min={2}
                  max={10}
                  step={1}
                  value={recipe.fridgeTempC}
                  onChange={(e) => patch({ fridgeTempC: Number(e.target.value) })}
                />
              </div>
            </div>

            {!recipe.autoYeast && (
              <div className="field" style={{ marginTop: 14 }}>
                <span className="field-label">
                  <span>Manuelle Menge ({getYeastLabel(recipe.yeastType)})</span>
                  <span className="field-value">{recipe.manualYeastPct} %</span>
                </span>
                <input
                  type="number"
                  min={0.01}
                  max={recipe.yeastType === 'sourdough' ? 35 : 5}
                  step={recipe.yeastType === 'sourdough' ? 1 : 0.02}
                  className="input mono"
                  value={recipe.manualYeastPct}
                  onChange={(e) =>
                    patch({ manualYeastPct: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>
            )}

            <div className="divider" />

            <div className="field" style={{ marginBottom: recipe.preferment.type !== 'none' ? 14 : 0 }}>
              <span className="field-label">Vorteig (Preferment)</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${recipe.preferment.type === 'none' ? 'active' : ''}`}
                  onClick={() => handlePrefermentChange('none')}
                >
                  Direktteig
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${recipe.preferment.type === 'poolish' ? 'active' : ''}`}
                  onClick={() => handlePrefermentChange('poolish')}
                >
                  Poolish
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${recipe.preferment.type === 'biga' ? 'active' : ''}`}
                  onClick={() => handlePrefermentChange('biga')}
                >
                  Biga
                </button>
              </div>
            </div>

            {recipe.preferment.type !== 'none' && (
              <div className="form-grid form-grid-2">
                <div className="field">
                  <span className="field-label">
                    <span>Mehlanteil im Vorteig</span>
                    <span className="field-value">{recipe.preferment.flourPct} %</span>
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    step={5}
                    value={recipe.preferment.flourPct}
                    onChange={(e) =>
                      patch({
                        preferment: {
                          ...recipe.preferment,
                          flourPct: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
                <div className="field">
                  <span className="field-label">
                    <span>Vorteig-Hydration</span>
                    <span className="field-value">{recipe.preferment.hydrationPct} %</span>
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    step={5}
                    value={recipe.preferment.hydrationPct}
                    onChange={(e) =>
                      patch({
                        preferment: {
                          ...recipe.preferment,
                          hydrationPct: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </div>
            )}
            <div className="divider" />

            {/* Wassertemperatur (DDT) — Expert tool inside Profi */}
            <div className="ddt-box" style={{ marginTop: 0, marginBottom: 14 }}>
              <div className="flex-between" style={{ gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.83rem' }}>
                  <Droplets size={15} style={{ color: 'var(--blue)', flexShrink: 0 }} />
                  <span>
                    Wassertemperatur-Tipp:{' '}
                    <strong className="mono" style={{ color: 'var(--blue)' }}>
                      ca. {waterTemp.waterTempC} °C
                    </strong>{' '}
                    ({waterTemp.label})
                  </span>
                </div>
                <div className="ddt-toggle" role="group" aria-label="Knetart">
                  <button
                    type="button"
                    className={(recipe.mixingMethod ?? 'hand') === 'hand' ? 'active' : ''}
                    onClick={() => patch({ mixingMethod: 'hand' })}
                  >
                    Hand
                  </button>
                  <button
                    type="button"
                    className={recipe.mixingMethod === 'machine' ? 'active' : ''}
                    onClick={() => patch({ mixingMethod: 'machine' })}
                  >
                    Maschine
                  </button>
                </div>
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-soft)', marginTop: 4 }}>
                DDT-Rechner für ~{waterTemp.targetDoughTempC} °C Ziel-Teigtemperatur bei {recipe.roomTempC} °C Raumtemperatur.
              </div>
            </div>

            {/* Optionale Multi-Mehl-Mischung */}
            <div className="field">
              <div className="flex-between">
                <span className="field-label" style={{ margin: 0 }}>
                  Eigene Mehl-Kombination (optional)
                </span>
                <span className="field-value">
                  {extraFlours.length > 0
                    ? `${primaryFlourPct} % Basis + ${100 - primaryFlourPct} % Mix`
                    : '100 % Basis'}
                </span>
              </div>
              <div className="chip-row" style={{ margin: '6px 0 8px' }}>
                {FLOUR_MIX_PRESETS.map((preset) => {
                  const isActive =
                    preset.mix.length === extraFlours.length &&
                    preset.mix.every(
                      (p, i) => extraFlours[i]?.name === p.name && extraFlours[i]?.pct === p.pct,
                    );
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      className={`chip chip-sm ${isActive ? 'active' : ''}`}
                      onClick={() =>
                        patch({
                          flourMix: preset.mix.length > 0 ? preset.mix : undefined,
                          flourBlend: undefined,
                        })
                      }
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {extraFlours.length > 0 && (
                <div className="flour-mix-editor">
                  <div className="flour-mix-primary">
                    <span>Hauptmehl ({recipe.flourRecommendation})</span>
                    <strong className="mono">{primaryFlourPct} %</strong>
                  </div>
                  {extraFlours.map((item, idx) => (
                    <div key={idx} className="flour-mix-row">
                      <input
                        className="input"
                        placeholder="z. B. Vollkorn, Semola, Tipo 1…"
                        value={item.name}
                        onChange={(e) => {
                          const next = extraFlours.map((f, i) =>
                            i === idx ? { ...f, name: e.target.value } : f,
                          );
                          patch({ flourMix: next, flourBlend: undefined });
                        }}
                      />
                      <div className="flour-mix-pct">
                        <input
                          type="number"
                          min={1}
                          max={90}
                          step={1}
                          className="input mono"
                          style={{ width: 68, textAlign: 'right' }}
                          value={item.pct}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(90, Number(e.target.value) || 1));
                            const next = extraFlours.map((f, i) =>
                              i === idx ? { ...f, pct: val } : f,
                            );
                            patch({ flourMix: next, flourBlend: undefined });
                          }}
                        />
                        <span>%</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => {
                          const next = extraFlours.filter((_, i) => i !== idx);
                          patch({
                            flourMix: next.length > 0 ? next : undefined,
                            flourBlend: undefined,
                          });
                        }}
                        aria-label="Mehl entfernen"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {extraFlours.length < 4 && primaryFlourPct > 10 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ alignSelf: 'flex-start', marginTop: 6 }}
                  onClick={() => {
                    const next = [
                      ...extraFlours,
                      {
                        name: extraFlours.length === 0 ? 'Vollkornweizen' : 'Semola rimacinata',
                        pct: Math.min(15, primaryFlourPct - 10),
                      },
                    ];
                    patch({ flourMix: next, flourBlend: undefined });
                  }}
                >
                  <Plus size={14} />
                  {extraFlours.length === 0 ? 'Eigenes Zweitmehl mischen' : 'Weiteres Mehl hinzufügen'}
                </button>
              )}
            </div>
          </div>

          </>
          )}

          {/* Smart Guardrails (warnings always visible; tips only in Profi) */}
          {visibleGuardrails.length > 0 && (
            <div className="guardrails-stack">
              {visibleGuardrails.map((g) => (
                <div key={g.id} className={`guardrail-banner ${g.level}`}>
                  {g.level === 'warn' ? (
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <span>{g.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Timeline-Schritte im Rezept anpassen */}
          <div className="card">
            <div className="flex-between">
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>
                  Ablauf · {recipe.steps.length} Schritte
                </h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Gesamtdauer: <strong className="mono">{formatDurationCompact(calc.totalDurationMinutes)}</strong> ·
                  RT {calc.totalRtHours}h · KT {calc.totalCtHours}h
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowStepsEditor((v) => !v)}
              >
                {showStepsEditor ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showStepsEditor ? 'Fertig' : 'Anpassen'}
              </button>
            </div>

            <div style={{ marginTop: 12 }}>
              <PhaseBar steps={recipe.steps} height={10} showLegend />
            </div>

            {!showStepsEditor ? (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {recipe.steps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="flex-between"
                    style={{
                      padding: '8px 10px',
                      background: 'var(--bg)',
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className="mono"
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: getCategoryColor(step.category),
                          color: '#fff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{step.title}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {getCategoryLabel(step.category)}
                          {step.tempLabel ? ` · ${step.tempLabel}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="tag mono" style={{ flexShrink: 0 }}>
                      {formatDurationCompact(step.durationMinutes)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recipe.steps.map((step, idx) => (
                  <div key={step.id} className="step-editor-item">
                    <div className="flex-between">
                      <span className="tag">Schritt {idx + 1}</span>
                      <div className="flex-wrap" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          title="Erinnerung an/aus"
                          onClick={() =>
                            updateStep(idx, { remindByDefault: !step.remindByDefault })
                          }
                        >
                          {step.remindByDefault ? (
                            <Bell size={15} style={{ color: 'var(--primary)' }} />
                          ) : (
                            <BellOff size={15} />
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          disabled={idx === 0}
                          onClick={() => moveStep(idx, -1)}
                          title="Nach oben"
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          disabled={idx === recipe.steps.length - 1}
                          onClick={() => moveStep(idx, 1)}
                          title="Nach unten"
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          disabled={recipe.steps.length <= 1}
                          onClick={() => removeStep(idx)}
                          title="Schritt entfernen"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="form-grid form-grid-2">
                      <div className="field">
                        <label className="field-label">Titel</label>
                        <input
                          className="input"
                          value={step.title}
                          onChange={(e) => updateStep(idx, { title: e.target.value })}
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Kategorie</label>
                        <select
                          className="select"
                          value={step.category}
                          onChange={(e) =>
                            updateStep(idx, { category: e.target.value as StepCategory })
                          }
                        >
                          {STEP_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-grid form-grid-2">
                      <div className="field">
                        <label className="field-label">
                          <span>Dauer bis nächster Schritt (Min.)</span>
                          <span className="field-value">{formatDuration(step.durationMinutes)}</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={7200}
                          step={5}
                          className="input mono"
                          value={step.durationMinutes}
                          onChange={(e) =>
                            updateStep(idx, {
                              durationMinutes: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Temperatur-Hinweis (optional)</label>
                        <input
                          className="input"
                          placeholder="z. B. 4 °C oder 21 °C"
                          value={step.tempLabel ?? ''}
                          onChange={(e) => updateStep(idx, { tempLabel: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label">Anleitung</label>
                      <textarea
                        className="textarea"
                        value={step.description}
                        onChange={(e) => updateStep(idx, { description: e.target.value })}
                      />
                    </div>
                  </div>
                ))}

                <button type="button" className="btn btn-soft" onClick={addStep}>
                  <Plus size={16} />
                  Schritt hinzufügen
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Sticky Ingredient Breakdown */}
        <div className="calc-sidebar">
          <div className="card">
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '1.25rem' }}>
                Zutatenliste
              </h2>
              <span className="tag tag-primary mono">
                {formatWeight(calc.totalDoughWeightG)} gesamt
              </span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 12 }}>
              {recipe.ballCount} × {recipe.ballWeightG} g · {recipe.hydrationPct} % Hydration
            </div>

            {calc.preferment.enabled && (
              <>
                <div className="ingredient-group-title">
                  Vorteig ({calc.preferment.type === 'poolish' ? 'Poolish' : 'Biga'} ·{' '}
                  {recipe.preferment.flourPct} % Mehl)
                </div>
                <div className="ingredient-row">
                  <div>
                    <div className="ingredient-name">Mehl (Vorteig)</div>
                    <div className="ingredient-sub">{recipe.preferment.flourPct} % des Gesamtmehls</div>
                  </div>
                  <div className="ingredient-amount">{formatWeight(calc.preferment.flourG)}</div>
                </div>
                <div className="ingredient-row">
                  <div>
                    <div className="ingredient-name">Wasser (Vorteig)</div>
                    <div className="ingredient-sub">{recipe.preferment.hydrationPct} % Hydration</div>
                  </div>
                  <div className="ingredient-amount">{formatWeight(calc.preferment.waterG)}</div>
                </div>
                <div className="ingredient-row">
                  <div>
                    <div className="ingredient-name">{getYeastLabel(recipe.yeastType)}</div>
                    <div className="ingredient-sub">für den Vorteig</div>
                  </div>
                  <div className="ingredient-amount">
                    {formatYeastWeight(calc.preferment.yeastG, recipe.yeastType)}
                  </div>
                </div>

                <div className="ingredient-group-title">Hauptteig (Restzutaten)</div>
                <div className="ingredient-row">
                  <div>
                    <div className="ingredient-name">Reifer Vorteig</div>
                    <div className="ingredient-sub">komplett zugeben</div>
                  </div>
                  <div className="ingredient-amount">{formatWeight(calc.preferment.totalG)}</div>
                </div>
              </>
            )}

            {calc.flourParts && calc.flourParts.length > 1 ? (
              calc.flourParts.map((part, idx) => (
                <div key={`${part.name}-${idx}`} className="ingredient-row">
                  <div>
                    <div className="ingredient-name">
                      {idx === 0
                        ? calc.preferment.enabled
                          ? 'Restliches Hauptmehl'
                          : 'Hauptmehl'
                        : part.name}
                    </div>
                    <div className="ingredient-sub">
                      {idx === 0
                        ? `${part.pct} % · ${recipe.flourRecommendation}`
                        : `${part.pct} % Mehl-Mix`}
                    </div>
                  </div>
                  <div className="ingredient-amount">{formatWeight(part.grams)}</div>
                </div>
              ))
            ) : (
              <div className="ingredient-row">
                <div>
                  <div className="ingredient-name">
                    {calc.preferment.enabled ? 'Restliches Mehl' : 'Mehl'}
                  </div>
                  <div className="ingredient-sub">
                    {recipe.yeastType === 'sourdough'
                      ? `Gesamt inkl. Sauerteig: ${formatWeight(calc.totalFlourG)}`
                      : '100 % Basis'}
                  </div>
                </div>
                <div className="ingredient-amount">
                  {formatWeight(
                    calc.preferment.enabled || recipe.yeastType === 'sourdough'
                      ? calc.mainDough.flourG
                      : calc.totalFlourG,
                  )}
                </div>
              </div>
            )}

            <div className="ingredient-row">
              <div>
                <div className="ingredient-name">
                  {calc.preferment.enabled ? 'Restliches Wasser' : 'Wasser'}
                </div>
                <div className="ingredient-sub">
                  {recipe.hydrationPct} % Hydration{calc.kefirG > 0 ? ' inkl. Kefir' : ''}
                  {showPro ? ` · ca. ${waterTemp.waterTempC} °C` : ''}
                </div>
              </div>
              <div className="ingredient-amount">{formatWeight(calc.mainDough.waterG)}</div>
            </div>

            {calc.kefirG > 0 && (
              <div className="ingredient-row">
                <div>
                  <div className="ingredient-name">Kefir 🥛</div>
                  <div className="ingredient-sub">{recipe.kefirPct} % · zimmerwarm, ersetzt Wasser</div>
                </div>
                <div className="ingredient-amount">{formatWeight(calc.kefirG)}</div>
              </div>
            )}

            <div className="ingredient-row">
              <div>
                <div className="ingredient-name">Salz</div>
                <div className="ingredient-sub">{recipe.saltPct.toFixed(1)} %</div>
              </div>
              <div className="ingredient-amount">{formatWeight(calc.saltG)}</div>
            </div>

            {calc.oilG > 0 && (
              <div className="ingredient-row">
                <div>
                  <div className="ingredient-name">Olivenöl</div>
                  <div className="ingredient-sub">{recipe.oilPct.toFixed(1)} %</div>
                </div>
                <div className="ingredient-amount">{formatWeight(calc.oilG)}</div>
              </div>
            )}

            {calc.sugarG > 0 && (
              <div className="ingredient-row">
                <div>
                  <div className="ingredient-name">Zucker / Honig</div>
                  <div className="ingredient-sub">{recipe.sugarPct.toFixed(1)} %</div>
                </div>
                <div className="ingredient-amount">{formatWeight(calc.sugarG)}</div>
              </div>
            )}

            {(!calc.preferment.enabled || calc.mainDough.yeastG > 0.02) && (
              <div className="ingredient-row">
                <div>
                  <div className="ingredient-name">
                    {calc.preferment.enabled
                      ? `Rest-${getYeastLabel(recipe.yeastType)}`
                      : getYeastLabel(recipe.yeastType)}
                  </div>
                  <div className="ingredient-sub">
                    {calc.effectiveYeastPct} % ·{' '}
                    {recipe.autoYeast ? 'auto berechnet' : 'manuell'}
                  </div>
                </div>
                <div className="ingredient-amount">
                  {formatYeastWeight(
                    calc.preferment.enabled ? calc.mainDough.yeastG : calc.totalYeastG,
                    recipe.yeastType,
                  )}
                </div>
              </div>
            )}

            {recipe.yeastType !== 'sourdough' && (
              <div
                className="card-subtle"
                style={{
                  marginTop: 14,
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                }}
              >
                <Info size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--primary)' }} />
                <div>
                  Umrechnung gesamt:{' '}
                  <strong className="mono">
                    {formatYeastWeight(calc.freshYeastEquivG, 'fresh')}
                  </strong>{' '}
                  Frischhefe oder{' '}
                  <strong className="mono">
                    {formatYeastWeight(calc.dryYeastEquivG, 'dry')}
                  </strong>{' '}
                  Trockenhefe.
                  <br />
                  Mehl-Tipp: <strong>{recipe.flourRecommendation}</strong>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 16, padding: '12px 16px', fontSize: '0.96rem' }}
              onClick={onStartSchedule}
            >
              <CalendarClock size={18} />
              Backen planen
            </button>
          </div>
        </div>
      </div>

      <div className="calc-extra">
        <ShoppingCard
          recipe={recipe}
          calc={calc}
          customToppings={customToppings}
          onAddCustomTopping={onAddCustomTopping}
          onDeleteCustomTopping={onDeleteCustomTopping}
          onNotify={onNotify}
        />
      </div>

      <div className="mobile-cta">
        <div>
          <strong className="mono">{formatWeight(calc.totalDoughWeightG)} Teig</strong>
          <small>{formatDurationCompact(calc.totalDurationMinutes)} bis zur Pizza</small>
        </div>
        <button type="button" className="btn btn-primary" onClick={onStartSchedule}>
          <CalendarClock size={16} />
          Backen planen
        </button>
      </div>
    </div>
  );
};

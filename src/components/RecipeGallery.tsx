import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Clock,
  Download,
  Droplets,
  Flame,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PizzaRecipe } from '../types/pizza';
import { getTotalDurationMinutes } from '../utils/timeline';
import {
  formatDurationCompact,
  getRecipeEmoji,
  getStyleHue,
  matchesTimeFilter,
  type TimeFilter,
} from '../utils/ui';
import { normalizeRecipe } from '../utils/share';
import { PhaseBar } from './PhaseBar';

interface RecipeGalleryProps {
  recipes: PizzaRecipe[];
  selectedRecipeId: string;
  onSelectRecipe: (id: string) => void;
  onPlanRecipe: (id: string) => void;
  onCreateRecipe: () => void;
  onDeleteRecipe: (id: string) => void;
  onResetPresets: () => void;
  onImportRecipes: (imported: PizzaRecipe[]) => void;
  onNotify: (message: string) => void;
  onShareRecipe: (recipe: PizzaRecipe) => void;
}

type OvenFilter = 'all' | 'pizzaoven' | 'home';

const TIME_FILTERS: { value: TimeFilter; label: string; hint: string }[] = [
  { value: 'all', label: 'Alle', hint: '' },
  { value: 'today', label: '⚡ Heute noch', hint: 'bis 10 Std.' },
  { value: 'tomorrow', label: '🌙 Bis morgen', hint: '10–30 Std.' },
  { value: 'long', label: '⏳ Mit Vorlauf', hint: 'über 30 Std.' },
];

export const RecipeGallery: React.FC<RecipeGalleryProps> = ({
  recipes,
  selectedRecipeId,
  onSelectRecipe,
  onPlanRecipe,
  onCreateRecipe,
  onDeleteRecipe,
  onResetPresets,
  onImportRecipes,
  onNotify,
  onShareRecipe,
}) => {
  const [activeTag, setActiveTag] = useState<string>('Alle');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [ovenFilter, setOvenFilter] = useState<OvenFilter>('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const tags = useMemo(() => {
    const unique = Array.from(new Set(recipes.map((r) => r.styleTag)));
    return ['Alle', ...unique];
  }, [recipes]);

  const filtered = useMemo(
    () =>
      recipes.filter((r) => {
        if (activeTag !== 'Alle' && r.styleTag !== activeTag) return false;
        if (!matchesTimeFilter(getTotalDurationMinutes(r.steps), timeFilter)) return false;
        if (ovenFilter === 'pizzaoven' && r.ovenTempC < 380) return false;
        if (ovenFilter === 'home' && r.ovenTempC >= 380) return false;
        return true;
      }),
    [recipes, activeTag, timeFilter, ovenFilter],
  );

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(recipes, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'husopizza-rezepte.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error('Ungültiges Format');
        const valid = parsed
          .map((r) => normalizeRecipe(r))
          .filter((r): r is PizzaRecipe => r !== null);
        if (valid.length === 0) throw new Error('Keine gültigen Rezepte gefunden');
        onImportRecipes(valid);
        onNotify(`📥 ${valid.length} Rezept(e) importiert`);
      } catch {
        onNotify('Import fehlgeschlagen – bitte eine HusoPizza-JSON wählen');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setMenuOpen(false);
  };

  const resetFilters = () => {
    setActiveTag('Alle');
    setTimeFilter('all');
    setOvenFilter('all');
  };

  return (
    <div>
      <div className="gallery-hero">
        <div>
          <h1 className="section-title">Worauf hast du Lust? 🍕</h1>
          <p className="section-subtitle">
            Rezept wählen, Essenszeit festlegen – HusoPizza rechnet Zutaten & Zeiten aus und erinnert dich
            an jeden Handgriff.
          </p>
        </div>

        <div className="flex-wrap gallery-actions">
          <button type="button" className="btn btn-primary" onClick={onCreateRecipe}>
            <Plus size={16} />
            Eigenes Rezept
          </button>
          <div className="menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Weitere Aktionen"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <button type="button" role="menuitem" onClick={handleExport}>
                  <Download size={15} /> Rezepte exportieren
                </button>
                <button type="button" role="menuitem" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Rezepte importieren
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onResetPresets();
                    setMenuOpen(false);
                  }}
                >
                  <RotateCcw size={15} /> Standard-Rezepte zurücksetzen
                </button>
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      </div>

      <div className="filter-panel">
        <div className="filter-row">
          <span className="filter-label">Zeit</span>
          <div className="chip-row">
            {TIME_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`chip ${timeFilter === f.value ? 'active' : ''}`}
                onClick={() => setTimeFilter(f.value)}
                title={f.hint}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">Ofen</span>
          <div className="chip-row">
            {(
              [
                ['all', 'Egal'],
                ['pizzaoven', '🔥 Pizzaofen'],
                ['home', '🏠 Backofen'],
              ] as [OvenFilter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`chip ${ovenFilter === value ? 'active' : ''}`}
                onClick={() => setOvenFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">Stil</span>
          <div className="chip-row">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`chip ${activeTag === tag ? 'active' : ''}`}
                onClick={() => setActiveTag(tag)}
              >
                {tag === 'Alle' ? 'Alle' : `${getRecipeEmoji({ styleTag: tag })} ${tag}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontSize: 42, marginBottom: 8 }}>🤷</div>
          <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)' }}>Kein Rezept passt</h2>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 16px' }}>
            Probier einen anderen Filter – oder bau dir dein eigenes Rezept.
          </p>
          <button type="button" className="btn" onClick={resetFilters}>
            Filter zurücksetzen
          </button>
        </div>
      ) : (
        <div className="recipe-grid">
          {filtered.map((recipe) => {
            const totalMinutes = getTotalDurationMinutes(recipe.steps);
            const isSelected = recipe.id === selectedRecipeId;
            const hue = getStyleHue(recipe.styleTag);

            return (
              <article
                key={recipe.id}
                className={`recipe-card ${isSelected ? 'selected' : ''}`}
                style={{ '--card-hue': hue } as React.CSSProperties}
              >
                <button
                  type="button"
                  className="recipe-card-main"
                  onClick={() => onSelectRecipe(recipe.id)}
                  aria-label={`${recipe.name} öffnen`}
                >
                  <div className="recipe-card-head">
                    <span className="recipe-emoji" aria-hidden="true">
                      {getRecipeEmoji(recipe)}
                    </span>
                    <div className="flex-wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      <span className="tag tag-glass">{recipe.styleTag}</span>
                      {recipe.preferment.type !== 'none' &&
                        recipe.styleTag.toLowerCase() !== recipe.preferment.type && (
                        <span className="tag tag-glass">
                          {recipe.preferment.type === 'poolish' ? 'Poolish' : 'Biga'}
                        </span>
                      )}
                      {!recipe.isPreset && <span className="tag tag-glass">Eigenes</span>}
                    </div>
                  </div>

                  <div className="recipe-card-body">
                    <h2 className="recipe-card-title">{recipe.name}</h2>
                    <div className="recipe-card-sub">{recipe.subtitle}</div>
                    <p className="recipe-card-desc">{recipe.description}</p>

                    <PhaseBar steps={recipe.steps} />

                    <div className="recipe-metrics">
                      <div className="metric-box">
                        <span className="metric-label">Zeit</span>
                        <span className="metric-value mono">
                          <Clock size={13} style={{ color: 'var(--amber)' }} />
                          {formatDurationCompact(totalMinutes)}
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
                  </div>
                </button>

                <div className="recipe-card-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onPlanRecipe(recipe.id)}
                  >
                    <CalendarClock size={15} />
                    Backen planen
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onSelectRecipe(recipe.id)}>
                    <SlidersHorizontal size={14} />
                    Anpassen
                  </button>
                  <div className="card-icon-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    title="Rezept mit Freunden teilen"
                    aria-label="Rezept teilen"
                    onClick={() => onShareRecipe(recipe)}
                  >
                    <Share2 size={15} />
                  </button>
                  {!recipe.isPreset && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      title="Rezept löschen"
                      aria-label="Rezept löschen"
                      onClick={() => onDeleteRecipe(recipe.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

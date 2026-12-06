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
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BakeLogEntry, PizzaRecipe } from '../types/pizza';
import { parseImportPayload, type ParsedImport } from '../utils/storage';
import { getTotalDurationMinutes } from '../utils/timeline';
import {
  formatDurationCompact,
  getRecipeEmoji,
  getStyleHue,
  matchesTimeFilter,
  type TimeFilter,
} from '../utils/ui';
import { PhaseBar } from './PhaseBar';

interface RecipeGalleryProps {
  recipes: PizzaRecipe[];
  bakeLogs: BakeLogEntry[];
  selectedRecipeId: string;
  onSelectRecipe: (id: string) => void;
  onPlanRecipe: (id: string) => void;
  onCreateRecipe: () => void;
  onDeleteRecipe: (id: string) => void;
  onResetPresets: () => void;
  onExportFullBackup: () => void;
  onImportBackup: (imported: ParsedImport) => void;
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
  bakeLogs,
  selectedRecipeId,
  onSelectRecipe,
  onPlanRecipe,
  onCreateRecipe,
  onDeleteRecipe,
  onResetPresets,
  onExportFullBackup,
  onImportBackup,
  onNotify,
  onShareRecipe,
}) => {
  const [activeTag, setActiveTag] = useState<string>('Alle');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [ovenFilter, setOvenFilter] = useState<OvenFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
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

  const latestLogByRecipe = useMemo(() => {
    const map = new Map<string, BakeLogEntry>();
    for (const log of bakeLogs) {
      const existing = map.get(log.recipeId);
      if (!existing || log.date > existing.date) map.set(log.recipeId, log);
    }
    return map;
  }, [bakeLogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (activeTag !== 'Alle' && r.styleTag !== activeTag) return false;
      if (!matchesTimeFilter(getTotalDurationMinutes(r.steps), timeFilter)) return false;
      if (ovenFilter === 'pizzaoven' && r.ovenTempC < 380) return false;
      if (ovenFilter === 'home' && r.ovenTempC >= 380) return false;
      if (q) {
        const hay = `${r.name} ${r.subtitle} ${r.styleTag} ${r.description} ${r.flourRecommendation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recipes, activeTag, timeFilter, ovenFilter, searchQuery]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportPayload(JSON.parse(String(reader.result)));
        if (!parsed) throw new Error('Keine gültigen Daten gefunden');
        onImportBackup(parsed);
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
    setSearchQuery('');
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
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onExportFullBackup();
                    setMenuOpen(false);
                  }}
                >
                  <Download size={15} /> Voll-Backup exportieren
                </button>
                <button type="button" role="menuitem" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Backup / Rezepte importieren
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

      <div className="filter-panel compact-filter-panel">
        <div className="filter-toolbar">
          <div className="search-input-wrap" style={{ flex: 1 }}>
            <Search size={15} className="search-icon" />
            <input
              type="search"
              className="input search-input"
              placeholder="Rezept suchen (z. B. Biga, 72h, Pinsa)…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
          <button
            type="button"
            className={`btn btn-sm ${showMoreFilters || ovenFilter !== 'all' || activeTag !== 'Alle' ? 'btn-soft' : ''}`}
            onClick={() => setShowMoreFilters((v) => !v)}
            aria-expanded={showMoreFilters}
          >
            <SlidersHorizontal size={14} />
            Filter
            {(ovenFilter !== 'all' ? 1 : 0) + (activeTag !== 'Alle' ? 1 : 0) > 0 && (
              <span className="badge-dot" style={{ marginLeft: 2 }}>
                {(ovenFilter !== 'all' ? 1 : 0) + (activeTag !== 'Alle' ? 1 : 0)}
              </span>
            )}
          </button>
        </div>

        <div className="chip-row" style={{ marginBottom: 0 }}>
          {TIME_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`chip chip-sm ${timeFilter === f.value ? 'active' : ''}`}
              onClick={() => setTimeFilter(f.value)}
              title={f.hint}
            >
              {f.label}
            </button>
          ))}
        </div>

        {showMoreFilters && (
          <div className="filter-drawer">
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
                    className={`chip chip-sm ${ovenFilter === value ? 'active' : ''}`}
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
                    className={`chip chip-sm ${activeTag === tag ? 'active' : ''}`}
                    onClick={() => setActiveTag(tag)}
                  >
                    {tag === 'Alle' ? 'Alle' : `${getRecipeEmoji({ styleTag: tag })} ${tag}`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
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
            const lastLog = latestLogByRecipe.get(recipe.id);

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

                    {lastLog && (
                      <div className="recipe-log-pill">
                        <Star size={12} fill="currentColor" style={{ color: 'var(--amber)' }} />
                        <strong>{lastLog.rating}/5</strong>
                        <span>
                          {lastLog.tags[0] || lastLog.note || `${lastLog.hydrationPct} % Hydr.`}
                        </span>
                      </div>
                    )}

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

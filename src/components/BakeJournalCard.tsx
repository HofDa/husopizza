import React, { useMemo, useState } from 'react';
import { BookMarked, Check, Star, Trash2 } from 'lucide-react';
import type { BakeLogEntry, BakeSession } from '../types/pizza';

interface BakeJournalCardProps {
  session: BakeSession;
  logs: BakeLogEntry[];
  onSaveLog: (entry: BakeLogEntry) => void;
  onDeleteLog: (id: string) => void;
}

const QUICK_TAGS = [
  'Perfekter Rand',
  'Knuspriger Boden',
  'Luftig & leicht',
  'Nochmal so!',
  'Zu klebrig',
  'Etwas Übergare',
  'Etwas blass',
  'Mehr Salz',
];

export const BakeJournalCard: React.FC<BakeJournalCardProps> = ({
  session,
  logs,
  onSaveLog,
  onDeleteLog,
}) => {
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [savedJustNow, setSavedJustNow] = useState(false);

  const recipeLogs = useMemo(
    () =>
      logs
        .filter((l) => l.recipeId === session.recipeId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [logs, session.recipeId],
  );

  const alreadyLoggedForSession =
    savedJustNow || session.journalLogged || logs.some((l) => l.sessionId === session.id);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const entry: BakeLogEntry = {
      id: `log-${Date.now()}`,
      recipeId: session.recipeId,
      recipeName: session.recipeName,
      sessionId: session.id,
      date: new Date().toISOString(),
      rating,
      tags: selectedTags,
      note: note.trim(),
      hydrationPct: session.hydrationPct,
      ballCount: session.ballCount,
      ballWeightG: session.ballWeightG,
      ovenTempC: session.ovenTempC,
    };
    onSaveLog(entry);
    setSavedJustNow(true);
    setNote('');
    setSelectedTags([]);
  };

  return (
    <div className="card journal-card" style={{ marginBottom: 18 }}>
      <div className="flex-between" style={{ marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 7 }}>
          <BookMarked size={17} style={{ color: 'var(--primary)' }} />
          Backtagebuch – Wie war die Pizza?
        </div>
        {recipeLogs.length > 0 && (
          <span className="tag">{recipeLogs.length} {recipeLogs.length === 1 ? 'Eintrag' : 'Einträge'}</span>
        )}
      </div>

      {!alreadyLoggedForSession ? (
        <form onSubmit={handleSubmit}>
          <div className="star-row" role="radiogroup" aria-label="Bewertung">
            {([1, 2, 3, 4, 5] as const).map((star) => (
              <button
                key={star}
                type="button"
                className={`star-btn ${star <= rating ? 'filled' : ''}`}
                onClick={() => setRating(star)}
                aria-label={`${star} von 5 Sternen`}
              >
                <Star size={24} fill={star <= rating ? 'currentColor' : 'none'} />
              </button>
            ))}
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginLeft: 6 }}>
              {rating}/5 Sterne
            </span>
          </div>

          <div className="chip-row" style={{ margin: '10px 0' }}>
            {QUICK_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`chip chip-sm ${selectedTags.includes(tag) ? 'active' : ''}`}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="field" style={{ marginBottom: 10 }}>
            <input
              className="input"
              placeholder="Kurze Notiz fürs nächste Mal (z. B. 20 Min. länger Stückgare, Caputo Cuoco)…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-sm">
            <Check size={15} />
            Im Backtagebuch speichern
          </button>
        </form>
      ) : (
        <div style={{ fontSize: '0.85rem', color: 'var(--green)', fontWeight: 600, marginBottom: 8 }}>
          ✓ Für diesen Backplan im Tagebuch gespeichert – beim nächsten Mal siehst du deinen Tipp direkt am Rezept.
        </div>
      )}

      {recipeLogs.length > 0 && (
        <div className="journal-history">
          {recipeLogs.slice(0, 4).map((entry) => (
            <div key={entry.id} className="journal-entry">
              <div className="flex-between">
                <div className="flex-wrap" style={{ gap: 6 }}>
                  <span style={{ color: 'var(--amber)', fontWeight: 700, fontSize: '0.84rem' }}>
                    {'★'.repeat(entry.rating)}
                    {'☆'.repeat(5 - entry.rating)}
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>
                    {new Date(entry.date).toLocaleDateString('de-DE')} · {entry.hydrationPct} % Hydr. ·{' '}
                    {entry.ballCount}×{entry.ballWeightG} g
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  style={{ width: 26, height: 26 }}
                  onClick={() => onDeleteLog(entry.id)}
                  title="Eintrag löschen"
                  aria-label="Eintrag löschen"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              {entry.tags.length > 0 && (
                <div className="flex-wrap" style={{ gap: 4, marginTop: 4 }}>
                  {entry.tags.map((t) => (
                    <span key={t} className="tag" style={{ fontSize: '0.7rem' }}>
                      {t}
                    </span>
                  ))}
                </div>
              )}
              {entry.note && (
                <p style={{ margin: '5px 0 0', fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                  {entry.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

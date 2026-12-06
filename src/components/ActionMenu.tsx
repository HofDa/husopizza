import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

interface ActionMenuProps {
  label: string;
  children: (close: () => void) => React.ReactNode;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const MARGIN = 12;
const DESIRED_WIDTH = 252;

/**
 * Viewport-clamped popup menu ("•••") that never bleeds off left, right, top, or bottom edges
 * on phones, tablets, or desktops.
 */
export const ActionMenu: React.FC<ActionMenuProps> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const computeCoords = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(DESIRED_WIDTH, vw - MARGIN * 2);

    // Prefer right-aligned with trigger; if that overflows left, align left edge and clamp inside viewport
    let left = rect.right - width;
    if (left < MARGIN) left = rect.left;
    left = Math.max(MARGIN, Math.min(left, vw - width - MARGIN));

    const spaceBelow = vh - rect.bottom - MARGIN - 6;
    const spaceAbove = rect.top - MARGIN - 6;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUp) {
      setCoords({
        bottom: Math.max(MARGIN, vh - rect.top + 6),
        left,
        width,
        maxHeight: Math.max(120, spaceAbove),
      });
    } else {
      setCoords({
        top: Math.max(MARGIN, rect.bottom + 6),
        left,
        width,
        maxHeight: Math.max(120, spaceBelow),
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    computeCoords();

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReflow = () => computeCoords();

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [open, computeCoords]);

  const close = useCallback(() => setOpen(false), []);

  return (
    <div className="menu-wrap">
      <button
        ref={btnRef}
        type="button"
        className="btn btn-icon"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <MoreHorizontal size={18} />
      </button>

      {open && coords && (
        <div
          ref={menuRef}
          className="menu menu-fixed"
          role="menu"
          style={{
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            width: coords.width,
            maxHeight: coords.maxHeight,
          }}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
};

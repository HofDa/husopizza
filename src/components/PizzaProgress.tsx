import React from 'react';

interface PizzaProgressProps {
  total: number;
  done: number;
  size?: number;
}

function slicePath(cx: number, cy: number, r: number, start: number, end: number): string {
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy + r * Math.sin(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
}

/** A pizza that gets one more topped slice for every completed step. */
export const PizzaProgress: React.FC<PizzaProgressProps> = ({ total, done, size = 92 }) => {
  const n = Math.max(1, total);
  const c = 50;
  const r = 44;
  const slices = Array.from({ length: n }, (_, i) => {
    const start = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const end = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2;
    const mid = (start + end) / 2;
    return { i, start, end, mid };
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="pizza-progress"
      role="img"
      aria-label={`${done} von ${total} Schritten erledigt`}
    >
      {/* crust */}
      <circle cx={c} cy={c} r={48} fill="#e7b46a" stroke="#c98b3c" strokeWidth={2} />
      {slices.map(({ i, start, end, mid }) => {
        const isDone = i < done;
        const n1 = n === 1;
        return (
          <g key={i} className={isDone ? 'slice done' : 'slice'}>
            {n1 ? (
              <circle cx={c} cy={c} r={r - 2} fill={isDone ? '#d9442f' : '#f6e6c8'} />
            ) : (
              <path d={slicePath(c, c, r - 2, start, end)} fill={isDone ? '#d9442f' : '#f6e6c8'} />
            )}
            {isDone && (
              <>
                {/* cheese */}
                <circle cx={c + Math.cos(mid) * 26} cy={c + Math.sin(mid) * 26} r={7} fill="#fff3d6" />
                {/* basil */}
                <ellipse
                  cx={c + Math.cos(mid) * 14}
                  cy={c + Math.sin(mid) * 14}
                  rx={3.4}
                  ry={2}
                  fill="#3f8a3a"
                  transform={`rotate(${(mid * 180) / Math.PI} ${c + Math.cos(mid) * 14} ${c + Math.sin(mid) * 14})`}
                />
              </>
            )}
          </g>
        );
      })}
      {n > 1 &&
        slices.map(({ i, start }) => (
          <line
            key={`cut-${i}`}
            x1={c}
            y1={c}
            x2={c + Math.cos(start) * (r - 2)}
            y2={c + Math.sin(start) * (r - 2)}
            stroke="#c98b3c"
            strokeWidth={1.2}
          />
        ))}
    </svg>
  );
};

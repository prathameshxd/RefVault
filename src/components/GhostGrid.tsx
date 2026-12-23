import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMasonry } from '../hooks/useMasonry';

const GHOST_ITEMS = [
  { id: 'g1', ratio: 1.48 },
  { id: 'g2', ratio: 0.72 },
  { id: 'g3', ratio: 1.34 },
  { id: 'g4', ratio: 0.64 },
  { id: 'g5', ratio: 1.45 },
  { id: 'g6', ratio: 0.88 },
  { id: 'g7', ratio: 1.24 },
  { id: 'g8', ratio: 0.76 },
];

function GhostTile({ ratio, shimmer }: { ratio: number; shimmer: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty('--ratio', String(ratio));
  }, [ratio]);
  return <div ref={ref} className={`ghost-tile${shimmer ? ' is-shimmer' : ''}`} />;
}

export function GhostGrid({ shimmer = false }: { shimmer?: boolean }) {
  const { containerRef, columns } = useMasonry(GHOST_ITEMS, (g) => g.ratio);

  return (
    <div ref={containerRef} className="masonry-grid" aria-hidden="true">
      {columns.map((col, colIdx) => (
        <div key={colIdx} className="masonry-col">
          {col.map(({ item }) => (
            <GhostTile key={item.id} ratio={item.ratio} shimmer={shimmer} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Shows the shimmering ghost grid only after 150ms so fast responses do not flash. */
export function DelayedGhostLoading() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div aria-busy="true" aria-label="Loading references">
      <GhostGrid shimmer />
    </div>
  );
}

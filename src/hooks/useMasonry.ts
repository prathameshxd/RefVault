import { useEffect, useMemo, useRef, useState } from 'react';

export interface MasonryEntry<T> {
  item: T;
  index: number;
}

function getColumnCount(viewportWidth: number): number {
  if (viewportWidth >= 1680) return 5;
  if (viewportWidth >= 1280) return 4;
  if (viewportWidth >= 960) return 3;
  if (viewportWidth >= 600) return 2;
  return 1;
}

/**
 * Row-first shortest-column masonry layout.
 * Columns: 5 >=1680, 4 >=1280, 3 >=960, 2 >=600, else 1. Gap: 12px (8px <900px).
 */
export function useMasonry<T>(
  items: T[],
  getAspectRatio: (item: T) => number,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200,
  );

  useEffect(() => {
    const updateViewport = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const measure = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const columnCount = getColumnCount(viewportWidth);
  const gap = viewportWidth < 900 ? 8 : 12;

  const columns = useMemo(() => {
    const cols: Array<Array<MasonryEntry<T>>> = Array.from({ length: columnCount }, () => []);
    const heights = new Array<number>(columnCount).fill(0);
    const colWidth = Math.max(120, (containerWidth - gap * (columnCount - 1)) / columnCount);

    items.forEach((item, index) => {
      let shortest = 0;
      for (let c = 1; c < columnCount; c++) {
        if (heights[c] < heights[shortest]) shortest = c;
      }
      const ratio = Math.max(getAspectRatio(item) || 1.33, 0.5);
      cols[shortest].push({ item, index });
      heights[shortest] += colWidth / ratio + gap;
    });

    return cols;
  }, [items, getAspectRatio, columnCount, containerWidth, gap]);

  return { containerRef, columns, columnCount, gap };
}

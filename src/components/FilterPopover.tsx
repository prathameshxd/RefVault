import { useLayoutEffect, useRef } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { SlidersHorizontal } from 'lucide-react';
import { COLOR_DOT_SWATCH, COLOR_FAMILIES, type ColorFamily, type DateRangeFilter, type LibraryFiltersState } from '../lib/filters';

interface FilterPopoverProps {
  filters: LibraryFiltersState;
  activeCount: number;
  onFilter: (patch: Partial<LibraryFiltersState>) => void;
  onClearAll: () => void;
}

const PLATFORMS = [
  { id: 'all', label: 'Any' },
  { id: 'behance', label: 'Behance' },
  { id: 'dribbble', label: 'Dribbble' },
  { id: 'pinterest', label: 'Pinterest' },
  { id: 'web', label: 'Web' },
  { id: 'screenshot', label: 'Screenshot' },
];

const CATEGORIES = ['all', 'Landing', 'SaaS', 'Case Study', 'Other'] as const;

const VIEWPORTS = [
  { id: 'all', label: 'Any' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'square', label: 'Square' },
  { id: 'wide-banner', label: 'Wide' },
  { id: 'component', label: 'Component' },
];

const DATES: Array<{ id: DateRangeFilter; label: string }> = [
  { id: 'all', label: 'Any time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
];

const MODES = [
  { id: 'all', label: 'Any' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'mixed', label: 'Mixed' },
];

function HueDot({ family, active, onClick }: { family: ColorFamily; active: boolean; onClick: () => void }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty('--dot-color', COLOR_DOT_SWATCH[family]);
  }, [family]);

  return (
    <button
      type="button"
      className={`filter-hue-btn${active ? ' is-active' : ''}`}
      aria-label={active ? `Clear ${family} colour` : `Filter by ${family}`}
      aria-pressed={active}
      title={family}
      onClick={onClick}
    >
      <span ref={ref} className="filter-hue-dot" aria-hidden="true" />
    </button>
  );
}

/** Single "Filters" button opening a 360px surface-raised popover with zero native selects. */
export function FilterPopover({ filters, activeCount, onFilter, onClearAll }: FilterPopoverProps) {
  return (
    <DialogTrigger>
      <Button className={`btn filter-trigger${activeCount > 0 ? ' is-active' : ''}`}>
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span>{activeCount > 0 ? `Filters · ${activeCount}` : 'Filters'}</span>
      </Button>
      <Popover placement="bottom end" offset={8} className="filter-popover">
        <Dialog className="filter-dialog" aria-label="Filters">
          <div className="filter-section">
            <span className="filter-section-label">Colour</span>
            <div className="filter-hue-grid" role="group" aria-label="Hue">
              {COLOR_FAMILIES.map((family) => {
                const active = filters.color === family;
                return (
                  <HueDot
                    key={family}
                    family={family}
                    active={active}
                    onClick={() => onFilter({ color: active ? 'all' : family, swatchHex: '' })}
                  />
                );
              })}
            </div>
            <div className="filter-pill-row" role="group" aria-label="UI tone">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`filter-pill${filters.theme === m.id ? ' is-active' : ''}`}
                  onClick={() => onFilter({ theme: m.id })}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-section">
            <span className="filter-section-label">Source</span>
            <div className="filter-pill-row">
              {PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`filter-pill${filters.platform === p.id ? ' is-active' : ''}`}
                  onClick={() => onFilter({ platform: p.id })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-section">
            <span className="filter-section-label">Category</span>
            <div className="filter-pill-row">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-pill${filters.category === cat ? ' is-active' : ''}`}
                  onClick={() => onFilter({ category: cat })}
                >
                  {cat === 'all' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-section">
            <span className="filter-section-label">Screen type</span>
            <div className="filter-pill-row">
              {VIEWPORTS.map((vp) => {
                const active = (filters.viewport || 'all') === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    className={`filter-pill${active ? ' is-active' : ''}`}
                    onClick={() => onFilter({ viewport: vp.id })}
                  >
                    {vp.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="filter-section">
            <span className="filter-section-label">Date</span>
            <div className="filter-pill-row">
              {DATES.map((d) => {
                const active = (filters.date || 'all') === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`filter-pill${active ? ' is-active' : ''}`}
                    onClick={() => onFilter({ date: d.id })}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeCount > 0 && (
            <div className="filter-footer">
              <button type="button" className="text-link-btn" onClick={onClearAll}>
                Clear all filters
              </button>
            </div>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

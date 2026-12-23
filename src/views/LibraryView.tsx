import { useLayoutEffect, useMemo, useRef } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { Check, ChevronDown, X } from 'lucide-react';
import { DelayedGhostLoading } from '../components/GhostGrid';
import { ReferenceCard } from '../components/ReferenceCard';
import { useMasonry } from '../hooks/useMasonry';
import type { LibraryFiltersState } from '../lib/filters';
import { EmptyState } from '../components/EmptyState';
import type { ReferenceCategory, ReferenceItem, ScreenshotInboxItem, Workspace } from '../types';

interface LibraryViewProps {
  references: ReferenceItem[];
  allReferences: ReferenceItem[];
  total: number;
  onToast: (msg: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  search: string;
  onSearch: (value: string) => void;
  filters: LibraryFiltersState;
  onFilter: (patch: Partial<LibraryFiltersState>) => void;
  toSort: boolean;
  onToSort: (value: boolean) => void;
  inboxItems: ScreenshotInboxItem[];
  inboxExists: boolean;
  inboxDir: string;
  onRescan: () => void;
  workspaces: Workspace[];
  importing: boolean;
  selectedFiles: Set<string>;
  onSelectFile: (filename: string, selected: boolean) => void;
  onImport: (filenames: string[]) => void;
  importTarget: string;
  onImportTarget: (value: string) => void;
  autoSorting: boolean;
  onAutoSort: () => void;
  onOpenReference: (ref: ReferenceItem) => void;
  onAddReference: () => void;
}

const CATEGORIES: Array<'all' | ReferenceCategory> = ['all', 'Landing', 'SaaS', 'Case Study', 'Other'];

function SwatchChip({ hex, onClear }: { hex: string; onClear: () => void }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty('--swatch', hex);
  }, [hex]);

  return (
    <button type="button" className="swatch-filter-chip" onClick={onClear} title={`Clear ${hex}`}>
      <span ref={ref} className="swatch-filter-square" aria-hidden="true" />
      <span className="num">{hex}</span>
      <X size={12} aria-hidden="true" />
    </button>
  );
}

export function LibraryView({
  references,
  allReferences,
  total,
  onToast,
  loading,
  error,
  onRetry,
  search,
  onSearch,
  filters,
  onFilter,
  toSort,
  onToSort,
  inboxItems,
  inboxExists,
  inboxDir,
  onRescan,
  workspaces,
  importing,
  selectedFiles,
  onSelectFile,
  onImport,
  importTarget,
  onImportTarget,
  autoSorting,
  onAutoSort,
  onOpenReference,
  onAddReference,
}: LibraryViewProps) {
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const underlineRef = useRef<HTMLSpanElement | null>(null);

  const wsNameMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w.name])), [workspaces]);

  const { containerRef: masonryRef, columns } = useMasonry(references, (r) =>
    r.width > 0 && r.height > 0 ? r.width / r.height : 1.33,
  );

  const { containerRef: inboxMasonryRef, columns: inboxColumns } = useMasonry(inboxItems, () => 1.35);

  useLayoutEffect(() => {
    const listEl = tabListRef.current;
    const activeEl = tabRefs.current[filters.category];
    const barEl = underlineRef.current;
    if (!listEl || !activeEl || !barEl) return;
    const listBox = listEl.getBoundingClientRect();
    const activeBox = activeEl.getBoundingClientRect();
    barEl.style.setProperty('--tab-x', `${activeBox.left - listBox.left}px`);
    barEl.style.setProperty('--tab-w', `${activeBox.width}px`);
  }, [filters.category, allReferences.length, toSort]);

  const activeTokens: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.color !== 'all') {
    activeTokens.push({ key: 'color', label: `Colour: ${filters.color}`, clear: () => onFilter({ color: 'all' }) });
  }
  if (filters.theme !== 'all') {
    activeTokens.push({ key: 'theme', label: `Tone: ${filters.theme}`, clear: () => onFilter({ theme: 'all' }) });
  }
  if (filters.platform !== 'all') {
    activeTokens.push({ key: 'platform', label: `Source: ${filters.platform}`, clear: () => onFilter({ platform: 'all' }) });
  }
  if (filters.viewport && filters.viewport !== 'all') {
    activeTokens.push({ key: 'viewport', label: `Screen: ${filters.viewport}`, clear: () => onFilter({ viewport: 'all' }) });
  }
  if (filters.date && filters.date !== 'all') {
    activeTokens.push({ key: 'date', label: `Date: ${filters.date}`, clear: () => onFilter({ date: 'all' }) });
  }
  if (filters.tag !== 'all') {
    activeTokens.push({ key: 'tag', label: `#${filters.tag}`, clear: () => onFilter({ tag: 'all' }) });
  }
  if (search.trim()) {
    activeTokens.push({ key: 'search', label: `"${search.trim()}"`, clear: () => onSearch('') });
  }

  const anyActive = filters.category !== 'all' || Boolean(filters.swatchHex) || activeTokens.length > 0;

  function clearAllFilters() {
    onSearch('');
    onFilter({
      category: 'all',
      platform: 'all',
      theme: 'all',
      color: 'all',
      tag: 'all',
      viewport: 'all',
      date: 'all',
      swatchHex: '',
    });
  }

  const targetWsName =
    importTarget === 'auto'
      ? 'Auto-sort by category'
      : workspaces.find((w) => w.id === importTarget)?.name || 'Auto-sort';

  const pendingCount = inboxItems.filter((i) => !i.alreadyImported).length;
  const head = (
    <header className="page-head page-head-row">
      <div className="page-head-text">
        <h1 className="page-title">Library</h1>
        <p className="page-meta num">
          {allReferences.length} {allReferences.length === 1 ? 'reference' : 'references'}
          {pendingCount > 0 ? ` · ${pendingCount} to sort` : ''}
        </p>
      </div>
      <div className="segmented" role="radiogroup" aria-label="Library view">
        <button type="button" role="radio" aria-checked={!toSort} className="segmented-btn" onClick={() => onToSort(false)}>
          All references
        </button>
        <button type="button" role="radio" aria-checked={toSort} className="segmented-btn" onClick={() => onToSort(true)}>
          To sort{pendingCount > 0 ? <span className="segmented-count num">{pendingCount}</span> : null}
        </button>
      </div>
    </header>
  );

  if (toSort) {
    return (
      <div className="content-scroll page">
        {head}
        <div className="inbox-toolbar">
          <div>
            <p className="inbox-path num">{inboxExists ? inboxDir : 'Screenshots folder not found'}</p>
          </div>
          <div className="inbox-toolbar-actions">
            <button type="button" className="btn btn-sm" onClick={onRescan}>
              Rescan
            </button>
            <button type="button" className="btn btn-sm" onClick={onAutoSort} disabled={autoSorting}>
              {autoSorting ? 'Sorting...' : 'Auto-sort all'}
            </button>
          </div>
        </div>

        {!inboxExists ? (
          <EmptyState
            scene="folder"
            title="Can't find your screenshots folder"
            actions={
              <button type="button" className="btn" onClick={onRescan}>
                Rescan
              </button>
            }
          >
            Set the folder in Settings, then rescan.
          </EmptyState>
        ) : inboxItems.length === 0 ? (
          <EmptyState scene="tosort" title="All sorted">
            New screenshots from your folder land here. Enjoy the quiet.
          </EmptyState>
        ) : (
          <div ref={inboxMasonryRef} className="masonry-grid">
            {inboxColumns.map((col, colIdx) => (
              <div key={colIdx} className="masonry-col">
                {col.map(({ item }) => {
                  const isSelected = selectedFiles.has(item.filename);
                  return (
                    <button
                      key={item.filename}
                      type="button"
                      className={`inbox-tile${isSelected ? ' is-selected' : ''}${item.alreadyImported ? ' is-imported' : ''}`}
                      onClick={() => {
                        if (!item.alreadyImported) onSelectFile(item.filename, !isSelected);
                      }}
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? 'Deselect' : 'Select'} ${item.filename}`}
                    >
                      <img
                        src={`/api/screenshots/preview?file=${encodeURIComponent(item.filename)}`}
                        alt=""
                        loading="lazy"
                      />
                      <span className="inbox-check" aria-hidden="true">
                        {isSelected && <Check size={12} strokeWidth={2.5} />}
                      </span>
                      {item.alreadyImported && <span className="inbox-saved-tag">Saved</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {selectedFiles.size > 0 && (
          <div className="inbox-floating-bar" role="region" aria-label="Save selection">
            <DialogTrigger>
              <Button className="btn btn-sm inbox-ws-btn">
                <span>{targetWsName}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </Button>
              <Popover placement="top start" offset={8} className="move-popover">
                <Dialog className="move-dialog" aria-label="Save to project">
                  <button
                    type="button"
                    className={`move-option${importTarget === 'auto' ? ' is-current' : ''}`}
                    onClick={() => onImportTarget('auto')}
                  >
                    Auto-sort by category
                  </button>
                  {workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      className={`move-option${importTarget === ws.id ? ' is-current' : ''}`}
                      onClick={() => onImportTarget(ws.id)}
                    >
                      {ws.name}
                    </button>
                  ))}
                </Dialog>
              </Popover>
            </DialogTrigger>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={importing}
              onClick={() => onImport(Array.from(selectedFiles))}
            >
              {importing ? 'Saving...' : `Save ${selectedFiles.size} to library`}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="content-scroll page">
      {head}
      {/* Category text tabs with sliding 2px ink underline */}
      <div className="category-bar">
        <div ref={tabListRef} className="category-tabs" role="tablist" aria-label="Category filter">
          {CATEGORIES.map((category) => {
            const count =
              category === 'all'
                ? allReferences.length
                : allReferences.filter((r) => r.category === category).length;
            const active = filters.category === category;
            return (
              <button
                key={category}
                ref={(el) => {
                  tabRefs.current[category] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                className={`category-tab${active ? ' is-active' : ''}`}
                onClick={() => onFilter({ category })}
              >
                <span>{category === 'all' ? 'All' : category}</span>
                <span className="category-count num">{count}</span>
              </button>
            );
          })}
          <span ref={underlineRef} className="category-underline" aria-hidden="true" />
        </div>
      </div>

      {/* Pinned swatch + active filter tokens */}
      {(filters.swatchHex || activeTokens.length > 0) && (
        <div className="active-filters-bar">
          {filters.swatchHex && (
            <SwatchChip
              hex={filters.swatchHex}
              onClear={() => onFilter({ swatchHex: '' })}
            />
          )}
          {activeTokens.map((tok) => (
            <button key={tok.key} type="button" className="filter-token" onClick={tok.clear}>
              <span>{tok.label}</span>
              <X size={12} aria-hidden="true" />
            </button>
          ))}
          {anyActive && (
            <button type="button" className="text-link-btn" onClick={clearAllFilters}>
              Clear
            </button>
          )}
        </div>
      )}

      {error ? (
        <div className="empty-inline" role="alert">
          <span>{error}</span>
          <button type="button" className="text-link-btn" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : loading && references.length === 0 ? (
        <DelayedGhostLoading />
      ) : total === 0 ? (
        <EmptyState
          scene="library"
          title="Start your library"
          actions={
            <button type="button" className="btn btn-primary" onClick={onAddReference}>
              Add reference
            </button>
          }
        >
          Paste with Ctrl+V, drop files anywhere, or save from the browser extension.
        </EmptyState>
      ) : references.length === 0 ? (
        <div className="empty-inline">
          <span>
            {filters.category !== 'all'
              ? `Nothing in ${filters.category} yet`
              : 'Nothing matches these filters'}
          </span>
          <button type="button" className="text-link-btn" onClick={clearAllFilters}>
            Show all
          </button>
        </div>
      ) : (
        <div ref={masonryRef} className="masonry-grid">
          {columns.map((col, colIdx) => (
            <div key={colIdx} className="masonry-col">
              {col.map(({ item, index }) => (
                <ReferenceCard
                  key={item.id}
                  reference={item}
                  workspaceName={wsNameMap.get(item.workspaceId)}
                  index={index}
                  onOpen={() => onOpenReference(item)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

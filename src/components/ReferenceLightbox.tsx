import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { ArrowLeft, ArrowRight, ChevronDown, Copy, ExternalLink, Globe, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { ReferenceCategory, ReferenceItem, SourcePlatform, Workspace } from '../types';

const CATEGORIES: ReferenceCategory[] = ['Landing', 'SaaS', 'Case Study', 'Other'];
const PLATFORMS: Array<[SourcePlatform, string]> = [
  ['dribbble', 'Dribbble'],
  ['behance', 'Behance'],
  ['pinterest', 'Pinterest'],
  ['screenshot', 'Screenshot'],
  ['web', 'Web'],
  ['clipboard', 'Clipboard'],
];

interface ReferenceLightboxProps {
  reference: ReferenceItem;
  references?: ReferenceItem[];
  workspaces: Workspace[];
  onClose: () => void;
  onNavigate?: (ref: ReferenceItem) => void;
  onFilterColor?: (hex: string) => void;
  onUpdated: (ref: ReferenceItem) => void;
  onDeleted: (id: string) => void;
  onToast: (msg: string) => void;
}

function JoinedSwatch({
  hex,
  onFilterColor,
  onToast,
}: {
  hex: string;
  onFilterColor?: (hex: string) => void;
  onToast: (msg: string) => void;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [copied, setCopied] = useState(false);

  useLayoutEffect(() => {
    ref.current?.style.setProperty('--swatch', hex);
  }, [hex]);

  function handleClick() {
    navigator.clipboard.writeText(hex);
    setCopied(true);
    onToast(`Copied ${hex}.`);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className="lb-swatch-cell">
      <button
        ref={ref}
        type="button"
        className="lb-swatch-btn"
        onClick={handleClick}
        aria-label={`Copy ${hex}`}
        title={hex}
      >
        <span className="lb-swatch-hex num">{copied ? 'Copied' : hex}</span>
      </button>
      {onFilterColor && (
        <button
          type="button"
          className="lb-swatch-filter"
          onClick={() => onFilterColor(hex)}
          aria-label={`Filter library by ${hex}`}
          title={`Filter by ${hex}`}
        >
          Filter
        </button>
      )}
    </div>
  );
}

function hostFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function ReferenceLightbox({
  reference,
  references = [],
  workspaces,
  onClose,
  onNavigate,
  onFilterColor,
  onUpdated,
  onDeleted,
  onToast,
}: ReferenceLightboxProps) {
  const [sourceUrl, setSourceUrl] = useState(reference.sourceUrl ?? '');
  const [analyzing, setAnalyzing] = useState(false);
  const [title, setTitle] = useState(reference.title);
  const [tagsText, setTagsText] = useState(reference.tags.join(' · '));
  const [borrow, setBorrow] = useState(reference.whatToBorrow);
  const [avoid, setAvoid] = useState(reference.whatToAvoid);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [faviconBroken, setFaviconBroken] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Sync each field on its own: a save that returns while another field is being typed in must not wipe it.
  const savedTags = reference.tags.join(' · ');
  useEffect(() => setTitle(reference.title), [reference.id, reference.title]);
  useEffect(() => setTagsText(savedTags), [reference.id, savedTags]);
  useEffect(() => setBorrow(reference.whatToBorrow), [reference.id, reference.whatToBorrow]);
  useEffect(() => setAvoid(reference.whatToAvoid), [reference.id, reference.whatToAvoid]);
  useEffect(() => setSourceUrl(reference.sourceUrl ?? ''), [reference.id, reference.sourceUrl]);
  useEffect(() => {
    setConfirmDelete(false);
    setFaviconBroken(false);
  }, [reference.id, reference.sourceUrl]);

  useLayoutEffect(() => {
    imgRef.current?.style.setProperty('view-transition-name', `ref-${reference.id}`);
  }, [reference.id]);

  const currentIdx = references.findIndex((r) => r.id === reference.id);
  const prevRef = currentIdx > 0 ? references[currentIdx - 1] : null;
  const nextRef = currentIdx >= 0 && currentIdx < references.length - 1 ? references[currentIdx + 1] : null;

  const copyBrief = useCallback(async () => {
    try {
      const md = await api.getReferenceBriefMarkdown(reference.id);
      await navigator.clipboard.writeText(md);
      onToast('Copied design brief.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to copy brief.');
    }
  }, [reference.id, onToast]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isEditing) return;

      if (e.key === 'ArrowLeft' && prevRef && onNavigate) {
        e.preventDefault();
        onNavigate(prevRef);
      } else if (e.key === 'ArrowRight' && nextRef && onNavigate) {
        e.preventDefault();
        onNavigate(nextRef);
      } else if ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        void copyBrief();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, prevRef, nextRef, onNavigate, copyBrief]);

  async function savePatch(patch: Parameters<typeof api.updateReference>[1]) {
    try {
      const { reference: updated } = await api.updateReference(reference.id, patch);
      onUpdated(updated);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save changes.');
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    try {
      const { reference: updated } = await api.analyzeReference(reference.id);
      onUpdated(updated);
      onToast('Generated UI spec.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function commitTags() {
    const parsed = tagsText
      .split(/[·,]/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (parsed.join('|') === reference.tags.join('|')) return;
    await savePatch({ tags: parsed });
  }

  async function moveWorkspace(workspaceId: string) {
    if (workspaceId === reference.workspaceId) return;
    await savePatch({ workspaceId });
    const target = workspaces.find((w) => w.id === workspaceId);
    onToast(`Moved to ${target?.name ?? 'project'}.`);
  }

  async function handleDelete() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await api.deleteReference(reference.id);
      onToast('Deleted reference.');
      onDeleted(reference.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete reference.');
    }
  }

  const host = hostFromUrl(reference.sourceUrl);
  const currentWs = workspaces.find((w) => w.id === reference.workspaceId);
  const swatches = reference.colors.slice(0, 5);
  const spec = reference.aiAnalysis;
  const specRows = (
    [
      ['Summary', spec?.summary],
      ['Layout', spec?.layoutStructure],
      ['Type', spec?.typography],
    ] as Array<[string, string | undefined]>
  ).filter(([, text]) => Boolean(text));
  const dateLabel = new Date(reference.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={reference.title || `${reference.category} reference`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-stage">
        <div
          className="lightbox-canvas"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {prevRef && onNavigate && (
            <button
              type="button"
              className="lightbox-nav lightbox-nav-prev"
              onClick={() => onNavigate(prevRef)}
              aria-label="Previous reference"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          )}

          <img
            ref={imgRef}
            className="lightbox-img"
            src={`/vault/${reference.originalPath}`}
            alt={reference.title || `${reference.category} reference`}
          />

          {nextRef && onNavigate && (
            <button
              type="button"
              className="lightbox-nav lightbox-nav-next"
              onClick={() => onNavigate(nextRef)}
              aria-label="Next reference"
            >
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <aside className="lightbox-rail" aria-label="Details">
          <div className="lb-rail-top">
            <h2 className="lb-rail-title">Details</h2>
            <button type="button" className="lb-close" onClick={onClose} aria-label="Close">
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="lb-rail-body">
              <>
                <div className="lb-source-row">
                  {reference.sourceUrl && host ? (
                    <a
                      href={reference.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lb-source-link"
                    >
                      {!faviconBroken ? (
                        <img
                          className="lb-favicon"
                          src={`https://www.google.com/s2/favicons?domain=${host}&sz=32`}
                          alt=""
                          onError={() => setFaviconBroken(true)}
                        />
                      ) : (
                        <Globe size={14} aria-hidden="true" />
                      )}
                      <span>{host}</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="lb-source-static">{reference.sourcePlatform}</span>
                  )}
                  <span className="lb-date num">{dateLabel}</span>
                </div>

                <input
                  aria-label="Reference title"
                  className="lb-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => {
                    if (title.trim() !== reference.title) void savePatch({ title: title.trim() });
                  }}
                />

                {swatches.length > 0 && (
                  <div className="lb-section">
                    <span className="lb-label">Palette</span>
                    <div className="lb-palette-bar">
                      {swatches.map((s) => (
                        <JoinedSwatch
                          key={s.hex}
                          hex={s.hex}
                          onFilterColor={onFilterColor}
                          onToast={onToast}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="lb-section">
                  <label className="lb-label" htmlFor="lb-tags">
                    Tags
                  </label>
                  <input
                    id="lb-tags"
                    className="lb-inline-input"
                    placeholder="Add tags separated by ·"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    onBlur={() => void commitTags()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                  />
                </div>

                <div className="lb-section">
                  <label className="lb-label" htmlFor="lb-borrow">
                    What to borrow
                  </label>
                  <textarea
                    id="lb-borrow"
                    className="lb-inline-text"
                    rows={3}
                    placeholder="Spacing rhythm, typography contrast..."
                    value={borrow}
                    onChange={(e) => setBorrow(e.target.value)}
                    onBlur={() => {
                      if (borrow !== reference.whatToBorrow) void savePatch({ whatToBorrow: borrow });
                    }}
                  />
                </div>

                <div className="lb-section">
                  <label className="lb-label" htmlFor="lb-avoid">
                    What to avoid
                  </label>
                  <textarea
                    id="lb-avoid"
                    className="lb-inline-text"
                    rows={2}
                    placeholder="Notes on what does not fit..."
                    value={avoid}
                    onChange={(e) => setAvoid(e.target.value)}
                    onBlur={() => {
                      if (avoid !== reference.whatToAvoid) void savePatch({ whatToAvoid: avoid });
                    }}
                  />
                </div>

                <div className="lb-field-grid">
                  <div className="lb-section">
                    <label className="lb-label" htmlFor="lb-category">
                      Category
                    </label>
                    <select
                      id="lb-category"
                      className="select"
                      value={reference.category}
                      onChange={(e) => void savePatch({ category: e.target.value as ReferenceCategory })}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="lb-section">
                    <label className="lb-label" htmlFor="lb-platform">
                      Source
                    </label>
                    <select
                      id="lb-platform"
                      className="select"
                      value={reference.sourcePlatform}
                      onChange={(e) => void savePatch({ sourcePlatform: e.target.value as SourcePlatform })}
                    >
                      {PLATFORMS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="lb-section">
                  <label className="lb-label" htmlFor="lb-url">
                    Source link
                  </label>
                  <input
                    id="lb-url"
                    className="lb-inline-input"
                    type="url"
                    placeholder="https://"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    onBlur={() => {
                      if (sourceUrl.trim() !== (reference.sourceUrl ?? '')) void savePatch({ sourceUrl: sourceUrl.trim() || null });
                    }}
                  />
                </div>

                <div className="lb-section">
                  <div className="lb-spec-head">
                    <span className="lb-label">AI spec</span>
                    <button type="button" className="btn btn-sm" onClick={() => void handleAnalyze()} disabled={analyzing}>
                      <Sparkles size={13} aria-hidden="true" />
                      {analyzing ? 'Analyzing…' : reference.aiAnalysis ? 'Refresh' : 'Generate'}
                    </button>
                  </div>
                  {specRows.length > 0 ? (
                    <dl className="lb-spec">
                      {specRows.map(([label, text]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{text}</dd>
                        </div>
                      ))}
                      {reference.aiAnalysis?.cssTokensHint && (
                        <pre className="code-block">{reference.aiAnalysis.cssTokensHint}</pre>
                      )}
                    </dl>
                  ) : (
                    <p className="lb-spec-empty">No spec yet. Generate one with your own key in Settings, or ask your AI over MCP.</p>
                  )}
                </div>
              </>
          </div>

          <div className="lb-rail-footer">
            <button type="button" className="btn btn-primary lb-copy-btn" onClick={() => void copyBrief()}>
              <Copy size={14} aria-hidden="true" />
              <span>Copy brief</span>
            </button>

            <DialogTrigger>
              <Button className="btn lb-move-btn">
                <span>Move to</span>
                <ChevronDown size={13} aria-hidden="true" />
              </Button>
              <Popover placement="top end" offset={8} className="move-popover">
                <Dialog className="move-dialog" aria-label="Move to workspace">
                  {workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      className={`move-option${ws.id === reference.workspaceId ? ' is-current' : ''}`}
                      onClick={() => void moveWorkspace(ws.id)}
                    >
                      <span>{ws.name}</span>
                      {ws.id === currentWs?.id && <span className="num">Current</span>}
                    </button>
                  ))}
                </Dialog>
              </Popover>
            </DialogTrigger>

            <button
              type="button"
              className={`btn btn-ghost lb-delete-btn${confirmDelete ? ' is-confirm' : ''}`}
              onClick={() => void handleDelete()}
              aria-label={confirmDelete ? 'Confirm delete reference' : 'Delete reference'}
              title={confirmDelete ? 'Click again to delete' : 'Delete'}
            >
              <Trash2 size={14} aria-hidden="true" />
              {confirmDelete && <span>Delete?</span>}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

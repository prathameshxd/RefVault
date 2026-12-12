import { useState } from 'react';
import { Copy, ExternalLink, Sparkles, Trash2, X } from 'lucide-react';
import { useEscapeToClose } from '../useEscapeToClose';
import { api } from '../api';
import type { ReferenceCategory, ReferenceItem, SourcePlatform, Workspace } from '../types';

const CATEGORIES: ReferenceCategory[] = ['Landing', 'SaaS', 'Case Study', 'Other'];

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface ReferenceInspectorModalProps {
  reference: ReferenceItem;
  workspaces: Workspace[];
  onClose: () => void;
  onUpdated: (ref: ReferenceItem) => void;
  onDeleted: (id: string) => void;
  onToast: (msg: string) => void;
}

export function ReferenceInspectorModal({
  reference,
  workspaces,
  onClose,
  onUpdated,
  onDeleted,
  onToast,
}: ReferenceInspectorModalProps) {
  const backdropRef = useEscapeToClose(onClose);
  const [panelTab, setPanelTab] = useState<'overview' | 'details'>('overview');
  const [title, setTitle] = useState(reference.title);
  const [workspaceId, setWorkspaceId] = useState(reference.workspaceId);
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>(reference.sourcePlatform);
  const [sourceUrl, setSourceUrl] = useState(reference.sourceUrl || '');
  const [category, setCategory] = useState<ReferenceCategory>(reference.category);
  const [tagsText, setTagsText] = useState(reference.tags.join(', '));
  const [whatToBorrow, setWhatToBorrow] = useState(reference.whatToBorrow);
  const [whatToAvoid, setWhatToAvoid] = useState(reference.whatToAvoid);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await api.updateReference(reference.id, {
        title,
        workspaceId,
        sourcePlatform,
        sourceUrl: sourceUrl.trim() || null,
        category,
        tags: tagsText,
        whatToBorrow,
        whatToAvoid,
      });
      onUpdated(res.reference);
      onToast('Saved changes.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAnalyze() {
    setAnalyzing(true);
    try {
      const res = await api.analyzeReference(reference.id);
      onUpdated(res.reference);
      onToast('Generated UI spec.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCopyBrief() {
    try {
      const md = await api.getReferenceBriefMarkdown(reference.id);
      await navigator.clipboard.writeText(md);
      onToast('Copied reference brief.');
    } catch {
      onToast('Could not copy brief.');
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this reference from RefVault permanently?')) return;
    try {
      await api.deleteReference(reference.id);
      onDeleted(reference.id);
      onToast('Deleted reference.');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="modal-backdrop" ref={backdropRef} onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
            <h2 className="modal-title">Reference Inspector</h2>
            <span className="meta-chip">
              {reference.width}×{reference.height}
            </span>
            <span className="tag-chip cat-pill">{category}</span>
            <span className="tag-chip">{reference.themeMode}</span>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
            <button type="button" className="btn btn-sm" onClick={handleCopyBrief}>
              <Copy size={13} aria-hidden="true" /> Copy Brief
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="inspector-grid">
            {/* Left stage: Visual + Color DNA */}
            <div className="inspector-stage">
              <div className="inspector-frame">
                <img src={`/vault/${reference.originalPath}`} alt="Design reference preview" />
              </div>

              {reference.colors.length > 0 && (
                <div>
                  <span className="field-label">Palette</span>
                  <div className="swatch-grid">
                    {reference.colors.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        className="swatch-chip"
                        title={`${c.role} (${c.percent}%)`}
                        onClick={() => {
                          navigator.clipboard.writeText(c.hex);
                          onToast(`Copied ${c.hex}`);
                        }}
                      >
                        <span className="swatch-dot" style={{ background: c.hex }} aria-hidden="true" />
                        <span>{c.hex}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right panel: Progressive disclosure tabs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              <div className="tabs" role="tablist" aria-label="Inspector sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === 'overview'}
                  className={`tab-btn ${panelTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setPanelTab('overview')}
                >
                  Overview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelTab === 'details'}
                  className={`tab-btn ${panelTab === 'details' ? 'active' : ''}`}
                  onClick={() => setPanelTab('details')}
                >
                  Details
                </button>
              </div>

              {panelTab === 'overview' ? (
                <>
                  <div>
                    <span className="field-label">Category</span>
                    <div className="segmented-tabs" style={{ width: '100%', flexWrap: 'wrap' }}>
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`seg-btn ${category === c ? 'active' : ''}`}
                          style={{ flex: '1 1 auto', justifyContent: 'center' }}
                          onClick={() => setCategory(c)}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="insp-ws">Workspace</label>
                    <select
                      id="insp-ws"
                      className="select"
                      value={workspaceId}
                      onChange={(e) => setWorkspaceId(e.target.value)}
                    >
                      {workspaces.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="insp-borrow">What to borrow</label>
                    <textarea
                      id="insp-borrow"
                      className="textarea"
                      placeholder="Layout rhythm, typography scale, spacing..."
                      value={whatToBorrow}
                      onChange={(e) => setWhatToBorrow(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="field-label" htmlFor="insp-tags">Tags</label>
                    <input
                      id="insp-tags"
                      className="input"
                      placeholder="bento, pricing, hero"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                    />
                  </div>

                  <div className="modal-well">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-xs)' }}>
                      <span className="field-label" style={{ margin: 0 }}>
                        AI UI Spec
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={handleAnalyze}
                        disabled={analyzing}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        {analyzing
                          ? 'Analyzing...'
                          : reference.aiAnalysis
                            ? 'Refresh'
                            : 'Generate'}
                      </button>
                    </div>

                    {reference.aiAnalysis ? (
                      <div className="spec-rows">
                        {reference.aiAnalysis.summary && (
                          <div>
                            <strong>Summary:</strong> {reference.aiAnalysis.summary}
                          </div>
                        )}
                        {reference.aiAnalysis.layoutStructure && (
                          <div>
                            <strong>Layout:</strong> {reference.aiAnalysis.layoutStructure}
                          </div>
                        )}
                        {reference.aiAnalysis.typography && (
                          <div>
                            <strong>Type:</strong> {reference.aiAnalysis.typography}
                          </div>
                        )}
                        {reference.aiAnalysis.cssTokensHint && (
                          <div className="code-block">{reference.aiAnalysis.cssTokensHint}</div>
                        )}
                      </div>
                    ) : (
                      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)' }}>
                        No cached spec yet. Generate one with a key in Settings or via MCP.
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="field-label" htmlFor="insp-title">Internal label (hidden in grid)</label>
                    <input
                      id="insp-title"
                      className="input"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-xs)' }}>
                    <div>
                      <label className="field-label" htmlFor="insp-source">Source</label>
                      <select
                        id="insp-source"
                        className="select"
                        value={sourcePlatform}
                        onChange={(e) => setSourcePlatform(e.target.value as SourcePlatform)}
                      >
                        <option value="dribbble">Dribbble</option>
                        <option value="behance">Behance</option>
                        <option value="pinterest">Pinterest</option>
                        <option value="screenshot">Screenshot</option>
                        <option value="web">Web</option>
                        <option value="clipboard">Clipboard</option>
                      </select>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="insp-url">Source URL</label>
                      <div style={{ display: 'flex', gap: 'var(--space-2xs)' }}>
                        <input
                          id="insp-url"
                          className="input"
                          placeholder="https://..."
                          value={sourceUrl}
                          onChange={(e) => setSourceUrl(e.target.value)}
                        />
                        {sourceUrl && (
                          <a
                            className="btn btn-icon"
                            href={sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Open source URL"
                            aria-label="Open source URL"
                          >
                            <ExternalLink size={15} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="insp-avoid">What to avoid</label>
                    <textarea
                      id="insp-avoid"
                      className="textarea"
                      placeholder="Heavy shadows, low-contrast muted text..."
                      value={whatToAvoid}
                      onChange={(e) => setWhatToAvoid(e.target.value)}
                    />
                  </div>

                  <div className="modal-well">
                    <span className="field-label" style={{ margin: 0 }}>Storage</span>
                    <div className="meta-inline">
                      <span className="meta-chip">{reference.id}</span>
                      <span className="meta-chip">
                        Original {formatKb(reference.originalSizeBytes)}
                      </span>
                      <span className="meta-chip">AI WebP {formatKb(reference.aiSizeBytes)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
          <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

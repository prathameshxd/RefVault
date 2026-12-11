import { useState } from 'react';
import { Copy, ExternalLink, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { ReferenceCategory, ReferenceItem, SourcePlatform, Workspace } from '../types';

const CATEGORIES: ReferenceCategory[] = [
  'Landing Page',
  'Dashboard',
  'Mobile App',
  'Component',
  'Design System',
  'Typography',
  'Illustration',
  'Other',
];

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

  const savingsPct =
    reference.originalSizeBytes > 0
      ? Math.max(0, Math.round((1 - reference.aiSizeBytes / reference.originalSizeBytes) * 100))
      : 0;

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
      onToast('Saved reference details.');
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
      onToast('Cached UI Craft Spec generated!');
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
      onToast('Copied token-smart reference brief for Claude!');
    } catch {
      onToast('Could not copy brief.');
    }
  }

  async function handleDelete() {
    if (!confirm(`Delete "${reference.title}" from RefVault permanently?`)) return;
    try {
      await api.deleteReference(reference.id);
      onDeleted(reference.id);
      onToast('Deleted from RefVault.');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{reference.title}</h2>
            <div className="stats-strip" style={{ marginTop: 6 }}>
              <span className="stat-pill">ID: {reference.id}</span>
              <span className="stat-pill">
                {reference.width}×{reference.height} · {reference.viewportType}
              </span>
              <span className="stat-pill">Theme: {reference.themeMode}</span>
              <span className="stat-pill" style={{ color: 'var(--sage)' }}>
                AI WebP: {formatKb(reference.aiSizeBytes)} ({savingsPct}% smaller than {formatKb(reference.originalSizeBytes)})
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="btn" onClick={handleCopyBrief}>
              <Copy size={14} /> Copy Claude Brief
            </button>
            <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div className="inspector-grid">
            {/* Left column: Image + Color DNA + Cached AI Spec */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  background: '#090a0d',
                  borderRadius: 12,
                  border: '1px solid var(--border-hairline)',
                  overflow: 'hidden',
                }}
              >
                <img
                  src={`/vault/${reference.originalPath}`}
                  alt={reference.title}
                  style={{ display: 'block', width: '100%', maxHeight: 440, objectFit: 'contain' }}
                />
              </div>

              <div>
                <span className="field-label">Extracted Color DNA (click to copy hex)</span>
                <div className="swatch-grid">
                  {reference.colors.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      className="swatch-chip"
                      onClick={() => {
                        navigator.clipboard.writeText(c.hex);
                        onToast(`Copied ${c.hex}`);
                      }}
                    >
                      <span className="swatch-dot" style={{ background: c.hex }} />
                      <span>{c.hex}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{c.role}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="spec-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="field-label" style={{ margin: 0 }}>
                    Cached UI Craft Spec (0 image tokens for future chats)
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={handleAnalyze}
                    disabled={analyzing}
                  >
                    <Sparkles size={13} />
                    {analyzing ? 'Analyzing...' : reference.aiAnalysis ? 'Re-Analyze' : 'Analyze with AI'}
                  </button>
                </div>

                {reference.aiAnalysis ? (
                  <>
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
                        <strong>Typography:</strong> {reference.aiAnalysis.typography}
                      </div>
                    )}
                    {reference.aiAnalysis.colorUsage && (
                      <div>
                        <strong>Colors:</strong> {reference.aiAnalysis.colorUsage}
                      </div>
                    )}
                    {reference.aiAnalysis.spacingAndRhythm && (
                      <div>
                        <strong>Spacing:</strong> {reference.aiAnalysis.spacingAndRhythm}
                      </div>
                    )}
                    {reference.aiAnalysis.cssTokensHint && (
                      <div className="code-block" style={{ padding: 8 }}>
                        {reference.aiAnalysis.cssTokensHint}
                      </div>
                    )}
                  </>
                ) : (
                  <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                    No cached AI spec yet. Either configure an API key in Settings and click{' '}
                    <strong>Analyze with AI</strong>, or let Claude inspect it once via MCP — Claude can
                    save its breakdown right back here automatically.
                  </p>
                )}
              </div>
            </div>

            {/* Right column: Editable Design Notes & Organization */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="field-label">Title</label>
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Workspace</label>
                  <select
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
                  <label className="field-label">Category</label>
                  <select
                    className="select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ReferenceCategory)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Source Platform</label>
                  <select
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
                  <label className="field-label">Source URL</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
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
                        title="Open source"
                      >
                        <ExternalLink size={15} />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="field-label">UI Pattern Tags (comma separated)</label>
                <input
                  className="input"
                  placeholder="bento-grid, sticky-header, glassmorphism"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                />
              </div>

              <div>
                <label className="field-label">What to Borrow (Claude reads this first!)</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 96 }}
                  placeholder="Describe the exact layout rhythm, typography contrast, card styling, or UX flow you want Claude to adopt..."
                  value={whatToBorrow}
                  onChange={(e) => setWhatToBorrow(e.target.value)}
                />
              </div>

              <div>
                <label className="field-label">What to Avoid (Optional)</label>
                <textarea
                  className="textarea"
                  placeholder="e.g. Don't copy the heavy drop shadows or multi-color gradients."
                  value={whatToAvoid}
                  onChange={(e) => setWhatToAvoid(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: '#e67c73' }}
            onClick={handleDelete}
          >
            <Trash2 size={14} /> Delete Reference
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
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

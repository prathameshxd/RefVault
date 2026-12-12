import { useState, type FormEvent } from 'react';
import { ImagePlus, Link2, Upload, X } from 'lucide-react';
import { useEscapeToClose } from '../useEscapeToClose';
import { api } from '../api';
import type { ReferenceCategory, ReferenceItem, SourcePlatform, Workspace } from '../types';

const CATEGORY_OPTIONS: Array<'auto' | ReferenceCategory> = [
  'auto',
  'Landing',
  'SaaS',
  'Case Study',
  'Other',
];

interface CaptureModalProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onClose: () => void;
  onCaptured: (items: ReferenceItem[]) => void;
  onToast: (msg: string) => void;
}

export function CaptureModal({
  workspaces,
  activeWorkspaceId,
  onClose,
  onCaptured,
  onToast,
}: CaptureModalProps) {
  const backdropRef = useEscapeToClose(onClose);
  const defaultWs =
    activeWorkspaceId !== 'all' && activeWorkspaceId !== 'inbox' ? activeWorkspaceId : 'auto';

  const [mode, setMode] = useState<'files' | 'url'>('files');
  const [files, setFiles] = useState<File[]>([]);
  const [imageUrl, setImageUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [workspaceId, setWorkspaceId] = useState(defaultWs);
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>('dribbble');
  const [category, setCategory] = useState<'auto' | ReferenceCategory>('auto');
  const [tags, setTags] = useState('');
  const [whatToBorrow, setWhatToBorrow] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'files') {
        if (files.length === 0) {
          onToast('Pick at least one image file first.');
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        for (const f of files) fd.append('files', f);
        fd.append('workspaceId', workspaceId);
        fd.append('sourcePlatform', sourcePlatform);
        fd.append('category', category);
        if (sourceUrl.trim()) fd.append('sourceUrl', sourceUrl.trim());
        if (tags.trim()) fd.append('tags', tags.trim());
        if (whatToBorrow.trim()) fd.append('whatToBorrow', whatToBorrow.trim());
        const res = await api.uploadFiles(fd);
        onCaptured(res.references);
        const cats = Array.from(new Set(res.references.map((r) => r.category))).join(', ');
        onToast(`Saved ${res.references.length} reference(s) (${cats}).`);
        onClose();
      } else {
        if (!imageUrl.trim()) {
          onToast('Paste a direct image URL.');
          setSubmitting(false);
          return;
        }
        const res = await api.captureJson({
          imageUrl: imageUrl.trim(),
          sourceUrl: sourceUrl.trim() || imageUrl.trim(),
          workspaceId,
          category,
          tags,
          whatToBorrow,
        });
        onCaptured([res.reference]);
        onToast(`Saved reference (${res.reference.category}).`);
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" ref={backdropRef} onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add Design Reference</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="tabs" role="tablist" aria-label="Capture method">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'files'}
                className={`tab-btn ${mode === 'files' ? 'active' : ''}`}
                onClick={() => setMode('files')}
              >
                <Upload size={14} aria-hidden="true" />
                Upload Files
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'url'}
                className={`tab-btn ${mode === 'url' ? 'active' : ''}`}
                onClick={() => setMode('url')}
              >
                <Link2 size={14} aria-hidden="true" />
                Image URL
              </button>
            </div>

            {mode === 'files' ? (
              <div>
                <label className="field-label" htmlFor="cap-files">
                  Images (or press Ctrl+V anywhere in RefVault)
                </label>
                <input
                  id="cap-files"
                  type="file"
                  accept="image/*"
                  multiple
                  className="input"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
                <div className="field-helper">
                  {files.length > 0
                    ? `${files.length} file(s) ready, auto-filtered on save.`
                    : 'PNG, JPG, or WebP.'}
                </div>
              </div>
            ) : (
              <div>
                <label className="field-label" htmlFor="cap-url">Direct Image URL</label>
                <input
                  id="cap-url"
                  className="input"
                  placeholder="https://cdn.dribbble.com/..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
              <div>
                <label className="field-label" htmlFor="cap-ws">Workspace</label>
                <select
                  id="cap-ws"
                  className="select"
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
                >
                  <option value="auto">Auto-sort by category</option>
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="cap-cat">Category</label>
                <select
                  id="cap-cat"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as 'auto' | ReferenceCategory)}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c === 'auto' ? 'Auto-detect (Landing, SaaS, Case Study, Other)' : c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
              <div>
                <label className="field-label" htmlFor="cap-source">Source</label>
                <select
                  id="cap-source"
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
                <label className="field-label" htmlFor="cap-src-url">Source URL (optional)</label>
                <input
                  id="cap-src-url"
                  className="input"
                  placeholder="https://dribbble.com/shots/..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="cap-tags">Tags (comma separated)</label>
              <input
                id="cap-tags"
                className="input"
                placeholder="bento, pricing, hero"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="cap-borrow">What to borrow (optional)</label>
              <textarea
                id="cap-borrow"
                className="textarea"
                placeholder="Hairline card borders, type contrast, compact spacing"
                value={whatToBorrow}
                onChange={(e) => setWhatToBorrow(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <ImagePlus size={15} aria-hidden="true" />
              {submitting ? 'Saving...' : 'Save to Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

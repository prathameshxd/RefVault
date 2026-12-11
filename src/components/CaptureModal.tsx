import { useState, type FormEvent } from 'react';
import { ImagePlus, Link2, Upload, X } from 'lucide-react';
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
  const defaultWs =
    activeWorkspaceId !== 'all' && activeWorkspaceId !== 'inbox'
      ? activeWorkspaceId
      : workspaces[0]?.id || '';

  const [mode, setMode] = useState<'files' | 'url'>('files');
  const [files, setFiles] = useState<File[]>([]);
  const [imageUrl, setImageUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [title, setTitle] = useState('');
  const [workspaceId, setWorkspaceId] = useState(defaultWs);
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>('dribbble');
  const [category, setCategory] = useState<ReferenceCategory>('Other');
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
        if (title.trim()) fd.append('title', title.trim());
        if (tags.trim()) fd.append('tags', tags.trim());
        if (whatToBorrow.trim()) fd.append('whatToBorrow', whatToBorrow.trim());
        const res = await api.uploadFiles(fd);
        onCaptured(res.references);
        onToast(`Saved ${res.references.length} reference(s) permanently to RefVault.`);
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
          title: title.trim() || undefined,
          workspaceId,
          category,
          tags,
          whatToBorrow,
        });
        onCaptured([res.reference]);
        onToast('Captured image into RefVault.');
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Add Design Reference</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${mode === 'files' ? 'active' : ''}`}
                onClick={() => setMode('files')}
              >
                <Upload size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Upload Files
              </button>
              <button
                type="button"
                className={`tab-btn ${mode === 'url' ? 'active' : ''}`}
                onClick={() => setMode('url')}
              >
                <Link2 size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Image URL
              </button>
            </div>

            {mode === 'files' ? (
              <div>
                <label className="field-label">Images (or just press Ctrl+V anywhere in RefVault)</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="input"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
                {files.length > 0 && (
                  <p style={{ fontSize: 12, color: 'var(--sage)', margin: '6px 0 0' }}>
                    {files.length} file(s) ready — originals will be copied into your RefVault folder.
                  </p>
                )}
              </div>
            ) : (
              <div>
                <label className="field-label">Direct Image URL (PNG / JPG / WebP)</label>
                <input
                  className="input"
                  placeholder="https://cdn.dribbble.com/userupload/..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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
                <label className="field-label">Source Link (Optional)</label>
                <input
                  className="input"
                  placeholder="https://dribbble.com/shots/..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label className="field-label">Title (Optional)</label>
                <input
                  className="input"
                  placeholder="e.g. Linear Dark Bento Pricing"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Tags (comma separated)</label>
                <input
                  className="input"
                  placeholder="bento-grid, editorial, pricing, dark"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="field-label">What should Claude borrow from this?</label>
              <textarea
                className="textarea"
                placeholder="e.g. Borrow the 1px hairline card borders, serif display headline, and muted slate subtext. Ignore the stock illustration."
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
              <ImagePlus size={15} />
              {submitting ? 'Saving to Vault...' : 'Save to Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

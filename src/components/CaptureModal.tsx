import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from 'react';
import { ChevronDown, ImagePlus, Link2, Puzzle, X } from 'lucide-react';
import { SpotIcon } from './SpotIcon';
import { api } from '../api';
import { DialogFrame } from '../ui/DialogFrame';
import type { ReferenceCategory, ReferenceItem, SourcePlatform, Workspace } from '../types';

const CATEGORY_OPTIONS: Array<'auto' | ReferenceCategory> = ['auto', 'Landing', 'SaaS', 'Case Study', 'Other'];

interface CaptureModalProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onClose: () => void;
  onCaptured: (items: ReferenceItem[]) => void;
  onToast: (msg: string) => void;
}

function looksLikeUrl(value: string): boolean {
  return /^https?:\/\/\S+\.\S+/i.test(value.trim());
}

/** Add reference: drop, browse or paste images, or paste one image link. Extras stay folded. */
export function CaptureModal({ workspaces, activeWorkspaceId, onClose, onCaptured, onToast }: CaptureModalProps) {
  const defaultWs = activeWorkspaceId !== 'all' && activeWorkspaceId !== 'inbox' ? activeWorkspaceId : 'auto';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [urlPreviewOk, setUrlPreviewOk] = useState(true);
  const [workspaceId, setWorkspaceId] = useState(defaultWs);
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>('web');
  const [sourceUrl, setSourceUrl] = useState('');
  const [category, setCategory] = useState<'auto' | ReferenceCategory>('auto');
  const [tags, setTags] = useState('');
  const [whatToBorrow, setWhatToBorrow] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const hasUrl = looksLikeUrl(imageUrl);
  const count = files.length + (hasUrl && files.length === 0 ? 1 : 0);

  function addFiles(list: FileList | File[]) {
    const images = Array.from(list).filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) {
      setError('Those files are not images. Use PNG, JPG, WebP or GIF.');
      return;
    }
    setError(null);
    setFiles((prev) => [...prev, ...images]);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }

  function onPaste(e: ClipboardEvent) {
    const pasted = Array.from(e.clipboardData.files);
    if (pasted.length) {
      e.preventDefault();
      addFiles(pasted);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (files.length === 0 && !hasUrl) {
      setError('Add an image, or paste a link to one.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (files.length > 0) {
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
        onToast(`Saved ${res.references.length} ${res.references.length === 1 ? 'reference' : 'references'}.`);
      } else {
        const res = await api.captureJson({
          imageUrl: imageUrl.trim(),
          sourceUrl: sourceUrl.trim() || imageUrl.trim(),
          workspaceId,
          category,
          tags,
          whatToBorrow,
        });
        onCaptured([res.reference]);
        onToast('Saved 1 reference.');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <DialogFrame title="Add reference" onClose={onClose}>
      <form onSubmit={handleSubmit} onPaste={onPaste}>
        <div className="modal-body capture">
          <div
            className={`dropzone${dragging ? ' is-dragging' : ''}${files.length ? ' has-files' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            {files.length === 0 ? (
              <button type="button" className="dropzone-empty" onClick={() => inputRef.current?.click()}>
                <span className="dropzone-icon" aria-hidden="true">
                  <SpotIcon name="frame" size={44} />
                </span>
                <span className="dropzone-title">Drop images here</span>
                <span className="dropzone-sub">
                  or <span className="dropzone-link">browse</span>, or paste with <kbd className="kbd">Ctrl V</kbd>
                </span>
              </button>
            ) : (
              <ul className="dropzone-thumbs" aria-label="Images to save">
                {previews.map((p, i) => (
                  <li key={p.url} className="dropzone-thumb">
                    <img src={p.url} alt={p.file.name} />
                    <button
                      type="button"
                      className="dropzone-remove"
                      aria-label={`Remove ${p.file.name}`}
                      onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className="dropzone-more" onClick={() => inputRef.current?.click()} aria-label="Add more images">
                    <ImagePlus size={18} aria-hidden="true" />
                  </button>
                </li>
              </ul>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {files.length === 0 && (
            <div className="capture-url">
              <Link2 size={15} aria-hidden="true" />
              <input
                className="capture-url-input"
                aria-label="Image link"
                placeholder="Or paste an image link"
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setUrlPreviewOk(true);
                }}
              />
              {hasUrl && urlPreviewOk && (
                <img className="capture-url-preview" src={imageUrl.trim()} alt="" onError={() => setUrlPreviewOk(false)} />
              )}
            </div>
          )}

          <div className="capture-dest">
            <label className="field-label" htmlFor="cap-ws">
              Save to
            </label>
            <select id="cap-ws" className="select" value={workspaceId} onChange={(e) => setWorkspaceId(e.target.value)}>
              <option value="auto">Sort automatically</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <details className="capture-more">
            <summary>
              Add details <span className="capture-more-hint">source, tags, notes</span>
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="capture-more-body">
              <div className="field-row-2">
                <div>
                  <label className="field-label" htmlFor="cap-src-url">
                    Source link
                  </label>
                  <input id="cap-src-url" className="input" placeholder="https://dribbble.com/shots/…" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="cap-source">
                    Found on
                  </label>
                  <select id="cap-source" className="select" value={sourcePlatform} onChange={(e) => setSourcePlatform(e.target.value as SourcePlatform)}>
                    <option value="web">The web</option>
                    <option value="dribbble">Dribbble</option>
                    <option value="behance">Behance</option>
                    <option value="pinterest">Pinterest</option>
                    <option value="screenshot">Screenshot</option>
                    <option value="clipboard">Clipboard</option>
                  </select>
                </div>
              </div>
              <div className="field-row-2">
                <div>
                  <label className="field-label" htmlFor="cap-tags">
                    Tags
                  </label>
                  <input id="cap-tags" className="input" placeholder="bento, pricing, hero" value={tags} onChange={(e) => setTags(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="cap-cat">
                    Category
                  </label>
                  <select id="cap-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value as 'auto' | ReferenceCategory)}>
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c === 'auto' ? 'Detect automatically' : c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label" htmlFor="cap-borrow">
                  What to borrow
                </label>
                <textarea
                  id="cap-borrow"
                  className="textarea"
                  rows={2}
                  placeholder="Hairline borders, tight type, compact spacing"
                  value={whatToBorrow}
                  onChange={(e) => setWhatToBorrow(e.target.value)}
                />
              </div>
            </div>
          </details>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="modal-footer capture-footer">
          <details className="capture-ext">
            <summary>
              <Puzzle size={14} aria-hidden="true" /> Save from your browser
            </summary>
            <ol className="capture-ext-steps">
              <li>
                Open <code>chrome://extensions</code> (or Edge, Brave).
              </li>
              <li>Turn on Developer mode.</li>
              <li>
                Choose Load unpacked and pick the <code>extension</code> folder.
              </li>
            </ol>
          </details>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : count > 1 ? `Save ${count} references` : 'Save reference'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  CheckCircle2,
  FolderPlus,
  ImagePlus,
  Inbox,
  Layers,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
} from 'lucide-react';
import { api } from './api';
import { CaptureModal } from './components/CaptureModal';
import { ReferenceInspectorModal } from './components/ReferenceInspectorModal';
import { SettingsModal } from './components/SettingsModal';
import { ShareModal } from './components/ShareModal';
import type { ReferenceItem, ScreenshotInboxItem, Workspace } from './types';

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [activeView, setActiveView] = useState<string>('all'); // 'all' | 'inbox' | workspaceId
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [themeFilter, setThemeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [inboxDir, setInboxDir] = useState('');
  const [inboxExists, setInboxExists] = useState(true);
  const [inboxItems, setInboxItems] = useState<ScreenshotInboxItem[]>([]);
  const [selectedInboxFiles, setSelectedInboxFiles] = useState<Set<string>>(new Set());
  const [inboxTargetWs, setInboxTargetWs] = useState('');
  const [importingInbox, setImportingInbox] = useState(false);

  const [selectedRef, setSelectedRef] = useState<ReferenceItem | null>(null);
  const [showCapture, setShowCapture] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewWorkspace, setShowNewWorkspace] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsDirection, setNewWsDirection] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadWorkspaces = useCallback(async () => {
    const { workspaces: list } = await api.listWorkspaces();
    setWorkspaces(list);
    if (!inboxTargetWs && list[0]) {
      setInboxTargetWs(list[0].id);
    }
    return list;
  }, [inboxTargetWs]);

  const loadReferences = useCallback(async () => {
    const wsParam = activeView === 'all' || activeView === 'inbox' ? 'all' : activeView;
    const { references: list } = await api.listReferences({
      workspaceId: wsParam,
      platform: platformFilter,
      themeMode: themeFilter,
      category: categoryFilter,
      query: search,
    });
    setReferences(list);
  }, [activeView, platformFilter, themeFilter, categoryFilter, search]);

  const loadScreenshots = useCallback(async () => {
    try {
      const data = await api.listScreenshots();
      setInboxDir(data.dir);
      setInboxExists(data.exists);
      setInboxItems(data.items);
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    loadWorkspaces();
    loadScreenshots();
  }, [loadWorkspaces, loadScreenshots]);

  useEffect(() => {
    if (activeView !== 'inbox') {
      loadReferences();
    }
  }, [activeView, loadReferences]);

  const targetUploadWorkspaceId = useMemo(() => {
    if (activeView !== 'all' && activeView !== 'inbox') return activeView;
    return workspaces[0]?.id || '';
  }, [activeView, workspaces]);

  const uploadImagesDirectly = useCallback(
    async (files: File[], platform: 'clipboard' | 'screenshot' = 'screenshot') => {
      const images = files.filter((f) => f.type.startsWith('image/'));
      if (images.length === 0) return;
      const fd = new FormData();
      for (const img of images) fd.append('files', img);
      if (targetUploadWorkspaceId) fd.append('workspaceId', targetUploadWorkspaceId);
      fd.append('sourcePlatform', platform);
      try {
        const res = await api.uploadFiles(fd);
        toast(`Saved ${res.references.length} pasted/dropped image(s) to RefVault!`);
        await Promise.all([loadReferences(), loadWorkspaces()]);
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Upload failed.');
      }
    },
    [targetUploadWorkspaceId, loadReferences, loadWorkspaces, toast],
  );

  // Global Ctrl+V clipboard image paste
  useEffect(() => {
    function handlePaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = item.type.split('/')[1] || 'png';
            imageFiles.push(new File([blob], `clipboard-${Date.now()}.${ext}`, { type: item.type }));
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        uploadImagesDirectly(imageFiles, 'clipboard');
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [uploadImagesDirectly]);

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      uploadImagesDirectly(files, 'screenshot');
    }
  }

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    try {
      const { workspace } = await api.createWorkspace({
        name: newWsName,
        designDirection: newWsDirection,
      });
      setNewWsName('');
      setNewWsDirection('');
      setShowNewWorkspace(false);
      await loadWorkspaces();
      setActiveView(workspace.id);
      toast(`Created workspace "${workspace.name}".`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create workspace.');
    }
  }

  async function importScreenshots(filenames: string[]) {
    if (filenames.length === 0) return;
    setImportingInbox(true);
    try {
      const wsId = inboxTargetWs || workspaces[0]?.id;
      const { imported } = await api.importScreenshots({
        filenames,
        workspaceId: wsId,
      });
      toast(`Copied ${imported.length} screenshot(s) safely into RefVault!`);
      setSelectedInboxFiles(new Set());
      await Promise.all([loadScreenshots(), loadWorkspaces(), loadReferences()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingInbox(false);
    }
  }

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeView) || null,
    [workspaces, activeView],
  );

  const shareWorkspace = activeWorkspace || workspaces[0] || null;
  const totalRefsCount = useMemo(
    () => workspaces.reduce((sum, w) => sum + (w.referenceCount ?? 0), 0),
    [workspaces],
  );
  const unimportedCount = useMemo(
    () => inboxItems.filter((item) => !item.alreadyImported).length,
    [inboxItems],
  );

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <span className="brand-title">RefVault</span>
            <span className="brand-tag">Atelier</span>
          </div>
        </div>

        <button
          className={`nav-btn ${activeView === 'all' ? 'active' : ''}`}
          onClick={() => setActiveView('all')}
        >
          <span className="nav-btn-left">
            <Layers size={15} />
            <span>All References</span>
          </span>
          <span className="count-pill">{totalRefsCount}</span>
        </button>

        <button
          className={`nav-btn ${activeView === 'inbox' ? 'active' : ''}`}
          onClick={() => {
            setActiveView('inbox');
            loadScreenshots();
          }}
        >
          <span className="nav-btn-left">
            <Inbox size={15} />
            <span>Screenshots Inbox</span>
          </span>
          <span className={`count-pill ${unimportedCount > 0 ? 'alert' : ''}`}>
            {unimportedCount}
          </span>
        </button>

        <div className="nav-section-label">
          <span>Workspaces</span>
          <button
            className="btn btn-ghost btn-icon"
            style={{ padding: 3 }}
            title="New workspace"
            onClick={() => setShowNewWorkspace(true)}
          >
            <FolderPlus size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              className={`nav-btn ${activeView === ws.id ? 'active' : ''}`}
              onClick={() => setActiveView(ws.id)}
            >
              <span className="nav-btn-left">
                <span className="ws-dot" style={{ background: ws.accentColor }} />
                <span>{ws.name}</span>
              </span>
              <span className="count-pill">{ws.referenceCount ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="paste-hint">
          Press <kbd>Ctrl</kbd>+<kbd>V</kbd> or drag images anywhere to copy them straight into{' '}
          <strong>{activeWorkspace ? activeWorkspace.name : workspaces[0]?.name}</strong>.
        </div>

        <div className="sidebar-footer">
          <button className="nav-btn" onClick={() => setShowSettings(true)}>
            <span className="nav-btn-left">
              <Settings size={15} />
              <span>Vault &amp; Watcher Settings</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-area">
        <header className="topbar">
          <div className="workspace-header-info">
            <h1 className="workspace-title">
              {activeView === 'inbox'
                ? 'Windows Screenshots Inbox'
                : activeWorkspace
                  ? activeWorkspace.name
                  : 'All Design References'}
            </h1>
            <p className="workspace-subtitle">
              {activeView === 'inbox'
                ? `Watching ${inboxDir} — copy keepers into your vault so you can clean your OS folder freely.`
                : activeWorkspace?.designDirection ||
                  activeWorkspace?.description ||
                  'Permanent local vault with extracted color DNA & token-smart Claude MCP specs.'}
            </p>
          </div>

          <div className="topbar-actions">
            {shareWorkspace && (
              <button className="btn" onClick={() => setShowShare(true)}>
                <Share2 size={15} />
                Share with Claude
              </button>
            )}
            <button className="btn btn-primary" onClick={() => setShowCapture(true)}>
              <ImagePlus size={15} />
              Add Reference
            </button>
          </div>
        </header>

        {activeView !== 'inbox' ? (
          <>
            {/* Filter bar */}
            <div className="filter-bar">
              <div className="search-box">
                <Search size={15} />
                <input
                  className="search-input"
                  placeholder="Search titles, tags, 'what to borrow', UI specs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="select-pill"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
              >
                <option value="all">All Sources</option>
                <option value="behance">Behance</option>
                <option value="dribbble">Dribbble</option>
                <option value="pinterest">Pinterest</option>
                <option value="screenshot">Screenshot</option>
                <option value="clipboard">Clipboard</option>
                <option value="web">Web</option>
              </select>

              <select
                className="select-pill"
                value={themeFilter}
                onChange={(e) => setThemeFilter(e.target.value)}
              >
                <option value="all">All Themes</option>
                <option value="light">Light UI</option>
                <option value="dark">Dark UI</option>
                <option value="mixed">Mixed</option>
              </select>

              <select
                className="select-pill"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                <option value="Landing Page">Landing Page</option>
                <option value="Dashboard">Dashboard</option>
                <option value="Mobile App">Mobile App</option>
                <option value="Component">Component</option>
                <option value="Design System">Design System</option>
                <option value="Typography">Typography</option>
                <option value="Illustration">Illustration</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Masonry Vault */}
            <div className="content-scroll">
              {references.length === 0 ? (
                <div className="empty-state">
                  <Sparkles size={28} style={{ color: 'var(--accent)' }} />
                  <h3>Your vault is ready for inspiration</h3>
                  <p>
                    Drag &amp; drop screenshots, press <strong>Ctrl+V</strong> with a copied image,
                    capture directly from Behance/Dribbble/Pinterest with the extension, or import
                    from your <strong>Screenshots Inbox</strong>.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                    <button className="btn btn-primary" onClick={() => setShowCapture(true)}>
                      <ImagePlus size={15} /> Add First Reference
                    </button>
                    <button className="btn" onClick={() => setActiveView('inbox')}>
                      <Inbox size={15} /> Check Screenshots Inbox
                    </button>
                  </div>
                </div>
              ) : (
                <div className="masonry-grid">
                  {references.map((ref) => (
                    <article
                      key={ref.id}
                      className="ref-card"
                      onClick={() => setSelectedRef(ref)}
                    >
                      <div className="ref-thumb-wrap">
                        <img
                          className="ref-thumb"
                          src={`/vault/${ref.thumbPath}`}
                          alt={ref.title}
                          loading="lazy"
                        />
                        <div className="ref-badges-top">
                          <span className="badge">{ref.sourcePlatform}</span>
                          {ref.aiAnalysis && (
                            <span className="badge cached">Spec Cached</span>
                          )}
                        </div>
                        {ref.colors.length > 0 && (
                          <div className="color-dna-strip" title="Extracted Color DNA">
                            {ref.colors.map((c) => (
                              <div
                                key={c.hex}
                                style={{
                                  backgroundColor: c.hex,
                                  flexGrow: Math.max(1, c.percent),
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="ref-card-body">
                        <h3 className="ref-card-title">{ref.title}</h3>
                        {ref.whatToBorrow && (
                          <p className="ref-card-note">{ref.whatToBorrow}</p>
                        )}
                        <div className="ref-card-meta">
                          <span className="tag-chip">{ref.category}</span>
                          {ref.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="tag-chip">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Screenshots Inbox View */
          <div className="content-scroll">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 18,
                padding: '12px 16px',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Import into:</span>
                <select
                  className="select-pill"
                  value={inboxTargetWs}
                  onChange={(e) => setInboxTargetWs(e.target.value)}
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button className="btn" onClick={loadScreenshots}>
                  <RefreshCw size={14} /> Rescan Folder
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {selectedInboxFiles.size > 0 && (
                  <button
                    className="btn btn-primary"
                    disabled={importingInbox}
                    onClick={() => importScreenshots(Array.from(selectedInboxFiles))}
                  >
                    Save Selected ({selectedInboxFiles.size}) to Vault
                  </button>
                )}
              </div>
            </div>

            {!inboxExists ? (
              <div className="empty-state">
                <h3>Screenshots folder not found</h3>
                <p>
                  Couldn&apos;t find <code>{inboxDir}</code>. Update the folder path in Vault
                  Settings to point at your Windows Screenshots folder.
                </p>
                <button className="btn btn-primary" onClick={() => setShowSettings(true)}>
                  Configure Folder Path
                </button>
              </div>
            ) : inboxItems.length === 0 ? (
              <div className="empty-state">
                <h3>Inbox is spotless</h3>
                <p>No image files found in <code>{inboxDir}</code> right now.</p>
              </div>
            ) : (
              <div className="inbox-grid">
                {inboxItems.map((item) => {
                  const isSelected = selectedInboxFiles.has(item.filename);
                  return (
                    <div
                      key={item.filename}
                      className={`inbox-card ${isSelected ? 'selected' : ''}`}
                    >
                      <img
                        className="inbox-preview"
                        src={`/api/screenshots/preview?file=${encodeURIComponent(item.filename)}`}
                        alt={item.filename}
                        loading="lazy"
                      />
                      <div className="inbox-body">
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.filename}
                        >
                          {item.filename}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {Math.round(item.sizeBytes / 1024)} KB ·{' '}
                          {new Date(item.modifiedAt).toLocaleDateString()}
                        </div>
                        <div
                          style={{
                            marginTop: 'auto',
                            paddingTop: 6,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: 12,
                              color: 'var(--text-secondary)',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                const next = new Set(selectedInboxFiles);
                                if (e.target.checked) next.add(item.filename);
                                else next.delete(item.filename);
                                setSelectedInboxFiles(next);
                              }}
                            />
                            Select
                          </label>

                          {item.alreadyImported ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 12,
                                color: 'var(--sage)',
                              }}
                            >
                              <CheckCircle2 size={14} /> Vaulted
                            </span>
                          ) : (
                            <button
                              className="btn btn-primary"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              disabled={importingInbox}
                              onClick={() => importScreenshots([item.filename])}
                            >
                              Save to Vault
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-box">
            <ImagePlus size={36} style={{ color: 'var(--accent)', marginBottom: 10 }} />
            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, margin: '0 0 6px' }}>
              Drop images to copy into RefVault
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              Stored safely in your local vault — safe even if you delete the original later.
            </p>
          </div>
        </div>
      )}

      {/* New Workspace Modal */}
      {showNewWorkspace && (
        <div className="modal-backdrop" onClick={() => setShowNewWorkspace(false)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">New Design Workspace</h2>
            </div>
            <form onSubmit={handleCreateWorkspace}>
              <div className="modal-body">
                <div>
                  <label className="field-label">Workspace Name</label>
                  <input
                    className="input"
                    autoFocus
                    placeholder="e.g. Fintech Mobile App"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Aesthetic Direction (helps Claude design better)</label>
                  <textarea
                    className="textarea"
                    placeholder="e.g. Crisp warm light surfaces, tabular numbers, tactile bottom sheets, restrained coral CTA."
                    value={newWsDirection}
                    onChange={(e) => setNewWsDirection(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowNewWorkspace(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCapture && (
        <CaptureModal
          workspaces={workspaces}
          activeWorkspaceId={activeView}
          onClose={() => setShowCapture(false)}
          onCaptured={() => {
            loadReferences();
            loadWorkspaces();
          }}
          onToast={toast}
        />
      )}

      {selectedRef && (
        <ReferenceInspectorModal
          reference={selectedRef}
          workspaces={workspaces}
          onClose={() => setSelectedRef(null)}
          onUpdated={(updated) => {
            setSelectedRef(updated);
            loadReferences();
            loadWorkspaces();
          }}
          onDeleted={() => {
            setSelectedRef(null);
            loadReferences();
            loadWorkspaces();
          }}
          onToast={toast}
        />
      )}

      {showShare && shareWorkspace && (
        <ShareModal
          workspace={shareWorkspace}
          onClose={() => setShowShare(false)}
          onToast={toast}
        />
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onSaved={() => loadScreenshots()}
          onToast={toast}
        />
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}

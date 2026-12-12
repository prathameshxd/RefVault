import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  CheckCircle2,
  FolderPlus,
  ImagePlus,
  Inbox,
  Layers,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Wand2,
  X,
} from 'lucide-react';
import { api } from './api';
import { CaptureModal } from './components/CaptureModal';
import { ReferenceInspectorModal } from './components/ReferenceInspectorModal';
import { SettingsModal } from './components/SettingsModal';
import { ShareModal } from './components/ShareModal';
import { useEscapeToClose } from './useEscapeToClose';
import type { ReferenceCategory, ReferenceItem, ScreenshotInboxItem, Workspace } from './types';

const CATEGORY_TABS: Array<{ value: 'all' | ReferenceCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'Landing', label: 'Landing' },
  { value: 'SaaS', label: 'SaaS' },
  { value: 'Case Study', label: 'Case Study' },
  { value: 'Other', label: 'Other' },
];

function readInitialUrlFilter(key: string, fallback: string): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(key) || fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [refsError, setRefsError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<string>(() => readInitialUrlFilter('view', 'all'));
  const [search, setSearch] = useState(() => readInitialUrlFilter('q', ''));
  const [platformFilter, setPlatformFilter] = useState(() => readInitialUrlFilter('source', 'all'));
  const [themeFilter, setThemeFilter] = useState(() => readInitialUrlFilter('ui', 'all'));
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReferenceCategory>(() => {
    const raw = readInitialUrlFilter('category', 'all');
    return raw === 'Landing' || raw === 'SaaS' || raw === 'Case Study' || raw === 'Other'
      ? raw
      : 'all';
  });

  const [colorMode, setColorMode] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.mode === 'light' ? 'light' : 'dark',
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [inboxDir, setInboxDir] = useState('');
  const [inboxExists, setInboxExists] = useState(true);
  const [inboxItems, setInboxItems] = useState<ScreenshotInboxItem[]>([]);
  const [selectedInboxFiles, setSelectedInboxFiles] = useState<Set<string>>(new Set());
  const [inboxTargetWs, setInboxTargetWs] = useState('auto');
  const [importingInbox, setImportingInbox] = useState(false);
  const [autoSorting, setAutoSorting] = useState(false);

  const [selectedRef, setSelectedRef] = useState<ReferenceItem | null>(null);
  const [showCapture, setShowCapture] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewWorkspace, setShowNewWorkspace] = useState(false);
  const newWorkspaceRef = useEscapeToClose(() => setShowNewWorkspace(false));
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

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.mode = next;
      try {
        localStorage.setItem('refvault-theme', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Persist active filter state in the URL
  useEffect(() => {
    try {
      const qs = new URLSearchParams();
      if (activeView !== 'all') qs.set('view', activeView);
      if (categoryFilter !== 'all') qs.set('category', categoryFilter);
      if (platformFilter !== 'all') qs.set('source', platformFilter);
      if (themeFilter !== 'all') qs.set('ui', themeFilter);
      if (search.trim()) qs.set('q', search.trim());
      const nextUrl = qs.toString() ? `?${qs.toString()}` : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // ignore history errors
    }
  }, [activeView, categoryFilter, platformFilter, themeFilter, search]);

  const loadWorkspaces = useCallback(async () => {
    const { workspaces: list } = await api.listWorkspaces();
    setWorkspaces(list);
    return list;
  }, []);

  const loadReferences = useCallback(async () => {
    setLoadingRefs(true);
    setRefsError(null);
    try {
      const wsParam = activeView === 'all' || activeView === 'inbox' ? 'all' : activeView;
      // Load workspace references without category filter so tab counts remain accurate
      const { references: list } = await api.listReferences({
        workspaceId: wsParam,
        platform: platformFilter,
        themeMode: themeFilter,
        query: search,
      });
      setReferences(list);
    } catch (err) {
      setRefsError(err instanceof Error ? err.message : 'Could not load references.');
    } finally {
      setLoadingRefs(false);
    }
  }, [activeView, platformFilter, themeFilter, search]);

  const loadScreenshots = useCallback(async () => {
    try {
      const data = await api.listScreenshots();
      setInboxDir(data.dir);
      setInboxExists(data.exists);
      setInboxItems(data.items);
    } catch {
      // ignore initial inbox scan errors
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

  // Live updates via SSE (extension captures appear instantly without refresh) + focus sync
  const syncAllRef = useRef<() => void>(() => {});
  syncAllRef.current = () => {
    loadWorkspaces();
    if (activeView === 'inbox') {
      loadScreenshots();
    } else {
      loadReferences();
    }
  };

  useEffect(() => {
    const triggerSync = () => syncAllRef.current();

    const es = new EventSource('/api/events');
    es.addEventListener('vault-updated', (event) => {
      triggerSync();
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as {
          reason?: string;
          category?: string;
        };
        if (data.reason === 'capture') {
          toast(`Captured (${data.category || 'Auto'}) from browser extension.`);
        }
      } catch {
        // ignore parse errors
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };
    window.addEventListener('focus', triggerSync);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      es.close();
      window.removeEventListener('focus', triggerSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [toast]);

  const targetUploadWorkspaceId = useMemo(() => {
    if (activeView !== 'all' && activeView !== 'inbox') return activeView;
    return 'auto';
  }, [activeView]);

  const uploadImagesDirectly = useCallback(
    async (files: File[], platform: 'clipboard' | 'screenshot' = 'screenshot') => {
      const images = files.filter((f) => f.type.startsWith('image/'));
      if (images.length === 0) return;
      const fd = new FormData();
      for (const img of images) fd.append('files', img);
      fd.append('workspaceId', targetUploadWorkspaceId);
      fd.append('category', 'auto');
      fd.append('sourcePlatform', platform);
      try {
        const res = await api.uploadFiles(fd);
        const cats = Array.from(new Set(res.references.map((r) => r.category))).join(', ');
        toast(`Saved ${res.references.length} image(s) · Auto-filtered: ${cats}`);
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
      const { imported } = await api.importScreenshots({
        filenames,
        workspaceId: inboxTargetWs || 'auto',
        category: 'auto',
      });
      toast(`Imported and auto-filtered ${imported.length} screenshot(s).`);
      setSelectedInboxFiles(new Set());
      await Promise.all([loadScreenshots(), loadWorkspaces(), loadReferences()]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingInbox(false);
    }
  }

  async function handleAutoSortAll() {
    setAutoSorting(true);
    try {
      const { updated } = await api.autoClassify(true);
      await Promise.all([loadReferences(), loadWorkspaces()]);
      toast(updated > 0 ? `Auto-filtered ${updated} reference(s).` : 'All references are already sorted.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Auto-sort failed.');
    } finally {
      setAutoSorting(false);
    }
  }

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | ReferenceCategory, number> = {
      all: references.length,
      Landing: 0,
      SaaS: 0,
      'Case Study': 0,
      Other: 0,
    };
    for (const ref of references) {
      counts[ref.category] = (counts[ref.category] ?? 0) + 1;
    }
    return counts;
  }, [references]);

  const visibleReferences = useMemo(() => {
    if (categoryFilter === 'all') return references;
    return references.filter((r) => r.category === categoryFilter);
  }, [references, categoryFilter]);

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

  const activeWsLabel = activeWorkspace ? activeWorkspace.name : 'auto-sorted workspace';

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Sidebar */}
      <aside className="sidebar" style={mobileNavOpen ? { display: 'flex', position: 'fixed', inset: '0 auto 0 0', width: 256, zIndex: 450 } : undefined}>
        <div className="brand">
          <div className="brand-mark">
            <span className="brand-title">RefVault</span>
            <span className="brand-tag">Vault</span>
          </div>
          {mobileNavOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="nav-list" aria-label="Primary">
          <button
            type="button"
            className={`nav-btn ${activeView === 'all' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('all');
              setMobileNavOpen(false);
            }}
          >
            <span className="nav-btn-left">
              <Layers size={15} aria-hidden="true" />
              <span>All References</span>
            </span>
            <span className="count-pill num">{totalRefsCount}</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeView === 'inbox' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('inbox');
              setMobileNavOpen(false);
              loadScreenshots();
            }}
          >
            <span className="nav-btn-left">
              <Inbox size={15} aria-hidden="true" />
              <span>Screenshots Inbox</span>
            </span>
            <span className={`count-pill num ${unimportedCount > 0 ? 'alert' : ''}`}>
              {unimportedCount}
            </span>
          </button>
        </nav>

        <div className="nav-section-label">
          <span>Workspaces</span>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title="New workspace"
            aria-label="New workspace"
            onClick={() => setShowNewWorkspace(true)}
          >
            <FolderPlus size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="nav-list">
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              className={`nav-btn ${activeView === ws.id ? 'active' : ''}`}
              onClick={() => {
                setActiveView(ws.id);
                setMobileNavOpen(false);
              }}
            >
              <span className="nav-btn-left">
                <span className="ws-dot" style={{ background: ws.accentColor }} aria-hidden="true" />
                <span>{ws.name}</span>
              </span>
              <span className="count-pill num">{ws.referenceCount ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="paste-hint">
          Press <kbd>Ctrl</kbd>+<kbd>V</kbd> or drop images anywhere to save and auto-filter into{' '}
          <strong>{activeWsLabel}</strong>.
        </div>

        <div className="sidebar-footer">
          <button type="button" className="nav-btn" onClick={toggleColorMode}>
            <span className="nav-btn-left">
              {colorMode === 'dark' ? (
                <Sun size={15} aria-hidden="true" />
              ) : (
                <Moon size={15} aria-hidden="true" />
              )}
              <span>{colorMode === 'dark' ? 'Light theme' : 'Dark black theme'}</span>
            </span>
          </button>

          <button type="button" className="nav-btn" onClick={() => setShowSettings(true)}>
            <span className="nav-btn-left">
              <Settings size={15} aria-hidden="true" />
              <span>Settings</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', minWidth: 0 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <div className="workspace-header-info">
              <h1 className="workspace-title">
                {activeView === 'inbox'
                  ? 'Screenshots Inbox'
                  : activeWorkspace
                    ? activeWorkspace.name
                    : 'Design References'}
              </h1>
              <p className="workspace-subtitle">
                {activeView === 'inbox'
                  ? `Watching ${inboxDir}`
                  : activeWorkspace?.description ||
                    'Auto-sorted visual references with Color DNA and AI design specs.'}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            {shareWorkspace && (
              <button type="button" className="btn" onClick={() => setShowShare(true)}>
                <Share2 size={15} aria-hidden="true" />
                Connect AI
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setShowCapture(true)}>
              <ImagePlus size={15} aria-hidden="true" />
              Add Reference
            </button>
          </div>
        </header>

        {activeView !== 'inbox' ? (
          <>
            {/* Auto-Filter Bar */}
            <div className="filter-bar">
              <div className="filter-group-left">
                <div className="segmented-tabs" role="tablist" aria-label="Category filter">
                  {CATEGORY_TABS.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={categoryFilter === tab.value}
                      className={`seg-btn ${categoryFilter === tab.value ? 'active' : ''}`}
                      onClick={() => setCategoryFilter(tab.value)}
                    >
                      <span>{tab.label}</span>
                      <span className="seg-count">{categoryCounts[tab.value]}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleAutoSortAll}
                  disabled={autoSorting}
                  title="Re-run local auto-categorization across your references"
                >
                  <Wand2 size={14} aria-hidden="true" />
                  {autoSorting ? 'Sorting...' : 'Auto-sort'}
                </button>
              </div>

              <div className="filter-group-right">
                <div className="search-box">
                  <Search size={15} aria-hidden="true" />
                  <input
                    className="search-input"
                    aria-label="Search references"
                    placeholder="Search tags or notes..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <select
                  className="select-pill"
                  aria-label="Filter by theme"
                  value={themeFilter}
                  onChange={(e) => setThemeFilter(e.target.value)}
                >
                  <option value="all">All themes</option>
                  <option value="light">Light UI</option>
                  <option value="dark">Dark UI</option>
                  <option value="mixed">Mixed</option>
                </select>

                <select
                  className="select-pill"
                  aria-label="Filter by source"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                >
                  <option value="all">All sources</option>
                  <option value="behance">Behance</option>
                  <option value="dribbble">Dribbble</option>
                  <option value="pinterest">Pinterest</option>
                  <option value="screenshot">Screenshot</option>
                  <option value="clipboard">Clipboard</option>
                  <option value="web">Web</option>
                </select>
              </div>
            </div>

            {/* Masonry Vault */}
            <div className="content-scroll">
              {refsError ? (
                <div className="empty-state">
                  <h3>Could not load references</h3>
                  <p>{refsError}</p>
                  <button type="button" className="btn btn-primary" onClick={loadReferences}>
                    Retry
                  </button>
                </div>
              ) : loadingRefs && references.length === 0 ? (
                <div className="empty-state">
                  <h3>Loading vault&hellip;</h3>
                  <p>Reading your saved design references and extracted Color DNA.</p>
                </div>
              ) : visibleReferences.length === 0 ? (
                <div className="empty-state">
                  <Sparkles size={24} style={{ color: 'var(--color-accent)', margin: '0 auto' }} aria-hidden="true" />
                  <h3>
                    {categoryFilter === 'all'
                      ? 'Your vault is ready for inspiration'
                      : `No ${categoryFilter} references match`}
                  </h3>
                  <p>
                    {categoryFilter === 'all'
                      ? 'Drop images anywhere, press Ctrl+V, or import from your Screenshots Inbox. Every capture auto-filters into Landing, SaaS, Case Study, or Other.'
                      : 'Switch category tabs above or add a new screenshot to populate this group.'}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-xs)' }}>
                    <button type="button" className="btn btn-primary" onClick={() => setShowCapture(true)}>
                      <ImagePlus size={15} aria-hidden="true" /> Add Reference
                    </button>
                    {categoryFilter !== 'all' ? (
                      <button type="button" className="btn" onClick={() => setCategoryFilter('all')}>
                        Show All
                      </button>
                    ) : (
                      <button type="button" className="btn" onClick={() => setActiveView('inbox')}>
                        <Inbox size={15} aria-hidden="true" /> Open Inbox
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="masonry-grid">
                  {visibleReferences.map((ref) => (
                    <button
                      key={ref.id}
                      type="button"
                      className="ref-card"
                      onClick={() => setSelectedRef(ref)}
                      aria-label={`Inspect ${ref.category} reference`}
                    >
                      <div className="ref-thumb-wrap">
                        <img
                          className="ref-thumb"
                          src={`/vault/${ref.thumbPath}`}
                          alt=""
                          loading="lazy"
                        />
                        <div className="ref-badges-top">
                          <span className="badge">{ref.sourcePlatform}</span>
                          {ref.aiAnalysis && <span className="badge cached">Spec ready</span>}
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

                      <div className="ref-card-footer">
                        <div className="ref-card-meta">
                          <span className="tag-chip cat-pill">{ref.category}</span>
                          {ref.tags.slice(0, 2).map((tag) => (
                            <span key={tag} className="tag-chip">
                              {tag}
                            </span>
                          ))}
                        </div>
                        <span className="meta-chip">{ref.themeMode}</span>
                      </div>

                      {ref.whatToBorrow && (
                        <p className="ref-card-note">{ref.whatToBorrow}</p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          /* Screenshots Inbox View */
          <div className="content-scroll">
            <div className="inbox-toolbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
                  Import into:
                </span>
                <select
                  className="select-pill"
                  aria-label="Import target workspace"
                  value={inboxTargetWs}
                  onChange={(e) => setInboxTargetWs(e.target.value)}
                >
                  <option value="auto">Auto-sort by category</option>
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn" onClick={loadScreenshots}>
                  <RefreshCw size={14} aria-hidden="true" /> Rescan
                </button>
              </div>

              <div>
                {selectedInboxFiles.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={importingInbox}
                    onClick={() => importScreenshots(Array.from(selectedInboxFiles))}
                  >
                    Save Selected ({selectedInboxFiles.size})
                  </button>
                )}
              </div>
            </div>

            {!inboxExists ? (
              <div className="empty-state">
                <h3>Screenshots folder not found</h3>
                <p>
                  Could not find <code>{inboxDir}</code>. Update the path in Settings.
                </p>
                <button type="button" className="btn btn-primary" onClick={() => setShowSettings(true)}>
                  Configure Path
                </button>
              </div>
            ) : inboxItems.length === 0 ? (
              <div className="empty-state">
                <h3>Inbox is clear</h3>
                <p>No screenshot files found in your configured folder.</p>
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
                        alt="Captured screenshot preview"
                        loading="lazy"
                      />
                      <div className="inbox-body">
                        <div className="meta-inline">
                          <span className="num">{Math.round(item.sizeBytes / 1024)} KB</span>
                          <span>{new Date(item.modifiedAt).toLocaleDateString()}</span>
                        </div>
                        <div
                          style={{
                            marginTop: 'auto',
                            paddingTop: 'var(--space-xs)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 'var(--space-xs)',
                          }}
                        >
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 'var(--space-xs)',
                              fontSize: 'var(--text-xs)',
                              color: 'var(--color-ink-2)',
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
                                gap: 'var(--space-2xs)',
                                fontSize: 'var(--text-xs)',
                                color: 'var(--color-success)',
                                fontWeight: 500,
                              }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" /> Vaulted
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={importingInbox}
                              onClick={() => importScreenshots([item.filename])}
                            >
                              Save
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
            <ImagePlus size={32} style={{ color: 'var(--color-accent)', margin: '0 auto var(--space-sm)' }} aria-hidden="true" />
            <h2>Drop images to save into RefVault</h2>
            <p style={{ marginTop: 'var(--space-xs)', color: 'var(--color-ink-2)', fontSize: 'var(--text-sm)' }}>
              Auto-filtered into Landing, SaaS, Case Study, or Other on arrival.
            </p>
          </div>
        </div>
      )}

      {/* New Workspace Modal */}
      {showNewWorkspace && (
        <div className="modal-backdrop" ref={newWorkspaceRef} onClick={() => setShowNewWorkspace(false)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">New Workspace</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowNewWorkspace(false)}
                aria-label="Close"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateWorkspace}>
              <div className="modal-body">
                <div>
                  <label className="field-label" htmlFor="new-ws-name">Workspace name</label>
                  <input
                    id="new-ws-name"
                    className="input"
                    autoFocus
                    placeholder="Fintech Mobile App"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="new-ws-dir">Design direction (optional)</label>
                  <textarea
                    id="new-ws-dir"
                    className="textarea"
                    placeholder="Warm light surfaces, tabular numbers, restrained accent"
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

      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

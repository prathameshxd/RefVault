import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { flushSync } from 'react-dom';
import {
  Compass,
  FolderKanban,
  Home,
  Images,
  Keyboard,
  Moon,
  Plug,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { Button, Menu, MenuItem, MenuTrigger, Popover, Separator } from 'react-aria-components';
import { api } from './api';
import { CaptureModal } from './components/CaptureModal';
import { FilterPopover } from './components/FilterPopover';
import { ReferenceLightbox } from './components/ReferenceLightbox';
import { ShareModal } from './components/ShareModal';
import { matchesFilters, type LibraryFiltersState } from './lib/filters';
import { DialogFrame } from './ui/DialogFrame';
import { DiscoverView } from './views/DiscoverView';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { ProjectView } from './views/ProjectView';
import { ProjectsView } from './views/ProjectsView';
import { SettingsView } from './views/SettingsView';
import type { ReferenceItem, ScreenshotInboxItem, Workspace } from './types';

function readParam(key: string, fallback: string): string {
  try {
    return new URLSearchParams(window.location.search).get(key) || fallback;
  } catch {
    return fallback;
  }
}

function normalizeView(raw: string): string {
  if (raw === 'all' || raw === '' || raw === 'library') return 'library';
  if (raw === 'inbox') return 'library';
  return raw;
}

export default function App() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState(true);

  const [view, setView] = useState(() => normalizeView(readParam('view', 'library')));
  const [search, setSearch] = useState(() => readParam('q', ''));
  const [filters, setFilters] = useState<LibraryFiltersState>(() => ({
    category: readParam('category', 'all'),
    platform: readParam('source', 'all'),
    theme: readParam('ui', 'all'),
    color: readParam('color', 'all'),
    tag: readParam('tag', 'all'),
    viewport: readParam('vp', 'all'),
    date: (readParam('date', 'all') as LibraryFiltersState['date']) || 'all',
    swatchHex: readParam('hex', ''),
  }));
  const [toSort, setToSort] = useState(() => readParam('view', '') === 'inbox' || readParam('sort', '') === 'tosort');

  const [references, setReferences] = useState<ReferenceItem[]>([]);
  const [refsLoading, setRefsLoading] = useState(true);
  const [refsError, setRefsError] = useState<string | null>(null);

  const [colorMode, setColorMode] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.mode === 'light' ? 'light' : 'dark',
  );
  const [aiConnected, setAiConnected] = useState(() => {
    try {
      return localStorage.getItem('refvault-ai-connected') === '1';
    } catch {
      return false;
    }
  });

  const [inboxDir, setInboxDir] = useState('');
  const [inboxExists, setInboxExists] = useState(true);
  const [inboxItems, setInboxItems] = useState<ScreenshotInboxItem[]>([]);
  const [selectedInboxFiles, setSelectedInboxFiles] = useState<Set<string>>(new Set());
  const [inboxTargetWs, setInboxTargetWs] = useState('auto');
  const [importingInbox, setImportingInbox] = useState(false);
  const [autoSorting, setAutoSorting] = useState(false);

  const [selectedRef, setSelectedRef] = useState<ReferenceItem | null>(null);
  const [lightboxPool, setLightboxPool] = useState<ReferenceItem[] | null>(null);
  const [showCapture, setShowCapture] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDirection, setNewProjectDirection] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastLeaving, setToastLeaving] = useState(false);
  const [toastKey, setToastKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastLeaving(false);
    setToastKey((k) => k + 1);
    setTimeout(() => setToastMsg((curr) => {
      if (curr === msg) setToastLeaving(true);
      return curr;
    }), 3000);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3200);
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

  // '/' focuses the top bar search input
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const isEditing =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (!isEditing && !selectedRef) {
          event.preventDefault();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRef]);

  useEffect(() => {
    try {
      const params = new URLSearchParams();
      if (view !== 'library') params.set('view', view);
      if (search.trim()) params.set('q', search.trim());
      if (filters.category !== 'all') params.set('category', filters.category);
      if (filters.platform !== 'all') params.set('source', filters.platform);
      if (filters.theme !== 'all') params.set('ui', filters.theme);
      if (filters.color !== 'all') params.set('color', filters.color);
      if (filters.tag !== 'all') params.set('tag', filters.tag);
      if (filters.viewport && filters.viewport !== 'all') params.set('vp', filters.viewport);
      if (filters.date && filters.date !== 'all') params.set('date', filters.date);
      if (filters.swatchHex) params.set('hex', filters.swatchHex);
      if (toSort) params.set('sort', 'tosort');
      const qs = params.toString();
      window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
    } catch {
      // ignore history errors
    }
  }, [view, search, filters, toSort]);

  const loadWorkspaces = useCallback(async () => {
    setWorkspacesLoading(true);
    try {
      const { workspaces: list } = await api.listWorkspaces();
      setWorkspaces(list);
    } catch {
      setWorkspaces([]);
    } finally {
      setWorkspacesLoading(false);
    }
  }, []);

  const loadScreenshots = useCallback(async () => {
    try {
      const data = await api.listScreenshots();
      setInboxDir(data.dir);
      setInboxExists(data.exists);
      setInboxItems(data.items);
    } catch {
      // keep last known inbox
    }
  }, []);

  const loadReferences = useCallback(
    async (scope: string, withFilters: boolean) => {
      setRefsLoading(true);
      setRefsError(null);
      try {
        const { references: list } = await api.listReferences({
          workspaceId: scope,
          platform: withFilters ? filters.platform : 'all',
          themeMode: withFilters ? filters.theme : 'all',
          query: withFilters ? search : '',
        });
        setReferences(list);
      } catch (err) {
        setRefsError(err instanceof Error ? err.message : 'Could not load references.');
      } finally {
        setRefsLoading(false);
      }
    },
    [filters.platform, filters.theme, search],
  );

  useEffect(() => {
    void loadWorkspaces();
    void loadScreenshots();
  }, [loadWorkspaces, loadScreenshots]);

  const activeProject = useMemo(() => workspaces.find((w) => w.id === view) ?? null, [workspaces, view]);

  useEffect(() => {
    if (view === 'library' || view === 'home') {
      void loadReferences('all', view === 'library');
    } else if (activeProject) {
      void loadReferences(activeProject.id, false);
    } else {
      setRefsLoading(false);
    }
  }, [view, activeProject, loadReferences]);

  const syncAll = useCallback(() => {
    void loadWorkspaces();
    void loadScreenshots();
    if (view === 'library') void loadReferences('all', true);
    else if (activeProject) void loadReferences(activeProject.id, false);
    else void loadReferences('all', false);
  }, [view, activeProject, loadWorkspaces, loadScreenshots, loadReferences]);

  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('vault-updated', (event) => {
      syncAll();
      try {
        const data = JSON.parse((event as MessageEvent<string>).data) as { reason?: string; category?: string };
        if (data.reason === 'capture') toast(`Captured (${data.category || 'Auto'}) from extension.`);
      } catch {
        // ignore parse errors
      }
    });
    const onFocus = () => syncAll();
    window.addEventListener('focus', onFocus);
    return () => {
      es.close();
      window.removeEventListener('focus', onFocus);
    };
  }, [syncAll, toast]);

  const openPlace = useCallback((next: string) => {
    setView(next);
    if (next !== 'library') setToSort(false);
    document.querySelector('.main-area .content-scroll')?.scrollTo({ top: 0 });
  }, []);

  const openConnectAi = useCallback(() => {
    setShowShare(true);
  }, []);

  // Copying the setup or the brief is the step that links an AI, not opening the dialog.
  const markAiConnected = useCallback(() => {
    setAiConnected(true);
    try {
      localStorage.setItem('refvault-ai-connected', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    api
      .getSettings()
      .then(({ settings }) => {
        if (settings.aiProvider !== 'none' && settings.aiApiKeySet) setAiConnected(true);
      })
      .catch(() => {});
  }, []);

  // Ctrl/Cmd+K focuses search from anywhere.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openToSort = useCallback(() => {
    setToSort(true);
    openPlace('library');
  }, [openPlace]);

  const openLightbox = useCallback((ref: ReferenceItem, pool?: ReferenceItem[]) => {
    setLightboxPool(pool ?? null);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tileImg = document.querySelector<HTMLElement>(`[data-ref-vt="${ref.id}"] .ref-tile-img`);
    if (tileImg) tileImg.style.setProperty('view-transition-name', `ref-${ref.id}`);

    const startVt = (document as Document & { startViewTransition?: (cb: () => void) => void }).startViewTransition;
    if (typeof startVt === 'function' && !reduced) {
      startVt.call(document, () => {
        // Only one element may hold the name in each snapshot: hand it from the tile to the lightbox image.
        if (tileImg) tileImg.style.removeProperty('view-transition-name');
        flushSync(() => setSelectedRef(ref));
      });
    } else {
      if (tileImg) tileImg.style.removeProperty('view-transition-name');
      setSelectedRef(ref);
    }
  }, []);

  const closeLightbox = useCallback(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startVt = (document as Document & { startViewTransition?: (cb: () => void) => void }).startViewTransition;
    if (typeof startVt === 'function' && !reduced) {
      startVt.call(document, () => {
        flushSync(() => setSelectedRef(null));
      });
    } else {
      setSelectedRef(null);
    }
  }, []);

  const uploadImagesDirectly = useCallback(
    async (files: File[]) => {
      const images = files.filter((file) => file.type.startsWith('image/'));
      if (images.length === 0) return;
      const form = new FormData();
      for (const image of images) form.append('files', image);
      form.append('workspaceId', activeProject ? activeProject.id : 'auto');
      form.append('category', 'auto');
      form.append('sourcePlatform', 'screenshot');
      try {
        const res = await api.uploadFiles(form);
        const cats = Array.from(new Set(res.references.map((ref) => ref.category))).join(', ');
        toast(`Saved ${res.references.length} image(s) · ${cats}`);
        await Promise.all([loadWorkspaces(), loadScreenshots()]);
        syncAll();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Upload failed.');
      }
    },
    [activeProject, toast, loadWorkspaces, loadScreenshots, syncAll],
  );

  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      const images: File[] = [];
      for (const item of Array.from(items)) {
        if (!item.type.startsWith('image/')) continue;
        const blob = item.getAsFile();
        if (blob) images.push(new File([blob], `clipboard-${Date.now()}.${item.type.split('/')[1] || 'png'}`, { type: item.type }));
      }
      if (images.length > 0) {
        event.preventDefault();
        void uploadImagesDirectly(images);
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [uploadImagesDirectly]);

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length > 0) void uploadImagesDirectly(files);
  }

  async function createProject(event: React.FormEvent) {
    event.preventDefault();
    if (!newProjectName.trim()) return;
    try {
      const { workspace } = await api.createWorkspace({
        name: newProjectName.trim(),
        designDirection: newProjectDirection,
      });
      setNewProjectName('');
      setNewProjectDirection('');
      setShowNewProject(false);
      await loadWorkspaces();
      setView(workspace.id);
      toast(`Created "${workspace.name}".`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create the project.');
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
      toast(`Saved ${imported.length} to your library.`);
      setSelectedInboxFiles(new Set());
      await Promise.all([loadScreenshots(), loadWorkspaces()]);
      syncAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportingInbox(false);
    }
  }

  async function autoSortAll() {
    setAutoSorting(true);
    try {
      const { updated } = await api.autoClassify(true);
      await Promise.all([loadWorkspaces(), loadScreenshots()]);
      syncAll();
      toast(updated > 0 ? `Sorted ${updated} reference(s).` : 'Every reference already has a category.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Auto-sort failed.');
    } finally {
      setAutoSorting(false);
    }
  }

  const visibleReferences = useMemo(
    () => references.filter((ref) => matchesFilters(ref, { ...filters, query: search })),
    [references, filters, search],
  );

  const shareWorkspace = activeProject ?? workspaces[0] ?? null;
  const totalVaultRefs = useMemo(
    () => workspaces.reduce((sum, w) => sum + (w.referenceCount ?? 0), 0),
    [workspaces],
  );
  const toSortCount = useMemo(
    () => inboxItems.filter((item) => !item.alreadyImported).length,
    [inboxItems],
  );

  const activeFilterCount =
    (filters.color !== 'all' ? 1 : 0) +
    (filters.swatchHex ? 1 : 0) +
    (filters.theme !== 'all' ? 1 : 0) +
    (filters.platform !== 'all' ? 1 : 0) +
    (filters.category !== 'all' ? 1 : 0) +
    (filters.viewport && filters.viewport !== 'all' ? 1 : 0) +
    (filters.date && filters.date !== 'all' ? 1 : 0);

  const navItems = [
    { id: 'home', label: 'Home', icon: Home, active: view === 'home', onSelect: () => openPlace('home') },
    {
      id: 'library',
      label: 'Library',
      icon: Images,
      active: view === 'library',
      badge: toSortCount > 0 ? toSortCount : 0,
      onSelect: () => {
        setToSort(false);
        openPlace('library');
      },
    },
    {
      id: 'projects',
      label: 'Projects',
      icon: FolderKanban,
      active: view === 'projects' || Boolean(activeProject),
      onSelect: () => openPlace('projects'),
    },
    { id: 'discover', label: 'Discover', icon: Compass, active: view === 'discover', onSelect: () => openPlace('discover') },
  ];

  // Sliding highlight under the active top-nav item.
  const topnavRef = useRef<HTMLElement | null>(null);
  const [navIndicator, setNavIndicator] = useState<{ transform: string; width: number } | null>(null);
  const activeNavId = navItems.find((n) => n.active)?.id ?? null;
  useEffect(() => {
    const measure = () => {
      const nav = topnavRef.current;
      const el = nav?.querySelector<HTMLElement>('.topnav-item[aria-current="page"]');
      if (!nav || !el) {
        setNavIndicator(null);
        return;
      }
      setNavIndicator({ transform: `translateX(${el.offsetLeft}px)`, width: el.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeNavId, references.length]);

  function renderMain() {
    if (view === 'home') {
      return (
        <HomeView
          workspaces={workspaces}
          workspacesLoading={workspacesLoading}
          references={references}
          referencesLoading={refsLoading}
          inboxItems={inboxItems}
          aiConnected={aiConnected}
          onOpenToSort={openToSort}
          onOpenProject={openPlace}
          onNewProject={() => setShowNewProject(true)}
          onAddReference={() => setShowCapture(true)}
          onConnectAi={openConnectAi}
        />
      );
    }
    if (view === 'projects') {
      return (
        <ProjectsView
          workspaces={workspaces}
          loading={workspacesLoading}
          onOpenProject={openPlace}
          onNewProject={() => setShowNewProject(true)}
        />
      );
    }
    if (view === 'discover') return <DiscoverView />;
    if (view === 'settings') {
      return (
        <SettingsView
          colorMode={colorMode}
          onToggleColorMode={toggleColorMode}
          onSaved={(settings) => {
            void loadScreenshots();
            if (settings.aiProvider !== 'none' && settings.aiApiKeySet) setAiConnected(true);
          }}
          onToast={toast}
          onConnectAi={openConnectAi}
        />
      );
    }
    if (activeProject) {
      return (
        <ProjectView
          project={activeProject}
          references={references}
          loading={refsLoading}
          error={refsError}
          onRetry={() => void loadReferences(activeProject.id, false)}
          onBack={() => openPlace('projects')}
          onOpenReference={(ref) => openLightbox(ref, references)}
          onToast={toast}
          onSave={async (patch) => {
            await api.updateWorkspace(activeProject.id, patch);
            await loadWorkspaces();
          }}
          onAddReference={() => setShowCapture(true)}
          onConnectAi={openConnectAi}
        />
      );
    }
    return (
      <LibraryView
        references={visibleReferences}
        allReferences={references}
        total={references.length}
        loading={refsLoading}
        error={refsError}
        onRetry={() => void loadReferences('all', true)}
        search={search}
        onSearch={setSearch}
        filters={filters}
        onFilter={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        toSort={toSort}
        onToSort={setToSort}
        inboxItems={inboxItems}
        inboxExists={inboxExists}
        inboxDir={inboxDir}
        onRescan={() => void loadScreenshots()}
        workspaces={workspaces}
        importing={importingInbox}
        selectedFiles={selectedInboxFiles}
        onSelectFile={(filename, selected) =>
          setSelectedInboxFiles((prev) => {
            const next = new Set(prev);
            if (selected) next.add(filename);
            else next.delete(filename);
            return next;
          })
        }
        onImport={(filenames) => void importScreenshots(filenames)}
        importTarget={inboxTargetWs}
        onImportTarget={setInboxTargetWs}
        autoSorting={autoSorting}
        onAutoSort={() => void autoSortAll()}
        onOpenReference={(ref) => openLightbox(ref, visibleReferences)}
        onAddReference={() => setShowCapture(true)}
        onToast={toast}
      />
    );
  }

  return (
    <div className="app-shell" onDragOver={handleDragOver} onDrop={handleDrop}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="topbar">
        <button type="button" className="brand" onClick={() => openPlace('home')} aria-label="RefVault home">
          <svg className="brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <path
              d="M3 10V5a2 2 0 0 1 2-2h5M22 3h5a2 2 0 0 1 2 2v5M29 22v5a2 2 0 0 1-2 2h-5M10 29H5a2 2 0 0 1-2-2v-5"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <rect x="11" y="11" width="12" height="12" rx="2.5" fill="currentColor" />
          </svg>
          <span className="brand-name">RefVault</span>
        </button>

        <nav className="topnav" aria-label="Main" ref={topnavRef}>
          <span className="topnav-indicator" aria-hidden="true" style={navIndicator ?? { opacity: 0 }} />
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="topnav-item"
              aria-current={item.active ? 'page' : undefined}
              onClick={item.onSelect}
            >
              {item.label}
              {item.badge ? (
                <span key={item.badge} className="topnav-badge num">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <label className="topbar-search">
          <Search size={15} className="topbar-search-icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            className="topbar-search-input"
            placeholder="Search references, tags, colours"
            aria-label="Search references"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (view !== 'library' || toSort) {
                setToSort(false);
                setView('library');
              }
            }}
          />
          <kbd className="topbar-kbd">Ctrl K</kbd>
        </label>

        <div className="topbar-actions">
          {view === 'library' && (
            <FilterPopover
              filters={filters}
              activeCount={activeFilterCount}
              onFilter={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onClearAll={() =>
                setFilters({
                  category: 'all',
                  platform: 'all',
                  theme: 'all',
                  color: 'all',
                  tag: 'all',
                  viewport: 'all',
                  date: 'all',
                  swatchHex: '',
                })
              }
            />
          )}
          <button
            type="button"
            className={`ai-pill${aiConnected ? ' is-on' : ''}`}
            onClick={openConnectAi}
            aria-label={aiConnected ? 'AI connected. Open connection details' : 'Connect your AI'}
          >
            <span className="ai-pill-dot" aria-hidden="true" />
            <span className="ai-pill-label">{aiConnected ? 'AI connected' : 'Connect AI'}</span>
          </button>
          <button type="button" className="btn btn-primary btn-add" onClick={() => setShowCapture(true)}>
            <Plus size={15} aria-hidden="true" />
            <span className="btn-add-label">Add</span>
          </button>
          <MenuTrigger>
            <Button className="account-btn" aria-label="Account and settings">
              RV
            </Button>
            <Popover className="menu-popover" placement="bottom end" offset={8}>
              <Menu
                className="menu"
                aria-label="Account"
                onAction={(key) => {
                  if (key === 'settings') openPlace('settings');
                  else if (key === 'ai') openConnectAi();
                  else if (key === 'theme') toggleColorMode();
                  else if (key === 'shortcuts') {
                    openPlace('settings');
                    window.setTimeout(() => document.getElementById('set-shortcuts')?.scrollIntoView(), 60);
                  }
                }}
              >
                <MenuItem id="settings" className="menu-item" textValue="Settings">
                  <Settings size={15} aria-hidden="true" /> Settings
                </MenuItem>
                <MenuItem id="ai" className="menu-item" textValue="Connect AI">
                  <Plug size={15} aria-hidden="true" /> Connect AI
                </MenuItem>
                <Separator className="menu-sep" />
                <MenuItem id="theme" className="menu-item" textValue="Switch theme">
                  {colorMode === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
                  {colorMode === 'dark' ? 'Light theme' : 'Dark theme'}
                </MenuItem>
                <MenuItem id="shortcuts" className="menu-item" textValue="Keyboard shortcuts">
                  <Keyboard size={15} aria-hidden="true" /> Keyboard shortcuts
                </MenuItem>
              </Menu>
            </Popover>
          </MenuTrigger>
        </div>
      </header>

      <main id="main" className="main-area">
        {renderMain()}
      </main>

      <nav className="tabbar" aria-label="Main">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="tabbar-item"
              aria-current={item.active ? 'page' : undefined}
              onClick={item.onSelect}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {isDragging && (
        <div className="drop-overlay" aria-hidden="true">
          <p className="drop-message">Drop to save</p>
        </div>
      )}

      {showNewProject && (
        <DialogFrame title="New project" onClose={() => setShowNewProject(false)}>
          <form onSubmit={createProject}>
            <div className="modal-body">
              <div className="field">
                <label className="field-label" htmlFor="new-project-name">
                  Name
                </label>
                <input
                  id="new-project-name"
                  className="input"
                  autoFocus
                  placeholder="Fintech onboarding"
                  value={newProjectName}
                  onChange={(event) => setNewProjectName(event.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="new-project-direction">
                  Brief (optional)
                </label>
                <textarea
                  id="new-project-direction"
                  className="textarea"
                  placeholder="Restrained monochrome surfaces, tabular numbers, clear hierarchy."
                  value={newProjectDirection}
                  onChange={(event) => setNewProjectDirection(event.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setShowNewProject(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Create project
              </button>
            </div>
          </form>
        </DialogFrame>
      )}

      {showCapture && (
        <CaptureModal
          workspaces={workspaces}
          activeWorkspaceId={activeProject?.id ?? 'all'}
          onClose={() => setShowCapture(false)}
          onCaptured={() => syncAll()}
          onToast={toast}
        />
      )}

      {selectedRef && (
        <ReferenceLightbox
          reference={selectedRef}
          references={lightboxPool ?? visibleReferences}
          workspaces={workspaces}
          onClose={closeLightbox}
          onNavigate={(next) => setSelectedRef(next)}
          onFilterColor={(hex) => {
            setFilters((prev) => ({ ...prev, swatchHex: hex, color: 'all' }));
            setToSort(false);
            setView('library');
            closeLightbox();
          }}
          onUpdated={(updated) => {
            setSelectedRef(updated);
            syncAll();
          }}
          onDeleted={() => {
            closeLightbox();
            syncAll();
          }}
          onToast={toast}
        />
      )}

      {showShare && shareWorkspace && (
        <ShareModal
          workspace={shareWorkspace}
          onClose={() => setShowShare(false)}
          onConnected={markAiConnected}
          onToast={toast}
        />
      )}


      {toastMsg && (
        <div key={toastKey} className={`toast${toastLeaving ? ' is-leaving' : ''}`} role="status">
          {toastMsg}
        </div>
      )}
    </div>
  );
}

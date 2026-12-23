import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Switch } from 'react-aria-components';
import { api } from '../api';
import type { AppSettings, HealthInfo } from '../types';

interface SettingsViewProps {
  colorMode: 'dark' | 'light';
  onToggleColorMode: () => void;
  onSaved: (s: AppSettings) => void;
  onToast: (msg: string) => void;
  onConnectAi: () => void;
}

const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'library', label: 'Library' },
  { id: 'ai', label: 'AI' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'data', label: 'Data and about' },
];

const SHORTCUTS: Array<[string, string]> = [
  ['Search', '/'],
  ['Paste an image to save it', 'Ctrl V'],
  ['Close a dialog', 'Esc'],
  ['Next / previous reference', '→ ←'],
];

interface Draft {
  screenshotsDir: string;
  deleteAfter: boolean;
  aiProvider: AppSettings['aiProvider'];
  aiModel: string;
  aiApiKey: string;
}

/** Settings as a page: section list on the left, one column of rows on the right. */
export function SettingsView({ colorMode, onToggleColorMode, onSaved, onToast, onConnectAi }: SettingsViewProps) {
  const [saved, setSaved] = useState<AppSettings | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState('general');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  function load() {
    setLoadError(null);
    api
      .getSettings()
      .then(({ settings }) => {
        setSaved(settings);
        setDraft({
          screenshotsDir: settings.screenshotsDir,
          deleteAfter: settings.deleteScreenshotAfterImport,
          aiProvider: settings.aiProvider,
          aiModel: settings.aiModel,
          aiApiKey: '',
        });
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Could not load settings.'));
    api.health().then(setHealth).catch(() => setHealth(null));
  }

  useEffect(load, []);

  // Highlight the section in view.
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !draft) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id.replace('set-', ''));
      },
      { root, rootMargin: '0px 0px -60% 0px' },
    );
    root.querySelectorAll('section[id^="set-"]').forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [draft]);

  const dirty = useMemo(() => {
    if (!saved || !draft) return false;
    return (
      draft.screenshotsDir !== saved.screenshotsDir ||
      draft.deleteAfter !== saved.deleteScreenshotAfterImport ||
      draft.aiProvider !== saved.aiProvider ||
      draft.aiModel !== saved.aiModel ||
      draft.aiApiKey.trim() !== ''
    );
  }, [saved, draft]);

  function patch(p: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
  }

  function reset() {
    if (!saved) return;
    setDraft({
      screenshotsDir: saved.screenshotsDir,
      deleteAfter: saved.deleteScreenshotAfterImport,
      aiProvider: saved.aiProvider,
      aiModel: saved.aiModel,
      aiApiKey: '',
    });
  }

  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        screenshotsDir: draft.screenshotsDir,
        deleteScreenshotAfterImport: draft.deleteAfter,
        aiProvider: draft.aiProvider,
        aiModel: draft.aiModel,
      };
      if (draft.aiApiKey.trim()) payload.aiApiKey = draft.aiApiKey.trim();
      const { settings } = await api.updateSettings(payload);
      setSaved(settings);
      setDraft((d) => (d ? { ...d, aiApiKey: '' } : d));
      onSaved(settings);
      onToast('Settings saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  function jump(id: string) {
    setActive(id);
    document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="content-scroll page settings-page" ref={scrollRef}>
      <header className="page-head">
        <h1 className="page-title">Settings</h1>
        <p className="page-meta">Changes apply to this computer.</p>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`settings-nav-item${active === s.id ? ' is-active' : ''}`}
              aria-current={active === s.id ? 'true' : undefined}
              onClick={() => jump(s.id)}
            >
              {s.label}
            </button>
          ))}
        </nav>

        <form className="settings-body" onSubmit={save}>
          {loadError && (
            <p className="form-error" role="alert">
              {loadError}{' '}
              <button type="button" className="text-link-btn" onClick={load}>
                Try again
              </button>
            </p>
          )}
          {!draft && !loadError && <p className="form-note">Loading settings…</p>}

          {draft && (
            <>
              <section id="set-general" className="settings-group" aria-labelledby="set-general-h">
                <h2 id="set-general-h" className="settings-group-title">General</h2>
                <div className="settings-card">
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label">Theme</div>
                      <div className="settings-row-help">Dark is easier on long sessions; light matches printed work.</div>
                    </div>
                    <div className="segmented" role="radiogroup" aria-label="Theme">
                      <button type="button" role="radio" aria-checked={colorMode === 'dark'} className="segmented-btn" onClick={() => colorMode !== 'dark' && onToggleColorMode()}>
                        Dark
                      </button>
                      <button type="button" role="radio" aria-checked={colorMode === 'light'} className="segmented-btn" onClick={() => colorMode !== 'light' && onToggleColorMode()}>
                        Light
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section id="set-library" className="settings-group" aria-labelledby="set-library-h">
                <h2 id="set-library-h" className="settings-group-title">Library</h2>
                <div className="settings-card">
                  <div className="settings-row settings-row-stack">
                    <label className="settings-row-label" htmlFor="set-dir">
                      Screenshots folder
                    </label>
                    <div className="settings-row-help">New screenshots here show up in To sort. Saved copies go into your library.</div>
                    <input
                      id="set-dir"
                      className="input"
                      value={draft.screenshotsDir}
                      onChange={(e) => patch({ screenshotsDir: e.target.value })}
                      placeholder={'C:\\Users\\you\\Pictures\\Screenshots'}
                      spellCheck={false}
                    />
                  </div>
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label" id="set-del-l">Delete the original after saving</div>
                      <div className="settings-row-help">Keeps your screenshots folder clean. The library keeps its own copy.</div>
                    </div>
                    <Switch className="row-switch" isSelected={draft.deleteAfter} onChange={(v) => patch({ deleteAfter: v })} aria-labelledby="set-del-l">
                      <span className="switch-track" aria-hidden="true">
                        <span className="switch-thumb" />
                      </span>
                    </Switch>
                  </div>
                </div>
              </section>

              <section id="set-ai" className="settings-group" aria-labelledby="set-ai-h">
                <h2 id="set-ai-h" className="settings-group-title">AI</h2>
                <div className="settings-card">
                  <div className="settings-row">
                    <div>
                      <div className="settings-row-label">Connect Claude</div>
                      <div className="settings-row-help">Claude reads your references and briefs over MCP. No API key needed.</div>
                    </div>
                    <button type="button" className="btn" onClick={onConnectAi}>
                      Connect AI
                    </button>
                  </div>
                  <div className="settings-row settings-row-stack">
                    <label className="settings-row-label" htmlFor="set-provider">
                      Your own API key (optional)
                    </label>
                    <div className="settings-row-help">Writes a UI spec for a reference when you ask. You pay your provider directly.</div>
                    <div className="field-row-2">
                      <div>
                        <label className="field-label" htmlFor="set-provider">Provider</label>
                        <select id="set-provider" className="select" value={draft.aiProvider} onChange={(e) => patch({ aiProvider: e.target.value as AppSettings['aiProvider'] })}>
                          <option value="none">None</option>
                          <option value="anthropic">Anthropic (Claude)</option>
                          <option value="openai">OpenAI</option>
                          <option value="gemini">Google Gemini</option>
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="set-model">Model</label>
                        <input id="set-model" className="input" value={draft.aiModel} onChange={(e) => patch({ aiModel: e.target.value })} placeholder="Provider default" />
                      </div>
                    </div>
                    {draft.aiProvider !== 'none' && (
                      <div>
                        <label className="field-label" htmlFor="set-key">
                          API key {saved?.aiApiKeySet ? '(saved; enter a new one to replace it)' : ''}
                        </label>
                        <input
                          id="set-key"
                          type="password"
                          className="input"
                          value={draft.aiApiKey}
                          onChange={(e) => patch({ aiApiKey: e.target.value })}
                          placeholder={saved?.aiApiKeySet ? '••••••••' : 'Paste your key'}
                          autoComplete="off"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section id="set-shortcuts" className="settings-group" aria-labelledby="set-shortcuts-h">
                <h2 id="set-shortcuts-h" className="settings-group-title">Shortcuts</h2>
                <div className="settings-card">
                  {SHORTCUTS.map(([label, keys]) => (
                    <div key={label} className="settings-row">
                      <div className="settings-row-label">{label}</div>
                      <kbd className="kbd">{keys}</kbd>
                    </div>
                  ))}
                </div>
              </section>

              <section id="set-data" className="settings-group" aria-labelledby="set-data-h">
                <h2 id="set-data-h" className="settings-group-title">Data and about</h2>
                <div className="settings-card">
                  <div className="settings-row settings-row-stack">
                    <div className="settings-row-label">Library folder</div>
                    <div className="settings-row-help">Your references and palettes live here. Back up this folder to keep everything.</div>
                    <code className="path-chip">{health?.vaultDir ?? '…'}</code>
                  </div>
                  <div className="settings-row">
                    <div className="settings-row-label">Local server</div>
                    <span className="num settings-value">{health ? `localhost:${health.port}` : '…'}</span>
                  </div>
                </div>
              </section>
            </>
          )}

          {dirty && (
            <div className="save-bar" role="region" aria-label="Unsaved changes">
              <span>You have unsaved changes.</span>
              <div className="save-bar-actions">
                <button type="button" className="btn btn-ghost" onClick={reset}>
                  Discard
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

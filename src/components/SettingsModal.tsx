import { useEffect, useState, type FormEvent } from 'react';
import { FolderOpen, KeyRound, Save, X } from 'lucide-react';
import { api } from '../api';
import type { AppSettings } from '../types';

interface SettingsModalProps {
  onClose: () => void;
  onSaved: (s: AppSettings) => void;
  onToast: (msg: string) => void;
}

export function SettingsModal({ onClose, onSaved, onToast }: SettingsModalProps) {
  const [screenshotsDir, setScreenshotsDir] = useState('');
  const [deleteAfter, setDeleteAfter] = useState(false);
  const [aiProvider, setAiProvider] = useState<AppSettings['aiProvider']>('none');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiKeyAlreadySet, setAiKeyAlreadySet] = useState(false);
  const [aiModel, setAiModel] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getSettings().then(({ settings }) => {
      setScreenshotsDir(settings.screenshotsDir);
      setDeleteAfter(settings.deleteScreenshotAfterImport);
      setAiProvider(settings.aiProvider);
      setAiKeyAlreadySet(settings.aiApiKeySet);
      setAiModel(settings.aiModel);
    });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        screenshotsDir,
        deleteScreenshotAfterImport: deleteAfter,
        aiProvider,
        aiModel,
      };
      if (aiApiKey.trim()) {
        payload.aiApiKey = aiApiKey.trim();
      }
      const { settings } = await api.updateSettings(payload);
      onSaved(settings);
      onToast('Settings saved.');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Vault &amp; Watcher Settings</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div>
              <label className="field-label">
                <FolderOpen size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                Windows Screenshots Folder Path
              </label>
              <input
                className="input"
                value={screenshotsDir}
                onChange={(e) => setScreenshotsDir(e.target.value)}
                placeholder="C:\Users\<username>\OneDrive\Pictures\Screenshots"
              />
              <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                Files you import from this folder are permanently copied into your RefVault{' '}
                <code>vault/originals</code> folder, so cleaning Windows Screenshots is always safe.
              </p>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={deleteAfter}
                onChange={(e) => setDeleteAfter(e.target.checked)}
              />
              <span>Automatically delete original file from Windows Screenshots after importing</span>
            </label>

            <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 14 }}>
              <label className="field-label">
                <KeyRound size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                Optional Auto-Spec Vision API (for 1-click &ldquo;Analyze with AI&rdquo;)
              </label>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-secondary)' }}>
                Optional: Even without an API key, Claude via MCP can analyze an image once and save
                its spec back into RefVault automatically.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Provider</label>
                  <select
                    className="select"
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as AppSettings['aiProvider'])}
                  >
                    <option value="none">None (use MCP / manual notes)</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                    <option value="openai">OpenAI (GPT-4o)</option>
                    <option value="gemini">Google Gemini</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Model Override (Optional)</label>
                  <input
                    className="input"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="Default for provider"
                  />
                </div>
              </div>
              {aiProvider !== 'none' && (
                <div style={{ marginTop: 10 }}>
                  <label className="field-label">
                    API Key {aiKeyAlreadySet ? '(saved — enter new key to replace)' : ''}
                  </label>
                  <input
                    type="password"
                    className="input"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    placeholder={aiKeyAlreadySet ? '••••••••••••••••' : 'sk-...'}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={14} />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

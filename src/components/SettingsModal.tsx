import { useEffect, useState, type FormEvent } from 'react';
import { FolderOpen, KeyRound, Save, X } from 'lucide-react';
import { useEscapeToClose } from '../useEscapeToClose';
import { api } from '../api';
import type { AppSettings } from '../types';

interface SettingsModalProps {
  onClose: () => void;
  onSaved: (s: AppSettings) => void;
  onToast: (msg: string) => void;
}

export function SettingsModal({ onClose, onSaved, onToast }: SettingsModalProps) {
  const backdropRef = useEscapeToClose(onClose);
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
    <div className="modal-backdrop" ref={backdropRef} onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Vault Settings</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div>
              <label className="field-label" htmlFor="set-dir">
                <FolderOpen size={12} style={{ display: 'inline', marginRight: 6, verticalAlign: '-1px' }} aria-hidden="true" />
                Windows Screenshots Folder
              </label>
              <input
                id="set-dir"
                className="input"
                value={screenshotsDir}
                onChange={(e) => setScreenshotsDir(e.target.value)}
                placeholder={'C:\\Users\\<username>\\OneDrive\\Pictures\\Screenshots'}
              />
              <div className="field-helper">
                Imported screenshots are copied into <code>vault/originals</code>.
              </div>
            </div>

            <label
              className="modal-well"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 'var(--space-sm)',
                cursor: 'pointer',
                fontSize: 'var(--text-sm)',
              }}
            >
              <input
                type="checkbox"
                checked={deleteAfter}
                onChange={(e) => setDeleteAfter(e.target.checked)}
              />
              <span>Delete original screenshot from OS folder after importing</span>
            </label>

            <div style={{ borderTop: '1px solid var(--color-rule)', paddingTop: 'var(--space-md)' }}>
              <label className="field-label" htmlFor="set-provider">
                <KeyRound size={12} style={{ display: 'inline', marginRight: 6, verticalAlign: '-1px' }} aria-hidden="true" />
                Optional Vision API (for instant UI spec generation)
              </label>
              <div className="field-helper" style={{ marginBottom: 'var(--space-xs)' }}>
                Optional: connected MCP clients can also analyze and cache specs without an API key.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-sm)' }}>
                <div>
                  <label className="field-label" htmlFor="set-provider">Provider</label>
                  <select
                    id="set-provider"
                    className="select"
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as AppSettings['aiProvider'])}
                  >
                    <option value="none">None (use MCP or manual notes)</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                    <option value="openai">OpenAI (GPT-4o)</option>
                    <option value="gemini">Google Gemini</option>
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="set-model">Model override (optional)</label>
                  <input
                    id="set-model"
                    className="input"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="Provider default"
                  />
                </div>
              </div>
              {aiProvider !== 'none' && (
                <div style={{ marginTop: 'var(--space-sm)' }}>
                  <label className="field-label" htmlFor="set-key">
                    API Key {aiKeyAlreadySet ? '(saved, enter new key to replace)' : ''}
                  </label>
                  <input
                    id="set-key"
                    type="password"
                    className="input"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    placeholder={aiKeyAlreadySet ? '••••••••' : 'sk-...'}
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
              <Save size={14} aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

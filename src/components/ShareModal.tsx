import { useEffect, useState } from 'react';
import { Check, ChevronDown, Code2, Copy, Download, MessagesSquare, Monitor } from 'lucide-react';
import { api } from '../api';
import { DialogFrame } from '../ui/DialogFrame';
import { SpotIcon } from './SpotIcon';
import type { HealthInfo, Workspace } from '../types';

interface ShareModalProps {
  workspace: Workspace;
  onClose: () => void;
  onConnected: () => void;
  onToast: (msg: string) => void;
}

type Client = 'claude' | 'editor' | 'web';

const CLIENTS: Array<{ id: Client; icon: typeof Monitor; name: string; note: string }> = [
  { id: 'claude', icon: Monitor, name: 'Claude app', note: 'Desktop or Claude Code' },
  { id: 'editor', icon: Code2, name: 'Code editor', note: 'Cursor, Windsurf' },
  { id: 'web', icon: MessagesSquare, name: 'Web chat', note: 'ChatGPT, Gemini, v0' },
];

/** Connect AI: pick where you work, then two steps. Details stay folded away. */
export function ShareModal({ workspace, onClose, onConnected, onToast }: ShareModalProps) {
  const [client, setClient] = useState<Client>('claude');
  const [briefMd, setBriefMd] = useState('');
  const [briefError, setBriefError] = useState(false);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    api
      .getWorkspaceBriefMarkdown(workspace.slug)
      .then(setBriefMd)
      .catch(() => setBriefError(true));
    api.health().then(setHealth).catch(() => null);
  }, [workspace.slug]);

  function copy(id: string, text: string, label: string) {
    void navigator.clipboard.writeText(text);
    setCopied(id);
    onConnected();
    onToast(`Copied ${label}.`);
    window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1800);
  }

  const mcpJson = health ? JSON.stringify(health.mcpConfig, null, 2) : '';
  const prompt = `Use RefVault: call get_workspace_brief for "${workspace.slug}", then design [your screen] with its palettes and notes.`;
  const webPack = `${briefMd}\n\n---\n\nDesign [your screen] using the palette, layout rhythm and notes above.`;
  const configFile =
    client === 'claude' ? 'claude_desktop_config.json' : '.cursor/mcp.json';

  function downloadBrief() {
    const url = URL.createObjectURL(new Blob([briefMd], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace.slug}-refvault-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
    onConnected();
  }

  const CopyIcon = ({ id }: { id: string }) =>
    copied === id ? <Check size={14} className="icon-pop" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />;

  return (
    <DialogFrame title="Connect your AI" onClose={onClose}>
      <div className="modal-body connect">
        <p className="connect-lead">
          <SpotIcon name="plug" size={32} className="connect-lead-icon" />
          <span>
            Let your AI read <strong>{workspace.name}</strong>: its references, palettes and brief.
          </span>
        </p>

        <div className="connect-clients" role="radiogroup" aria-label="Where you use AI">
          {CLIENTS.map(({ id, icon: Icon, name, note }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={client === id}
              className="connect-client"
              onClick={() => setClient(id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="connect-client-name">{name}</span>
              <span className="connect-client-note">{note}</span>
            </button>
          ))}
        </div>

        {client === 'web' ? (
          <ol className="connect-steps">
            <li className="connect-step">
              <span className="connect-num num">1</span>
              <div className="connect-step-body">
                <span className="connect-step-title">Copy the project brief</span>
                <span className="connect-step-note">Palettes, notes and specs as text. No images to upload.</span>
              </div>
              <div className="connect-step-actions">
                <button type="button" className="icon-btn" onClick={downloadBrief} disabled={!briefMd} aria-label="Download brief as Markdown">
                  <Download size={15} aria-hidden="true" />
                </button>
                <button type="button" className="btn btn-primary" onClick={() => copy('brief', webPack, 'brief')} disabled={!briefMd}>
                  <CopyIcon id="brief" /> Copy brief
                </button>
              </div>
            </li>
            <li className="connect-step">
              <span className="connect-num num">2</span>
              <div className="connect-step-body">
                <span className="connect-step-title">Paste it into your chat</span>
                <span className="connect-step-note">Then describe the screen you want.</span>
              </div>
            </li>
          </ol>
        ) : (
          <ol className="connect-steps">
            <li className="connect-step">
              <span className="connect-num num">1</span>
              <div className="connect-step-body">
                <span className="connect-step-title">Add RefVault to {client === 'claude' ? 'Claude' : 'your editor'}</span>
                <span className="connect-step-note">
                  Paste into <code>{configFile}</code>, then restart the app.
                </span>
              </div>
              <div className="connect-step-actions">
                <button type="button" className="btn" onClick={() => copy('config', mcpJson, 'setup')} disabled={!mcpJson}>
                  <CopyIcon id="config" /> Copy setup
                </button>
              </div>
            </li>
            <li className="connect-step">
              <span className="connect-num num">2</span>
              <div className="connect-step-body">
                <span className="connect-step-title">Ask about this project</span>
                <span className="connect-step-note">Keep RefVault open while you chat.</span>
              </div>
              <div className="connect-step-actions">
                <button type="button" className="btn btn-primary" onClick={() => copy('prompt', prompt, 'prompt')}>
                  <CopyIcon id="prompt" /> Copy prompt
                </button>
              </div>
            </li>
          </ol>
        )}

        <details className="connect-details">
          <summary>
            {client === 'web' ? 'Preview the brief' : 'Show what gets copied'} <ChevronDown size={14} aria-hidden="true" />
          </summary>
          {briefError && client === 'web' ? (
            <p className="form-error">Couldn't load the project brief.</p>
          ) : (
            <pre className="code-block code-block-scroll">{client === 'web' ? briefMd || 'Loading…' : `${mcpJson || 'Loading…'}\n\n${prompt}`}</pre>
          )}
        </details>
      </div>
    </DialogFrame>
  );
}

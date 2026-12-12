import { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, Globe, Puzzle, Sparkles, X } from 'lucide-react';
import { useEscapeToClose } from '../useEscapeToClose';
import { api } from '../api';
import type { HealthInfo, Workspace } from '../types';

interface ShareModalProps {
  workspace: Workspace;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type TargetTab = 'claude' | 'ide' | 'web' | 'extension';

export function ShareModal({ workspace, onClose, onToast }: ShareModalProps) {
  const backdropRef = useEscapeToClose(onClose);
  const [tab, setTab] = useState<TargetTab>('claude');
  const [briefMd, setBriefMd] = useState('Loading workspace brief...');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    api.getWorkspaceBriefMarkdown(workspace.slug).then(setBriefMd).catch(() => {
      setBriefMd('Could not load workspace brief.');
    });
    api.health().then(setHealth).catch(() => null);
  }, [workspace.slug]);

  function copyText(id: string, text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    onToast(`Copied ${label}.`);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const mcpJson = health
    ? JSON.stringify(health.mcpConfig, null, 2)
    : 'Loading MCP config...';

  const mcpPrompt = `Call RefVault MCP get_workspace_brief for "${workspace.slug}". Use its color palettes, notes, and cached UI specs first. Only call get_reference_visual when visual detail is needed, then design: [describe your screen].`;

  const webPack = `${briefMd}\n\n---\n\nDesign [describe your screen] using the palette, layout rhythm, and notes above.`;

  const shareUrl = `${window.location.origin}/api/share/${workspace.slug}.md`;

  function downloadBrief() {
    const blob = new Blob([briefMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace.slug}-refvault-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const bookmarkletHref = `javascript:(function(){const imgs=Array.from(document.querySelectorAll('img')).filter(i=>i.naturalWidth>=260&&i.naturalHeight>=180).sort((a,b)=>(b.naturalWidth*b.naturalHeight)-(a.naturalWidth*a.naturalHeight));if(!imgs.length){alert('RefVault: No large reference image found on this page.');return;}const imgUrl=imgs[0].currentSrc||imgs[0].src;fetch('http://localhost:4321/api/references/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imageUrl:imgUrl,sourceUrl:location.href,title:document.title,workspaceId:'auto'})}).then(r=>r.json()).then(d=>{if(d.error)alert('RefVault error: '+d.error);else alert('Saved to RefVault!');}).catch(()=>alert('Start RefVault locally on localhost:4321 first.'));})();`;

  return (
    <div className="modal-backdrop" ref={backdropRef} onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Connect &ldquo;{workspace.name}&rdquo; to AI</h2>
            <p style={{ marginTop: 'var(--space-2xs)', fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
              Pick your AI client and follow the steps below.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs" role="tablist" aria-label="AI client">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'claude'}
              className={`tab-btn ${tab === 'claude' ? 'active' : ''}`}
              onClick={() => setTab('claude')}
            >
              <Sparkles size={14} aria-hidden="true" />
              Claude
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ide'}
              className={`tab-btn ${tab === 'ide' ? 'active' : ''}`}
              onClick={() => setTab('ide')}
            >
              <Code2 size={14} aria-hidden="true" />
              Cursor / IDE
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'web'}
              className={`tab-btn ${tab === 'web' ? 'active' : ''}`}
              onClick={() => setTab('web')}
            >
              <Globe size={14} aria-hidden="true" />
              ChatGPT / Web AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'extension'}
              className={`tab-btn ${tab === 'extension' ? 'active' : ''}`}
              onClick={() => setTab('extension')}
            >
              <Puzzle size={14} aria-hidden="true" />
              Browser Capture
            </button>
          </div>

          {(tab === 'claude' || tab === 'ide') && (
            <div className="step-list">
              <div className="step-row">
                <div className="step-num">1</div>
                <div>
                  <div className="step-head">
                    <span className="step-title">
                      {tab === 'claude'
                        ? 'Paste into Claude Desktop or Claude Code MCP config'
                        : 'Paste into Cursor, Antigravity, or Windsurf MCP config'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyText('mcp-json', mcpJson, 'MCP config')}
                    >
                      {copiedId === 'mcp-json' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      Copy Config
                    </button>
                  </div>
                  <p className="step-desc" style={{ marginBottom: 'var(--space-xs)' }}>
                    {tab === 'claude' ? (
                      <>
                        File: <code>%APPDATA%\Claude\claude_desktop_config.json</code> or project{' '}
                        <code>.mcp.json</code>
                      </>
                    ) : (
                      <>
                        File: <code>.cursor/mcp.json</code> or your editor&rsquo;s{' '}
                        <code>mcp_config.json</code>
                      </>
                    )}
                  </p>
                  <pre className="code-block">{mcpJson}</pre>
                </div>
              </div>

              <div className="step-row">
                <div className="step-num">2</div>
                <div>
                  <div className="step-title">Restart your AI app</div>
                  <p className="step-desc" style={{ marginTop: 'var(--space-3xs)' }}>
                    Keep RefVault running locally so the MCP server can read your vault.
                  </p>
                </div>
              </div>

              <div className="step-row">
                <div className="step-num">3</div>
                <div>
                  <div className="step-head">
                    <span className="step-title">Send this prompt in your chat</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => copyText('mcp-prompt', mcpPrompt, 'prompt')}
                    >
                      {copiedId === 'mcp-prompt' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      Copy Prompt
                    </button>
                  </div>
                  <pre className="code-block">{mcpPrompt}</pre>
                </div>
              </div>
            </div>
          )}

          {tab === 'web' && (
            <div className="step-list">
              <div className="step-row">
                <div className="step-num">1</div>
                <div>
                  <div className="step-head">
                    <span className="step-title">Copy the structured workspace brief</span>
                    <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
                      <button type="button" className="btn btn-sm" onClick={downloadBrief}>
                        <Download size={13} aria-hidden="true" /> .md
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => copyText('web-pack', webPack, 'AI brief')}
                      >
                        {copiedId === 'web-pack' ? (
                          <Check size={13} aria-hidden="true" />
                        ) : (
                          <Copy size={13} aria-hidden="true" />
                        )}
                        Copy Brief
                      </button>
                    </div>
                  </div>
                  <p className="step-desc">
                    Local URL: <code>{shareUrl}</code>
                  </p>
                </div>
              </div>

              <div className="step-row">
                <div className="step-num">2</div>
                <div>
                  <div className="step-title">Paste into ChatGPT, Gemini, v0, Claude.ai, or Lovable</div>
                  <p className="step-desc" style={{ marginTop: 'var(--space-3xs)' }}>
                    Includes extracted hex palettes, notes, and cached UI specs without uploading
                    large images.
                  </p>
                </div>
              </div>

              <details className="modal-well">
                <summary
                  style={{
                    cursor: 'pointer',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 500,
                    color: 'var(--color-ink)',
                  }}
                >
                  Preview generated Markdown brief
                </summary>
                <pre className="code-block" style={{ maxHeight: 260, overflowY: 'auto', marginTop: 'var(--space-xs)' }}>
                  {briefMd}
                </pre>
              </details>
            </div>
          )}

          {tab === 'extension' && (
            <div className="step-list">
              <div className="modal-well">
                <div className="step-title">Chrome / Brave / Edge Extension</div>
                <ol
                  style={{
                    margin: 0,
                    paddingLeft: 'var(--space-md)',
                    color: 'var(--color-ink-2)',
                    fontSize: 'var(--text-sm)',
                    lineHeight: 1.7,
                  }}
                >
                  <li>
                    Open <code>chrome://extensions</code>, <code>brave://extensions</code>, or{' '}
                    <code>edge://extensions</code>
                  </li>
                  <li>Turn on Developer mode</li>
                  <li>
                    Click Load unpacked and pick the <code>extension</code> folder
                  </li>
                </ol>
              </div>

              <div className="modal-well">
                <div className="step-title">Instant Bookmarklet</div>
                <p className="step-desc">
                  Drag this button to your bookmarks bar to save images from Dribbble, Behance, or
                  Pinterest and auto-filter them.
                </p>
                <div style={{ marginTop: 'var(--space-xs)' }}>
                  <a
                    href={bookmarkletHref}
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none' }}
                    onClick={(e) => {
                      e.preventDefault();
                      onToast('Drag this button onto your browser bookmarks bar.');
                    }}
                  >
                    Save to RefVault
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

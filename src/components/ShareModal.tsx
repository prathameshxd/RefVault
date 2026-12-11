import { useEffect, useState } from 'react';
import { Check, Copy, Download, Puzzle, Terminal, UploadCloud, X } from 'lucide-react';
import { api } from '../api';
import type { HealthInfo, Workspace } from '../types';

interface ShareModalProps {
  workspace: Workspace;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function ShareModal({ workspace, onClose, onToast }: ShareModalProps) {
  const [tab, setTab] = useState<'mcp' | 'web' | 'extension'>('mcp');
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
    onToast(`Copied ${label}!`);
    setTimeout(() => setCopiedId(null), 1800);
  }

  const mcpJson = health
    ? JSON.stringify(health.mcpConfig, null, 2)
    : 'Loading MCP config...';

  const claudeMcpPrompt = `Use the RefVault MCP tool \`get_workspace_brief\` for workspace "${workspace.slug}". Review the extracted color palettes, "What to Borrow" notes, and cached UI specs first. Only call \`get_reference_visual\` on 1-2 key references if you need extra visual nuance (and save your analysis back with \`save_design_analysis\`). Then design: [describe your screen/component here].`;

  const claudeWebPack = `${briefMd}\n\n---\n\n**My Request:** Design [describe screen/component] following the palette, layout rhythm, and "What to Borrow" notes above.`;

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

  const bookmarkletHref = `javascript:(function(){const imgs=Array.from(document.querySelectorAll('img')).filter(i=>i.naturalWidth>=260&&i.naturalHeight>=180).sort((a,b)=>(b.naturalWidth*b.naturalHeight)-(a.naturalWidth*a.naturalHeight));if(!imgs.length){alert('RefVault: No large reference image found on this page. Use the RefVault Chrome Extension for full-tab screenshot!');return;}const imgUrl=imgs[0].currentSrc||imgs[0].src;fetch('http://localhost:4321/api/references/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imageUrl:imgUrl,sourceUrl:location.href,title:document.title,workspaceId:'${workspace.id}'})}).then(r=>r.json()).then(d=>{if(d.error)alert('RefVault error: '+d.error);else alert('Saved to RefVault (${workspace.name})!');}).catch(()=>alert('RefVault server is not running on localhost:4321'));})();`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Share &ldquo;{workspace.name}&rdquo; with Claude</h2>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Send structured design specs &amp; compressed references — save up to 90% on AI image credits while getting sharper UI.
            </p>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tabs">
            <button
              className={`tab-btn ${tab === 'mcp' ? 'active' : ''}`}
              onClick={() => setTab('mcp')}
            >
              <Terminal size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
              Claude Desktop / Code (MCP)
            </button>
            <button
              className={`tab-btn ${tab === 'web' ? 'active' : ''}`}
              onClick={() => setTab('web')}
            >
              <UploadCloud size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
              Claude.ai Web Brief (0 Image Tokens)
            </button>
            <button
              className={`tab-btn ${tab === 'extension' ? 'active' : ''}`}
              onClick={() => setTab('extension')}
            >
              <Puzzle size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
              Behance / Dribbble Capture
            </button>
          </div>

          {tab === 'mcp' && (
            <>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="field-label" style={{ margin: 0 }}>
                    1. Add to Claude Desktop (`claude_desktop_config.json`) or Claude Code MCP config
                  </span>
                  <button
                    className="btn"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => copyText('mcp-json', mcpJson, 'MCP config JSON')}
                  >
                    {copiedId === 'mcp-json' ? <Check size={13} /> : <Copy size={13} />}
                    Copy Config
                  </button>
                </div>
                <pre className="code-block">{mcpJson}</pre>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="field-label" style={{ margin: 0 }}>
                    2. Prompt to paste in Claude (connects directly to this workspace)
                  </span>
                  <button
                    className="btn btn-primary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => copyText('mcp-prompt', claudeMcpPrompt, 'Claude MCP prompt')}
                  >
                    {copiedId === 'mcp-prompt' ? <Check size={13} /> : <Copy size={13} />}
                    Copy Prompt
                  </button>
                </div>
                <pre className="code-block">{claudeMcpPrompt}</pre>
              </div>
            </>
          )}

          {tab === 'web' && (
            <>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Local Brief URL: <code style={{ color: 'var(--text-primary)' }}>{shareUrl}</code>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn" onClick={downloadBrief}>
                    <Download size={14} /> Download .md
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => copyText('web-pack', claudeWebPack, 'Claude Web Brief')}
                  >
                    {copiedId === 'web-pack' ? <Check size={14} /> : <Copy size={14} />}
                    Copy Prompt + Brief
                  </button>
                </div>
              </div>
              <pre className="code-block" style={{ maxHeight: 360, overflowY: 'auto' }}>
                {briefMd}
              </pre>
            </>
          )}

          {tab === 'extension' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="spec-card">
                <strong>Option A — RefVault Chrome / Edge Extension (Recommended)</strong>
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  Captures either the visible page screenshot OR right-click &rarr;{' '}
                  <em>&ldquo;Save image to RefVault&rdquo;</em> directly from Behance, Dribbble, and Pinterest with
                  page URL &amp; title auto-attached.
                </p>
                <ol style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <li>Open <code>chrome://extensions</code> (or <code>edge://extensions</code>)</li>
                  <li>Enable <strong>Developer mode</strong> (top right)</li>
                  <li>Click <strong>Load unpacked</strong> and select the <code>extension</code> folder inside your RefVault project</li>
                </ol>
              </div>

              <div className="spec-card">
                <strong>Option B — Instant Bookmarklet (Zero Install)</strong>
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  Drag this button to your bookmarks bar. Clicking it on any Dribbble/Behance/Pinterest page sends the hero image straight into <strong>{workspace.name}</strong>:
                </p>
                <div style={{ marginTop: 4 }}>
                  <a
                    href={bookmarkletHref}
                    className="btn btn-primary"
                    style={{ textDecoration: 'none' }}
                    onClick={(e) => {
                      e.preventDefault();
                      onToast('Drag this button onto your browser bookmarks bar!');
                    }}
                  >
                    + Save to RefVault ({workspace.name})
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

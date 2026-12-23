import { useMemo, useState } from 'react';
import { Check, FolderPlus, Inbox, X } from 'lucide-react';
import { SpotIcon, type SpotName } from '../components/SpotIcon';
import { ProjectCard } from '../components/ProjectCard';
import type { ReferenceItem, ScreenshotInboxItem, Workspace } from '../types';

interface HomeViewProps {
  workspaces: Workspace[];
  workspacesLoading: boolean;
  references: ReferenceItem[];
  referencesLoading: boolean;
  inboxItems: ScreenshotInboxItem[];
  aiConnected: boolean;
  onOpenToSort: () => void;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onAddReference: () => void;
  onConnectAi: () => void;
}

const CHECKLIST_KEY = 'refvault-home-checklist-hidden';
const WEB_SOURCES = new Set(['behance', 'dribbble', 'pinterest', 'web']);

function greeting(): { text: string; icon: SpotName } {
  const h = new Date().getHours();
  if (h < 5) return { text: 'Working late', icon: 'moon' };
  if (h < 12) return { text: 'Good morning', icon: 'sunrise' };
  if (h < 17) return { text: 'Good afternoon', icon: 'sun' };
  return { text: 'Good evening', icon: 'moon' };
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}


/** Home answers one question: what do I do next? */
export function HomeView(props: HomeViewProps) {
  const {
    workspaces,
    workspacesLoading,
    references,
    referencesLoading,
    inboxItems,
    aiConnected,
    onOpenToSort,
    onOpenProject,
    onNewProject,
    onAddReference,
    onConnectAi,
  } = props;

  const [checklistHidden, setChecklistHidden] = useState(() => {
    try {
      return localStorage.getItem(CHECKLIST_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toSort = useMemo(() => inboxItems.filter((i) => !i.alreadyImported), [inboxItems]);
  const sorted = useMemo(() => [...references].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [references]);
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const savedThisWeek = sorted.filter((r) => Date.parse(r.createdAt) >= weekAgo).length;

  const projects = useMemo(() => {
    const byProject = new Map<string, ReferenceItem[]>();
    for (const ref of sorted) {
      const list = byProject.get(ref.workspaceId) ?? [];
      list.push(ref);
      byProject.set(ref.workspaceId, list);
    }
    return [...workspaces]
      .map((w) => {
        const refs = byProject.get(w.id) ?? [];
        const last = refs[0]?.createdAt ?? w.updatedAt;
        return { project: w, refs, last };
      })
      .sort((a, b) => b.last.localeCompare(a.last))
      .slice(0, 4);
  }, [workspaces, sorted]);

  const steps = [
    { id: 'refs', label: 'Save 5 references', done: references.length >= 5, action: onAddReference },
    { id: 'sort', label: 'Clear To sort', done: toSort.length === 0, action: onOpenToSort },
    { id: 'web', label: 'Save one from the browser extension', done: references.some((r) => WEB_SOURCES.has(r.sourcePlatform)), action: onConnectAi },
    { id: 'ai', label: 'Connect your AI', done: aiConnected, action: onConnectAi },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const showChecklist = !checklistHidden && doneCount < steps.length;

  function hideChecklist() {
    setChecklistHidden(true);
    try {
      localStorage.setItem(CHECKLIST_KEY, '1');
    } catch {
      // ignore
    }
  }

  const loading = workspacesLoading || referencesLoading;
  const hello = greeting();

  return (
    <div className="content-scroll page home-page">
      <header className="page-head">
        <h1 className="page-title home-greeting">
          <SpotIcon name={hello.icon} size={40} className="home-greeting-icon" />
          {hello.text}
        </h1>
        <p className="page-meta num">
          {loading
            ? 'Loading your library…'
            : `${plural(references.length, 'reference')} · ${plural(workspaces.length, 'project')} · ${savedThisWeek} saved this week`}
        </p>
      </header>

      <div className={`home-layout${showChecklist ? ' has-aside' : ''}`}>
        <div className="home-main">
          <section className="capture-bar" aria-label="Add references">
            <span className="capture-icon" aria-hidden="true">
              <SpotIcon name="frame" size={32} />
            </span>
            <div className="capture-copy">
              <p className="capture-title">Drop images anywhere, or paste with Ctrl+V</p>
              <p className="capture-sub">RefVault sorts them, pulls the palette and keeps the source link.</p>
            </div>
            <div className="capture-actions">
              <button type="button" className="btn" onClick={onAddReference}>
                Add reference
              </button>
            </div>
          </section>

          {toSort.length > 0 && (
            <section className="home-section tosort-card" aria-labelledby="home-tosort-title">
              <div className="tosort-count">
                <span className="tosort-number num">{toSort.length}</span>
                <div>
                  <h2 id="home-tosort-title" className="section-title">
                    To sort
                  </h2>
                  <p className="section-sub">
                    {toSort.length === 1 ? 'screenshot is' : 'screenshots are'} waiting in your screenshots folder.
                  </p>
                </div>
              </div>
              <ul className="tosort-thumbs" aria-hidden="true">
                {toSort.slice(0, 5).map((item) => (
                  <li key={item.filename}>
                    <img src={`/api/screenshots/preview?file=${encodeURIComponent(item.filename)}`} alt="" loading="lazy" />
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-primary" onClick={onOpenToSort}>
                <Inbox size={15} aria-hidden="true" /> Sort now
              </button>
            </section>
          )}

          <section className="home-section" aria-labelledby="home-continue-title">
            <div className="section-head">
              <h2 id="home-continue-title" className="section-title">
                Continue
              </h2>
              <button type="button" className="text-link-btn" onClick={onNewProject}>
                <FolderPlus size={14} aria-hidden="true" /> New project
              </button>
            </div>
            {loading && projects.length === 0 ? (
              <div className="project-grid" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="project-card is-loading" />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <button type="button" className="empty-card-btn" onClick={onNewProject}>
                <SpotIcon name="folder" size={36} />
                <span className="empty-card-title">Create your first project</span>
                <span className="empty-card-sub">A project keeps the references and brief for one piece of work.</span>
              </button>
            ) : (
              <ul className="project-grid">
                {projects.map(({ project, refs }) => (
                  <li key={project.id}>
                    <ProjectCard project={project} refs={refs} onOpen={() => onOpenProject(project.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {showChecklist && (
          <aside className="home-aside" aria-labelledby="home-setup-title">
            <div className="setup-card">
              <div className="setup-head">
                <SpotIcon name="checklist" size={32} />
                <div className="setup-head-text">
                  <h2 id="home-setup-title" className="section-title">
                    Get set up
                  </h2>
                  <p className="section-sub num">
                    {doneCount} of {steps.length} done
                  </p>
                </div>
                <button type="button" className="icon-btn" onClick={hideChecklist} aria-label="Hide setup checklist">
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
              <div className="setup-progress" aria-hidden="true">
                <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </div>
              <ol className="setup-list">
                {steps.map((step) => (
                  <li key={step.id}>
                    <button type="button" className={`setup-step${step.done ? ' is-done' : ''}`} onClick={step.action} disabled={step.done}>
                      <span className="setup-check" aria-hidden="true">
                        {step.done && <Check size={12} />}
                      </span>
                      <span>{step.label}</span>
                      <span className="visually-hidden">{step.done ? '(done)' : ''}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

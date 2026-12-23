import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../api';
import { ProjectCard } from '../components/ProjectCard';
import { EmptyState } from '../components/EmptyState';
import type { ReferenceItem, Workspace } from '../types';

interface ProjectsViewProps {
  workspaces: Workspace[];
  loading: boolean;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
}

type Sort = 'recent' | 'name' | 'size';

/** Projects: every project as a card, newest activity first. */
export function ProjectsView({ workspaces, loading, onOpenProject, onNewProject }: ProjectsViewProps) {
  const [refs, setRefs] = useState<ReferenceItem[]>([]);
  const [sort, setSort] = useState<Sort>('recent');

  const loadRefs = useCallback(() => {
    api
      .listReferences({ workspaceId: 'all' })
      .then((r) => setRefs([...r.references].sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
      .catch(() => setRefs([]));
  }, []);

  useEffect(loadRefs, [loadRefs]);

  const rows = useMemo(() => {
    const list = workspaces.map((w) => {
      const own = refs.filter((r) => r.workspaceId === w.id);
      return { project: w, refs: own, last: own[0]?.createdAt ?? w.updatedAt };
    });
    if (sort === 'name') list.sort((a, b) => a.project.name.localeCompare(b.project.name));
    else if (sort === 'size') list.sort((a, b) => (b.project.referenceCount ?? 0) - (a.project.referenceCount ?? 0));
    else list.sort((a, b) => b.last.localeCompare(a.last));
    return list;
  }, [workspaces, refs, sort]);

  return (
    <div className="content-scroll page">
      <header className="page-head page-head-row">
        <div className="page-head-text">
          <h1 className="page-title">Projects</h1>
          <p className="page-meta num">
            {workspaces.length} {workspaces.length === 1 ? 'project' : 'projects'} · each keeps its references and brief
          </p>
        </div>
        <div className="page-head-actions">
          <div className="segmented" role="radiogroup" aria-label="Sort projects">
            {(['recent', 'name', 'size'] as Sort[]).map((key) => (
              <button key={key} type="button" role="radio" aria-checked={sort === key} className="segmented-btn" onClick={() => setSort(key)}>
                {key === 'recent' ? 'Recent' : key === 'name' ? 'Name' : 'Most references'}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={onNewProject}>
            <Plus size={15} aria-hidden="true" /> New project
          </button>
        </div>
      </header>

      {loading && workspaces.length === 0 ? (
        <div className="project-grid" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="project-card is-loading" />
          ))}
        </div>
      ) : workspaces.length === 0 ? (
        <EmptyState
          scene="projects"
          title="Start your first project"
          actions={
            <button type="button" className="btn btn-primary" onClick={onNewProject}>
              <Plus size={15} aria-hidden="true" /> New project
            </button>
          }
        >
          A project keeps the references and brief for one piece of work.
        </EmptyState>
      ) : (
        <ul className="project-grid">
          {rows.map(({ project, refs: own }) => (
            <li key={project.id}>
              <ProjectCard project={project} refs={own} onOpen={() => onOpenProject(project.id)} />
            </li>
          ))}
          <li>
            <button type="button" className="project-card project-card-new" onClick={onNewProject}>
              <Plus size={20} aria-hidden="true" />
              <span>New project</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

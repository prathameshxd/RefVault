import { ArrowRight, FolderPlus } from 'lucide-react';
import type { ReferenceItem, Workspace } from '../types';

function nextStep(project: Workspace, refCount: number): string {
  if (refCount === 0) return 'Add references';
  if (!project.designDirection.trim() && !project.description.trim()) return 'Write the brief';
  return 'Open project';
}

/** A project as a card: cover mosaic of its latest references, name, count and next step. */
export function ProjectCard({ project, refs, onOpen }: { project: Workspace; refs: ReferenceItem[]; onOpen: () => void }) {
  const count = project.referenceCount ?? refs.length;
  return (
    <button type="button" className="project-card" onClick={onOpen}>
      <span className={`project-cover count-${Math.min(refs.length, 3)}`}>
        {refs.slice(0, 3).map((ref) => (
          <img key={ref.id} src={`/vault/${ref.thumbPath}`} alt="" loading="lazy" />
        ))}
        {refs.length === 0 && (
          <span className="project-cover-empty" aria-hidden="true">
            <FolderPlus size={22} />
          </span>
        )}
      </span>
      <span className="project-card-body">
        <span className="project-card-name">{project.name}</span>
        <span className="project-card-meta num">
          {count} {count === 1 ? 'reference' : 'references'}
        </span>
        <span className="project-card-next">
          {nextStep(project, refs.length)} <ArrowRight size={13} aria-hidden="true" />
        </span>
      </span>
    </button>
  );
}

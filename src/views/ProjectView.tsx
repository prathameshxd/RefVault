import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { ArrowLeft } from 'lucide-react';
import { DelayedGhostLoading } from '../components/GhostGrid';
import { ReferenceCard } from '../components/ReferenceCard';
import { useMasonry } from '../hooks/useMasonry';
import { EmptyState } from '../components/EmptyState';
import type { ReferenceItem, Workspace } from '../types';

interface ProjectViewProps {
  project: Workspace;
  references: ReferenceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  onOpenReference: (ref: ReferenceItem) => void;
  onToast: (msg: string) => void;
  onSave: (patch: { name?: string; description?: string; designDirection?: string }) => Promise<void>;
  onAddReference: () => void;
  onConnectAi: () => void;
}

export function ProjectView({
  project,
  references,
  loading,
  error,
  onRetry,
  onBack,
  onOpenReference,
  onToast,
  onSave,
  onAddReference,
  onConnectAi,
}: ProjectViewProps) {
  const [name, setName] = useState(project.name);
  const [brief, setBrief] = useState(project.designDirection);
  const [notes, setNotes] = useState(project.description);
  const [saving, setSaving] = useState(false);

  const { containerRef, columns } = useMasonry(references, (r) =>
    r.width > 0 && r.height > 0 ? r.width / r.height : 1.33,
  );

  useEffect(() => {
    setName(project.name);
    setBrief(project.designDirection);
    setNotes(project.description);
  }, [project.id, project.name, project.designDirection, project.description]);

  const dirty = name !== project.name || brief !== project.designDirection || notes !== project.description;

  async function save() {
    setSaving(true);
    try {
      await onSave({ name: name.trim() || project.name, designDirection: brief, description: notes });
      onToast('Saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save the project.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="content-scroll page">
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeft size={14} aria-hidden="true" />
        Projects
      </button>
      <header className="page-head page-head-row project-head">
        <div className="page-head-text">
          <h1 className="page-title">{project.name}</h1>
          <p className="page-meta num">
            {project.referenceCount ?? references.length} {(project.referenceCount ?? references.length) === 1 ? 'reference' : 'references'}
          </p>
          {project.designDirection && <p className="project-brief-line">{project.designDirection}</p>}
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn" onClick={onConnectAi}>
            Connect AI
          </button>
          <button type="button" className="btn btn-primary" onClick={onAddReference}>
            Add reference
          </button>
        </div>
      </header>

      <Tabs className="page-tabs">
        <TabList className="underline-tabs" aria-label="Project sections">
          <Tab id="references" className="underline-tab">
            References <span className="tab-count num">{references.length}</span>
          </Tab>
          <Tab id="brief" className="underline-tab">
            Brief
          </Tab>
        </TabList>

        <TabPanel id="references" className="page-panel">
          {error ? (
            <div className="empty-inline" role="alert">
              <span>{error}</span>
              <button type="button" className="text-link-btn" onClick={onRetry}>
                Retry
              </button>
            </div>
          ) : loading ? (
            <DelayedGhostLoading />
          ) : references.length === 0 ? (
            <EmptyState
              scene="project"
              title="Fill this project"
              actions={
                <button type="button" className="btn" onClick={onAddReference}>
                  Add reference
                </button>
              }
            >
              Add references or paste a screenshot with Ctrl+V. Write the brief in the Brief tab.
            </EmptyState>
          ) : (
            <div ref={containerRef} className="masonry-grid">
              {columns.map((col, colIdx) => (
                <div key={colIdx} className="masonry-col">
                  {col.map(({ item, index }) => (
                    <ReferenceCard
                      key={item.id}
                      reference={item}
                      workspaceName={project.name}
                      index={index}
                      onOpen={() => onOpenReference(item)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </TabPanel>

        <TabPanel id="brief" className="page-panel">
          <section className="brief-panel" aria-labelledby="brief-title">
            <h2 id="brief-title" className="home-section-title">
              Workspace brief
            </h2>
            <div className="field">
              <label className="field-label" htmlFor="project-name">
                Name
              </label>
              <input
                id="project-name"
                className="input"
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="project-brief">
                Design direction
              </label>
              <textarea
                id="project-brief"
                className="textarea"
                rows={4}
                placeholder="Restrained monochrome surfaces, tabular numbers, clear spatial rhythm."
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="project-notes">
                Notes
              </label>
              <textarea
                id="project-notes"
                className="textarea"
                rows={4}
                placeholder="Audience, goals, and constraints."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
            <div className="brief-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void save()}
                disabled={!dirty || saving}
              >
                {saving ? 'Saving...' : 'Save brief'}
              </button>
              {dirty && <span className="field-helper">Unsaved changes</span>}
            </div>
          </section>
        </TabPanel>
      </Tabs>
    </div>
  );
}

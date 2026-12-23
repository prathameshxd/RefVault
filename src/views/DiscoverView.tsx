import { Boxes, Component, Frame, LayoutTemplate, Shapes, Smartphone } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';

const SHELVES = [
  { icon: Boxes, title: 'Design systems', note: 'Complete systems with tokens, styles and components.' },
  { icon: Component, title: 'UI kits', note: 'Ready screens and components for web and SaaS.' },
  { icon: Smartphone, title: 'Mobile kits', note: 'iOS and Android patterns, flows and navigation.' },
  { icon: LayoutTemplate, title: 'Wireframe kits', note: 'Low-fidelity blocks for fast structure work.' },
  { icon: Shapes, title: 'Icon sets', note: 'Consistent, licensed icon families.' },
  { icon: Frame, title: 'Mockups', note: 'Device frames and presentation scenes for case studies.' },
];

/** Discover: curated free Figma Community resources. Not live yet, so it says exactly what is coming. */
export function DiscoverView() {
  return (
    <div className="content-scroll page">
      <header className="page-head page-head-row">
        <div className="page-head-text">
          <h1 className="page-title">Discover</h1>
          <p className="page-meta">Free Figma Community resources, picked by designers</p>
        </div>
        <span className="status-chip">Coming soon</span>
      </header>

      <EmptyState scene="discover" title="On the lookout" compact>
        Each resource will link to its Figma Community page, credit its creator and show its licence. Save the ones you
        like to your library or straight into a project.
      </EmptyState>

      <ul className="shelf-grid">
        {SHELVES.map(({ icon: Icon, title, note }) => (
          <li key={title} className="shelf-card">
            <span className="shelf-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className="shelf-title">{title}</span>
            <span className="shelf-note">{note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

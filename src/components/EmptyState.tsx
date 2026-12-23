import type { ReactNode } from 'react';

/**
 * Empty states with the RefVault character: loose ink lines plus two offset spot inks
 * (pink, blue). Lines follow the theme ink; the inks stay the same in both themes.
 */
export type EmptyScene =
  | 'library'
  | 'tosort'
  | 'folder'
  | 'project'
  | 'projects'
  | 'discover'
  | 'error';

const Eyes = ({ x, y }: { x: number; y: number }) => (
  <>
    <circle cx={x} cy={y} r="2.4" className="ill-dot" />
    <circle cx={x + 13} cy={y} r="2.4" className="ill-dot" />
  </>
);

/** The character's body, standing on the ground line, centred on cx. */
const Body = ({ cx, base = 156 }: { cx: number; base?: number }) => (
  <path className="ill-ln" d={`M${cx - 21} ${base}c-5-22 3-42 21-43 18 1 26 21 21 43`} />
);

const Ground = () => <path className="ill-ln ill-thin" d="M24 164c34-3 128-3 162 0" />;

const SCENES: Record<EmptyScene, ReactNode> = {
  library: (
    <>
      <path className="ill-blue" transform="translate(5 4)" d="M150 22c6-8 18-8 22 0 8-2 14 6 10 12H146c-6-2-4-12 4-12z" />
      <path className="ill-ln" d="M150 22c6-8 18-8 22 0 8-2 14 6 10 12H146c-6-2-4-12 4-12z" />
      <rect className="ill-pink" x="66" y="42" width="88" height="62" rx="2" transform="translate(7 5)" />
      <path className="ill-ln" d="M60 36l102 1-1 74-101-1z" />
      <path className="ill-ln ill-thin" d="M68 44l86 1-1 58-85-1z" />
      <Body cx={111} />
      <Eyes x={105} y={128} />
      <path className="ill-ln" d="M106 137c3 3 8 3 11 0M92 132c-8-6-14-14-18-21M130 132c8-6 14-14 18-21M100 156l-4 6M122 156l4 6" />
      <Ground />
      <path className="ill-ln ill-thin" d="M46 34l-8-6M44 52h-10M176 60l9-3M172 80l9 3" />
    </>
  ),
  tosort: (
    <>
      <circle className="ill-pink" cx="168" cy="36" r="15" transform="translate(5 4)" />
      <circle className="ill-ln" cx="168" cy="36" r="15" />
      <path className="ill-blue" transform="translate(4 6)" d="M54 86c24 40 78 42 102 0-20 26-82 26-102 0z" />
      <path className="ill-ln" d="M22 150l4-56 28 1-3 55M28 112h24M27 130h25M156 150l2-56 30 1-2 55M157 112h29M157 130h29" />
      <path className="ill-ln" d="M54 86c22 38 80 40 102 0" />
      <path className="ill-ln ill-thin" d="M54 86c22 24 80 26 102 0" />
      <circle className="ill-ln" cx="82" cy="98" r="11" />
      <path className="ill-ln" d="M76 98c1.5 2 3.5 2 5 0M85 98c1.5 2 3.5 2 5 0M92 104c14 6 30 6 44 0" />
      <path className="ill-ln ill-thin" d="M102 60h10l-10 10h10M118 48h7l-7 7h7" />
      <Ground />
    </>
  ),
  folder: (
    <>
      <path className="ill-blue" transform="translate(4 4)" d="M30 70h34l8 10h-42z" />
      <path className="ill-ln" d="M28 68h36l8 10h40v54H28z" />
      <path className="ill-pink" transform="translate(5 5)" d="M150 46l14 10-6 8-14-10z" />
      <path className="ill-ln" d="M112 104c14 0 18-16 30-16M150 46l14 10-6 8-14-10zM164 56l8 6M146 74c4 6 6 12 4 18" />
      <path className="ill-ln ill-thin" d="M134 66l-6-6M140 58l-2-8M128 76h-8" />
      <Body cx={160} />
      <Eyes x={153} y={130} />
      <path className="ill-ln" d="M154 142c3-2 9-2 12 0M141 132c-6-6-10-14-11-22" />
      <Ground />
    </>
  ),
  project: (
    <>
      <path className="ill-pink" transform="translate(6 5)" d="M56 52h30l8 10h52v52H56z" />
      <path className="ill-ln" d="M54 50h32l8 10h54v56H54z" />
      <path className="ill-ln ill-thin" d="M66 80h50M66 92h70M66 104h40" />
      <circle className="ill-blue" cx="40" cy="34" r="10" transform="translate(4 3)" />
      <circle className="ill-ln" cx="40" cy="34" r="10" />
      <Body cx={120} base={158} />
      <Eyes x={113} y={134} />
      <path className="ill-ln" d="M114 145c3 3 8 3 11 0M101 136c-6-4-10-10-12-18M139 136c6-4 10-10 12-18" />
      <Ground />
    </>
  ),
  projects: (
    <>
      <path className="ill-blue" transform="translate(5 5)" d="M40 44h28l8 9h46v46H40z" />
      <path className="ill-ln" d="M38 42h30l8 9h48v50H38z" />
      <path className="ill-pink" transform="translate(5 5)" d="M60 64h28l8 9h46v46H60z" />
      <path className="ill-ln" d="M58 62h30l8 9h48v50H58z" />
      <path className="ill-ln ill-thin" d="M98 90v14M91 97h14" />
      <Body cx={160} />
      <Eyes x={153} y={130} />
      <path className="ill-ln" d="M154 140c3 3 8 3 11 0M141 132c-6-4-8-8-10-12M179 132c5-6 8-14 8-22M186 104l2-6M180 100l-4-4" />
      <Ground />
    </>
  ),
  discover: (
    <>
      <circle className="ill-pink" cx="166" cy="34" r="13" transform="translate(5 4)" />
      <circle className="ill-ln" cx="166" cy="34" r="13" />
      <circle className="ill-blue" cx="92" cy="96" r="9" transform="translate(3 3)" />
      <circle className="ill-blue" cx="118" cy="96" r="9" transform="translate(3 3)" />
      <circle className="ill-ln" cx="92" cy="96" r="9" />
      <circle className="ill-ln" cx="118" cy="96" r="9" />
      <path className="ill-ln" d="M101 96h8M88 105c-4 8-6 16-6 22M122 105c4 8 6 16 6 22" />
      <Body cx={105} />
      <path className="ill-ln" d="M98 140c4 2 10 2 14 0" />
      <path className="ill-ln ill-thin" d="M30 60c10-6 20-6 30 0M140 70c8-4 16-4 24 0" />
      <Ground />
    </>
  ),
  error: (
    <>
      <path className="ill-blue" transform="translate(4 4)" d="M60 70c10-26 70-26 80 0z" />
      <path className="ill-ln" d="M58 70c10-28 74-28 84 0M100 42v86c0 8 12 8 12 0" />
      <path className="ill-ln ill-thin" d="M50 30v8M74 22v8M128 22v8M152 30v8M40 56v8M162 56v8" />
      <Body cx={100} />
      <Eyes x={94} y={130} />
      <path className="ill-ln" d="M95 142c3-2 8-2 11 0M118 132c-4-2-6-2-6-4" />
      <Ground />
    </>
  ),
};

interface EmptyStateProps {
  scene: EmptyScene;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ scene, title, children, actions, compact }: EmptyStateProps) {
  return (
    <div className={`empty-ill${compact ? ' is-compact' : ''}`}>
      <svg className="empty-ill-art" viewBox="0 0 210 180" aria-hidden="true" focusable="false">
        {SCENES[scene]}
      </svg>
      <h2 className="empty-ill-title">{title}</h2>
      {children && <p className="empty-ill-sub">{children}</p>}
      {actions && <div className="empty-ill-actions">{actions}</div>}
    </div>
  );
}

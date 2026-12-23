import type { ReactNode } from 'react';

/**
 * RefVault spot icons: the illustration style at icon size. Ink line on top, one offset
 * spot ink (pink or blue) underneath. For brand moments only; controls keep plain icons.
 */
export type SpotName =
  | 'sunrise'
  | 'sun'
  | 'moon'
  | 'frame'
  | 'tray'
  | 'folder'
  | 'pin'
  | 'plug'
  | 'sparkle'
  | 'checklist'
  | 'grab'
  | 'viewfinder';

const OFF = 'translate(1.6 1.6)';

const ICONS: Record<SpotName, ReactNode> = {
  sunrise: (
    <>
      <path className="ill-pink" transform={OFF} d="M8 22a8 8 0 0 1 16 0z" />
      <path className="ill-ln" d="M5 22h22M8 22a8 8 0 0 1 16 0M16 6v3M8 9.5l2 2M24 9.5l-2 2M11 26h10" />
    </>
  ),
  sun: (
    <>
      <circle className="ill-pink" transform={OFF} cx="16" cy="16" r="6" />
      <circle className="ill-ln" cx="16" cy="16" r="6" />
      <path className="ill-ln" d="M16 4v3M16 25v3M4 16h3M25 16h3M7.5 7.5l2 2M22.5 22.5l2 2M7.5 24.5l2-2M22.5 9.5l2-2" />
    </>
  ),
  moon: (
    <>
      <path className="ill-blue" transform={OFF} d="M19 6a10 10 0 1 0 7 15A8 8 0 0 1 19 6z" />
      <path className="ill-ln" d="M19 6a10 10 0 1 0 7 15A8 8 0 0 1 19 6z" />
      <path className="ill-ln" d="M7 6v4M5 8h4M25 4v2.5M23.8 5.2h2.5" />
    </>
  ),
  frame: (
    <>
      <rect className="ill-pink" transform={OFF} x="7" y="9" width="18" height="14" rx="1.5" />
      <rect className="ill-ln" x="5" y="7" width="22" height="18" rx="2" />
      <path className="ill-ln" d="M8 21l5-5 4 4 3-3 4 4" />
      <circle className="ill-ln" cx="20.5" cy="12" r="1.6" />
    </>
  ),
  tray: (
    <>
      <path className="ill-blue" transform={OFF} d="M5 18h6l2 3h6l2-3h6v6H5z" />
      <path className="ill-ln" d="M5 18l3-10h16l3 10v7H5zM5 18h6l2 3h6l2-3h6M12 12h8" />
    </>
  ),
  folder: (
    <>
      <path className="ill-pink" transform={OFF} d="M6 13h20v11H6z" />
      <path className="ill-ln" d="M5 9h8l2 3h12v13H5zM5 13h22" />
    </>
  ),
  pin: (
    <>
      <circle className="ill-pink" transform={OFF} cx="16" cy="11" r="5" />
      <circle className="ill-ln" cx="16" cy="11" r="5" />
      <path className="ill-ln" d="M16 16v11M10 16.5h12" />
    </>
  ),
  plug: (
    <>
      <path className="ill-blue" transform={OFF} d="M9 12h14v4a7 7 0 0 1-14 0z" />
      <path className="ill-ln" d="M12 5v6M20 5v6M9 11h14v5a7 7 0 0 1-14 0zM16 23v5" />
    </>
  ),
  sparkle: (
    <>
      <path className="ill-pink" transform={OFF} d="M15 6c1 6 3 8 8 9-5 1-7 3-8 9-1-6-3-8-8-9 5-1 7-3 8-9z" />
      <path className="ill-ln" d="M15 6c1 6 3 8 8 9-5 1-7 3-8 9-1-6-3-8-8-9 5-1 7-3 8-9zM25 4v4M23 6h4" />
    </>
  ),
  checklist: (
    <>
      <rect className="ill-blue" transform={OFF} x="8" y="6" width="16" height="20" rx="2" />
      <rect className="ill-ln" x="7" y="5" width="18" height="22" rx="2" />
      <path className="ill-ln" d="M11 12l1.6 1.6L15 11M18 12.5h3M11 19l1.6 1.6L15 18M18 19.5h3" />
    </>
  ),
  grab: (
    <>
      <rect className="ill-pink" transform={OFF} x="5" y="7" width="17" height="13" rx="1.5" />
      <rect className="ill-ln" x="4" y="5" width="19" height="15" rx="2" />
      <path className="ill-ln" d="M7 17l4-4 3 3 2-2 3 3" />
      <path className="ill-ln" d="M19 16l2.5 10 2-3.5 4 3 1.5-1.8-3.5-3.3 3.5-1.6z" />
    </>
  ),
  viewfinder: (
    <>
      <rect className="ill-blue" transform={OFF} x="11" y="11" width="10" height="10" rx="2" />
      <path className="ill-ln" d="M4 11V6a2 2 0 0 1 2-2h5M21 4h5a2 2 0 0 1 2 2v5M28 21v5a2 2 0 0 1-2 2h-5M11 28H6a2 2 0 0 1-2-2v-5" />
      <rect className="ill-ln" x="11" y="11" width="10" height="10" rx="2" />
    </>
  ),
};

export function SpotIcon({ name, size = 28, className }: { name: SpotName; size?: number; className?: string }) {
  return (
    <svg
      className={`spot-icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

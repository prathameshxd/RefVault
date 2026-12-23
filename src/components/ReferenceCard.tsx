import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { ReferenceItem } from '../types';

interface ReferenceCardProps {
  reference: ReferenceItem;
  workspaceName?: string;
  index?: number;
  onOpen: () => void;
}

const PLATFORM_LABEL: Record<string, string> = {
  behance: 'Behance',
  dribbble: 'Dribbble',
  pinterest: 'Pinterest',
  screenshot: 'Screenshot',
  web: 'Web',
  clipboard: 'Clipboard',
};

function SwatchDot({ hex }: { hex: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty('--dot-color', hex);
  }, [hex]);
  return <span ref={ref} className="ref-tile-swatch" title={hex} />;
}

export function ReferenceCard({
  reference,
  workspaceName,
  index = 0,
  onOpen,
}: ReferenceCardProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  const ratio =
    reference.width > 0 && reference.height > 0
      ? Math.max(reference.width / reference.height, 0.5)
      : 1.33;
  const swatches = reference.colors.slice(0, 5);
  const sourceLabel = PLATFORM_LABEL[reference.sourcePlatform] || reference.sourcePlatform;
  const metaLine = workspaceName ? `${sourceLabel} · ${workspaceName}` : sourceLabel;
  const delayMs = Math.min(index, 12) * 20;

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    el.style.setProperty('--ratio', String(ratio));
    el.style.setProperty('--enter-delay', `${delayMs}ms`);
    if (reference.placeholderColor) {
      el.style.setProperty('--placeholder', reference.placeholderColor);
    }
  }, [ratio, delayMs, reference.placeholderColor]);

  return (
    <div className="ref-tile">
      <button
        type="button"
        className="ref-card-open"
        onClick={onOpen}
        aria-label={`Open ${reference.title || `${reference.category} reference`}`}
      />
      <div
        ref={frameRef}
        className="ref-tile-frame"
        data-ref-vt={reference.id}
        data-light-shot={reference.themeMode === 'light' ? 'true' : undefined}
      >
        {reference.placeholderDataUrl && (
          <img
            className="ref-tile-blur"
            src={reference.placeholderDataUrl}
            alt=""
            aria-hidden="true"
          />
        )}
        <img
          className={`ref-tile-img${loaded ? ' is-loaded' : ''}`}
          src={`/vault/${reference.thumbPath}`}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
        />

        {reference.aiAnalysis && (
          <span
            className="ref-spec-dot"
            title="Spec ready"
            aria-label="Spec ready"
          />
        )}

        {reference.sourceUrl && (
          <a
            href={reference.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ref-tile-ext"
            aria-label="Open source URL"
            title="Open source URL"
            onClick={(e) => e.stopPropagation()}
          >
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}

        <div className="ref-tile-hover" aria-hidden="true">
          <span className="ref-tile-meta">{metaLine}</span>
          {swatches.length > 0 && (
            <div className="ref-tile-swatches">
              {swatches.map((s) => (
                <SwatchDot key={s.hex} hex={s.hex} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 220px-tall horizontal scroll tile for Home "Continue" row. */
export function ContinueTile({
  reference,
  workspaceName,
  onOpen,
}: {
  reference: ReferenceItem;
  workspaceName?: string;
  onOpen: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ratio =
    reference.width > 0 && reference.height > 0
      ? Math.max(Math.min(reference.width / reference.height, 1.85), 0.56)
      : 1.33;
  const sourceLabel = PLATFORM_LABEL[reference.sourcePlatform] || reference.sourcePlatform;

  useLayoutEffect(() => {
    const el = btnRef.current;
    if (!el) return;
    el.style.setProperty('--ratio', String(ratio));
    if (reference.placeholderColor) {
      el.style.setProperty('--placeholder', reference.placeholderColor);
    }
  }, [ratio, reference.placeholderColor]);

  return (
    <button
      ref={btnRef}
      type="button"
      className="continue-tile"
      data-ref-vt={`continue-${reference.id}`}
      data-light-shot={reference.themeMode === 'light' ? 'true' : undefined}
      onClick={onOpen}
      aria-label={`Open ${reference.title || `${reference.category} reference`}`}
    >
      {reference.placeholderDataUrl && (
        <img className="ref-tile-blur" src={reference.placeholderDataUrl} alt="" aria-hidden="true" />
      )}
      <img
        className={`ref-tile-img${loaded ? ' is-loaded' : ''}`}
        src={`/vault/${reference.thumbPath}`}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
      />
      <div className="ref-tile-hover" aria-hidden="true">
        <span className="ref-tile-meta">{workspaceName ? `${sourceLabel} · ${workspaceName}` : sourceLabel}</span>
      </div>
    </button>
  );
}

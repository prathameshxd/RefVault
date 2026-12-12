import { useEffect, useRef } from 'react';

/**
 * Esc closes a modal, but only the top one: the handler runs only when this modal's
 * backdrop is the last `.modal-backdrop` on the page, so a modal opened on top of
 * another one closes first. Attach the returned ref to the `.modal-backdrop` element.
 */
export function useEscapeToClose<T extends HTMLElement = HTMLDivElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !ref.current) return;
      const backdrops = document.querySelectorAll('.modal-backdrop');
      if (backdrops[backdrops.length - 1] !== ref.current) return;
      e.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return ref;
}

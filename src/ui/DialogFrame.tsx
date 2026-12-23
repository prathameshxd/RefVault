import { useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';

interface DialogFrameProps {
  onClose: () => void;
  children: ReactNode;
  /** Renders the standard header with this title. Omit when the caller draws its own. */
  title?: string;
  /** Accessible name when the caller draws its own header. */
  label?: string;
  wide?: boolean;
  className?: string;
}

/**
 * One dialog shell for the whole app, built on react-aria-components.
 * It gives Esc, click-outside, focus trapping and focus return for free.
 */
export function DialogFrame({ onClose, children, title, label, wide, className }: DialogFrameProps) {
  // Plays the exit animation before the parent unmounts the dialog (Esc, backdrop, X).
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      onClose();
      return;
    }
    setClosing(true);
    window.setTimeout(onClose, 150);
  };

  return (
    <ModalOverlay
      className={`modal-backdrop${closing ? ' is-closing' : ''}`}
      isDismissable
      isOpen
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <Modal className="modal-shell">
        <Dialog
          className={`modal-card${wide ? ' wide' : ''}${className ? ` ${className}` : ''}`}
          aria-label={title ? undefined : (label ?? 'Dialog')}
        >
          {title && (
            <div className="modal-header">
              <Heading slot="title" className="modal-title">
                {title}
              </Heading>
              <button type="button" className="btn btn-ghost btn-icon" onClick={requestClose} aria-label="Close">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

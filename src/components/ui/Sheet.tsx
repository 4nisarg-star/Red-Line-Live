import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CloseIcon } from '../Icons';

interface Props {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  /** Fixed-height sheet, for lists that scroll */
  tall?: boolean;
  children: ReactNode;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Bottom sheet, drawn like a system sheet: scrim, grabber, glass close button. Escape closes it, and focus stays inside while it is open and is restored after. */
export function Sheet({ open, onClose, eyebrow, title, tall, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    if (!el) return;
    const returnTo = document.activeElement as HTMLElement | null;
    // Focus the dialog itself rather than a field, so a phone keyboard doesn't pop up on open.
    el.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      returnTo?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden />
      <div ref={ref} className={`sheet${tall ? ' tall' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <span className="grabber" aria-hidden />
        <div className="sheet-head">
          <span aria-hidden />
          <div className="sheet-heading">
            <h2 className="sheet-title" id={titleId}>
              {title}
            </h2>
            <div className="sheet-sub">{eyebrow}</div>
          </div>
          <button className="glass-round" onClick={onClose} aria-label="Close">
            <CloseIcon width={18} height={18} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

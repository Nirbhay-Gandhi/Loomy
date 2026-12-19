/* ============================================================
   PageActionsMenu.tsx — the single "⋯" destination for page
   chrome actions. Notes keep only Edit + this menu in their
   headline; app pages use the same menu in the embed header.

   The menu closes on outside click, Escape, or after an action.
   Links stay real links (Open app in a browser tab); everything
   else is a normal keyboard-accessible button.
   ============================================================ */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from '../../lib/toast';

export interface PageMenuItem {
  id: string;
  icon: string;
  label: string;
  title?: string;
  onClick?: () => void;
  href?: string;
  checked?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
}

interface Props {
  items: PageMenuItem[];
  /** Optional page metadata moved out of the visible page header. */
  meta?: ReactNode;
  buttonClassName?: string;
  label?: string;
}

/** Actions that used to be separate icon buttons in every page headline. */
export function standardPageMenuItems(): PageMenuItem[] {
  return [
    {
      id: 'save',
      icon: 'star',
      label: 'Save for later',
      onClick: () => toast('Saved for later — appears in your shortcuts', 'star'),
    },
    {
      id: 'watch',
      icon: 'visibility',
      label: 'Watch page',
      onClick: () => toast("Watching — you'll get notified about comments", 'visibility'),
    },
    {
      id: 'share',
      icon: 'share',
      label: 'Share',
      onClick: () => toast('Share link & permissions — Phase 2', 'share'),
    },
    {
      id: 'more',
      icon: 'drive_file_move',
      label: 'Export, move & restrictions',
      title: 'Page actions — export, move, restrictions',
      onClick: () => toast('Page actions — export, move, restrictions', 'more_horiz'),
    },
  ];
}

export function PageActionsMenu({
  items,
  meta,
  buttonClassName = 'act-btn ico-only',
  label = 'Page actions',
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const itemContents = (item: PageMenuItem) => (
    <>
      <span className="msr">{item.icon}</span>
      <span className="pm-label">{item.label}</span>
      {item.checked && <span className="msr pm-check">check</span>}
    </>
  );

  return (
    <div className="page-actions" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="msr">more_horiz</span>
      </button>
      {open && (
        <div className="page-menu" role="menu" aria-label={label}>
          {meta && <div className="pm-meta">{meta}</div>}
          {items.map((item) => (
            <Fragment key={item.id}>
              {item.dividerBefore && <div className="pm-div" />}
              {item.href ? (
                <a
                  className={'pm-item' + (item.danger ? ' danger' : '')}
                  role="menuitem"
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.title}
                  onClick={() => setOpen(false)}
                >
                  {itemContents(item)}
                </a>
              ) : (
                <button
                  className={'pm-item' + (item.danger ? ' danger' : '')}
                  type="button"
                  role="menuitem"
                  title={item.title}
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                >
                  {itemContents(item)}
                </button>
              )}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

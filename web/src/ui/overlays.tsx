import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { Button, IconButton } from './controls';
import { MOD } from './focus';
import { Icon } from './icons';

let depth = 0;

/**
 * Where floating feedback renders. An open modal <dialog> makes everything outside it inert,
 * so toasts and tooltips go into the topmost open dialog (still fixed to the viewport).
 */
function useTopHost() {
  const find = () =>
    (Array.from(document.querySelectorAll('dialog[open]')).at(-1) as HTMLElement | undefined) ??
    document.body;
  const [host, setHost] = useState<HTMLElement>(() => find());
  useEffect(() => {
    const update = () => setHost(find());
    // A dialog opened by an earlier effect of this render (the detail opens with the page)
    // set its open attribute before the observer existed: look once now, or the first toast
    // lands behind the modal and is moved, remounted and possibly not announced.
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    return () => mo.disconnect();
  }, []);
  return host;
}

/** Controls get focus back after a dialog; a scroll region (tabindex) would only get a ring. */
const FOCUSABLE = 'a[href],button,input,select,textarea,summary';

/**
 * Native modal dialog (focus trap, Escape, inert background). `kind="drawer"` is the same as
 * a side sheet; `kind="confirm"` has no close button, the footer names the way out.
 */
export function Dialog({
  open = true,
  title,
  onClose,
  children,
  footer,
  footerStart,
  size,
  width,
  kind = 'dialog',
  headerExtra,
  labelledBy,
  className = '',
  initialFocus,
  returnFocus,
}: {
  open?: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  footerStart?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Older name for size. */
  width?: 'compact' | 'standard' | 'wide';
  kind?: 'dialog' | 'drawer' | 'confirm';
  headerExtra?: ReactNode;
  labelledBy?: string;
  className?: string;
  /** Selector inside the dialog that takes focus on open; else the browser's first control. */
  initialFocus?: string;
  /** Where focus goes on close when the element that opened the dialog no longer exists. */
  returnFocus?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const back = useRef(returnFocus);
  back.current = returnFocus;
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    const previous = document.activeElement as HTMLElement | null;
    depth++;
    document.body.classList.add('dialog-open');
    el.showModal();
    const target = initialFocus ? el.querySelector<HTMLElement>(initialFocus) : null;
    target?.focus();
    return () => {
      el.close();
      depth--;
      if (!depth) document.body.classList.remove('dialog-open');
      if (previous?.isConnected && previous !== document.body && !previous.closest('[inert]')) {
        // Safari leaves a clicked button unfocused and focus lands on the nearest scroll
        // region; refocusing that would draw a ring around the whole list.
        if (previous.matches(FOCUSABLE)) previous.focus({ preventScroll: true });
        else if (document.activeElement === previous) previous.blur();
        return;
      }
      requestAnimationFrame(() => {
        const lost = !document.activeElement || document.activeElement === document.body;
        if (lost)
          (
            (back.current ? document.querySelector<HTMLElement>(back.current) : null) ??
            document.querySelector<HTMLElement>('main h1[tabindex]') ??
            document.getElementById('main')
          )?.focus();
      });
    };
  }, [open, initialFocus]);
  if (!open) return null;
  const s = size ?? (width === 'compact' ? 'sm' : width === 'wide' ? 'lg' : 'md');
  const cls =
    kind === 'drawer'
      ? 'drawer'
      : `dialog ${s === 'sm' ? 'dialog--sm' : s === 'lg' ? 'dialog--lg' : ''} ${kind === 'confirm' ? 'dialog--confirm dialog--sm' : ''}`;
  return (
    <dialog
      ref={ref}
      className={cls + ' ' + className}
      aria-labelledby={labelledBy ?? titleId}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close.current();
      }}
      onClick={(e) => {
        // A click on the backdrop closes drawers, never forms with unsaved input.
        if (kind === 'drawer' && e.target === ref.current) close.current();
      }}
    >
      <header className="dialog__head">
        <h2 className="dialog__title" id={titleId}>
          {title}
        </h2>
        {headerExtra}
        {kind !== 'confirm' && <IconButton icon="close" label="Schließen" onClick={onClose} />}
      </header>
      <div className="dialog__body">{children}</div>
      {(footer || footerStart) && (
        <footer className="dialog__foot">
          {footerStart && <div className="dialog__foot-start">{footerStart}</div>}
          {footer}
        </footer>
      )}
    </dialog>
  );
}

/** A confirmation names its consequence; the button names the action, never "Bestätigen". */
export function Confirm({
  title,
  children,
  action,
  danger,
  onCancel,
  onConfirm,
  busy,
}: {
  title: string;
  children: ReactNode;
  action: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  return (
    <Dialog
      kind="confirm"
      title={title}
      onClose={onCancel}
      initialFocus=".dialog__foot .btn:first-child"
      footer={
        <>
          <Button onClick={onCancel}>Abbrechen</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>
            {action}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

export interface MenuItem {
  label: string;
  icon?: string;
  onSelect?: () => void;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  shortcut?: string;
  separator?: boolean;
  heading?: boolean;
  /** An on/off option: rendered as menuitemcheckbox. */
  toggle?: boolean;
}

export interface MenuTrigger {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  'aria-expanded': boolean;
  'aria-haspopup': 'menu';
  'aria-controls': string;
}

/** Dropdown menu with roving focus: arrows, Home/End; Escape and Tab return to the button. */
export function Menu({
  trigger,
  items,
  align = 'end',
  label,
}: {
  trigger: (p: MenuTrigger) => ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const focusables = () =>
    Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [],
    );
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    setUp(r.bottom + 320 > innerHeight && r.top > 320);
    focusables()[0]?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const onKey = (e: ReactKeyboardEvent) => {
    const list = focusables();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') list[(i + 1) % list.length]?.focus();
    else if (e.key === 'ArrowUp') list[(i - 1 + list.length) % list.length]?.focus();
    else if (e.key === 'Home') list[0]?.focus();
    else if (e.key === 'End') list.at(-1)?.focus();
    else if (e.key === 'Escape') {
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') {
      // Close and hand focus back to the button; the browser's Tab then moves on from there.
      setOpen(false);
      button.current?.focus();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <span className="menu-anchor">
      {trigger({
        ref: button,
        onClick: () => setOpen((o) => !o),
        'aria-expanded': open,
        'aria-haspopup': 'menu',
        'aria-controls': id,
      })}
      {open && (
        <div
          ref={menu}
          id={id}
          className="menu"
          role="menu"
          aria-label={label}
          onKeyDown={onKey}
          style={{ [align === 'end' ? 'right' : 'left']: 0, [up ? 'bottom' : 'top']: 'calc(100% + 4px)' }}
        >
          {items.map((it, i) =>
            it.separator ? (
              <div key={i} className="menu__sep" role="separator" />
            ) : it.heading ? (
              <div key={i} className="menu__label" role="presentation">
                {it.label}
              </div>
            ) : (
              <button
                key={i}
                type="button"
                role={it.toggle ? 'menuitemcheckbox' : it.checked !== undefined ? 'menuitemradio' : 'menuitem'}
                aria-checked={it.checked}
                aria-disabled={it.disabled || undefined}
                className={'menu__item ' + (it.danger ? 'menu__item--danger' : '')}
                tabIndex={-1}
                onClick={() => {
                  if (it.disabled) return;
                  setOpen(false);
                  button.current?.focus();
                  it.onSelect?.();
                }}
              >
                {it.icon && <Icon name={it.icon} size="sm" />}
                <span>{it.label}</span>
                {it.shortcut && <kbd className="kbd">{it.shortcut}</kbd>}
                {it.checked !== undefined && <Icon name="check" size="sm" className="menu__check" />}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  );
}

type Tip = { text: string; x: number; y: number; below: boolean; right?: boolean };

/** One tooltip for the whole app: any element with data-tip shows it on hover and focus. */
export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    let timer = 0;
    const show = (el: HTMLElement, delay: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!el.isConnected) return;
        const r = el.getBoundingClientRect();
        if (el.dataset.tipSide === 'right')
          return setTip({ text: el.dataset.tip!, x: r.right + 8, y: r.top + r.height / 2, below: false, right: true });
        const below = r.top < 48;
        setTip({ text: el.dataset.tip!, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
      }, delay);
    };
    const over = (e: Event) => {
      const el = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null;
      if (el?.dataset.tip) show(el, e.type === 'focusin' ? 200 : 450);
      else hide();
    };
    const hide = () => {
      clearTimeout(timer);
      setTip(null);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', over);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', key);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', over);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('keydown', key);
    };
  }, []);
  const host = useTopHost();
  if (!tip) return null;
  const style = tip.right
    ? { left: tip.x, top: tip.y, transform: 'translate(0, -50%)' }
    : {
        left: Math.min(Math.max(tip.x, 80), innerWidth - 80),
        top: tip.y,
        transform: `translate(-50%, ${tip.below ? '0' : '-100%'})`,
      };
  return createPortal(
    <div className="tooltip" role="presentation" style={style}>
      {tip.text}
    </div>,
    host,
  );
}

export interface ToastInput {
  message: string;
  tone?: 'default' | 'error';
  action?: { label: string; run: () => void };
}
interface ToastEntry extends ToastInput {
  id: number;
}

const ToastContext = createContext<(toast: ToastInput | string) => void>(() => {});
/** Confirms an action that left no other visible trace, and offers its undo. */
export const useToast = () => useContext(ToastContext);

let toastId = 0;
/** Holds up to three toasts; the newest "Rückgängig" also runs on Ctrl/⌘ Z. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const show = useCallback((next: ToastInput | string) => {
    const value = typeof next === 'string' ? { message: next } : next;
    setToasts((list) => [...list.slice(-2), { ...value, id: ++toastId }]);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <Toasts toasts={toasts} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function Toasts({ toasts, dismiss }: { toasts: ToastEntry[]; dismiss: (id: number) => void }) {
  const host = useTopHost();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      // Inside text fields Ctrl Z undoes typing.
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      // Only an undo: a toast's other actions ("Ansehen", "Erneut versuchen") need a click.
      const t = toasts.filter((x) => x.action?.label === 'Rückgängig').at(-1);
      if (!t?.action) return;
      e.preventDefault();
      t.action.run();
      dismiss(t.id);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [toasts, dismiss]);
  // The live region stays mounted so the first message is announced too.
  return createPortal(
    <div className="toasts" role="region" aria-label="Meldungen">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDone={() => dismiss(t.id)} />
      ))}
    </div>,
    host,
  );
}

/** Toasts pause while hovered or focused, so "Rückgängig" never runs out under the pointer. */
function ToastItem({ toast, onDone }: { toast: ToastEntry; onDone: () => void }) {
  const [paused, setPaused] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const { action, tone, message } = toast;
  const undo = action?.label === 'Rückgängig';
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => done.current(), action ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [paused, action]);
  return (
    <div
      className={'toast ' + (tone === 'error' ? 'toast--error' : '')}
      role={tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={(e) => {
        setPaused(true);
        if (e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget))
          returnTo.current = e.relatedTarget;
      }}
      onBlur={() => setPaused(false)}
    >
      <Icon name={tone === 'error' ? 'error' : 'success'} />
      <span className="toast__text">{message}</span>
      {action && (
        <button
          type="button"
          className="toast__action"
          aria-keyshortcuts={undo ? 'Control+Z Meta+Z' : undefined}
          onClick={() => {
            action.run();
            done.current();
            const back = returnTo.current;
            requestAnimationFrame(() => {
              const lost = !document.activeElement || document.activeElement === document.body;
              if (lost) (back?.isConnected ? back : document.getElementById('main'))?.focus();
            });
          }}
        >
          {action.label}
          {undo && <kbd className="kbd toast__kbd">{MOD} Z</kbd>}
        </button>
      )}
    </div>
  );
}

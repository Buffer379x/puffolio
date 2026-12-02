/*
 * The building blocks live in src/ui (docs/DESIGN_SYSTEM.md). This module keeps the names
 * the features import and maps the few older props onto them.
 */
import { useState, type ReactNode } from 'react';
import { APIError } from '../app/api';
import { Field, IconButton, Segmented, type FieldBindings } from '../ui/controls';
import { Empty as EmptyState, Notice, PageHeader as Header } from '../ui/display';
import { Confirm as ConfirmDialog, Dialog } from '../ui/overlays';

export { Button, IconButton, Segmented, Field, type FieldBindings } from '../ui/controls';
export { Icon } from '../ui/icons';
export { Stars, Panel, Notice, Badge, Tag, TagList } from '../ui/display';
export { Dialog, Menu, type MenuItem } from '../ui/overlays';

/** Older call sites without `action` still read "Bestätigen"; new code names the action. */
export function Confirm(p: Omit<Parameters<typeof ConfirmDialog>[0], 'action'> & { action?: string }) {
  return <ConfirmDialog {...p} action={p.action ?? 'Bestätigen'} />;
}

export function PageHeader({
  title,
  meta,
  children,
  actions,
}: {
  title: string;
  meta?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return <Header title={title} meta={meta} actions={actions ?? children} />;
}

/** The older field wrapper: `wide` spans the form grid. */
export function FormField({
  label,
  children,
  error,
  hint,
  wide = false,
  group = false,
  required = false,
  compact = false,
}: {
  label: string;
  children: (bindings: FieldBindings) => ReactNode;
  error?: string;
  hint?: string;
  wide?: boolean;
  group?: boolean;
  required?: boolean;
  compact?: boolean;
}) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      group={group}
      className={(wide ? 'field--wide ' : '') + (compact ? 'field--compact' : '')}
    >
      {children}
    </Field>
  );
}

export function SegmentedControl<T extends string>(p: {
  value: T;
  options: { value: T; label: string; icon?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return <Segmented {...p} />;
}

/** What went wrong, at the place it happened. A 409 keeps the draft and says so. */
export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  const conflict = error instanceof APIError && error.status === 409;
  const fields = error instanceof APIError ? Object.entries(error.fields) : [];
  return (
    <Notice tone="danger" title={error instanceof Error ? error.message : 'Anfrage fehlgeschlagen.'}>
      {conflict || fields.length ? (
        <>
          {conflict && (
            <p>Der Entwurf bleibt erhalten. Aktuelle Daten neu laden und Änderungen vergleichen.</p>
          )}
          {fields.map(([k, v]) => (
            <p key={k}>{v}</p>
          ))}
        </>
      ) : null}
    </Notice>
  );
}

export function Empty({
  children,
  action,
  title,
}: {
  children?: ReactNode;
  action?: ReactNode;
  title?: string;
}) {
  if (title)
    return (
      <EmptyState title={title} actions={action}>
        {children}
      </EmptyState>
    );
  return <EmptyState title={typeof children === 'string' ? children : ''} actions={action} />;
}

export function HelpPopover({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label={label} icon="help" onClick={() => setOpen(true)} />
      {open && (
        <Dialog title={label} size="sm" onClose={() => setOpen(false)}>
          {children}
        </Dialog>
      )}
    </>
  );
}

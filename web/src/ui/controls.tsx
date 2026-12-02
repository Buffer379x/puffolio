import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Icon } from './icons';

type BtnVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'danger-ghost' | 'text';

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  iconEnd,
  loading,
  count,
  className = '',
  children,
  ref,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: 'sm' | 'md';
  icon?: string;
  iconEnd?: string;
  loading?: boolean;
  count?: number;
  ref?: Ref<HTMLButtonElement>;
}) {
  const cls = [
    'btn',
    variant !== 'secondary' && `btn--${variant}`,
    size === 'sm' && 'btn--sm',
    loading && 'btn--loading',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" ref={ref} className={cls} aria-busy={loading || undefined} {...p}>
      {loading ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} size={size === 'sm' ? 'sm' : undefined} />}
      {children}
      {count ? <span className="btn__count">{count}</span> : null}
      {iconEnd && <Icon name={iconEnd} size="sm" />}
    </button>
  );
}

/** Icon-only button. The label is the accessible name and the tooltip. */
export function IconButton({
  icon,
  label,
  variant = 'ghost',
  size = 'md',
  className = '',
  tip = true,
  ref,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: string;
  label: string;
  variant?: BtnVariant;
  size?: 'sm' | 'md';
  tip?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      ref={ref}
      aria-label={label}
      data-tip={tip ? label : undefined}
      className={['btn', 'btn--icon', variant !== 'secondary' && `btn--${variant}`, size === 'sm' && 'btn--sm', className].filter(Boolean).join(' ')}
      {...p}
    >
      <Icon name={icon} size={size === 'sm' ? 'sm' : undefined} />
    </button>
  );
}

export interface FieldBindings {
  id: string;
  /** The label's id, for controls a <label for> cannot name (radio groups, tag pickers). */
  'aria-labelledby': string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
}

/** The one form-field wrapper: label, control, hint, error at the field. */
export function Field({
  label,
  hint,
  error,
  required,
  optional,
  group,
  className = '',
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  optional?: boolean;
  group?: boolean;
  className?: string;
  children: (b: FieldBindings) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && id + '-hint', error && id + '-error'].filter(Boolean).join(' ') || undefined;
  const labelId = id + '-label';
  const b: FieldBindings = {
    id: id + '-c',
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': required || undefined,
  };
  const caption = (
    <>
      {label}
      {required && (
        <span className="field__required" aria-hidden="true">
          *
        </span>
      )}
      {optional && <span className="field__optional">optional</span>}
    </>
  );
  const rest = (
    <>
      {children(b)}
      {hint && (
        <span className="field__hint" id={id + '-hint'}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field__error" id={id + '-error'} role="alert">
          <Icon name="error" size="sm" />
          {error}
        </span>
      )}
    </>
  );
  if (group)
    return (
      <fieldset
        className={'field ' + className}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
      >
        <legend className="field__label" id={labelId}>
          {caption}
        </legend>
        {rest}
      </fieldset>
    );
  return (
    <div className={'field ' + className}>
      <label className="field__label" id={labelId} htmlFor={b.id}>
        {caption}
      </label>
      {rest}
    </div>
  );
}

export const Input = ({ className = '', size, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { size?: 'sm' }) => (
  <input className={`input ${size === 'sm' ? 'input--sm' : ''} ${className}`} {...p} />
);
export const Textarea = ({ className = '', ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={'textarea ' + className} {...p} />
);
export const Select = ({ className = '', size, ...p }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { size?: 'sm' }) => (
  <select className={`select ${size === 'sm' ? 'select--sm' : ''} ${className}`} {...p} />
);

export function UnitInput({ unit, ...p }: InputHTMLAttributes<HTMLInputElement> & { unit: string }) {
  return (
    <span className="input-unit">
      <input className="input num" inputMode="decimal" {...p} />
      <span className="input-unit__unit" aria-hidden="true">
        {unit}
      </span>
    </span>
  );
}

/**
 * Checkbox and radio: the label is the accessible name, the hint its description. The hint
 * sits inside the label so a click on it still toggles, but it is not part of the name.
 */
function Choice({
  type,
  label,
  hint,
  ...p
}: ChoiceProps & { type: 'checkbox' | 'radio' }) {
  const id = useId();
  return (
    <label className="check">
      <input
        type={type}
        aria-labelledby={id + '-l'}
        aria-describedby={hint ? id + '-h' : undefined}
        {...p}
      />
      <span className="check__text">
        <span id={id + '-l'}>{label}</span>
        {hint && (
          <span className="check__hint" id={id + '-h'}>
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; hint?: ReactNode };
export const Checkbox = (p: ChoiceProps) => <Choice {...p} type="checkbox" />;
export const Radio = (p: ChoiceProps) => <Choice {...p} type="radio" />;
export function Switch({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" {...p} />
      <span>{label}</span>
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  size,
}: {
  value: T;
  options: { value: T; label: string; icon?: string }[];
  onChange: (v: T) => void;
  label: string;
  /** Id of a visible label; then the group is named by it, not by `label`. */
  labelledBy?: string;
  size?: 'sm';
}) {
  const iconsOnly = options.every((o) => o.icon);
  return (
    <div className={`segmented ${iconsOnly ? 'segmented--icons' : ''} ${size === 'sm' ? 'segmented--sm' : ''}`} role="group" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          aria-label={o.icon ? o.label : undefined}
          data-tip={o.icon ? o.label : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.icon ? <Icon name={o.icon} size="sm" /> : o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  shortcut,
  ref,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  shortcut?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="input-affix">
      <Icon name="search" size="sm" />
      <input
        ref={ref}
        className="input"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={1000}
      />
      <span className="input-affix__end">
        {value ? (
          <IconButton icon="close" label="Suche leeren" size="sm" onClick={() => onChange('')} />
        ) : shortcut ? (
          <kbd className="kbd" aria-hidden="true">
            {shortcut}
          </kbd>
        ) : null}
      </span>
    </label>
  );
}

export function Tabs({
  items,
  current,
  onSelect,
  label,
}: {
  items: { id: string; label: string; href?: string; count?: number }[];
  current: string;
  onSelect: (id: string) => void;
  label: string;
}) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((t) => (
        <a
          key={t.id}
          href={t.href ?? '#'}
          aria-current={current === t.id ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            onSelect(t.id);
          }}
        >
          {t.label}
          {t.count !== undefined && <span className="muted num">{t.count}</span>}
        </a>
      ))}
    </nav>
  );
}

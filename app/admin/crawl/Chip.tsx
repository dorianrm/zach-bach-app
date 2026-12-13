'use client';

// A radio styled as a rounded chip, 44px tall. Controlled when given `checked`.
type ChipProps = { name: string; value: string; label: string } & (
  | { checked: boolean; onPick: (value: string) => void }
  | { defaultChecked: boolean }
);

export function Chip(props: ChipProps) {
  const control =
    'checked' in props
      ? { checked: props.checked, onChange: () => props.onPick(props.value) }
      : { defaultChecked: props.defaultChecked };
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-4 text-sm font-semibold text-text has-checked:border-highlight has-checked:bg-highlight has-checked:text-on-highlight has-focus-visible:outline-2 has-focus-visible:outline-link transition active:scale-95">
      <input type="radio" name={props.name} value={props.value} {...control} className="sr-only" />
      {props.label}
    </label>
  );
}

type Choice<T extends string> = { value: T; label: string; detail: string };

type Props<T extends string> = {
  label: string; // The switch's name for screen readers, e.g. "Bingo switch".
  choices: Choice<T>[];
  current: T;
  action: (form: FormData) => void | Promise<void>; // Gets the tapped value as `mode`.
  // Quiet: the line below is for screen readers only. For a busy page whose labels say enough.
  quiet?: boolean;
};

// An admin switch in one row: one tap picks a state, and the line below says what the
// current state means. Short labels only (about 12 characters), so three fit on a 375-point phone.
export function ModeSwitch<T extends string>({ label, choices, current, action, quiet }: Props<T>) {
  const detail = choices.find((c) => c.value === current)?.detail;
  const id = `${label.toLowerCase().replace(/\W+/g, '-')}-detail`;
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={label} className="grid grid-flow-col auto-cols-fr gap-1 rounded-full bg-card p-1">
        {choices.map((c) => {
          const on = c.value === current;
          return (
            <li key={c.value}>
              <form action={action}>
                <input type="hidden" name="mode" value={c.value} />
                <button
                  type="submit"
                  aria-pressed={on}
                  aria-describedby={on ? id : undefined}
                  className={`min-h-11 w-full rounded-full px-2 text-sm font-semibold transition active:scale-[0.97] ${
                    on ? 'bg-highlight text-on-highlight' : 'text-link'
                  }`}
                >
                  {c.label}
                </button>
              </form>
            </li>
          );
        })}
      </ul>
      <p id={id} className={quiet ? 'sr-only' : 'px-1 text-[15px] text-body'}>
        {detail}
      </p>
    </div>
  );
}

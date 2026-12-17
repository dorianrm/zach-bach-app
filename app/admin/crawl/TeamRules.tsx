// The rules Dorian used to pick the teams (docs/team-rules.md), folded, so a move on this tab
// can be checked against them. Reference only: nothing here reads or changes data.
const RULES = [
  'Zach, Benjamin and Dorian are on different teams.',
  'Cade and Jonathan are on different teams. Neither is on Dorian’s team.',
  'Miguel is on Zach’s team.',
  'Patrick and Justus are on Dorian’s team.',
  'Chris and Nic are not on the same team. Neither is on Zach’s team.',
  'Alex and Chiron are not on the same team. One of them is on Zach’s team.',
];

const NOTES = [
  { label: 'Rowdiest', names: 'Ben, Alex, Chiron' },
  { label: 'Introverts', names: 'Chris, Nic' },
  { label: 'Skips the crawl', names: 'Nic' },
  { label: 'Not drinking', names: 'Justus' },
];

export function TeamRules() {
  return (
    <details className="rounded-xl bg-card">
      <summary className="flex min-h-11 cursor-pointer items-center px-[18px] text-sm font-semibold text-link">Team rules</summary>
      <div className="flex flex-col gap-3 px-[18px] pb-[18px]">
        <ol aria-label="Team rules" className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px] text-body">
          {RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
        <ul aria-label="Team notes" className="flex flex-col gap-1.5 text-[15px] text-body">
          {NOTES.map((p) => (
            <li key={p.label}>
              <span className="font-semibold">{p.label}:</span> {p.names}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

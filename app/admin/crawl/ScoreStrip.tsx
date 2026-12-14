import { TeamChip } from '@/components/TeamChip';

type Team = { id: string; name: string; color: string; total: number };

// Every team's total in one row. Live and Scores both show it, so a fix shows at once.
export function ScoreStrip({ teams }: { teams: Team[] }) {
  return (
    <ul aria-label="Scores" className="grid grid-flow-col auto-cols-fr gap-2">
      {teams.map((t) => (
        <li key={t.id} aria-label={`${t.name}: ${t.total} points`} className="flex flex-col gap-1 rounded-xl bg-card p-3">
          <TeamChip name={t.name.replace(/ Team$/, '')} color={t.color} />
          <span className="font-mono text-2xl font-medium text-highlight">{t.total}</span>
        </li>
      ))}
    </ul>
  );
}

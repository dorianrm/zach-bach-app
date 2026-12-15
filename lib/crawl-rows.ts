// Turns content/crawl.ts into stops and challenges rows. Used by the seed and the e2e
// fixtures, so it uses relative imports only. Throws on content mistakes before any write.

import type { Category, Challenge, ChallengeKind, Stop } from '../content/crawl.ts';

export type StopRow = { id: string; sort: number; name: string; address: string; note: string | null; skipped: boolean };
export type ChallengeRow = {
  id: string;
  stop_id: string | null;
  sort: number;
  title: string;
  points: number;
  kind: ChallengeKind;
  category: Category;
  details: string | null;
  items: string[] | null;
  max_points: number | null;
  skipped: boolean;
};

// 1st, 2nd and 3rd in a head-to-head challenge.
export const PLACEMENT_POINTS = [3, 2, 1];

const whole = (n: number | undefined): n is number => Number.isInteger(n) && n! > 0;

// What `npm run seed` writes for the route, given content and the rows already in the
// database. A row marked admin_managed (added or edited on /admin/crawl) is never updated or
// deleted. An id in `removed` (deleted on /admin/crawl) is never written again, and neither is
// a content challenge on a removed stop. Everything else follows content, as before.
type Existing = { id: string; admin_managed: boolean };
export type RoutePlan = {
  stops: StopRow[];
  challenges: ChallengeRow[];
  deleteStops: string[];
  deleteChallenges: string[];
};

export function routePlan(
  content: { stops: StopRow[]; challenges: ChallengeRow[] },
  existing: { stops: Existing[]; challenges: Existing[] },
  removed: string[],
): RoutePlan {
  const managed = new Set([...existing.stops, ...existing.challenges].filter((r) => r.admin_managed).map((r) => r.id));
  const skip = new Set([...managed, ...removed]);
  const stops = content.stops.filter((s) => !skip.has(s.id));
  const challenges = content.challenges.filter((c) => !skip.has(c.id) && !(c.stop_id !== null && removed.includes(c.stop_id)));
  const inContent = new Set([...content.stops, ...content.challenges].map((r) => r.id));
  const gone = (rows: Existing[]) => rows.filter((r) => !r.admin_managed && !inContent.has(r.id)).map((r) => r.id);
  return { stops, challenges, deleteStops: gone(existing.stops), deleteChallenges: gone(existing.challenges) };
}

// What Full reset on /admin/crawl writes: the route exactly as content has it. Rows the admin
// page added are deleted, every content row is written again (a deleted one comes back), and
// nothing counts as admin-managed or removed, so `npm run seed` follows content again.
export function contentRoutePlan(
  content: { stops: StopRow[]; challenges: ChallengeRow[] },
  existing: { stops: { id: string }[]; challenges: { id: string }[] },
): RoutePlan {
  const unmanaged = (rows: { id: string }[]) => rows.map((r) => ({ id: r.id, admin_managed: false }));
  return routePlan(content, { stops: unmanaged(existing.stops), challenges: unmanaged(existing.challenges) }, []);
}

// Each guest's team as content/guests.ts has it. No team in content means no team.
export function contentRosters(guests: { name: string; team?: string }[]): { name: string; team_id: string | null }[] {
  return guests.map((g) => ({ name: g.name, team_id: g.team ?? null }));
}

export function crawlRows(stops: Stop[], anytime: Challenge[]): { stops: StopRow[]; challenges: ChallengeRow[] } {
  const ids = new Set<string>();
  const unique = (id: string) => {
    if (ids.has(id)) throw new Error(`Duplicate crawl id '${id}'`);
    ids.add(id);
  };
  const challenge = (c: Challenge, stopId: string | null, sort: number): ChallengeRow => {
    unique(c.id);
    // Anytime challenges are the all-night ones. A stop's challenges never are.
    if ((stopId === null) !== (c.category === 'all_night')) {
      throw new Error(`${c.id}: only an anytime challenge is 'all_night', and every anytime challenge is`);
    }
    if ((c.kind === 'award' || c.kind === 'first') && !whole(c.points)) {
      throw new Error(`${c.id}: '${c.kind}' challenges need whole points above 0`);
    }
    if (c.kind === 'per_member' && !whole(c.max)) {
      throw new Error(`${c.id}: a 'per_member' challenge needs a whole max above 0`);
    }
    if (c.kind === 'per_member' && c.points !== undefined) {
      throw new Error(`${c.id}: a 'per_member' challenge scores 1 per member, so it has no points`);
    }
    if (c.kind !== 'per_member' && c.max !== undefined) {
      throw new Error(`${c.id}: only a 'per_member' challenge has a max`);
    }
    if (c.items !== undefined && (c.items.length === 0 || c.items.some((item) => item.trim() === ''))) {
      throw new Error(`${c.id}: items need at least one, and none blank`);
    }
    // Placement stores 1st place. Per member stores the point for one member.
    const points = c.kind === 'placement' ? PLACEMENT_POINTS[0] : c.kind === 'per_member' ? 1 : c.points!;
    return {
      id: c.id,
      stop_id: stopId,
      sort,
      title: c.title,
      points,
      kind: c.kind,
      category: c.category,
      details: c.details ?? null,
      items: c.items ?? null,
      max_points: c.kind === 'per_member' ? c.max! : null,
      skipped: c.off ?? false,
    };
  };

  return {
    stops: stops.map((s, i) => {
      unique(s.id);
      return { id: s.id, sort: i, name: s.name, address: s.address, note: s.note ?? null, skipped: s.off ?? false };
    }),
    challenges: [
      ...stops.flatMap((s) => s.challenges.map((c, i) => challenge(c, s.id, i))),
      ...anytime.map((c, i) => challenge(c, null, i)),
    ],
  };
}

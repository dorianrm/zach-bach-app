-- Crawl steel thread: what a challenge is (category), one line of rules (details), and two
-- new ways to score. Seeded from content/crawl.ts like the rest of the challenge.
--
-- - 'first': only the first team to do it scores `points`.
-- - 'per_member': +1 for each team member who does it, up to `max_points` per team.
--   `points` is 1.

alter table public.challenges
  add column category text not null default 'bar_game'
    check (category in ('bar_game', 'drink', 'walk', 'all_night')),
  add column details text,
  add column max_points int check (max_points > 0);

-- The default only fills rows that exist now. The seed always names the category.
alter table public.challenges alter column category drop default;

-- Rows from before this migration: anytime challenges are all night.
update public.challenges set category = 'all_night' where stop_id is null;

alter table public.challenges drop constraint challenges_kind_check;
alter table public.challenges
  add constraint challenges_kind_check check (kind in ('award', 'placement', 'first', 'per_member'));

-- A cap only means something for 'per_member', and 'per_member' always has one.
alter table public.challenges
  add constraint challenges_per_member_cap check ((kind = 'per_member') = (max_points is not null));

-- Awards a 'first' or 'per_member' challenge in one step, so two fast taps (or two phones)
-- cannot both take a first-to challenge or push a team past its cap.
-- - 'first': refused while any live award holds the challenge. Undo frees it again.
-- - 'per_member': p_count members (1 or more). Refused if the team's live total would pass
--   max_points. Partial counts are never stored.
-- Returns one row. status is 'ok', 'taken' (holder: the team that has it), 'over_cap'
-- (total: what the team has now), 'bad_count' or 'wrong_kind'. On 'ok', given is the points
-- written and total the team's new total for the challenge.
create function public.award_challenge(p_challenge text, p_team text, p_count int)
returns table (status text, given int, total int, holder text)
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
  v_points int;
  v_max int;
  v_title text;
  v_holder text;
  v_total int;
begin
  -- One award at a time. Inserts elsewhere wait a few ms.
  lock table public.awards in share row exclusive mode;

  select c.kind, c.points, c.max_points, c.title into v_kind, v_points, v_max, v_title
  from public.challenges c where c.id = p_challenge;
  if not found or v_kind not in ('first', 'per_member') then
    return query select 'wrong_kind'::text, 0, 0, null::text;
    return;
  end if;

  if v_kind = 'first' then
    select t.name into v_holder
    from public.awards a join public.teams t on t.id = a.team_id
    where a.challenge_id = p_challenge and a.undone_at is null
    limit 1;
    if found then
      return query select 'taken'::text, 0, 0, v_holder;
      return;
    end if;
    insert into public.awards (team_id, challenge_id, points, source, note)
    values (p_team, p_challenge, v_points, 'challenge', v_title);
    return query select 'ok'::text, v_points, v_points, null::text;
    return;
  end if;

  if p_count is null or p_count < 1 then
    return query select 'bad_count'::text, 0, 0, null::text;
    return;
  end if;
  select coalesce(sum(a.points), 0) into v_total
  from public.awards a
  where a.challenge_id = p_challenge and a.team_id = p_team and a.undone_at is null;
  if v_total + p_count > v_max then
    return query select 'over_cap'::text, 0, v_total, null::text;
    return;
  end if;
  insert into public.awards (team_id, challenge_id, points, source, note)
  values (p_team, p_challenge, p_count, 'challenge', v_title);
  return query select 'ok'::text, p_count, v_total + p_count, null::text;
end;
$$;

revoke execute on function public.award_challenge(text, text, int) from public, anon, authenticated;
grant execute on function public.award_challenge(text, text, int) to service_role;

-- Blackout (extra, T7 area): the first guest to mark all 24 tiles, once Dorian confirms it,
-- gets +3 for their squad. One blackout only. A line winner can also win it.

alter table public.bingo_cards add column blackout_at timestamptz;

-- Only one card can hold the blackout. The backstop if two confirms land at the same moment.
create unique index bingo_cards_one_blackout on public.bingo_cards ((true)) where blackout_at is not null;

-- Its own source, so removing 1st place (a +3 'bingo' row) never takes back the blackout (+3).
alter table public.awards drop constraint awards_source_check;
alter table public.awards add constraint awards_source_check
  check (source in ('bonus', 'challenge', 'placement', 'bingo', 'blackout'));

-- Gives the blackout to the guest if no one holds it yet. Returns true when the guest holds it
-- (now or already), false when someone else does or the guest has no card.
-- The server checks the marks before it calls this.
create function public.claim_bingo_blackout(p_guest uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_holder uuid;
  v_name text;
  v_team text;
begin
  -- One claim at a time, the same lock as claim_bingo_place.
  lock table public.bingo_cards in share row exclusive mode;

  select guest_id into v_holder from public.bingo_cards where blackout_at is not null;
  if v_holder is not null then
    return v_holder = p_guest;
  end if;

  update public.bingo_cards set blackout_at = now() where guest_id = p_guest;
  if not found then
    return false;
  end if;

  -- +3 for the guest's team. A guest with no team gets no row.
  select name, team_id into v_name, v_team from public.guests where id = p_guest;
  if v_team is not null then
    insert into public.awards (team_id, points, source, note)
    values (v_team, 3, 'blackout', 'Bingo blackout: ' || v_name);
  end if;

  return true;
end;
$$;

revoke execute on function public.claim_bingo_blackout(uuid) from public, anon, authenticated;
grant execute on function public.claim_bingo_blackout(uuid) to service_role;

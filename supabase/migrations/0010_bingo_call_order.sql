-- Bingo call order and hand-given places (bingo track).
-- 1. When each card got its line and its full card, so /admin/bingo lists the cards to check in
--    the order guests called bingo, not by name. A guest who unmarks a tile and loses the line
--    (or the full card) loses the spot. Finishing it again starts a new call, at the back.
-- 2. Confirm gives the lowest free place.
-- 3. Dorian can give any place, or the blackout, by hand.

alter table public.bingo_cards add column line_at timestamptz;
alter table public.bingo_cards add column full_at timestamptz;

-- Same as 0006, and it also keeps line_at and full_at in step with the marks, in the same
-- update. The row lock makes quick taps on one card wait for each other, so the times always
-- match the saved marks. The line check is LINES in lib/bingo-lines.ts (5 rows, 5 columns,
-- 2 diagonals), with arrays starting at 1.
create or replace function public.set_bingo_mark(p_guest uuid, p_position int, p_marked boolean)
returns boolean[]
language plpgsql
set search_path = ''
as $$
declare
  m boolean[];
  v_line boolean;
  v_full boolean;
begin
  if p_position not between 0 and 24 or p_position = 12 then
    return null;
  end if;

  select marks into m from public.bingo_cards where guest_id = p_guest for update;
  if not found then
    return null;
  end if;
  m[p_position + 1] := p_marked;

  v_line := exists (
      select 1 from generate_series(0, 4) i
      where (m[i * 5 + 1] and m[i * 5 + 2] and m[i * 5 + 3] and m[i * 5 + 4] and m[i * 5 + 5])
         or (m[i + 1] and m[i + 6] and m[i + 11] and m[i + 16] and m[i + 21])
    )
    or (m[1] and m[7] and m[13] and m[19] and m[25])
    or (m[5] and m[9] and m[13] and m[17] and m[21]);
  v_full := not (false = any (m));

  update public.bingo_cards
  set marks = m,
      line_at = case when v_line then coalesce(line_at, now()) end,
      full_at = case when v_full then coalesce(full_at, now()) end
  where guest_id = p_guest;

  return m;
end;
$$;

revoke execute on function public.set_bingo_mark(uuid, int, boolean) from public, anon, authenticated;
grant execute on function public.set_bingo_mark(uuid, int, boolean) to service_role;

-- Confirm gives the lowest free place, not max(place) + 1. With places given by hand, Dorian
-- may give 3rd first. With max + 1, 1st and 2nd could then never be confirmed.
-- Otherwise the same as 0008.
create or replace function public.claim_bingo_place(p_guest uuid)
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_place int;
  v_name text;
  v_team text;
begin
  -- One claim at a time, so two lines finished at the same moment cannot both be 1st.
  -- The unique index on place is the backstop.
  lock table public.bingo_cards in share row exclusive mode;

  select place into v_place from public.bingo_cards where guest_id = p_guest;
  if not found then
    return null;
  end if;
  -- A second line, or the same line marked again after an unmark, keeps the first place.
  if v_place is not null then
    return v_place;
  end if;

  select min(n) into v_place from generate_series(1, 3) n
  where not exists (select 1 from public.bingo_cards where place = n);
  if v_place is null then
    return null;
  end if;

  update public.bingo_cards set place = v_place, won_at = now() where guest_id = p_guest;

  -- Head start for the guest's team: 3, 2 or 1 points. A guest with no team gets no row.
  select name, team_id into v_name, v_team from public.guests where id = p_guest;
  if v_team is not null then
    insert into public.awards (team_id, points, source, note)
    values (v_team, 4 - v_place, 'bingo', 'Bingo ' || (array['1st', '2nd', '3rd'])[v_place] || ': ' || v_name);
  end if;

  return v_place;
end;
$$;

revoke execute on function public.claim_bingo_place(uuid) from public, anon, authenticated;
grant execute on function public.claim_bingo_place(uuid) to service_role;

-- Dorian gives a place by hand, with or without a line on the card (a dead phone, a paper card).
-- One step: if someone holds the place, they lose it and their team's head start. They keep
-- their marks. If the guest held another place, that one is freed and its head start taken back.
-- Each place has one live 'bingo' award, and its points (3, 2, 1) name the place.
-- Returns the name of the guest who lost the place, or null. The server makes the card first.
create function public.assign_bingo_place(p_guest uuid, p_place int)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_old int;
  v_holder uuid;
  v_holder_name text;
  v_name text;
  v_team text;
begin
  if p_place is null or p_place not between 1 and 3 then
    raise exception 'A place is 1, 2 or 3.';
  end if;
  -- The same lock as claim_bingo_place, so a confirm and a hand-given place never cross.
  lock table public.bingo_cards in share row exclusive mode;

  select place into v_old from public.bingo_cards where guest_id = p_guest;
  if not found then
    raise exception 'No bingo card for this guest.';
  end if;
  if v_old = p_place then
    return null;
  end if;

  select c.guest_id, g.name into v_holder, v_holder_name
  from public.bingo_cards c join public.guests g on g.id = c.guest_id
  where c.place = p_place;
  if v_holder is not null then
    update public.bingo_cards set place = null, won_at = null where guest_id = v_holder;
    update public.awards set undone_at = now()
    where source = 'bingo' and points = 4 - p_place and undone_at is null;
  end if;
  if v_old is not null then
    update public.awards set undone_at = now()
    where source = 'bingo' and points = 4 - v_old and undone_at is null;
  end if;

  update public.bingo_cards set place = p_place, won_at = now() where guest_id = p_guest;

  select name, team_id into v_name, v_team from public.guests where id = p_guest;
  if v_team is not null then
    insert into public.awards (team_id, points, source, note)
    values (v_team, 4 - p_place, 'bingo', 'Bingo ' || (array['1st', '2nd', '3rd'])[p_place] || ': ' || v_name);
  end if;

  return v_holder_name;
end;
$$;

revoke execute on function public.assign_bingo_place(uuid, int) from public, anon, authenticated;
grant execute on function public.assign_bingo_place(uuid, int) to service_role;

-- Dorian gives the blackout by hand, with or without a full card. One step: if someone holds
-- it, they lose it and its +3, and keep their marks. Returns the name of the guest who lost it,
-- or null. The server makes the card first.
create function public.assign_bingo_blackout(p_guest uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_holder uuid;
  v_holder_name text;
  v_name text;
  v_team text;
begin
  lock table public.bingo_cards in share row exclusive mode;

  if not exists (select 1 from public.bingo_cards where guest_id = p_guest) then
    raise exception 'No bingo card for this guest.';
  end if;

  select c.guest_id, g.name into v_holder, v_holder_name
  from public.bingo_cards c join public.guests g on g.id = c.guest_id
  where c.blackout_at is not null;
  if v_holder = p_guest then
    return null;
  end if;
  if v_holder is not null then
    update public.bingo_cards set blackout_at = null where guest_id = v_holder;
    update public.awards set undone_at = now() where source = 'blackout' and undone_at is null;
  end if;

  update public.bingo_cards set blackout_at = now() where guest_id = p_guest;

  select name, team_id into v_name, v_team from public.guests where id = p_guest;
  if v_team is not null then
    insert into public.awards (team_id, points, source, note)
    values (v_team, 3, 'blackout', 'Bingo blackout: ' || v_name);
  end if;

  return v_holder_name;
end;
$$;

revoke execute on function public.assign_bingo_blackout(uuid) from public, anon, authenticated;
grant execute on function public.assign_bingo_blackout(uuid) to service_role;

-- Taking back a bingo place ("None" in Change place on /admin/bingo) moves every holder below
-- it up one place, with their points. A gap Dorian makes by hand (3rd given while 1st is free)
-- is not closed: only a taken-back place shifts.

-- One step, under the same table lock as claim_bingo_place and assign_bingo_place, so a confirm
-- or a hand-given place never crosses a shift. The guest's place and head start are taken back.
-- Each holder below moves up one place: their live 'bingo' award is undone and a new one added
-- for the new place. Each place has one live 'bingo' award, and its points (3, 2, 1) name the
-- place. The server clears the guest's marks after.
-- Returns {"place": the place taken back, "moved": [{"name", "place"}, ...]}, or null when the
-- guest holds no place (a double tap).
create function public.remove_bingo_place(p_guest uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_place int;
  v_moved jsonb := '[]'::jsonb;
  r record;
begin
  lock table public.bingo_cards in share row exclusive mode;

  select place into v_place from public.bingo_cards where guest_id = p_guest;
  if v_place is null then
    return null;
  end if;

  update public.bingo_cards set place = null, won_at = null where guest_id = p_guest;
  update public.awards set undone_at = now()
  where source = 'bingo' and points = 4 - v_place and undone_at is null;

  -- Top to bottom, so each move lands on a place that is already free (place is unique).
  for r in
    select c.guest_id, c.place, g.name, g.team_id
    from public.bingo_cards c join public.guests g on g.id = c.guest_id
    where c.place > v_place
    order by c.place
  loop
    update public.awards set undone_at = now()
    where source = 'bingo' and points = 4 - r.place and undone_at is null;
    update public.bingo_cards set place = r.place - 1 where guest_id = r.guest_id;
    if r.team_id is not null then
      insert into public.awards (team_id, points, source, note)
      values (r.team_id, 4 - (r.place - 1), 'bingo', 'Bingo ' || (array['1st', '2nd', '3rd'])[r.place - 1] || ': ' || r.name);
    end if;
    v_moved := v_moved || jsonb_build_object('name', r.name, 'place', r.place - 1);
  end loop;

  return jsonb_build_object('place', v_place, 'moved', v_moved);
end;
$$;

revoke execute on function public.remove_bingo_place(uuid) from public, anon, authenticated;
grant execute on function public.remove_bingo_place(uuid) to service_role;

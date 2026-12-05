-- Taking back a blackout ("Blackout" off in Change place on /admin/bingo) in one step. Before,
-- the server cleared the card's blackout, then undid every live blackout award in a second
-- request, with no lock. A blackout confirmed for another guest in between (a second tab, a
-- retried request) lost its +3 to that second write, and kept the blackout with 0 points.
--
-- Under the same table lock as claim_bingo_blackout and assign_bingo_blackout, so a confirm
-- never lands between the two writes. Under the lock, the one live 'blackout' award is this
-- guest's. The server clears the guest's marks after.
-- Returns true, or false when the guest holds no blackout (a double tap).
create function public.remove_bingo_blackout(p_guest uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  lock table public.bingo_cards in share row exclusive mode;

  update public.bingo_cards set blackout_at = null where guest_id = p_guest and blackout_at is not null;
  if not found then
    return false;
  end if;
  update public.awards set undone_at = now() where source = 'blackout' and undone_at is null;
  return true;
end;
$$;

revoke execute on function public.remove_bingo_blackout(uuid) from public, anon, authenticated;
grant execute on function public.remove_bingo_blackout(uuid) to service_role;

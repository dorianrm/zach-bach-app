-- Counts a PIN try before the PIN is checked, not after a wrong one. record_pin_failure() ran
-- only after the compare, and the lock check before it was a plain read, so parallel tries all
-- passed the check and the 5-try lock never stopped a burst.
--
-- One update checks the lock and counts the try. Parallel calls wait on the row, then see the
-- count and lock of the one before. The try that reaches the limit still goes ahead and sets
-- the 10-minute lock. Every later try is refused until the lock passes.
--
-- Returns allowed, and the lock (null or past when the try did not lock the name). A right PIN
-- then clears the count and the lock (app code).
--
-- record_pin_failure() and record_admin_failure() stay until this code is deployed, so the
-- live site keeps working between pasting this migration and the deploy.

-- Guest PIN tries: /join and the Change PIN form. 5 tries, 10 for the organizer at /join.
create function public.claim_pin_try(p_guest uuid)
returns table (allowed boolean, lock_until timestamptz)
language plpgsql
as $$
declare
  v_until timestamptz;
begin
  update public.guests g
  set failed_attempts = case when g.failed_attempts + 1 >= (case when g.is_admin then 10 else 5 end) then 0 else g.failed_attempts + 1 end,
      locked_until = case when g.failed_attempts + 1 >= (case when g.is_admin then 10 else 5 end) then now() + interval '10 minutes' else g.locked_until end
  where g.id = p_guest and (g.locked_until is null or g.locked_until <= now())
  returning g.locked_until into v_until;
  if found then
    return query select true, v_until;
  else
    -- A new statement, so it sees the lock a parallel try just committed.
    return query select false, g.locked_until from public.guests g where g.id = p_guest;
  end if;
end;
$$;

-- Admin PIN tries at the /admin re-prompt, on the organizer's own phone. 10 tries.
create function public.claim_admin_try(p_guest uuid)
returns table (allowed boolean, lock_until timestamptz)
language plpgsql
as $$
declare
  v_until timestamptz;
begin
  update public.guests g
  set admin_failed_attempts = case when g.admin_failed_attempts + 1 >= 10 then 0 else g.admin_failed_attempts + 1 end,
      admin_locked_until = case when g.admin_failed_attempts + 1 >= 10 then now() + interval '10 minutes' else g.admin_locked_until end
  where g.id = p_guest and g.is_admin and (g.admin_locked_until is null or g.admin_locked_until <= now())
  returning g.admin_locked_until into v_until;
  if found then
    return query select true, v_until;
  else
    return query select false, g.admin_locked_until from public.guests g where g.id = p_guest;
  end if;
end;
$$;

-- Functions are executable by everyone by default. Only the server may call these.
revoke execute on function public.claim_pin_try(uuid) from public, anon, authenticated;
grant execute on function public.claim_pin_try(uuid) to service_role;
revoke execute on function public.claim_admin_try(uuid) from public, anon, authenticated;
grant execute on function public.claim_admin_try(uuid) to service_role;

-- Every guest plays bingo (Dec 3), so the opt-out column from 0002 goes.
-- Paste into the real project only after the code that stops reading it is deployed:
-- the old code selects plays_bingo when it signs a guest in.

alter table public.guests drop column plays_bingo;

-- Crawl admin redesign: Dorian adds, edits, deletes and reorders stops and challenges from
-- /admin/crawl. A row he touches there is marked admin_managed, and `npm run seed` leaves it
-- alone from then on: no update from content/crawl.ts and no delete. Rows only in content
-- keep today's behavior.
--
-- A stop or challenge deleted on the admin page is gone from these tables, so its id goes into
-- the settings row 'route_removed' (a JSON array of ids, written by the admin page). The seed
-- skips those ids, so a re-seed does not bring a content row back.

alter table public.stops add column admin_managed boolean not null default false;
alter table public.challenges add column admin_managed boolean not null default false;

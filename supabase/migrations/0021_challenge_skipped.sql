-- Dorian turns a single challenge off on /admin/crawl (Route tab), for a game the bar does not
-- have free. An off challenge is hidden from guests and from the award lists. Table grants
-- (0005) already cover the new column.

alter table public.challenges add column skipped boolean not null default false;

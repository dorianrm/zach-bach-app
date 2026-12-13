-- Dorian turns a stop off on /admin/crawl (Route tab). An off stop is skipped by "Reveal next
-- stop" and listed after every on stop. Backup bars start off. Table grants (0005) already
-- cover the new column.

alter table public.stops add column skipped boolean not null default false;

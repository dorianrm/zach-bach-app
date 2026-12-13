-- Crawl tab redesign: a one-line note under each stop's name, and a checklist for hunt-style
-- challenges. Seeded from content/crawl.ts like the rest of the stop and challenge.
--
-- - stops.note: what the stop is about, e.g. "Arcade bar. Games first, drinks second."
-- - challenges.items: the things to find, shown as checkboxes. Checks stay on each phone.

alter table public.stops add column note text;

alter table public.challenges
  add column items text[] check (items is null or cardinality(items) > 0);

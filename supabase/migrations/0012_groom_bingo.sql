-- Zach plays bingo on his own team, like every guest. guests.is_groom marks him, so his card
-- shows his own text for the tiles about Zach (zachTiles in content/bingo-tiles.ts).

alter table public.guests
  add column is_groom boolean not null default false;

-- At most one groom.
create unique index guests_one_groom on public.guests (is_groom) where is_groom;

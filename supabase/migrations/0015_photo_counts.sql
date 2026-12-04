-- The Photos header ("N photos · M people") and the count on each tag chip, in one call.
-- The gallery reads only its newest photos (a page at a time), so the counts can no longer come
-- from the rows it reads.
--
-- p_include_hidden: true for the organizer, who sees hidden photos in the gallery too.
-- Returns {"photos": n, "people": n, "tags": {"<tag>": n, ...}}. A tag with no photos is left out.
create function public.photo_counts(p_include_hidden boolean)
returns json
language sql
stable
as $$
  select json_build_object(
    'photos', count(*),
    'people', count(distinct p.guest_id),
    'tags', coalesce(
      (
        select json_object_agg(t.tag, t.n)
        from (
          select tag, count(*) as n
          from public.photos
          where tag is not null and (p_include_hidden or not hidden)
          group by tag
        ) t
      ),
      '{}'::json
    )
  )
  from public.photos p
  where p_include_hidden or not p.hidden;
$$;

-- Functions are executable by everyone by default. Only the server may call this one.
revoke execute on function public.photo_counts(boolean) from public, anon, authenticated;
grant execute on function public.photo_counts(boolean) to service_role;

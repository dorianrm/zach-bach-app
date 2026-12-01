// What a tab shows before Dorian opens it: one card with the "soon" line, then a one-line hint of
// what the event is. Crawl, Bingo and Photos use it, so the three read the same.
export function SoonCard({ title, hint }: { title: string; hint: string }) {
  return (
    <div role="status" className="flex flex-col gap-1.5 rounded-xl bg-card p-[18px]">
      <p className="text-[15px] font-semibold text-text">{title}</p>
      <p className="text-[15px] text-body">{hint}</p>
    </div>
  );
}

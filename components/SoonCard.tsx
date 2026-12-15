// A tab's notice when it is not open: before Dorian opens it ("soon" line, then a one-line hint of
// what the event is), or when it is closed again (Bingo locked, uploads paused). Crawl, Bingo and
// Photos use it, so every such notice reads the same.
export function SoonCard({ title, hint }: { title: string; hint?: string }) {
  return (
    <div role="status" className="flex flex-col gap-1.5 rounded-xl bg-card p-4">
      <p className="text-[15px] font-semibold text-text">{title}</p>
      {hint && <p className="text-[15px] text-body">{hint}</p>}
    </div>
  );
}

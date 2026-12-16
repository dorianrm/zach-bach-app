import type { ReactNode } from 'react';
import type { Card } from '@/content/itinerary';
import { bringLines, mapUrl } from '@/lib/itinerary';
import { formatClock } from '@/lib/time';
import { PinIcon } from './PinIcon';
import { Tag } from './Tag';

// `mark`: the one card to go to. 'now' while it happens, else 'next' for the next one.
type Props = { card: Card; mark?: 'now' | 'next' };

const icon = (path: ReactNode) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2}>
    {path}
  </svg>
);
const clock = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
const bag = icon(<><path d="M5 8h14l-1 12H6z" /><path d="M9 8a3 3 0 0 1 6 0" /></>);

// The big time, with the end (or AM/PM) beside it. A card with no start shows its time hint.
function Time({ card }: { card: Card }) {
  if (!card.start) {
    return (
      <p className="flex items-baseline gap-1.5">
        <span className="text-[22px] leading-none font-bold font-stretch-condensed uppercase text-highlight">
          {card.timeHint ?? 'TBD'}
        </span>
        {card.timeHint && <span className="text-xs text-muted">time TBD</span>}
      </p>
    );
  }
  const start = formatClock(card.start);
  const end = card.end ? formatClock(card.end) : null;
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="text-[30px] leading-none font-bold font-stretch-condensed text-highlight">{start.clock}</span>
      <span className="text-xs text-muted">
        {start.period}
        {end && ` to ${card.endApprox ? '~' : ''}${end.clock}${end.period !== start.period ? ` ${end.period}` : ''}`}
      </span>
    </p>
  );
}

function Place({ card }: { card: Card }) {
  const text = card.place ?? card.address;
  if (!text) return null;
  if (!card.address) return <p className="text-sm text-body">{text}</p>;
  return (
    <a href={mapUrl(card.address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-link">
      <PinIcon className="size-3.5 shrink-0" />
      {text}
    </a>
  );
}

// Shows only the fields that are filled in. The yellow border means one thing: go here next
// (or now). A card with a label (the Final round) gets its badge and a violet glow.
export function EventCard({ card, mark }: Props) {
  const details = [card.gettingThere && `Getting there: ${card.gettingThere}`].filter(Boolean) as string[];
  const featured = Boolean(card.label);

  return (
    <article
      className={`flex flex-col gap-1.5 rounded-xl bg-card p-4 ${mark === 'now' ? 'glow ' : ''}${
        mark ? 'border-2 border-highlight' : ''
      } ${featured ? 'bg-[radial-gradient(90%_90%_at_100%_0%,color-mix(in_srgb,var(--color-glow)_40%,transparent),transparent_60%)]' : ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Time card={card} />
        <div className="flex items-center gap-2">
          {mark && <Tag>{mark === 'now' ? 'Now' : 'Next'}</Tag>}
          {card.label ? (
            <Tag>{card.label}</Tag>
          ) : (
            // No tag on Zach's hidden cards: the tag names the event.
            card.tag && <span className="rounded-full bg-link/15 px-2.5 py-[3px] text-[11px] font-semibold text-link">{card.tag}</span>
          )}
        </div>
      </div>
      <h3 className={`${featured ? 'text-[22px] font-bold' : 'text-xl font-semibold'} text-text`}>{card.title}</h3>
      <Place card={card} />
      {card.description && <p className="text-[15px] leading-normal text-body">{card.description}</p>}
      {details.map((line) => (
        <p key={line} className="text-[15px] leading-normal text-body">
          {line}
        </p>
      ))}
      {card.arriveEarly && (
        <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-highlight">
          {clock}
          {card.arriveEarly}
        </p>
      )}
      {/* Same yellow as arrive early: both are things to act on before you go. */}
      {bringLines(card).map((item) => (
        <p key={item} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-highlight">
          {bag}
          Bring: {item}
        </p>
      ))}
      {card.notes && card.notes.length > 0 && (
        <ul className="list-disc pl-4 text-[13px] text-muted">
          {card.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {card.cost && <p className="text-[13px] text-muted">{card.cost} (estimate)</p>}
    </article>
  );
}

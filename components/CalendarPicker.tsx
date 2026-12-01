'use client';

import { useRef, useState } from 'react';
import { Button } from './Button';

export type CalendarEvent = { tag: string; title: string; when: string; googleUrl: string };

const sheetButton =
  'flex min-h-12 w-full flex-col items-center justify-center rounded-full px-6 py-2 text-[15px] font-semibold no-underline';

// One button opens a sheet. The guest picks a calendar (Apple or Google).
// Apple: the guest ticks the events they attend, and one calendar file holds them all.
// Google: a link holds one event, and phones block opening several tabs from one tap,
// so every event gets its own Google button, and tapping it is the pick.
// `variant` styles the opening button: primary on the Plan header.
export function CalendarPicker({ events, variant = 'secondary' }: { events: CalendarEvent[]; variant?: 'primary' | 'secondary' }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState(() => new Set(events.map((e) => e.tag)));
  const [app, setApp] = useState<'apple' | 'google'>('apple');
  // Google buttons tapped since the sheet opened.
  const [opened, setOpened] = useState(() => new Set<string>());

  const toggle = (tag: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(tag)) next.add(tag);
      return next;
    });
  };
  const open = () => {
    setOpened(new Set());
    sheet.current?.showModal();
  };

  // Content order, so the file goes by time.
  const chosen = events.filter((e) => picked.has(e.tag));

  return (
    <>
      <Button variant={variant} onClick={open} className="h-12 w-full">
        Add to calendar
      </Button>

      <dialog
        ref={sheet}
        aria-labelledby="calendar-sheet-title"
        // A tap on the dimmed backdrop (outside the sheet) closes it.
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-card text-text backdrop:bg-bg/80"
      >
        <div className="flex flex-col gap-4 px-[18px] pt-[18px] pb-[max(18px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <h2 id="calendar-sheet-title" className="text-xl font-semibold">
              Add to calendar
            </h2>
            <button
              type="button"
              onClick={() => sheet.current?.close()}
              aria-label="Close"
              className="size-11 rounded-full text-2xl leading-none text-muted"
            >
              ×
            </button>
          </div>

          <ul aria-label="Calendar app" className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
            {(
              [
                ['apple', 'Apple'],
                ['google', 'Google'],
              ] as const
            ).map(([value, label]) => (
              <li key={value}>
                <button
                  type="button"
                  aria-pressed={app === value}
                  onClick={() => setApp(value)}
                  className={`min-h-11 w-full rounded-full px-2 text-sm font-semibold transition active:scale-[0.97] ${
                    app === value ? 'bg-highlight text-on-highlight' : 'text-link'
                  }`}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>

          {app === 'apple' ? (
            <>
              <ul className="flex flex-col">
                {events.map((e) => (
                  <li key={e.tag} className="border-t border-line first:border-t-0">
                    {/* Checkbox on the left, text centered on the row: the empty right column matches the checkbox. */}
                    <label className="grid min-h-12 grid-cols-[1.25rem_1fr_1.25rem] items-center gap-3 py-2 text-[15px]">
                      <input
                        type="checkbox"
                        checked={picked.has(e.tag)}
                        onChange={() => toggle(e.tag)}
                        className="size-5 accent-link"
                      />
                      <span className="flex min-w-0 flex-col items-center text-center">
                        <span className="font-mono text-xs text-muted">{e.when}</span>
                        <span>{e.title}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {chosen.length === 0 ? (
                <p className="text-center text-sm text-muted">Pick at least one event.</p>
              ) : (
                <a
                  href={`/api/calendar.ics?events=${chosen.map((e) => encodeURIComponent(e.tag)).join(',')}`}
                  className={`${sheetButton} bg-primary text-hero-text`}
                >
                  Apple Calendar ({chosen.length})
                </a>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-3">
              {events.map((e) => (
                <a
                  key={e.tag}
                  href={e.googleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpened((prev) => new Set(prev).add(e.tag))}
                  className={`${sheetButton} border border-line text-text`}
                >
                  <span className="font-mono text-xs font-normal text-muted">{opened.has(e.tag) ? 'Opened' : e.when}</span>
                  <span>{opened.has(e.tag) ? e.title : `${e.title} ↗`}</span>
                </a>
              ))}
              <p className="text-center text-sm text-muted">
                Google adds one event per tap. Tap each one and save it there.
              </p>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

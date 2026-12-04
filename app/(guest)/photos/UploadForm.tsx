'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/Button';
import type { Card } from '@/content/itinerary';
import { CAPTION_MAX, MAX_PER_UPLOAD, suggestTag } from '@/lib/photos';
import { createUploadUrls, savePhoto, type UploadTicket } from './actions';
import { preparePhoto, putFile, type Prepared } from './prepare';

type Item = {
  key: string;
  name: string;
  caption: string;
  tag: string; // '' means no tag
  preview?: string;
  prepared?: Prepared;
  failed?: boolean;
  // Its upload URLs, kept until the photo is saved, so a retry writes the same two files.
  ticket?: UploadTicket;
};

const noSubscribe = () => () => {};
// The "Photo added." note above the button fades after this long.
const MESSAGE_MS = 4_000;

type Progress = { index: number; count: number; loaded: number; total: number };

// The floating button picks photos. A sheet then takes captions and tags, and uploads.
// Each photo is resized on the phone first, then sent straight to the bucket with signed URLs,
// one photo at a time.
export function UploadForm({ tags, cards }: { tags: string[]; cards: Card[] }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  // From the tap on Upload to the end, so a second tap cannot start a second upload.
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ready = items.filter((i) => i.prepared);
  const busy = preparing || sending || progress !== null;
  // The server-rendered picker is visible before the script loads on slow data. A photo
  // picked then would be dropped, so the picker stays off until the form is live.
  // False in the server HTML, true once hydrated.
  const live = useSyncExternalStore(noSubscribe, () => true, () => false);
  const pickerOff = busy || !live;

  const update = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const remove = (keys: string[]) =>
    setItems((list) => {
      list.filter((i) => keys.includes(i.key)).forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
      return list.filter((i) => !keys.includes(i.key));
    });

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  async function pick(picked: File[]) {
    setMessage(null);
    setError(null);
    if (picked.length === 0) return;
    if (!sheet.current?.open) sheet.current?.showModal();

    const room = MAX_PER_UPLOAD - items.length;
    if (picked.length > room) setError(`Up to ${MAX_PER_UPLOAD} photos at a time. Upload these, then pick more.`);
    const added = picked.slice(0, Math.max(room, 0)).map((file) => ({
      file,
      item: { key: crypto.randomUUID(), name: file.name, caption: '', tag: '' } as Item,
    }));
    setItems((list) => [...list, ...added.map((a) => a.item)]);

    // One at a time: a phone can run out of memory decoding several large photos at once.
    setPreparing(true);
    for (const { file, item } of added) {
      try {
        const prepared = await preparePhoto(file);
        // Pre-selected from the itinerary card at the time taken (or now). The guest can change it.
        const tag = suggestTag(cards, prepared.takenAt, Date.now()) ?? '';
        update(item.key, { prepared, tag, preview: URL.createObjectURL(prepared.thumb) });
      } catch {
        update(item.key, { failed: true });
      }
    }
    setPreparing(false);
  }

  async function upload() {
    setMessage(null);
    setError(null);
    setSending(true);
    // The URLs from an earlier try are kept, so only photos without them get new ones.
    const batch = [...ready];
    let current: string | undefined;
    // Inside the try: a dropped request (no signal) must show the message too.
    try {
      const fresh = batch.filter((i) => !i.ticket);
      if (fresh.length > 0) {
        const result = await createUploadUrls(fresh.length);
        if ('error' in result) {
          setError(result.error);
          return;
        }
        fresh.forEach((item, n) => {
          const ticket = result.tickets[n];
          batch[batch.indexOf(item)] = { ...item, ticket };
          update(item.key, { ticket });
        });
      }

      const total = batch.reduce((sum, i) => sum + i.prepared!.full.size + i.prepared!.thumb.size, 0);
      let sent = 0;
      for (const [index, item] of batch.entries()) {
        current = item.key;
        const { full, thumb, takenAt } = item.prepared!;
        const ticket = item.ticket!;
        const show = (loaded: number) => setProgress({ index, count: batch.length, loaded: sent + loaded, total });
        show(0);
        await putFile(ticket.url, full, show);
        sent += full.size;
        await putFile(ticket.thumbUrl, thumb, show);
        sent += thumb.size;
        const saved = await savePhoto({ path: ticket.path, thumbPath: ticket.thumbPath, caption: item.caption, takenAt, tag: item.tag || null });
        if (saved.error) throw new Error(saved.error);
        remove([item.key]);
      }
      setMessage(batch.length === 1 ? 'Photo added.' : `${batch.length} photos added.`);
      sheet.current?.close();
    } catch (e) {
      // Photos already saved are gone from the list. The rest stay, so a tap tries again.
      // A URL the bucket refused (4xx, for example after 2 hours) is dropped, so the next try
      // gets a new one.
      if (current && e instanceof Error && /^Upload 4\d\d$/.test(e.message)) update(current, { ticket: undefined });
      setError('Upload stopped. Check your signal and tap Upload again.');
    } finally {
      setProgress(null);
      setSending(false);
    }
  }

  const picker = (label: string, className: string) => (
    <label className={`${className} ${pickerOff ? 'pointer-events-none opacity-60' : ''}`}>
      {label}
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={pickerOff}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void pick(files);
        }}
        className="sr-only"
      />
    </label>
  );

  return (
    <>
      {/* Room at the end of the page, so the last photos scroll clear of the floating button. */}
      <div aria-hidden="true" className="h-12" />
      {/* Floats right above the tab bar. Below the photo viewer (z-10), which covers it. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+16px+env(safe-area-inset-bottom))] z-[5]">
        <div className="mx-auto flex max-w-xl flex-col items-end gap-2 px-5">
          {message && (
            <p role="status" className="rounded-full bg-highlight px-4 py-2 text-[15px] font-semibold text-on-highlight shadow-lg">
              {message}
            </p>
          )}
          {picker(
            'Add photos',
            'pointer-events-auto inline-flex min-h-[52px] items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-hero-text shadow-[0_14px_30px_-10px_var(--color-primary-to)] transition active:scale-[0.97]',
          )}
        </div>
      </div>

      <dialog
        ref={sheet}
        aria-labelledby="upload-sheet-title"
        // Closing the sheet drops the picked photos, but never mid-upload.
        onCancel={(e) => busy && e.preventDefault()}
        onClose={() => remove(items.map((i) => i.key))}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-card text-text backdrop:bg-bg/80"
      >
        <div className="mx-auto flex max-w-xl flex-col gap-4 px-[18px] pt-[18px] pb-[max(18px,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <h2 id="upload-sheet-title" className="text-xl font-semibold">
              Your photos
            </h2>
            {!busy && (
              <button
                type="button"
                onClick={() => sheet.current?.close()}
                aria-label="Close"
                className="size-11 rounded-full text-2xl leading-none text-muted"
              >
                ×
              </button>
            )}
          </div>
          {items.length > 0 && (
            <ul className="flex flex-col gap-3">
              {items.map((item, n) => (
                <li key={item.key} className="flex items-start gap-3">
                  {item.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.preview} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="size-14 shrink-0 rounded-lg bg-line" />
                  )}
                  {item.failed ? (
                    <span className="text-[14px] text-muted">This photo could not be opened on this phone.</span>
                  ) : (
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <input
                        type="text"
                        value={item.caption}
                        maxLength={CAPTION_MAX}
                        disabled={busy || !item.prepared}
                        onChange={(e) => update(item.key, { caption: e.target.value })}
                        aria-label={`Caption for photo ${n + 1}`}
                        placeholder={item.prepared ? 'Caption (optional)' : 'Getting it ready…'}
                        className="min-h-11 min-w-0 rounded-lg border border-line bg-bg px-3 text-[16px] text-text placeholder:text-muted"
                      />
                      <select
                        value={item.tag}
                        disabled={busy || !item.prepared}
                        onChange={(e) => update(item.key, { tag: e.target.value })}
                        aria-label={`Tag for photo ${n + 1}`}
                        className="h-11 min-w-0 rounded-lg border border-line bg-bg px-3 text-[16px] text-text"
                      >
                        <option value="">No tag</option>
                        {tags.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {progress && (
            <div role="status" className="flex flex-col gap-2">
              <span className="text-[14px] text-body">
                Uploading {progress.index + 1} of {progress.count}
              </span>
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full bg-highlight" style={{ width: `${Math.round((progress.loaded / progress.total) * 100)}%` }} />
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm font-semibold text-highlight">
              {error}
            </p>
          )}
          {ready.length > 0 && (
            <Button disabled={busy} onClick={() => void upload()} className="h-12 w-full">
              Upload {ready.length === 1 ? 'photo' : `${ready.length} photos`}
            </Button>
          )}
          <div className="flex gap-3">
            {picker('Add more', 'inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-line px-6 text-[15px] font-semibold text-text')}
            {!busy && (
              <Button variant="secondary" onClick={() => sheet.current?.close()} className="flex-1">
                Clear
              </Button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

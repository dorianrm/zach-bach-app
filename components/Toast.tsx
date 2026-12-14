'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

// One toast per page, just above the tab bar. Any control on the page can show it, so two
// controls never stack two toasts. It slides in, then fades after 4 s.
export type ToastMessage = { message?: string; error?: string; at?: number };

const TOAST_MS = 4_000;
const ToastContext = createContext<(t: ToastMessage) => void>(() => {});

export const useToast = () => useContext(ToastContext);

// lift: the page has its own bar fixed above the tab bar (Crawl admin's Undo), so the toast
// sits above that bar and never covers it.
export function ToastProvider({ children, lift }: { children: ReactNode; lift?: boolean }) {
  const [toast, setToast] = useState<ToastMessage>({});
  const [hiddenAt, setHiddenAt] = useState<number | undefined>(undefined);
  const show = useCallback((t: ToastMessage) => {
    if (t.message || t.error) setToast(t);
  }, []);

  useEffect(() => {
    if (!toast.at) return;
    const timer = setTimeout(() => setHiddenAt(toast.at), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast.at]);

  const text = toast.error ?? toast.message;
  const visible = Boolean(text) && hiddenAt !== toast.at;
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-0 flex justify-center px-6 ${
          lift ? 'bottom-[calc(72px+76px+env(safe-area-inset-bottom))]' : 'bottom-[calc(72px+12px+env(safe-area-inset-bottom))]'
        }`}
      >
        {visible && (
          // Keyed by time, so each new toast slides in again, even with the same text.
          <p
            key={toast.at}
            className={`flex max-w-xl items-center gap-2 rounded-full px-[18px] py-3 text-[15px] font-semibold shadow-lg transition duration-300 ease-out starting:translate-y-4 starting:opacity-0 ${
              toast.error ? 'border border-highlight bg-card text-text' : 'bg-highlight text-on-highlight'
            }`}
          >
            <Icon error={Boolean(toast.error)} />
            {text}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

// A check for done, an exclamation mark for refused. Drawn, so it adds no text.
function Icon({ error }: { error: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5}>
      {error ? (
        <path strokeLinecap="round" d="M10 5v6M10 15h.01" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5l3.5 3.5 7.5-8" />
      )}
    </svg>
  );
}

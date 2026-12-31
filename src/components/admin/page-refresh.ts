'use client';

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';

type Track = (read: Promise<unknown>) => void;
const ignore: Track = () => {};
export const PageRefreshContext = createContext<Track>(ignore);

// Include this callback in the read effect's dependencies. Track the complete
// loader (including body parsing), never a mutation or a background poll.
export function usePageRead() {
  return useContext(PageRefreshContext);
}

export function usePageRefresh(path: string) {
  const router = useRouter();
  const locked = useRef(false);
  const [routing, startTransition] = useTransition();
  const [batch, setBatch] = useState<{
    path: string;
    track: Track;
    state: 'reading' | 'settled' | 'closed';
  }>();
  if (batch && batch.path !== path) setBatch(undefined);

  // Close after the commit that renders the results: newly mounted panels can
  // register their own reads first. Keep the callback stable once closed so
  // finishing a refresh does not start the read effects again.
  useEffect(() => {
    if (!batch || batch.state === 'closed') {
      locked.current = false;
      return;
    }
    if (routing || batch.state === 'reading') return;
    queueMicrotask(() => {
      setBatch(current =>
        current === batch ? { ...batch, state: 'closed' } : current,
      );
    });
  }, [batch, routing]);

  const busy = !!batch && batch.state !== 'closed';
  function refresh() {
    // Two activations can arrive before React commits the disabled button.
    if (locked.current) return;
    locked.current = true;
    // Only notify the layout when the first read starts or the last settles.
    let pending = 0;
    function update(state: 'reading' | 'settled') {
      setBatch(current =>
        current?.track === track && current.state !== 'closed'
          ? { ...current, state }
          : current,
      );
    }
    function done() {
      if (--pending === 0) update('settled');
    }
    const track: Track = read => {
      if (++pending === 1) update('reading');
      void read.then(done, done);
    };
    setBatch({ path, track, state: 'settled' });
    startTransition(() => router.refresh());
  }
  return { busy, refresh, track: batch?.track ?? ignore };
}

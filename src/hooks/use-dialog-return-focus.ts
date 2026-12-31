'use client';

import { useRef } from 'react';

// Controlled dialogs without a Radix Trigger need their own return target.
export function useDialogReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus() {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement ? active : null;
    },
    onCloseAutoFocus(event: Event) {
      // Don't steal focus from a new dialog or a navigation destination.
      if (
        document.activeElement === document.body &&
        opener.current?.isConnected
      ) {
        event.preventDefault();
        opener.current.focus({ preventScroll: true });
      }
    },
  };
}

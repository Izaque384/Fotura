"use client";

import { useEffect, useRef } from "react";

const controls = 'button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], [tabindex="0"]';

export function useStudioDialog<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const items = () => Array.from(dialog.querySelectorAll<HTMLElement>(controls))
      .filter(el => el.tabIndex >= 0 && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
    (dialog.querySelector<HTMLElement>("[data-initial-focus]") ?? items()[0])?.focus();
    function cycle(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const list = items();
      const first = list[0], last = list[list.length - 1];
      if (!first || !last) return;
      if (!list.includes(document.activeElement as HTMLElement) ||
          document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    dialog.addEventListener("keydown", cycle);
    return () => {
      dialog.removeEventListener("keydown", cycle);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  }, [open]);
  return ref;
}

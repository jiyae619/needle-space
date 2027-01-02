"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretDown, X } from "@phosphor-icons/react";
import { NEIGHBORHOODS } from "@/lib/types";
import { areaName } from "@/lib/filter-url";
import { menuPlace, onMenuKey } from "./FilterChip";

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
}

// Location chip — multi-select neighborhood picker. Renders an inline label
// when 1-2 neighborhoods are selected, "N selected" when 3+.
export default function LocationFilterChip({ value, onChange }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const [open, setOpen] = useState(false);
  // Two-phase close so the popover plays its exit animation before unmounting.
  const [closing, setClosing] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight: number; origin: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  function requestClose() {
    if (!open) return;
    // The focused option is about to go away: hand focus back to the chip.
    if (popoverRef.current?.contains(document.activeElement)) triggerRef.current?.focus({ preventScroll: true });
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 100);
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const left = Math.min(r.left, window.innerWidth - 240);
    // At most 60% of the screen. Not 60vh: on phones that ignores the browser's
    // toolbar, so the list would be taller than the height it was placed with.
    const cap = window.innerHeight * 0.6;
    const place = menuPlace(r, cap);
    setPos({ ...place, left: Math.max(8, left), maxHeight: Math.min(cap, place.maxHeight) });
  }, [open]);

  // Once the menu is in place, so a chosen neighborhood further down scrolls into view.
  useLayoutEffect(() => {
    (popoverRef.current?.children[focusIndex] as HTMLElement | undefined)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popoverRef.current?.contains(t)) return;
      requestClose();
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") requestClose(); }
    // The list itself scrolls, so only close for scrolling outside it.
    function onScroll(e: Event) {
      if (!popoverRef.current?.contains(e.target as Node)) requestClose();
    }
    function onResize() { requestClose(); }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isActive = value.length > 0;
  const activeLabel =
    value.length === 0 ? null :
    value.length === 1 ? value[0] :
    value.length === 2 ? `${value[0]}, ${value[1]}` :
    areaName(value) ?? `${value.length} selected`;
  const focusIndex = Math.max(0, NEIGHBORHOODS.findIndex(n => value.includes(n)));

  function toggle(n: string) {
    if (value.includes(n)) onChange(value.filter(v => v !== n));
    else onChange([...value, n]);
  }

  function clear(e: React.MouseEvent<HTMLButtonElement>) {
    // This button disappears once nothing is picked: move focus to the option above it.
    (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
    onChange([]);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? requestClose() : setOpen(true))}
        className={`gs-chip ${isActive ? "gs-chip-active" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        Location
        {isActive && <span className="ml-1.5 opacity-80">: {activeLabel}</span>}
        <CaretDown size={12} weight="bold" className="ml-1.5 opacity-60" aria-hidden />
      </button>

      {mounted && open && pos && createPortal(
        <div
          ref={popoverRef}
          role="listbox"
          aria-label="Location"
          aria-multiselectable
          onKeyDown={e => onMenuKey(e, requestClose)}
          className={`gs-popover fixed z-50 min-w-[240px] p-2 overflow-y-auto overscroll-contain ${closing ? "is-closing" : ""}`}
          style={{
            left: pos.left,
            top: pos.top,
            maxHeight: pos.maxHeight,
            ["--gs-popover-origin" as string]: pos.origin,
          }}
        >
          {NEIGHBORHOODS.map(n => {
            const selected = value.includes(n);
            return (
              <button
                key={n}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => toggle(n)}
                className="gs-option"
              >
                <span className="gs-option-label">{n}</span>
                <svg className="gs-option-check" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.5 6.5 5.8 10.5 14.5 1.5" /></svg>
              </button>
            );
          })}
          {isActive && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear all neighborhoods"
              className="gs-option gs-mono-label mt-1 border-t min-h-[40px]"
              style={{ color: "var(--gs-kraft)", borderColor: "var(--gs-rule)" }}
            >
              <X size={12} weight="bold" aria-hidden />
              Clear all neighborhoods
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

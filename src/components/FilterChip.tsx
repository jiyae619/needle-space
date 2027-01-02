"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretDown } from "@phosphor-icons/react";
import type { FilterDef, FilterKey, Filters } from "@/lib/types";

interface FilterChipProps<K extends FilterKey> {
  def: FilterDef<K>;
  value: Filters[K];
  onChange: (next: Filters[K]) => void;
}

// Keys inside an open menu, shared with LocationFilterChip. Arrows move through
// the options and wrap. Tab moves through them too; past either end it closes
// the menu, which puts focus back on the chip.
export function onMenuKey(e: React.KeyboardEvent<HTMLElement>, close: () => void) {
  const items = [...e.currentTarget.children] as HTMLElement[];
  const idx = items.indexOf(document.activeElement as HTMLElement);
  if (e.key === "ArrowDown") { e.preventDefault(); items[(idx + 1) % items.length].focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); items[(idx - 1 + items.length) % items.length].focus(); }
  else if (e.key === "Tab" && !items[idx + (e.shiftKey ? -1 : 1)]) { e.preventDefault(); close(); }
}

// Where an open menu goes, shared with LocationFilterChip: below its chip, or
// above it when there isn't room below for 200px of menu and there is more room
// above. Never over the chip, so tapping the chip again still closes the menu.
export function menuPlace(chip: DOMRect, menuHeight: number) {
  const side = chip.left > window.innerWidth * 0.66 ? "right" : "left";
  const below = window.innerHeight - chip.bottom - 22; // 6px gap + 16px margin
  const above = chip.top - 14; // 6px gap + 8px margin
  if (below >= Math.min(menuHeight, 200) || below >= above) {
    return { top: chip.bottom + 6, maxHeight: below, origin: `top ${side}` };
  }
  return { top: chip.top - 6 - Math.min(menuHeight, above), maxHeight: above, origin: `bottom ${side}` };
}

// Popover is portaled to document.body so it escapes any ancestor that creates
// a fixed-positioning containing block (the chip strip uses mask-image, which
// per CSS spec captures position: fixed descendants and would otherwise clip
// the listbox).
export default function FilterChip<K extends FilterKey>({
  def, value, onChange,
}: FilterChipProps<K>) {
  // "Any" is the last option: starting there would make Tab leave the menu at once.
  const focusIndex = value === "any" ? 0 : Math.max(0, def.options.findIndex(o => o.value === value));
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const [open, setOpen] = useState(false);
  // Two-phase close so the popover plays its exit animation before unmounting.
  const [closing, setClosing] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, maxHeight: 0, origin: "top left" });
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
    if (!open || !triggerRef.current || !popoverRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const left = Math.min(r.left, window.innerWidth - 236); // keep on-screen: 220px menu + 16px margin
    // scrollHeight is the whole menu whatever its max-height; 2px is its border.
    setPos({ left: Math.max(8, left), ...menuPlace(r, popoverRef.current.scrollHeight + 2) });
  }, [open]);

  // Once the menu is in place, so a chosen option further down scrolls into view.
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
    // On a very short screen the menu itself scrolls, so only close for scrolling outside it.
    function onScroll(e: Event) {
      if (!popoverRef.current?.contains(e.target as Node)) requestClose();
    }
    function onResize() { requestClose(); }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    // Use capture so we catch scrolls in any ancestor (including the chip strip).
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

  const isActive = value !== "any";
  const activeLabel = def.options.find(o => o.value === value)?.label ?? "Any";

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
        {def.label}
        {isActive && <span className="ml-1.5 opacity-80">: {activeLabel}</span>}
        <CaretDown size={12} weight="bold" className="ml-1.5 opacity-60" aria-hidden />
      </button>

      {mounted && open && createPortal(
        <div
          ref={popoverRef}
          role="listbox"
          aria-label={def.label}
          onKeyDown={e => onMenuKey(e, requestClose)}
          className={`gs-popover fixed z-50 min-w-[220px] p-2 overflow-y-auto overscroll-contain ${closing ? "is-closing" : ""}`}
          style={{
            left: pos.left,
            top: pos.top,
            maxHeight: pos.maxHeight,
            ["--gs-popover-origin" as string]: pos.origin,
          }}
        >
          {def.options.map(opt => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value as string}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => { onChange(opt.value); requestClose(); }}
                className="gs-option"
              >
                <span className="gs-option-label">{opt.label}</span>
                <svg className="gs-option-check" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.5 6.5 5.8 10.5 14.5 1.5" /></svg>
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}

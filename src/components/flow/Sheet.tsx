"use client";
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * Bottom sheet for editing one node. Fixed panel, no extra dependency; sits
 * above the home indicator on phones via the safe-area inset.
 */
export function Sheet({ open, title, onClose, children }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60]">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-2xl border-t border-border/60 bg-background shadow-2xl sm:inset-x-auto sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 1rem)" }}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-border/40 bg-background/95 px-4 py-3 backdrop-blur">
          <h2 className="font-semibold text-sm">{title}</h2>
          <button type="button" onClick={onClose} className="p-2 -mr-2 rounded-md text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-4 py-4">{children}</div>
      </div>
    </div>
  );
}

/** Numeric field with ±step buttons sized for thumbs. */
export function Stepper({ label, value, onChange, step = 0.5, min, max, unit = "" }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
}) {
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const digits = step < 1 ? 1 : 0;
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-1">
        <button type="button" className="h-11 w-11 rounded-lg border border-border/60 bg-card text-lg active:bg-accent"
          onClick={() => onChange(clamp(+(value - step).toFixed(digits)))}>−</button>
        <span className="w-16 text-center text-base font-semibold tabular-nums">{value.toFixed(digits)}{unit}</span>
        <button type="button" className="h-11 w-11 rounded-lg border border-border/60 bg-card text-lg active:bg-accent"
          onClick={() => onChange(clamp(+(value + step).toFixed(digits)))}>+</button>
      </div>
    </div>
  );
}

export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between py-2 text-sm">
      <span>{label}</span>
      <input
        type="time"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="h-11 rounded-lg border border-border/60 bg-card px-3 text-base tabular-nums"
      />
    </label>
  );
}

"use client";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type NodeTone = "lit" | "dim" | "warn" | "off";

const TONE: Record<NodeTone, string> = {
  lit: "border-orange-400/70 bg-orange-500/10 shadow-[0_0_0_1px_rgba(251,146,60,0.25)]",
  warn: "border-red-500/60 bg-red-500/10",
  off: "border-border/60 bg-card",
  dim: "border-border/40 bg-card/50 opacity-60",
};

/**
 * One box in the vertical chain. `tone` says whether this step is the one in
 * control right now (lit), a safety stop (warn), idle (off) or bypassed (dim).
 */
export function FlowNode({
  icon, title, subtitle, tone = "off", onTap, children, badge, className,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  tone?: NodeTone;
  onTap?: () => void;
  children?: ReactNode;
  badge?: ReactNode;
  className?: string;
}) {
  // The header is the tap target; children (buttons etc.) sit outside it so a
  // button is never nested inside another button.
  const header = (
    <div className="flex items-start gap-3">
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-sm leading-tight">{title}</p>
          {badge}
        </div>
        {subtitle && <div className="text-xs text-muted-foreground mt-0.5 leading-snug">{subtitle}</div>}
      </div>
      {onTap && <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />}
    </div>
  );
  return (
    <div className={cn("w-full rounded-2xl border transition-colors", TONE[tone], className)}>
      {onTap ? (
        <button type="button" onClick={onTap}
          className="w-full text-left px-4 py-3 min-h-[44px] rounded-2xl active:bg-accent/40">
          {header}
        </button>
      ) : (
        <div className="px-4 py-3">{header}</div>
      )}
      {children && <div className="px-4 pb-3 -mt-1">{children}</div>}
    </div>
  );
}

/** Vertical connector between nodes; lit when heat is flowing down this path. */
export function Connector({ lit = false, label }: { lit?: boolean; label?: string }) {
  return (
    <div className="flex items-center gap-2 pl-6 h-7">
      <span className={cn("block w-0.5 h-full rounded", lit ? "bg-orange-400" : "bg-border")} />
      {label && <span className={cn("text-[11px]", lit ? "text-orange-300" : "text-muted-foreground")}>{label}</span>}
    </div>
  );
}

export function Pill({ children, tone = "off" }: { children: ReactNode; tone?: "on" | "off" | "warn" | "info" }) {
  const cls = {
    on: "bg-green-500/15 text-green-300 border-green-500/30",
    off: "bg-muted/40 text-muted-foreground border-border/50",
    warn: "bg-red-500/15 text-red-300 border-red-500/30",
    info: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  }[tone];
  return <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium", cls)}>{children}</span>;
}

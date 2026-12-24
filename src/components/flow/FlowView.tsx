"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Cpu, Moon, Sun, Thermometer, Clock, Loader2, OctagonX, Play, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useBoost } from "@/components/Boost";
import { Button } from "@/components/ui/button";
import { FlowNode, Connector, Pill, type NodeTone } from "./FlowNode";
import { RoomEditor, AutomationEditor, ZoneEditor } from "./Editors";
import {
  type FlowData, type FlowRoom, type FlowTrv, type FlowZone,
  ZONE_STEP_LABEL, ROOM_STEP_LABEL, NANIT_SOURCE, zoneStepBlocksHeat, whyNotReaching,
  fmtTemp, fmtTime, fmtCountdown,
} from "@/lib/flow";

const POLL_MS = 15_000;

export function FlowView() {
  const [data, setData] = useState<FlowData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [editRoom, setEditRoom] = useState<string | null>(null);
  const [editZone, setEditZone] = useState<string | null>(null);
  const [editAuto, setEditAuto] = useState(false);
  const [cycling, setCycling] = useState(false);
  const boost = useBoost();

  const refresh = useCallback(async () => {
    try {
      setData(await api.flow());
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [refresh]);

  // A new automation_log row means a cycle just finished: pull the fresh chain.
  useEffect(() => {
    const channel = supabase
      .channel("flow_automation_log")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "automation_log" }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [refresh]);

  // Boost toggled from the banner or this page: the chain flips immediately.
  useEffect(() => { refresh(); }, [boost.boost?.active, refresh]);

  const runNow = async () => {
    setCycling(true);
    try { await api.cycle(); } finally { setTimeout(() => { setCycling(false); refresh(); }, 8000); }
  };

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
        {error}
        <button className="ml-3 underline" onClick={refresh}>Retry</button>
      </div>
    );
  }
  if (!data) {
    return <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-20 rounded-2xl bg-muted/30 animate-pulse" />)}</div>;
  }

  const boostActive = data.boost.active;
  const auto = data.automation;
  const zonesByName = Object.fromEntries(data.zones.map(z => [z.name, z]));
  const roomsByName = Object.fromEntries(data.rooms.map(r => [r.name, r]));
  const enabledRooms = data.rooms.filter(r => r.enabled);
  const nextBoundary = data.next_events.find(e => e.kind === "night_start" || e.kind === "night_end" || e.kind === "park");

  return (
    <div className="max-w-md mx-auto">
      {auto.nest_auth_failed && (
        <Link href="/settings?tab=connections"
          className="mb-3 flex items-start gap-2 rounded-xl border border-red-500/60 bg-red-500/15 px-4 py-3 text-sm text-red-200 hover:bg-red-500/20">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
          <span>
            <span className="font-semibold">Nest login expired — heating cannot be called.</span>{" "}
            Re-authorise in Settings → Connections
            {auto.nest_auth_error && <span className="block mt-1 text-xs text-red-300/80">{auto.nest_auth_error}</span>}
          </span>
        </Link>
      )}

      {/* 1. Boost */}
      <FlowNode
        icon={<Flame className={`h-5 w-5 ${boostActive ? "text-orange-400" : "text-muted-foreground"}`} />}
        title={boostActive ? "Boost is running" : "Boost"}
        tone={boostActive ? "lit" : "off"}
        subtitle={boostActive
          ? `Every valve fully open, every zone at maximum. Running since ${fmtTime(data.boost.activated_at)}. Nothing below applies until it is stopped.`
          : "Off. The chain below is in control."}
      >
        {boostActive ? (
          <Button size="sm" className="h-10 gap-1.5 bg-orange-600 text-white hover:bg-orange-500" onClick={boost.stop} disabled={boost.busy}>
            {boost.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <OctagonX className="h-3.5 w-3.5" />} Stop boost
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="h-10 gap-1.5" onClick={boost.start} disabled={boost.busy}>
            {boost.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flame className="h-3.5 w-3.5" />} Start boost
          </Button>
        )}
        {boost.error && <p className="text-xs text-red-400 mt-1">{boost.error}</p>}
      </FlowNode>

      <Connector lit={!boostActive} label={boostActive ? "bypassed" : undefined} />

      {/* 2. Automation */}
      <FlowNode
        icon={<Cpu className="h-5 w-5 text-blue-300" />}
        title={auto.enabled ? (auto.ai_available ? "AI automation" : "Fallback rules (no AI key)") : "Automation off"}
        tone={boostActive ? "dim" : auto.enabled ? "lit" : "warn"}
        onTap={() => setEditAuto(true)}
        badge={auto.nest_auth_failed ? <Pill tone="warn">Nest auth failed</Pill> : undefined}
        subtitle={auto.enabled
          ? <>Next cycle in <span className="tabular-nums font-medium text-foreground">{fmtCountdown(auto.next_eval, now)}</span>, every {auto.poll_interval_min} min. Calls for heat at {auto.night_nest_c}°C.</>
          : "Nothing is being commanded. Valves and thermostats stay where they were left."}
      >
        <Button size="sm" variant="outline" className="h-9 gap-1.5" disabled={cycling || boostActive} onClick={runNow}>
          {cycling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Run a cycle now
        </Button>
      </FlowNode>

      <Connector lit={!boostActive && auto.enabled} />

      {/* 3. Time of day */}
      <FlowNode
        icon={data.time.is_night ? <Moon className="h-5 w-5 text-indigo-300" /> : <Sun className="h-5 w-5 text-yellow-300" />}
        title={data.time.is_night ? "Night rules" : "Day rules"}
        tone={boostActive || !auto.enabled ? "dim" : "lit"}
        subtitle={<>
          {data.time.is_night
            ? "Bedroom valves stay parked; only the boiler zones switch. Night targets apply."
            : "All valves are controlled. Day targets and idle floors apply."}
          {nextBoundary && <> Next: <span className="text-foreground">{fmtTime(nextBoundary.at)}</span> — {nextBoundary.text}.</>}
        </>}
      />

      <Connector lit={!boostActive && auto.enabled} />

      {/* 4 + 5. Zones and their rooms */}
      {data.zones.map((zone, zi) => {
        const blocked = zoneStepBlocksHeat(zone.control.step);
        const tone: NodeTone = boostActive ? "lit" : !auto.enabled ? "dim" : blocked ? "warn" : zone.on ? "lit" : "off";
        return (
          <div key={zone.name}>
            {zi > 0 && <Connector lit={false} />}
            <ZoneNode zone={zone} tone={tone} onTap={() => setEditZone(zone.name)} boostActive={boostActive} />
            <div className="ml-4 border-l-2 border-border/50 pl-3 mt-2 space-y-2">
              {zone.rooms.map(rn => roomsByName[rn]).filter((r): r is FlowRoom => !!r && r.enabled).map(room => (
                <RoomNode key={room.name} room={room} zone={zone} boostActive={boostActive} onTap={() => setEditRoom(room.name)} />
              ))}
            </div>
          </div>
        );
      })}
      {enabledRooms.filter(r => !zonesByName[r.zone]).map(room => (
        <div key={room.name} className="mt-2">
          <RoomNode room={room} zone={undefined} boostActive={boostActive} onTap={() => setEditRoom(room.name)} />
        </div>
      ))}

      {/* 6. What happens next */}
      <section className="mt-6">
        <h2 className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" /> Coming up
        </h2>
        <ol className="rounded-2xl border border-border/50 bg-card divide-y divide-border/40">
          {data.next_events.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Nothing scheduled.</li>}
          {data.next_events.map((ev, i) => (
            <li key={i} className="px-4 py-2.5 flex items-baseline gap-3 text-sm">
              <span className="w-12 shrink-0 tabular-nums text-muted-foreground">{ev.at ? fmtTime(ev.at) : "—"}</span>
              <span className="min-w-0 flex-1">{ev.text}</span>
              {ev.at && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{fmtCountdown(ev.at, now)}</span>}
            </li>
          ))}
        </ol>
      </section>

      {auto.last_reasoning && (
        <details className="mt-4 rounded-2xl border border-border/40 bg-card/50 px-4 py-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer text-foreground/80">Last decision in full</summary>
          <p className="mt-2 leading-relaxed whitespace-pre-wrap">{auto.last_reasoning}</p>
        </details>
      )}

      <p className="text-[11px] text-muted-foreground text-center mt-4">
        Last cycle {fmtTime(auto.last_eval)} · refreshes every 15 s{error ? ` · ${error}` : ""}
      </p>

      <RoomEditor room={editRoom ? roomsByName[editRoom] ?? null : null} open={!!editRoom} onClose={() => setEditRoom(null)} onSaved={refresh} />
      <ZoneEditor zone={editZone ? zonesByName[editZone] ?? null : null} open={!!editZone} onClose={() => setEditZone(null)} onSaved={refresh} />
      <AutomationEditor data={data} open={editAuto} onClose={() => setEditAuto(false)} onSaved={refresh} />
    </div>
  );
}

function ZoneNode({ zone, tone, onTap, boostActive }: { zone: FlowZone; tone: NodeTone; onTap: () => void; boostActive: boolean }) {
  const blocked = zoneStepBlocksHeat(zone.control.step);
  return (
    <FlowNode
      icon={<Thermometer className={`h-5 w-5 ${zone.on || boostActive ? "text-orange-400" : "text-muted-foreground"}`} />}
      title={`Zone: ${zone.name}`}
      tone={tone}
      onTap={onTap}
      badge={<Pill tone={zone.on || boostActive ? "on" : blocked ? "warn" : "off"}>{zone.on || boostActive ? "HEAT ON" : "OFF"}</Pill>}
      subtitle={<>
        <span className="text-foreground">{ZONE_STEP_LABEL[zone.control.step]}</span>
        {zone.control.cause_room && <> · because of <span className="text-foreground">{zone.control.cause_room}</span></>}
        <br />
        {zone.control.detail}
        <br />
        Nest at {fmtTemp(zone.current_temp)}, set to {zone.setpoint_c ?? "—"}° · {zone.hvac_status}
      </>}
    />
  );
}

function RoomNode({ room, zone, boostActive, onTap }: { room: FlowRoom; zone: FlowZone | undefined; boostActive: boolean; onTap: () => void }) {
  const roomBoost = room.boost?.active ?? false;
  const why = boostActive || roomBoost ? null : whyNotReaching(room, zone);
  const below = room.temp != null && room.temp < room.active_target;
  const tone: NodeTone = boostActive || roomBoost ? "lit" : room.temp == null ? "warn" : below && why ? "warn" : below ? "lit" : "off";
  // Drawing heat: the zone is calling for heat and at least one valve is open
  // past the room's minimum position.
  const drawingHeat = !!zone?.on && room.trvs.some(t => t.valve_pct != null && t.valve_pct > room.config.min_pos_pct);
  const gatewayOf = (t: FlowTrv) => t.gateway_name ?? t.gateway_ip ?? null;
  const gateways = Array.from(new Set(room.trvs.map(gatewayOf).filter(g => g != null)));
  const sharedGateway = gateways.length === 1 ? gateways[0] : null;
  const valves = room.trvs.map(t => {
    const gw = gatewayOf(t);
    return `${t.name} ${t.valve_pct ?? "?"}%${t.connected ? "" : " (offline)"}${gateways.length > 1 && gw ? ` (${gw})` : ""}`;
  }).join(" · ");
  return (
    <FlowNode
      title={room.name}
      tone={tone}
      onTap={onTap}
      badge={<>
        {roomBoost && <Pill tone="on">BOOST {fmtTime(room.boost.until)}</Pill>}
        {drawingHeat && (
          <span role="img" aria-label="Drawing heat" title="Drawing heat" className="inline-flex shrink-0">
            <Flame size={14} className="text-orange-400" aria-hidden="true" />
          </span>
        )}
        <Pill tone={room.temp == null ? "warn" : below ? "info" : "on"}>
          {fmtTemp(room.temp)} / {room.active_target}°
        </Pill>
      </>}
      subtitle={<>
        <span className="text-foreground">{ROOM_STEP_LABEL[room.control.step]}</span> · {room.phase}
        {room.eta_min != null && below && <> · ~{room.eta_min} min to target</>}
        {room.temp_source === NANIT_SOURCE && <> · <span className="text-blue-300">Nanit at cot</span></>}
        <br />
        {valves || "No valves"}
        {sharedGateway && <span className="text-xs text-muted-foreground"> · via {sharedGateway}</span>}
        {why && (
          <span className="mt-1 flex items-start gap-1.5 text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{why}</span>
          </span>
        )}
      </>}
    />
  );
}

"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { Sheet, Stepper, TimeField } from "./Sheet";
import { fmtTime, NANIT_SOURCE, type FlowData, type FlowRoom, type FlowZone, type NanitBaby, type NanitStatus } from "@/lib/flow";

function useSave(onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onSaved();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function SaveRow({ busy, error, onSave, label = "Save" }: { busy: boolean; error: string | null; onSave: () => void; label?: string }) {
  return (
    <div className="mt-4">
      {error && <p className="text-xs text-red-400 mb-2 break-words">{error}</p>}
      <Button className="w-full h-11" onClick={onSave} disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
        {label}
      </Button>
    </div>
  );
}

/** Boost one room for a fixed time: its valves to 100% and its zone called for heat. */
function BoostRow({ room, onSaved }: { room: FlowRoom; onSaved: () => void }) {
  const { busy, error, run } = useSave(onSaved);
  const active = room.boost?.active ?? false;
  return (
    <div className="mt-3">
      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground">Boost this room</h3>
      <p className="text-xs text-muted-foreground mt-1 mb-2">
        {active
          ? `Boosting until ${fmtTime(room.boost.until)} — valves at 100%, zone called for heat. Other rooms are not affected.`
          : "Valves to 100% and the zone called for heat, even at night. Other rooms keep their own positions; the boost ends early if the room goes 1°C over its ceiling."}
      </p>
      {error && <p className="text-xs text-red-400 mb-2 break-words">{error}</p>}
      {active ? (
        <Button variant="outline" className="w-full h-11" disabled={busy}
          onClick={() => run(() => api.stopRoomBoost(room.name))}>
          {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          Stop boost
        </Button>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {[30, 60, 90].map(m => (
            <Button key={m} variant="outline" className="h-11" disabled={busy}
              onClick={() => run(() => api.boostRoom(room.name, m))}>
              {m} min
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Which Nanit camera, if any, reads this room's temperature at the cot. */
function NanitCameraField({ value, onChange, nanit }: {
  value: string; onChange: (v: string) => void; nanit: NanitStatus | null | "loading";
}) {
  const babies: NanitBaby[] = nanit && nanit !== "loading" ? nanit.babies : [];
  // The loop matches nanit_baby by uid or name; show whichever baby that is.
  const cur = value.trim().toLowerCase();
  const match = babies.find(b => b.baby_uid.toLowerCase() === cur || b.baby_name.toLowerCase() === cur);
  const selected = match?.baby_uid ?? value;
  const unknown = value && !match;
  return (
    <div className="py-2">
      <label className="flex items-center justify-between text-sm">
        <span>Nanit camera</span>
        <select
          value={selected}
          onChange={e => onChange(e.target.value)}
          className="h-11 max-w-[60%] rounded-lg border border-border/60 bg-card px-3 text-base"
        >
          <option value="">None</option>
          {babies.map(b => (
            <option key={b.baby_uid} value={b.baby_uid}>{b.baby_name || b.baby_uid}</option>
          ))}
          {unknown && <option value={value}>{value}</option>}
        </select>
      </label>
      <p className="text-xs text-muted-foreground mt-1">
        {nanit === "loading" ? "Loading Nanit…"
          : nanit == null ? "Could not reach Nanit status."
          : !nanit.configured ? "Not logged in to Nanit. Log in under Settings → Connections to pick a camera."
          : nanit.auth_failed ? "Nanit login has expired. Log in again under Settings → Connections."
          : selected ? "The camera's temperature replaces the TRV average while its reading is fresh."
          : "Use the camera's cot temperature instead of the TRV average."}
      </p>
    </div>
  );
}

/** Edit the targets and limits of one room. Saves only the changed fields. */
export function RoomEditor({ room, open, onClose, onSaved }: {
  room: FlowRoom | null; open: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [draft, setDraft] = useState<FlowRoom["config"] | null>(null);
  const [nanit, setNanit] = useState<NanitStatus | null | "loading">("loading");
  const { busy, error, run } = useSave(() => { onSaved(); onClose(); });
  // Refetch each time the sheet opens; the previous answer stays on screen meanwhile.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api.nanit().then((s: NanitStatus) => { if (!cancelled) setNanit(s); })
      .catch(() => { if (!cancelled) setNanit(null); });
    return () => { cancelled = true; };
  }, [open]);
  if (!room) return null;
  const cfg = draft ?? room.config;
  const set = (k: keyof FlowRoom["config"], v: number | string) => setDraft({ ...cfg, [k]: v });
  const changed = () => {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(cfg) as (keyof FlowRoom["config"])[]) {
      if (cfg[k] !== room.config[k]) out[k] = cfg[k];
    }
    return out;
  };
  const bedroom = room.room_type === "bedroom";

  return (
    <Sheet open={open} title={room.name} onClose={() => { setDraft(null); onClose(); }}>
      <p className="text-xs text-muted-foreground mb-2">
        Now {room.temp == null ? "unreadable" : `${room.temp.toFixed(1)}°C`}
        {room.temp_source === NANIT_SOURCE && " from the Nanit at the cot"}, aiming for {room.active_target}°C.
        Changes take effect on the next cycle, which runs straight after saving.
      </p>
      <BoostRow room={room} onSaved={onSaved} />
      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-3">Targets</h3>
      <Stepper label="Night target" value={cfg.target_temp_c} onChange={v => set("target_temp_c", v)} min={5} max={cfg.max_temp_c} unit="°" />
      <Stepper label="Day target" value={cfg.day_target_temp_c} onChange={v => set("day_target_temp_c", v)} min={5} max={cfg.max_temp_c} unit="°" />
      <Stepper label="Ceiling (zone turns off)" value={cfg.max_temp_c} onChange={v => set("max_temp_c", v)} min={10} max={30} unit="°" />
      <Stepper label="Daytime idle floor" value={cfg.nest_idle_temp_c} onChange={v => set("nest_idle_temp_c", v)} min={15} max={25} unit="°" />

      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-3">Valves</h3>
      {bedroom && (
        <Stepper label="Night parked position" value={cfg.night_pos_pct} onChange={v => set("night_pos_pct", v)} step={5} min={0} max={100} unit="%" />
      )}
      <Stepper label="Minimum position" value={cfg.min_pos_pct} onChange={v => set("min_pos_pct", v)} step={5} min={0} max={100} unit="%" />

      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-3">Times</h3>
      {bedroom && <TimeField label="Park valves at" value={cfg.park_time} onChange={v => set("park_time", v)} />}
      <TimeField label="Night starts" value={cfg.night_start} onChange={v => set("night_start", v)} />
      <TimeField label="Night ends" value={cfg.night_end} onChange={v => set("night_end", v)} />

      <h3 className="text-[11px] uppercase tracking-wide text-muted-foreground mt-3">Sensor</h3>
      <NanitCameraField value={cfg.nanit_baby ?? ""} onChange={v => set("nanit_baby", v)} nanit={nanit} />

      <SaveRow busy={busy} error={error} onSave={() => {
        const fields = changed();
        if (Object.keys(fields).length === 0) { onClose(); return; }
        run(() => api.patchRoom(room.name, fields));
      }} />
    </Sheet>
  );
}

/** Edit the boiler-call setpoint, poll interval and the master switch. */
export function AutomationEditor({ data, open, onClose, onSaved }: {
  data: FlowData | null; open: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [nightNest, setNightNest] = useState<number | null>(null);
  const [poll, setPoll] = useState<number | null>(null);
  const { busy, error, run } = useSave(() => { onSaved(); onClose(); });
  if (!data) return null;
  const a = data.automation;
  const nn = nightNest ?? a.night_nest_c ?? 19;
  const pi = poll ?? a.poll_interval_min;

  return (
    <Sheet open={open} title="Automation" onClose={onClose}>
      <p className="text-xs text-muted-foreground mb-2">
        When a zone calls for heat, its Nest is set to the setpoint below; 15°C means off.
      </p>
      <Stepper label="Setpoint when calling for heat" value={nn} onChange={setNightNest} min={16} max={30} unit="°" />
      <Stepper label="Cycle every" value={pi} onChange={setPoll} step={1} min={1} max={30} unit=" min" />
      <SaveRow busy={busy} error={error} onSave={() => {
        const fields: Record<string, unknown> = {};
        if (nn !== a.night_nest_c) fields.night_nest_c = nn;
        if (pi !== a.poll_interval_min) fields.poll_interval_min = pi;
        if (Object.keys(fields).length === 0) { onClose(); return; }
        run(() => api.patchConfig(fields));
      }} />
      <div className="mt-6 border-t border-border/40 pt-4">
        <p className="text-sm font-medium">{a.enabled ? "Automation is on" : "Automation is off"}</p>
        <p className="text-xs text-muted-foreground mt-1 mb-3">
          {a.enabled
            ? "Turning it off stops every command. Valves and thermostats stay exactly where they are."
            : "Nothing is being commanded. Turn it on to resume control."}
        </p>
        <Button variant="outline" className="w-full h-11" disabled={busy}
          onClick={() => run(() => api.patchConfig({ enabled: !a.enabled }))}>
          {a.enabled ? "Turn automation off" : "Turn automation on"}
        </Button>
      </div>
    </Sheet>
  );
}

/** One-off Nest setpoint for a zone. The next cycle overwrites it. */
export function ZoneEditor({ zone, open, onClose, onSaved }: {
  zone: FlowZone | null; open: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [sp, setSp] = useState<number | null>(null);
  const { busy, error, run } = useSave(() => { onSaved(); onClose(); });
  if (!zone) return null;
  const value = sp ?? (zone.setpoint_c ?? 15);
  return (
    <Sheet open={open} title={`Zone: ${zone.name}`} onClose={() => { setSp(null); onClose(); }}>
      <p className="text-xs text-muted-foreground mb-2">
        Rule in control: {zone.control.detail}
      </p>
      <p className="text-xs text-muted-foreground mb-2">
        Set the thermostat directly for a quick nudge. The automation will set it again on the next cycle,
        so change the room targets if you want it to stick.
      </p>
      <Stepper label="Nest setpoint now" value={value} onChange={setSp} min={10} max={32} unit="°" />
      <SaveRow busy={busy} error={error} label="Send to thermostat" onSave={() => run(() => api.setNest(zone.name, value))} />
    </Sheet>
  );
}

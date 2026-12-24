/**
 * Types for GET /api/flow and the plain-English rendering of each control step.
 */

export type ZoneStep =
  | "boost" | "room_boost" | "ceiling" | "hysteresis" | "guard_unreadable" | "idle_floor"
  | "ai" | "fallback" | "hold_last" | "nest_auth_failed" | "none";

export type RoomStep =
  | "boost" | "room_boost" | "night_park" | "manual_hold" | "guard_cap" | "ceiling"
  | "manual_full_open" | "valve_test" | "ai" | "fallback" | "none";

export type ZoneControl = { step: ZoneStep; cause_room: string | null; detail: string };
export type RoomControl = { step: RoomStep; detail: string };

export type FlowTrv = {
  name: string;
  temp: number | null;
  set: number | null;
  valve_pct: number | null;
  connected: boolean;
  hold_sec: number;
  gateway_ip: string | null;
  gateway_name: string | null;
  device_id?: string;
  cloud_id?: string;
  errors?: string[];
};

export type RoomConfig = {
  target_temp_c: number;
  day_target_temp_c: number;
  max_temp_c: number;
  night_pos_pct: number;
  min_pos_pct: number;
  park_time: string;
  night_start: string;
  night_end: string;
  nest_idle_temp_c: number;
  /** Nanit baby (uid or name) whose camera sits at the cot; "" for none */
  nanit_baby: string;
};

/** Label the loop records in temp_source when a Nanit reading is in use. */
export const NANIT_SOURCE = "Nanit at cot";

export type NanitBaby = { baby_uid: string; baby_name: string; camera_uid: string };

export type NanitReading = NanitBaby & {
  temperature_c: number | null;
  humidity_pct: number | null;
  sensor_ts: string | null;
  ts: string;
  error: string | null;
};

export type NanitStatus = {
  configured: boolean;
  logged_in_at: string | null;
  babies: NanitBaby[];
  readings: NanitReading[];
  auth_failed: boolean;
  last_error: string;
  fetched_at: string | null;
};

export type RoomBoost = { active: boolean; until: string | null; minutes: number | null };

export type FlowRoom = {
  name: string;
  boost: RoomBoost;
  enabled: boolean;
  room_type: "bedroom" | "living" | "zone_only";
  zone: string;
  phase: string;
  temp: number | null;
  temp_source: string | null;
  active_target: number;
  tripped: boolean;
  control: RoomControl;
  reasoning: string;
  eta_min: number | null;
  trvs: FlowTrv[];
  config: RoomConfig;
};

export type FlowZone = {
  name: string;
  setpoint_c: number | null;
  on: boolean;
  current_temp: number | null;
  hvac_status: string;
  control: ZoneControl;
  rooms: string[];
};

export type FlowEvent = {
  at: string | null;
  kind: "cycle" | "park" | "night_start" | "night_end" | "hold_end" | "hysteresis" | "boost" | "boost_end";
  room: string | null;
  text: string;
};

export type FlowData = {
  boost: { active: boolean; activated_at?: string | null; activated_by?: string | null };
  automation: {
    enabled: boolean;
    ai_available: boolean;
    last_eval: string | null;
    next_eval: string | null;
    poll_interval_min: number;
    night_nest_c: number | null;
    nest_auth_failed: boolean;
    nest_auth_error: string;
    last_reasoning: string;
  };
  time: { now_local: string; is_night: boolean; tz: string };
  zones: FlowZone[];
  rooms: FlowRoom[];
  next_events: FlowEvent[];
};

export const ZONE_STEP_LABEL: Record<ZoneStep, string> = {
  boost: "Boost",
  room_boost: "Room boost",
  ceiling: "Ceiling reached",
  hysteresis: "Cooling after ceiling",
  guard_unreadable: "Room unreadable",
  idle_floor: "Idle floor",
  ai: "AI decision",
  fallback: "Fallback rules",
  hold_last: "Holding last setting",
  nest_auth_failed: "Nest login expired",
  none: "No decision yet",
};

export const ROOM_STEP_LABEL: Record<RoomStep, string> = {
  boost: "Boost",
  room_boost: "Boosting",
  night_park: "Parked for the night",
  manual_hold: "Manual hold",
  guard_cap: "Unreadable, capped",
  ceiling: "Ceiling reached",
  manual_full_open: "Manual full-open",
  valve_test: "Valve test",
  ai: "AI decision",
  fallback: "Fallback rules",
  none: "No decision yet",
};

/** A zone step that is stopping heat rather than requesting it. */
export function zoneStepBlocksHeat(step: ZoneStep): boolean {
  return step === "ceiling" || step === "hysteresis" || step === "guard_unreadable" || step === "nest_auth_failed";
}

/**
 * One line answering "why is this room not at its target?". Returns null when
 * the room is at or above target, or heat is on its way.
 */
export function whyNotReaching(room: FlowRoom, zone: FlowZone | undefined): string | null {
  if (room.temp == null) {
    return `No temperature reading (${room.temp_source ?? "unknown"}), so the automation cannot see this room.`;
  }
  if (room.temp >= room.active_target) return null;

  if (zone && zoneStepBlocksHeat(zone.control.step)) {
    const cause = zone.control.cause_room;
    if (zone.control.step === "nest_auth_failed") {
      return "The Nest login has expired, so no zone can be called for heat. Re-authorise in Settings → Connections.";
    }
    if (zone.control.step === "guard_unreadable") {
      return cause && cause !== room.name
        ? `Zone ${zone.name} is held off because ${cause} has no temperature reading.`
        : `Zone ${zone.name} is held off because this room has no temperature reading.`;
    }
    if (zone.control.step === "ceiling" || zone.control.step === "hysteresis") {
      return cause && cause !== room.name
        ? `Zone ${zone.name} is off because ${cause} hit its ceiling and is still cooling.`
        : `This room hit its ceiling and the zone stays off until it cools 1°C.`;
    }
  }
  if (zone && !zone.on) {
    return `Zone ${zone.name} is off (setpoint ${zone.setpoint_c ?? "?"}°C). ${zone.control.detail}`;
  }
  if (room.control.step === "night_park") {
    return `Heat is on but this valve is parked at ${room.config.night_pos_pct}% for the night, so it warms slowly.`;
  }
  if (room.control.step === "manual_hold") return "A manual valve hold is overriding the automation.";
  if (room.control.step === "guard_cap") return `Valve capped at ${room.config.min_pos_pct}% because the reading is missing.`;
  return null;
}

export function fmtTemp(v: number | null | undefined): string {
  return v == null ? "—" : `${v.toFixed(1)}°`;
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
}

export function fmtCountdown(iso: string | null | undefined, now: number): string {
  if (!iso) return "—";
  const ms = Date.parse(iso) - now;
  if (Number.isNaN(ms)) return "—";
  if (ms <= 0) return "now";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

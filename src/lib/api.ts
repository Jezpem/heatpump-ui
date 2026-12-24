/**
 * Railway Heat Engine API client.
 * All write operations go through here; reads go direct to Supabase.
 */

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
const SECRET = process.env.NEXT_PUBLIC_API_SECRET ?? "";

async function apiFetch(path: string, opts: RequestInit = {}) {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(SECRET ? { Authorization: `Bearer ${SECRET}` } : {}),
    ...((opts.headers as Record<string, string>) ?? {}),
  };
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API ${path} → ${res.status}: ${text}`);
  }
  return res.json();
}

export const api = {
  /** Full automation state from in-memory Python process */
  status: () => apiFetch("/api/status"),

  /** Rich rooms + boilers response */
  rooms: () => apiFetch("/api/rooms"),

  /** Recent automation log rows */
  log: (hours = 24, limit = 60, room = "") =>
    apiFetch(`/api/log?hours=${hours}&limit=${limit}${room ? `&room=${encodeURIComponent(room)}` : ""}`),

  /** Temperature history for charting */
  history: (hours = 24, zones = "") =>
    apiFetch(`/api/history?hours=${hours}${zones ? `&zones=${encodeURIComponent(zones)}` : ""}`),

  /** Current config */
  config: () => apiFetch("/api/config"),

  /** Save config */
  saveConfig: (config: object) =>
    apiFetch("/api/config", { method: "POST", body: JSON.stringify({ config }) }),

  /** Merge allow-listed global settings without replacing the whole config */
  patchConfig: (fields: Record<string, unknown>) =>
    apiFetch("/api/config", { method: "PATCH", body: JSON.stringify({ fields }) }),

  /** Merge allow-listed fields into one room's config */
  patchRoom: (roomName: string, fields: Record<string, unknown>) =>
    apiFetch(`/api/config/rooms/${encodeURIComponent(roomName)}`, {
      method: "PATCH",
      body: JSON.stringify({ fields }),
    }),

  /** Control chain: which rule decides each zone and room, and what happens next */
  flow: () => apiFetch("/api/flow"),

  /** Force an immediate AI cycle */
  cycle: () => apiFetch("/api/cycle", { method: "POST" }),

  /** Boost override state — active flag, when it started, how long it has run */
  boost: () => apiFetch("/api/boost"),

  /** Remove every automation limit and heat flat out until stopped */
  startBoost: () =>
    apiFetch("/api/boost/start", { method: "POST", body: JSON.stringify({ source: "overview-ui" }) }),

  /** Clear the boost override and resume normal automation */
  stopBoost: () =>
    apiFetch("/api/boost/stop", { method: "POST", body: JSON.stringify({ source: "overview-ui" }) }),

  /** Boost one room: its valves to 100% and its zone called for heat for `minutes` */
  boostRoom: (roomName: string, minutes: number) =>
    apiFetch(`/api/rooms/${encodeURIComponent(roomName)}/boost`, {
      method: "POST",
      body: JSON.stringify({ minutes, source: "flow-ui" }),
    }),

  /** End a room's boost; at night its valves re-park on the next cycle */
  stopRoomBoost: (roomName: string) =>
    apiFetch(`/api/rooms/${encodeURIComponent(roomName)}/boost`, { method: "DELETE" }),

  /** Set a TRV valve position */
  setValve: (deviceId: string, positionPct: number, label = "", cloudId = "") =>
    apiFetch("/api/valve", {
      method: "POST",
      body: JSON.stringify({ device_id: deviceId, position_pct: positionPct, label, cloud_id: cloudId }),
    }),

  /** Set a Nest zone setpoint */
  setNest: (zoneName: string, setpointC: number) =>
    apiFetch("/api/nest", { method: "POST", body: JSON.stringify({ zone_name: zoneName, setpoint_c: setpointC }) }),

  /** Submit a user action note */
  submitAction: (action: string) =>
    apiFetch("/api/action", { method: "POST", body: JSON.stringify({ action }) }),

  /** Ask the AI why */
  askWhy: (question: string) =>
    apiFetch("/api/ask", { method: "POST", body: JSON.stringify({ question }) }),

  /** Health check */
  health: () => apiFetch("/api/health"),

  // ── Heat Pump ────────────────────────────────────────────────────────────
  hpRealtime: () => apiFetch("/api/heatpump/realtime"),
  hpStatus: () => apiFetch("/api/heatpump/status"),
  hpExplain: () => apiFetch("/api/heatpump/explain"),
  hpEnergy: (days = 30) => apiFetch(`/api/heatpump/energy?days=${days}`),
  hpEnergyLog: () => apiFetch("/api/heatpump/energy/log", { method: "POST" }),
  hpAlarms: () => apiFetch("/api/heatpump/alarms"),

  // ── Cameras ──────────────────────────────────────────────────────────────
  cameraSnapshots: () => apiFetch("/api/cameras/snapshots"),
  cameraSnap: (preset: number) => apiFetch(`/api/cameras/snap/${preset}`, { method: "POST" }),
  cameraPtz: (type: string, payload: object, cameraId = "") =>
    apiFetch("/api/cameras/ptz", { method: "POST", body: JSON.stringify({ type, payload, camera_id: cameraId }) }),
  cameraSnapshotUrl: (camId: string) => `${BASE}/api/cameras/snapshot/${camId}`,

  // ── Settings ─────────────────────────────────────────────────────────────
  nestSettings: () => apiFetch("/api/settings/nest"),
  saveNestSettings: (body: { project_id?: string; client_id?: string; client_secret?: string | null; refresh_token?: string | null }) =>
    apiFetch("/api/settings/nest", { method: "POST", body: JSON.stringify(body) }),
  /** Google Partner Connections page to re-authorise Nest with the stored IDs */
  nestAuthUrl: () => apiFetch("/api/nest/auth-url"),
  /** Exchange the google.com URL Google redirected to (or its code) for new tokens */
  nestAuthCode: (redirectUrl: string) =>
    apiFetch("/api/nest/auth-code", { method: "POST", body: JSON.stringify({ redirect_url: redirectUrl }) }),
  shellySettings: () => apiFetch("/api/settings/shelly"),
  saveShellySettings: (body: { gateway_ips?: string[]; trv_mapping?: Record<string, unknown> }) =>
    apiFetch("/api/settings/shelly", { method: "POST", body: JSON.stringify(body) }),

  // ── Nanit ────────────────────────────────────────────────────────────────
  /** Status, babies and the latest cot reading per baby */
  nanit: () => apiFetch("/api/nanit"),
  /** Step 1: email + password. Returns {mfa_required, mfa_token?} or {mfa_required:false, babies} */
  nanitLogin: (email: string, password: string) =>
    apiFetch("/api/nanit/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  /** Step 2 for MFA accounts: same credentials plus the token from step 1 and the code */
  nanitMfa: (email: string, password: string, mfaToken: string, mfaCode: string) =>
    apiFetch("/api/nanit/mfa", {
      method: "POST",
      body: JSON.stringify({ email, password, mfa_token: mfaToken, mfa_code: mfaCode }),
    }),
  /** Forget the stored Nanit tokens */
  nanitLogout: () => apiFetch("/api/nanit/login", { method: "DELETE" }),

  // ── Diagnostics ──────────────────────────────────────────────────────────
  diagnostics: () => apiFetch("/api/diagnostics"),

  // ── NeoHub ───────────────────────────────────────────────────────────────
  neohubZones: () => apiFetch("/api/neohub/zones"),

  // ── Shelly ───────────────────────────────────────────────────────────────
  shellyZones: () => apiFetch("/api/shelly/zones"),

  // ── Octopus Energy ─────────────────────────────────────────────────────
  octopusConfig: () => apiFetch("/api/octopus/config"),
  saveOctopusConfig: (apiKey: string, accountNumber: string) =>
    apiFetch("/api/octopus/config", { method: "POST", body: JSON.stringify({ api_key: apiKey, account_number: accountNumber }) }),
  octopusRates: (hours = 24) => apiFetch(`/api/octopus/rates?hours=${hours}`),
  octopusConsumption: (days = 30) => apiFetch(`/api/octopus/consumption?days=${days}`),
  octopusDispatches: () => apiFetch("/api/octopus/dispatches"),
  octopusCostSummary: (days = 30) => apiFetch(`/api/octopus/cost-summary?days=${days}`),
  octopusSync: () => apiFetch("/api/octopus/sync", { method: "POST" }),
};

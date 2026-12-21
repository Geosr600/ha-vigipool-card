/*
 * Vigipool Card — Lovelace card for the "Vigipool Local" integration.
 * https://github.com/Geosr600/ha-vigipool-card  (MIT)
 *
 * No build step, no dependency. Entities of the integration are found
 * automatically (device model + translation_key); every one can be
 * overridden in the card options, and non-Vigipool devices (filtration pump,
 * heat pump, light) are picked in the editor.
 */

const VERSION = "0.19.0";
const DOMAIN = "vigipool_local";

/* ------------------------------------------------------------------ */
/* Auto-discovery                                                      */
/* ------------------------------------------------------------------ */

// role -> candidates [model, translation_key], first available wins
const ROLES = {
  ph: [["Phileo VP", "ph"], ["Ofix VP", "ph"]],
  ph_setpoint: [["Phileo VP", "ph_setpoint"], ["Daisy pH", "ph_setpoint"]],
  orp: [["Antea OX", "orp"], ["Ofix VP", "orp"], ["Oxeo VP", "orp"], ["Daisy OX", "orp"], ["Antea M", "orp"]],
  orp_setpoint: [["Oxeo VP", "orp_setpoint"], ["Daisy OX", "orp_setpoint"], ["Antea M", "orp_setpoint"], ["Zelia VP", "consigne_orp"]],
  temperature: [["Zelia VP", "water_temp"], ["Ofix VP", "water_temp"], ["Tild VP", "water_temp"], ["Antea M", "temperature"]],
  conductivity: [["Zelia VP", "conductivity"]],
  flow: [["Antea OX", "flow_on"], ["Phileo VP", "flow_on"], ["Zelia VP", "flow_on"], ["Ofix VP", "flow_on"], ["Tild VP", "flow_on"]],
  cover: [["Zelia VP", "cover"], ["Tild VP", "cover"]],
  winter: [["Zelia VP", "winter_mode"], ["Phileo VP", "winter_mode"], ["Antea OX", "winter_mode"], ["Tild VP", "winter_mode"]],
  rssi: [["Phileo VP", "rssi"], ["Tild VP", "rssi"], ["Ofix VP", "rssi"], ["Zelia VP", "rssi"], ["Antea OX", "rssi"], ["Antea M", "rssi"]],
  pump: [["Tild VP", "filtration"]],
  pump_mode: [["Antea VS", "filt_mode"], ["Antea M", "filt_mode"]],
  pump_state: [["Antea M", "filt_state"], ["Tild VP", "filtration_running"]],
  light: [["VigiBrio", "light"], ["Tild VP", "light"]],
  light_mode: [["Antea M", "light_mode"]],
  light_state: [["Antea M", "light_state"]],
  light_code: [["Tild VP", "light_code"], ["Antea M", "light_code"]],
  light_level: [["Tild VP", "light_bright"], ["Antea M", "light_bright"]],
  light_speed: [["Tild VP", "light_speed"], ["Antea M", "light_speed"]],
  light_timer: [["VigiBrio", "light_timer"], ["Tild VP", "light_timer_minutes"]],
  filt_sched: [["Tild VP", "filt_sched"]],
  aux_sched: [["Tild VP", "aux_sched"]],
};
// Weekly programmes (Vigipool Local 0.8.0, action vigipool_local.set_schedule)
const SCHED_DAYS = [["mon", "L", "lundi"], ["tue", "M", "mardi"], ["wed", "M", "mercredi"], ["thu", "J", "jeudi"],
  ["fri", "V", "vendredi"], ["sat", "S", "samedi"], ["sun", "D", "dimanche"]];
// key, label, labels used by the integration in the "vitesse" attribute
const SCHED_SPEEDS = [["auto", "Auto", /^auto/i], ["eco", "Éco", /^[ée]co/i], ["normal", "Normal", /^normal/i], ["boost", "Boost", /^(turbo|boost)/i]];
const SCHED_MAX_SLOTS = 3;
const toQuarter = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 4 + Math.round((m || 0) / 15); };
const fromQuarter = (q) => `${String(Math.floor(q / 4)).padStart(2, "0")}:${String((q % 4) * 15).padStart(2, "0")}`;
// Auxiliary outputs: [model, control key (switch or mode select), state key]
const AUXILIARIES = [
  ["Tild VP", "auxiliary", "aux_state"],
  ["Antea M", "aux1_mode", "aux1_state"],
  ["Antea M", "aux2_mode", "aux2_state"],
];

const ELECTROLYSER_KEYS = ["prod_chlore", "prod_state", "production", "duration_done", "duration_target",
  "duration_theo", "consigne_orp", "choc_duration", "temp_min_off", "water_hardness", "voltage", "current",
  "mode_ely", "mode_choc", "power_ely", "fault", "error"];
const DOSING_KEYS = ["inject_on", "vol_24h", "vol_max_24h", "vol_bac", "tank_remaining", "tank_refilled",
  "max_dose_reached", "fault", "ph_setpoint", "orp_setpoint", "probe_date"];
const DOSING_MODELS = {
  "Phileo VP": "Régulation pH", "Daisy pH": "Régulation pH",
  "Oxeo VP": "Chlore liquide", "Daisy OX": "Chlore liquide", "Lynx VP": "Injection",
};
const MODULE_ORDER = ["Phileo VP", "Daisy pH", "Oxeo VP", "Daisy OX", "Lynx VP"];
// Functions of the "reduced" layout that take extra settings (options settings_<key>).
const EXTRA_SETTINGS = ["filtration", "heating", "electrolysis", "light"];
// Colours of the round buttons of the "reduced" layout.
const FN_COLORS = { filtration: "#1D8FD1", heating: "#E8590C", electrolysis: "#12805C", light: "#C98A00", ph: "#B4418E", chlorine: "#4F62C0", aux: "#7C5CD6", custom: "#1D8FD1" };
const HOLD_MS = 550; // long press on a round button

// `hub`: config entry id of one centrale (bridge). Empty = every centrale.
// `device`: device id of one module. Empty = every module.
function discover(hass, hub, device) {
  const models = {}; // model -> { key: entity_id }
  if (!hass || !hass.entities) return models;
  for (const [eid, ent] of Object.entries(hass.entities)) {
    if (ent.platform !== DOMAIN || !ent.translation_key || ent.hidden) continue;
    const dev = hass.devices && hass.devices[ent.device_id];
    const model = dev && dev.model;
    if (!model) continue;
    if (hub && !(dev.config_entries || []).includes(hub)) continue;
    if (device && ent.device_id !== device) continue;
    (models[model] = models[model] || {})[ent.translation_key] = eid;
  }
  return models;
}

// Options the editor fills in with the entities found (each stays editable).
const FILL_ROLES = ["ph", "ph_setpoint", "orp", "orp_setpoint", "temperature", "pump", "pump_mode", "light", "light_timer"];

// role -> entity_id found for one centrale / one module (empty = all).
function detect(hass, hub, device) {
  const models = discover(hass, hub, device);
  const found = {};
  for (const role of FILL_ROLES) {
    const hit = ROLES[role].find(([model, key]) => models[model] && models[model][key]);
    if (hit) found[role] = models[hit[0]][hit[1]];
  }
  return found;
}

// Fills the empty options only. Returns [config, number of options filled].
function fillEmpty(hass, config) {
  const found = detect(hass, config.hub, config.module);
  const out = { ...config };
  let count = 0;
  for (const role of FILL_ROLES) {
    if (!out[role] && found[role]) { out[role] = found[role]; count++; }
  }
  return [out, count];
}

// The centrale or the module changed: options that were empty or still held
// the entity detected before follow the new choice; the ones picked by hand stay.
function refill(hass, before, after) {
  const out = { ...after };
  const dev = out.module && hass.devices && hass.devices[out.module];
  // A module of another centrale would leave the card empty.
  if (out.hub && (before.hub || "") !== out.hub && dev && !(dev.config_entries || []).includes(out.hub)) delete out.module;
  const was = detect(hass, before.hub, before.module);
  const now = detect(hass, out.hub, out.module);
  for (const role of FILL_ROLES) {
    if (out[role] && out[role] !== was[role]) continue;
    if (now[role]) out[role] = now[role];
    else delete out[role];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const UNAVAILABLE = new Set(["unavailable", "unknown", "none", ""]);

const ICONS = {
  pool: '<path d="M8 4v8M14 4v8M8 6.5h6M8 9.5h6"/><path d="M3 15c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/><path d="M3 19c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/>',
  alert: '<path d="M12 8v5M12 17h.01"/><path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  drop: '<path d="M12 3s6.5 6.6 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 9.6 12 3 12 3z"/><path d="M9 14.5a3 3 0 0 0 2.5 2.9"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  fan: '<circle cx="12" cy="12" r="3"/><path d="M12 9c0-4 2-6 5-6M15 12c4 0 6 2 6 5M12 15c0 4-2 6-5 6M9 12c-4 0-6-2-6-5"/>',
  heat: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  wave: '<path d="M2 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  snow: '<path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5 4.9 17.5"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/>',
  cover: '<path d="M3 7h18M3 12h18M3 17h18"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z"/>',
  up: '<path d="M4 17l6-6 4 4 6-7M15 8h5v5"/>',
  down: '<path d="M4 7l6 6 4-4 6 7M15 16h5v-5"/>',
  flat: '<path d="M4 12h16M15 7l5 5-5 5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
};
const icon = (name, size = 16, color = "currentColor") =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const SCENE_COLORS = [
  [/s[ée]quence|favori/i, null],
  [/chaud|warm/i, "#FDE68A"],
  [/blanc|white|froid|cold/i, "#F8FAFC"],
  [/^bleu$|^blue$/i, "#3B82F6"],
  [/bleu|blue|lagon|lagoon|ocean|océan|cyan/i, "#06B6D4"],
  [/vert|green|émeraude|emerald/i, "#10B981"],
  [/rose|pink|magenta/i, "#EC4899"],
  [/rouge|red/i, "#EF4444"],
  [/violet|purple|mauve/i, "#A855F7"],
  [/jaune|yellow|orange/i, "#F59E0B"],
];
// Colours and sequences of the Tild VP / Antea M (offered as favourites in the editor).
const LIGHT_SCENES = ["Blanc chaud", "Blanc froid", "Bleu", "Lagon", "Cyan", "Violet", "Magenta", "Rose", "Rouge", "Orange", "Vert", "Favori",
  "Séquence Dégradé", "Séquence Arc-en-ciel", "Séquence Parade", "Séquence Techno", "Séquence Horizon", "Séquence Aléatoire", "Séquence Magique"];
const sceneKey = (name) => String(name).trim().replace(/^s[ée]quence\s+/i, "").toLowerCase();
const sceneColor = (name) => {
  for (const [re, c] of SCENE_COLORS) if (re.test(name)) { if (c) return c; break; }
  return "conic-gradient(#EF4444,#F59E0B,#22C55E,#3B82F6,#A855F7,#EF4444)";
};

// Updates `from` in place so that it matches `to`: elements that stay keep
// their identity (focus, CSS transitions, a slider being dragged).
function morph(from, to, active) {
  let a = from.firstChild, b = to.firstChild;
  while (b) {
    const nextB = b.nextSibling;
    if (!a) {
      from.appendChild(b);
    } else {
      const nextA = a.nextSibling;
      if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) {
        from.replaceChild(b, a);
      } else if (a.nodeType === 1) {
        for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
        for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
        if (a.nodeName === "INPUT" && a !== active) a.value = b.getAttribute("value") ?? "";
        morph(a, b, active);
        // A <select> the user touched ignores "selected" attributes: set it.
        if (a.nodeName === "SELECT" && a !== active) a.value = b.getAttribute("data-value") ?? "";
      } else if (a.nodeValue !== b.nodeValue) {
        a.nodeValue = b.nodeValue;
      }
      a = nextA;
    }
    b = nextB;
  }
  while (a) {
    const next = a.nextSibling;
    from.removeChild(a);
    a = next;
  }
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

class VigipoolCard extends HTMLElement {
  static getStubConfig() {
    return { title: "Piscine" };
  }

  static getConfigElement() {
    return document.createElement("vigipool-card-editor");
  }

  // Fallback editor (and source of the schema of <vigipool-card-editor>).
  static getConfigForm() {
    const ent = (domain) => ({ entity: domain ? { domain } : {} });
    const num = (min, max, step, unit) => ({ number: { min, max, step, mode: "box", unit_of_measurement: unit } });
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "hub", selector: { config_entry: { integration: DOMAIN } } },
        { name: "module", selector: { device: { integration: DOMAIN } } },
        { name: "layout", selector: { select: { mode: "dropdown", options: [
          { value: "classic", label: "Classique" }, { value: "reduced", label: "Réduit" },
        ] } } },
        {
          type: "expandable", name: "", title: "Filtration, chauffage et éclairage", icon: "mdi:pool",
          schema: [
            { name: "pump", selector: ent(["switch", "fan", "input_boolean", "light"]) },
            { name: "pump_mode", selector: ent(["select", "input_select", "fan"]) },
            { name: "heat_pump", selector: ent(["climate", "switch", "input_boolean", "water_heater"]) },
            { name: "heat_setpoint", selector: ent(["number", "input_number"]) },
            { name: "heat_temperature", selector: ent("sensor") },
            { name: "light", selector: ent("light") },
            { name: "light_timer", selector: ent(["number", "input_number"]) },
            { name: "light_favorites", selector: { select: { multiple: true, custom_value: true, mode: "dropdown",
              options: LIGHT_SCENES.map((o) => ({ value: o, label: o.replace(/^s[ée]quence\s+/i, "") })) } } },
          ],
        },
        {
          type: "expandable", name: "", title: "Plages idéales et échelle de température", icon: "mdi:tune",
          schema: [
            { type: "grid", name: "", schema: [
              { name: "ph_min", selector: num(6, 8, 0.05) },
              { name: "ph_max", selector: num(6, 8.5, 0.05) },
              { name: "ph_margin", selector: num(0.05, 1, 0.05) },
            ] },
            { type: "grid", name: "", schema: [
              { name: "orp_min", selector: num(200, 900, 10, "mV") },
              { name: "orp_max", selector: num(200, 950, 10, "mV") },
              { name: "orp_margin", selector: num(10, 200, 10, "mV") },
            ] },
            { type: "grid", name: "", schema: [
              { name: "temp_min", selector: num(0, 40, 0.5, "°C") },
              { name: "temp_max", selector: num(0, 40, 0.5, "°C") },
              { name: "temp_margin", selector: num(0.5, 10, 0.5, "°C") },
            ] },
            { name: "temp_alert", selector: num(0, 30, 0.5, "°C") },
            { name: "tank_alert_days", selector: num(0, 60, 1, "jours") },
          ],
        },
        {
          type: "expandable", name: "", title: "Mesures", icon: "mdi:test-tube",
          schema: [
            { name: "ph", selector: ent("sensor") },
            { name: "ph_setpoint", selector: ent(["number", "sensor", "input_number"]) },
            { name: "orp", selector: ent("sensor") },
            { name: "orp_setpoint", selector: ent(["number", "sensor", "input_number"]) },
            { name: "temperature", selector: ent("sensor") },
          ],
        },
        {
          type: "expandable", name: "", title: "Affichage", icon: "mdi:eye",
          schema: [
            { type: "grid", name: "", schema: ["ph", "orp", "temperature"].map((r) => ({
              name: `gauge_${r}`,
              selector: { select: { mode: "dropdown", options: [
                { value: "auto", label: "Automatique" }, { value: "show", label: "Toujours" }, { value: "hide", label: "Jamais" },
              ] } },
            })) },
            { name: "show_electrolyser", selector: { boolean: {} } },
            { name: "show_dosing", selector: { boolean: {} } },
            { name: "show_footer", selector: { boolean: {} } },
            { name: "show_auxiliaries", selector: { boolean: {} } },
          ],
        },
        {
          type: "expandable", name: "", title: "Présentation réduite : ajouts à la main", icon: "mdi:plus-circle-outline",
          schema: [
            { name: "trend_hour", selector: num(0, 23, 1, "h") },
            { name: "functions", selector: { object: { multiple: true, label_field: "name", description_field: "entity", fields: {
              name: { label: "Nom", required: true, selector: { text: {} } },
              entity: { label: "Entité (état, marche/arrêt)", selector: { entity: {} } },
              toggle: { label: "Marche/arrêt depuis la carte (décocher : état seul)", selector: { boolean: {} } },
              icon: { label: "Icône", selector: { icon: {} } },
              color: { label: "Couleur (ex. #7C5CD6)", selector: { text: {} } },
              settings: { label: "Réglages affichés", selector: { entity: { multiple: true } } },
            } } } },
            { name: "infos", selector: { entity: { multiple: true } } },
            { name: "settings_filtration", selector: { entity: { multiple: true } } },
            { name: "settings_heating", selector: { entity: { multiple: true } } },
            { name: "settings_electrolysis", selector: { entity: { multiple: true } } },
            { name: "settings_light", selector: { entity: { multiple: true } } },
          ],
        },
      ],
      computeLabel: (s) => LABELS[s.name] ?? s.name,
      computeHelper: (s) => HELPERS[s.name],
    };
  }

  setConfig(config) {
    if (!config) throw new Error("Configuration invalide");
    this._open = this._open || new Set();
    this._config = { ...config };
    this._sig = null;
    if (this._hass) this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return this._config && this._config.layout === "reduced" ? 6 : 10;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
      this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
      // Long press on a round button of the reduced layout.
      this.shadowRoot.addEventListener("pointerdown", (e) => this._holdStart(e));
      for (const type of ["pointerup", "pointerleave", "pointercancel"]) this.shadowRoot.addEventListener(type, () => this._holdEnd(), true);
      this.shadowRoot.addEventListener("pointermove", (e) => this._holdMove(e));
      this.shadowRoot.addEventListener("contextmenu", (e) => { if (e.target.closest && e.target.closest(".r-fn")) e.preventDefault(); });
    }
    this._render();
  }

  disconnectedCallback() {
    this._holdEnd();
    clearInterval(this._tick);
    this._tick = null;
  }

  // "il y a 2 min" has to move on even when no state changes.
  _clock() {
    const reduced = this._config.layout === "reduced" && this.isConnected;
    if (reduced && !this._tick) this._tick = setInterval(() => this._render(), 30000);
    if (!reduced && this._tick) { clearInterval(this._tick); this._tick = null; }
    return reduced ? Math.floor(Date.now() / 60000) : 0;
  }

  /* --------------------------- data access --------------------------- */

  _role(role, models) {
    if (this._config[role]) return this._config[role];
    for (const [model, key] of ROLES[role] || []) {
      if (models[model] && models[model][key]) return models[model][key];
    }
    return undefined;
  }

  _st(eid) {
    return eid && this._hass.states[eid];
  }

  _num(eid) {
    const s = this._st(eid);
    if (!s || UNAVAILABLE.has(s.state)) return null;
    const n = Number(s.state);
    return Number.isFinite(n) ? n : null;
  }

  _on(eid) {
    const s = this._st(eid);
    return !!s && ["on", "heat", "heating", "open", "true", "home"].includes(s.state);
  }

  _fmt(value, digits) {
    if (value === null || value === undefined) return "—";
    const lang = (this._hass.locale && this._hass.locale.language) || this._hass.language || "fr";
    return Number(value).toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  // A list option, whatever was typed: nothing, one value or a list.
  _list(name) {
    const v = this._config[name];
    return v === undefined || v === null || v === "" ? [] : [].concat(v).filter(Boolean);
  }

  _cfg(name, dflt) {
    const v = this._config[name];
    return v === undefined || v === null || v === "" ? dflt : Number(v);
  }

  /* ------------------------------ render ----------------------------- */

  _signature(ids) {
    const parts = [JSON.stringify(this._config)];
    for (const id of ids) {
      const s = this._hass.states[id];
      parts.push(s ? s.state + JSON.stringify(s.attributes) : "-");
    }
    return parts.join("|");
  }

  _render() {
    if (!this.shadowRoot || !this._hass || !this._config) return;
    const view = this._view(this._models());
    const sig = `${this._signature(view.ids)}|${this._clock()}`;
    if (sig === this._sig) return;
    this._sig = sig;
    if (!this._card) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card></ha-card>`;
      this._card = this.shadowRoot.querySelector("ha-card");
    }
    const next = document.createElement("template");
    next.innerHTML = this._html(view);
    morph(this._card, next.content, this.shadowRoot.activeElement);
  }

  // The registries only change when an entity or device is added, renamed or
  // removed: rescan them then, not on every state update.
  _models() {
    const { entities, devices } = this._hass;
    const hub = this._config.hub || "";
    const module = this._config.module || "";
    if (this._scan === undefined || this._scanEntities !== entities || this._scanDevices !== devices
        || this._scanHub !== hub || this._scanModule !== module) {
      this._scanEntities = entities;
      this._scanDevices = devices;
      this._scanHub = hub;
      this._scanModule = module;
      this._scan = discover(this._hass, hub, module);
      // One module only: the others are still read for the flow.
      this._scanAll = module ? discover(this._hass, hub) : this._scan;
    }
    return this._scan;
  }

  // Name of the module of a card limited to one module.
  _moduleName() {
    const dev = this._config.module && this._hass.devices && this._hass.devices[this._config.module];
    return dev ? dev.name_by_user || dev.name || dev.model : "";
  }

  _view(m) {
    const ids = [];
    const use = (eid) => { if (eid) ids.push(eid); return eid; };
    const v = { ids };
    v.ph = use(this._role("ph", m));
    v.phSet = use(this._role("ph_setpoint", m));
    v.orp = use(this._role("orp", m));
    v.orpSet = use(this._role("orp_setpoint", m));
    v.temp = use(this._role("temperature", m));
    v.cond = use(this._role("conductivity", m));
    // The flow of another module (Phileo VP...) still dims the measures of
    // a card limited to one module.
    v.flow = use(this._role("flow", m) || this._role("flow", this._scanAll || m));
    v.cover = use(this._role("cover", m));
    v.winter = use(this._role("winter", m));
    v.rssi = use(this._role("rssi", m));
    v.pump = use(this._role("pump", m));
    v.pumpMode = use(this._role("pump_mode", m));
    v.pumpState = use(this._role("pump_state", m));
    v.heat = use(this._config.heat_pump);
    v.heatSet = use(this._config.heat_setpoint);
    v.heatTemp = use(this._config.heat_temperature);
    v.light = use(this._role("light", m));
    v.lightTimer = use(this._role("light_timer", m));
    v.lightMode = use(this._role("light_mode", m));
    v.lightState = use(this._role("light_state", m));
    v.lightCode = use(this._role("light_code", m));
    v.lightLevel = use(this._role("light_level", m));
    v.lightSpeed = use(this._role("light_speed", m));
    v.filtSched = use(this._role("filt_sched", m));
    v.auxSched = use(this._role("aux_sched", m));
    v.aux = [];
    if (this._config.show_auxiliaries !== false) {
      for (const [model, ctrl, state] of AUXILIARIES) {
        const keys = m[model];
        if (keys && keys[ctrl]) v.aux.push({ ctrl: use(keys[ctrl]), state: use(keys[state]) });
      }
    }
    v.ely = null;
    if (m["Zelia VP"] && this._config.show_electrolyser !== false) {
      v.ely = {};
      for (const k of ELECTROLYSER_KEYS) v.ely[k] = use(m["Zelia VP"][k]);
      v.ely.orp_probe = use(m["Antea OX"] && m["Antea OX"].probe_date);
    }
    v.dosing = [];
    if (this._config.show_dosing !== false) {
      for (const model of MODULE_ORDER) {
        if (!m[model]) continue;
        const d = { model, title: DOSING_MODELS[model] };
        for (const k of DOSING_KEYS) d[k] = use(m[model][k]);
        v.dosing.push(d);
      }
    }
    v.faults = [];
    v.faultModels = new Set();
    v.winters = [];
    v.clouds = [];
    for (const [model, keys] of Object.entries(m)) {
      const maxDose = !!use(keys.max_dose_reached) && this._on(keys.max_dose_reached);
      if (use(keys.fault) && this._on(keys.fault)) {
        const err = this._st(use(keys.error));
        const bits = err && err.attributes.bits;
        // The daily max dose also raises the fault flag: one line is enough.
        const onlyMaxDose = maxDose && Array.isArray(bits) && bits.length === 1 && bits[0] === 31;
        const detail = err && !UNAVAILABLE.has(err.state) && err.state !== "OK" ? ` : ${err.state}` : "";
        if (!onlyMaxDose) { v.faults.push(`Défaut ${model}${detail}`); v.faultModels.add(model); }
      }
      if (maxDose) v.faults.push("Dose max atteinte");
      if (use(keys.winter_mode)) v.winters.push(keys.winter_mode);
      if (use(keys.server_on)) v.clouds.push(keys.server_on);
    }
    v.winterOn = v.winters.some((e) => this._on(e));
    // Without flow the probes stop measuring and the integration keeps the last value.
    v.noFlow = !!v.flow && !!this._st(v.flow) && this._st(v.flow).state === "off";
    v.anyModule = Object.keys(m).length > 0;
    v.offline = [v.ph, v.orp, v.temp].some((e) => e && this._st(e) && this._st(e).state === "unavailable");
    // The centrale no longer answers: its own entities are unavailable (a
    // probe of another brand says nothing about it).
    v.hubDown = [v.ph, v.orp, v.temp, v.flow, v.rssi].some((e) => e && !this._foreign(e) && this._st(e) && this._st(e).state === "unavailable");
    // Antea OX: time of the last redox measure.
    v.orpDate = use(m["Antea OX"] && m["Antea OX"].last_measure);
    // Added by hand: functions, settings of a function, free lines.
    v.functions = this._list("functions").filter((f) => f && typeof f === "object" && (f.entity || f.name)).map((f, i) => ({
      id: `fn${i}`, name: String(f.name || ""), icon: f.icon, color: f.color, toggle: f.toggle,
      entity: use(f.entity), settings: [].concat(f.settings || []).filter(Boolean).map(use),
    }));
    v.extra = {};
    for (const k of EXTRA_SETTINGS) v.extra[k] = this._list(`settings_${k}`).map(use);
    v.infos = this._list("infos").map((i) => (typeof i === "string" ? { entity: i } : i)).filter((i) => i && i.entity).map((i) => ({ ...i, entity: use(i.entity) }));
    return v;
  }

  // An entity picked in the options that is not a Vigipool Local one (probe of
  // another brand): it does not depend on the Vigipool flow.
  _foreign(eid) {
    if (!eid) return false;
    // The registry read by _models(): no new look at hass.entities on each state update.
    const entities = this._scanEntities || this._hass.entities;
    const ent = entities && entities[eid];
    return !ent || ent.platform !== DOMAIN;
  }

  // role: config key of the measure; one of another brand is never "stale".
  // floor: lowest value the scale must still show (thermometer only).
  _gauge(role, v, label, eid, unit, digits, lo, hi, margin, hint, floor = Infinity) {
    const val = this._num(eid);
    const stale = val !== null && v.noFlow && !this._foreign(this._config[role]);
    if (stale) hint = "Dernière mesure";
    if (!eid) hint = "Aucune sonde"; // gauge forced on without a sensor
    const min = Math.min(lo - 2 * margin, floor), max = hi + 2 * margin;
    const pct = (x) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
    const a = pct(lo - margin), b = pct(lo), c = pct(hi), d = pct(hi + margin);
    // The water temperature reads like a thermometer, from blue (cold) to red
    // (hot): it has no good or bad zone, so it never changes the level.
    const thermo = role === "temperature";
    let level = "none";
    if (val !== null) level = thermo ? "ok" : val < lo - margin || val > hi + margin ? "bad" : val < lo || val > hi ? "warn" : "ok";
    const track = thermo
      ? "background:linear-gradient(90deg,var(--vp-cold),var(--vp-cool),var(--vp-mild),var(--vp-warm),var(--vp-hot))"
      : `background:linear-gradient(90deg,var(--vp-red) 0 ${a}%,var(--vp-orange) ${a}% ${b}%,var(--vp-green) ${b}% ${c}%,var(--vp-orange) ${c}% ${d}%,var(--vp-red) ${d}% 100%)`;
    const mark = val === null ? "" : `<div class="mark ${thermo ? "temp" : level}" style="left:calc(${pct(val)}% - 2px)"></div>`;
    return { role, level, stale, html: `
      <button class="tile${stale ? " stale" : ""}" data-more="${esc(eid)}" aria-label="${esc(label)}">
        <div class="tile-label">${esc(label)}</div>
        <div class="tile-value"><span class="big">${val === null ? "—" : this._fmt(val, digits)}</span><span class="unit">${esc(unit)}</span></div>
        <div class="track" style="${track}">${mark}</div>
        <div class="tile-hint">${hint}</div>
      </button>` };
  }

  // Each gauge is shown automatically when its sensor exists (no redox probe,
  // no redox gauge). gauge_<role>: "show" forces it, "hide" removes it.
  _showGauge(role, eid) {
    const mode = this._config[`gauge_${role}`];
    if (mode === "hide") return false;
    if (mode === "show") return true;
    return !!eid;
  }

  _html(v) {
    if (!v.anyModule && !v.ph && !v.orp && !v.temp) {
      return `<div class="empty">${icon("pool", 28)}<div>Aucun module <b>Vigipool Local</b> trouvé.<br>Installez l'intégration ou choisissez les entités dans les options de la carte.</div></div>`;
    }
    const gauges = [];
    if (this._showGauge("ph", v.ph)) {
      const sp = this._num(v.phSet);
      gauges.push(this._gauge("ph", v, "pH", v.ph, "", 2, this._cfg("ph_min", 7.0), this._cfg("ph_max", 7.4), this._cfg("ph_margin", 0.2),
        sp !== null ? `Consigne ${this._fmt(sp, 2)}` : "&nbsp;"));
    }
    if (this._showGauge("orp", v.orp)) {
      const sp = this._num(v.orpSet);
      gauges.push(this._gauge("orp", v, "Redox", v.orp, "mV", 0, this._cfg("orp_min", 650), this._cfg("orp_max", 750), this._cfg("orp_margin", 50),
        sp !== null ? `Cible ${this._fmt(sp, 0)} mV` : "&nbsp;"));
    }
    if (this._showGauge("temperature", v.temp)) {
      const cond = this._num(v.cond);
      gauges.push(this._gauge("temperature", v, "Eau", v.temp, "°C", 1, this._cfg("temp_min", 24), this._cfg("temp_max", 30), this._cfg("temp_margin", 3),
        cond !== null ? `Conductivité ${this._fmt(cond, 1)}` : "&nbsp;", this._cfg("temp_alert", 15) - 5));
    }
    const st = this._status(v, gauges);
    if (this._config.layout === "reduced") return this._reduced(v, gauges, st);
    const pill = st.alerts.length
      ? `<div class="pill bad" title="${esc(st.alerts.join(" · "))}">${icon("alert", 14)}<span class="pill-text">${esc(st.alerts[0])}</span>${st.alerts.length > 1 ? ` +${st.alerts.length - 1}` : ""}</div>`
      : `<div class="pill${st.kind ? " " + st.kind : ""}">${st.kind === "info" ? icon("snow", 14) : ""}${st.text}</div>`;

    const status = v.offline ? "Centrale injoignable"
      : v.pump || v.pumpState ? (this._on(v.pumpState || v.pump) ? "Centrale en ligne · filtration en marche" : "Centrale en ligne · filtration arrêtée")
      : "Centrale en ligne";

    return `
      <div class="head">
        <div class="logo">${icon("pool", 26, "#fff")}</div>
        <div class="grow">
          <div class="title">${esc(this._config.title || this._moduleName() || "Piscine")}</div>
          <div class="sub"><span class="dot ${v.offline ? "off" : ""}"></span>${status}</div>
        </div>
        ${pill}
      </div>
      ${gauges.length ? `<div class="gauges" style="grid-template-columns:repeat(${gauges.length},minmax(0,1fr))">${gauges.map((g) => g.html).join("")}</div>` : ""}
      ${v.ely ? this._electrolyser(v.ely) : ""}
      ${v.dosing.map((d) => this._dosingHtml(d)).join("")}
      ${this._equipment(v)}
      ${v.aux.length ? this._auxHtml(v) : ""}
      ${v.light || v.lightMode || v.lightCode ? this._lightHtml(v) : ""}
      ${this._config.show_footer === false ? "" : this._footer(v)}`;
  }

  // Tank of a dosing module: what is left, its size, the days left.
  _tank(d) {
    const st = this._st(d.tank_remaining);
    const left = this._num(d.tank_remaining);
    const cap = st ? Number(st.attributes.capacity) : NaN;
    const days = st ? Number(st.attributes.days_left) : NaN;
    return {
      left, cap, pct: left !== null && cap > 0 ? Math.min(100, (left / cap) * 100) : null,
      days: st && st.attributes.days_left !== undefined && st.attributes.days_left !== null && Number.isFinite(days) ? days : null,
      product: d.title === "Régulation pH" ? "pH−" : "chlore",
    };
  }

  // Alerts and overall state, the same for both layouts.
  _status(v, gauges) {
    // Only fresh pH / redox measures count. The water temperature raises a
    // single alert, when the water gets cold outside wintering, even without
    // flow (the last measure is then the best one available).
    const live = gauges.filter((g) => !g.stale && g.level !== "none");
    const chem = live.filter((g) => g.role !== "temperature");
    const alerts = [];
    if (v.hubDown) alerts.push("Centrale injoignable");
    alerts.push(...v.faults);
    // Tank nearly empty: under `tank_alert_days` days left at the current
    // rate (0 = no alert), or under 10 % when the rate is not known yet.
    const lowDays = this._cfg("tank_alert_days", 7);
    for (const d of lowDays > 0 ? v.dosing : []) {
      const t = this._tank(d);
      if (t.days !== null ? t.days < lowDays : t.pct !== null && t.pct < 10) alerts.push(`Bidon ${t.product} bas`);
    }
    if (chem.some((g) => g.level === "bad")) alerts.push("Mesure hors plage");
    const cold = this._cfg("temp_alert", 15);
    const water = this._num(v.temp);
    if (!v.winterOn && water !== null && water < cold) {
      alerts.push(`Eau sous ${this._fmt(cold, Number.isInteger(cold) ? 0 : 1)} °C`);
    }
    let kind = "", text = "En attente des mesures";
    if (alerts.length) { kind = "bad"; text = alerts[0]; }
    else if (v.winterOn) { kind = "info"; text = "Hivernage"; }
    else if (chem.some((g) => g.level === "warn")) { kind = "warn"; text = "À surveiller"; }
    else if (live.length) { kind = "ok"; text = "Eau équilibrée"; }
    else if (gauges.some((g) => g.stale)) text = "Pas de débit";
    return { alerts, kind, text };
  }

  _modeKind(name) {
    if (!name) return "other";
    if (/r[ée]gul/i.test(name)) return "reg";
    if (/auto|prog/i.test(name)) return "time";
    if (/arr[êe]t|off|stop/i.test(name)) return "off";
    return "other";
  }

  // − value + control for a number entity; step overrides the entity's own step.
  _stepper(eid, label, unit, digits, step, dflt) {
    if (!eid || !this._st(eid)) return "";
    const val = this._num(eid);
    const st = this._st(eid);
    const min = Number(st.attributes.min ?? -Infinity), max = Number(st.attributes.max ?? Infinity);
    const dis = val === null && dflt === undefined;
    const def = dflt === undefined ? "" : ` data-default="${dflt}"`;
    return `
      <div class="setting">
        <button class="small setting-label" data-more="${esc(eid)}">${esc(label)}</button>
        <div class="row">
          <button class="step" aria-label="${esc(label)} : diminuer" data-num="${esc(eid)}" data-delta="${-step}"${def} ${dis || (val !== null && val <= min) ? "disabled" : ""}>−</button>
          <span class="big2">${val === null ? (dflt === undefined ? "—" : "à régler") : this._fmt(val, digits)}<span class="unit"> ${val === null ? "" : esc(unit)}</span></span>
          <button class="step" aria-label="${esc(label)} : augmenter" data-num="${esc(eid)}" data-delta="${step}"${def} ${dis || (val !== null && val >= max) ? "disabled" : ""}>+</button>
        </div>
      </div>`;
  }

  // Read-only tile of a ⚙ panel: how long a probe has been in service.
  _ageSetting(eid, label) {
    const st = this._st(eid);
    const since = st && !UNAVAILABLE.has(st.state) ? Date.parse(st.state) : NaN;
    if (!Number.isFinite(since)) return "";
    const days = Math.max(0, Math.floor((Date.now() - since) / 86400000));
    const months = Math.floor(days / 30.44);
    const age = days < 60 ? `${days} jour${days > 1 ? "s" : ""}` : months < 24 ? `${months} mois` : `${Math.floor(days / 365.25)} ans`;
    return `
      <div class="setting">
        <button class="small setting-label" data-more="${esc(eid)}">${esc(label)}</button>
        <div class="big2">${age}</div>
      </div>`;
  }

  _gear(id, label) {
    const open = this._open.has(id);
    return `<button class="gear ${open ? "on" : ""}" data-config="${id}" aria-expanded="${open}" aria-label="${esc(label)}" title="${esc(label)}">${icon("gear", 18)}</button>`;
  }

  _configPanel(title, items) {
    const shown = items.filter(Boolean);
    if (!shown.length) return `<div class="config"><div class="small">Aucun réglage disponible.</div></div>`;
    return `<div class="config"><div class="config-title">${esc(title)}</div><div class="config-grid">${shown.join("")}</div></div>`;
  }

  /* ------------------------ weekly programmes ------------------------ */

  // Decoded programmes of a schedule sensor, or null when they cannot be
  // edited (unknown layout, or an integration without the action).
  _schedule(eid) {
    const st = this._st(eid);
    const progs = st && st.attributes.programmes;
    const services = this._hass.services && this._hass.services[DOMAIN];
    return Array.isArray(progs) && progs.length && services && services.set_schedule ? progs : null;
  }

  _schedGear(eid, id, label) {
    return this._schedule(eid) ? this._gear(id, label) : "";
  }

  _schedPanel(eid, title, filtration) {
    const progs = this._schedule(eid);
    if (!progs) return "";
    const e = esc(eid);
    const select = (i, j, field, value, from, to) => `<select class="time" aria-label="${field === "start" ? "Début" : "Fin"} du créneau ${j + 1}" data-sched="${e}" data-prog="${i}" data-slot="${j}" data-field="${field}" data-value="${value}">${
      Array.from({ length: to - from + 1 }, (_, k) => fromQuarter(from + k)).map((t) => `<option value="${t}"${t === value ? " selected" : ""}>${t}</option>`).join("")}</select>`;
    const blocks = progs.map((p, idx) => {
      const i = idx + 1;
      const attrs = `data-sched="${e}" data-prog="${i}"`;
      const slots = p.creneaux || [];
      const last = slots.length ? toQuarter(slots[slots.length - 1].fin) : 0;
      const canAdd = slots.length < SCHED_MAX_SLOTS && last < 96;
      return `
        <div class="setting wide sched">
          <div class="row"><span class="small sched-name">Programme ${i}${p.actif ? "" : " · inactif"}</span>
            <button class="switch ${p.actif ? "on" : ""}" role="switch" aria-checked="${!!p.actif}" aria-label="Programme ${i} actif" ${attrs} data-field="enabled"><span></span></button></div>
          <div class="chips days">${SCHED_DAYS.map(([key, letter, name]) => {
            const on = (p.jours || []).includes(name);
            return `<button class="chip ${on ? "on" : ""}" aria-pressed="${on}" aria-label="${name}" title="${name}" ${attrs} data-field="day" data-value="${key}">${letter}</button>`;
          }).join("")}</div>
          ${slots.map((c, j) => `<div class="slot">
            ${select(i, j, "start", c.debut, 0, toQuarter(c.fin) - 1)}<span class="small">à</span>${select(i, j, "end", c.fin, toQuarter(c.debut) + 1, 96)}
            <button class="step del" aria-label="Supprimer le créneau ${j + 1}" title="Supprimer" ${attrs} data-slot="${j}" data-field="remove">×</button>
          </div>`).join("")}
          ${canAdd ? `<button class="btn sm add" ${attrs} data-field="add">+ Créneau</button>` : ""}
          ${filtration ? `<div class="chips" style="grid-template-columns:repeat(4,minmax(0,1fr))">${SCHED_SPEEDS.map(([key, label, re]) => {
            const on = re.test(p.vitesse || "");
            return `<button class="chip ${on ? "on" : ""}" aria-pressed="${on}" ${attrs} data-field="speed" data-value="${key}">${label}</button>`;
          }).join("")}</div>
          <div class="row top"><span class="small">Thermorégulé</span>
            <button class="switch ${p.thermoregule ? "on" : ""}" role="switch" aria-checked="${!!p.thermoregule}" aria-label="Programme ${i} thermorégulé" ${attrs} data-field="thermo"><span></span></button></div>` : ""}
        </div>`;
    });
    return `<div class="config"><div class="config-title">${esc(title)}</div><div class="config-grid">${blocks.join("")}</div></div>`;
  }

  // One change = one call; the integration only rewrites the given fields.
  _schedAction(d, value) {
    const progs = this._schedule(d.sched);
    const program = Number(d.prog);
    const p = progs && progs[program - 1];
    if (!p) return;
    const slots = (p.creneaux || []).map((c) => ({ start: c.debut, end: c.fin }));
    const j = Number(d.slot);
    const data = {};
    if (d.field === "enabled") data.enabled = !p.actif;
    else if (d.field === "thermo") data.thermoregulated = !p.thermoregule;
    else if (d.field === "speed") data.speed = d.value;
    else if (d.field === "day") {
      const days = SCHED_DAYS.filter(([, , name]) => (p.jours || []).includes(name)).map(([key]) => key);
      data.days = days.includes(d.value) ? days.filter((k) => k !== d.value) : [...days, d.value];
    } else if (d.field === "remove") {
      slots.splice(j, 1);
      data.slots = slots;
    } else if (d.field === "add") {
      const start = slots.length ? toQuarter(slots[slots.length - 1].end) : 32;
      if (slots.length >= SCHED_MAX_SLOTS || start >= 96) return;
      slots.push({ start: fromQuarter(start), end: fromQuarter(Math.min(96, start + 4)) });
      data.slots = slots;
    } else if ((d.field === "start" || d.field === "end") && slots[j]) {
      slots[j][d.field] = value;
      if (toQuarter(slots[j].start) >= toQuarter(slots[j].end)) return;
      data.slots = slots;
    } else return;
    this._call(DOMAIN, "set_schedule", { entity_id: d.sched, program, ...data });
  }

  _chipsSetting(eid, label) {
    const st = this._st(eid);
    const options = (st && st.attributes.options) || [];
    if (!options.length) return "";
    return `
      <div class="setting wide">
        <button class="small setting-label" data-more="${esc(eid)}">${esc(label)}</button>
        <div class="chips" style="grid-template-columns:repeat(${Math.min(options.length, 3)},minmax(0,1fr))">${options.map((o) =>
          `<button class="chip ${st.state === o ? "on" : ""}" aria-pressed="${st.state === o}" data-select="${esc(eid)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>
      </div>`;
  }

  _electrolyser(e) {
    const prod = this._num(e.prod_chlore);
    const state = this._st(e.prod_state);
    const done = this._num(e.duration_done), target = this._num(e.duration_target);
    const hm = (min) => (min === null ? "—" : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")}`);
    const pct = done !== null && target ? Math.min(100, (done / target) * 100) : 0;
    const choc = this._on(e.mode_choc);
    const mode = this._st(e.mode_ely);
    const options = (mode && mode.attributes.options) || [];
    const kind = this._modeKind(mode && mode.state);
    const label = choc ? "Chloration choc" : state && !UNAVAILABLE.has(state.state) ? state.state : "—";
    // Subtitle: Zelia VP · state · power · cell voltage · cell current
    const sub = ["Zelia VP", label];
    const pw = this._num(e.power_ely), volt = this._num(e.voltage), amp = this._num(e.current);
    if (pw !== null) sub.push(`${this._fmt(pw, 0)} %`);
    if (volt !== null) sub.push(`${this._fmt(volt, 0)} V`);
    if (amp !== null) sub.push(`${this._fmt(amp, 1)} A`);

    return `
      <div class="section">
        <div class="row">
          <div><div class="h">Électrolyseur</div><div class="small">${esc(sub.join(" · "))}</div></div>
          <div class="row gap"><button class="kpi" data-more="${esc(e.prod_chlore)}">${prod === null ? "—" : this._fmt(prod, 0)}<span class="unit"> g/h</span></button>${this._gear("ely", "Réglages de l'électrolyseur")}</div>
        </div>
        ${this._open.has("ely") ? this._configPanel("Réglages de l'électrolyseur", [
          this._stepper(e.power_ely, "Puissance", "%", 0, 10),
          this._stepper(e.duration_theo, "Durée de production", "h", 0, 1),
          this._stepper(e.consigne_orp, "Consigne redox (mode Régulé)", "mV", 0, 10),
          this._stepper(e.choc_duration, "Durée du choc", "h", 0, 1),
          this._stepper(e.temp_min_off, "Arrêt sous", "°C", 1, 0.5),
          this._ageSetting(e.orp_probe, "Sonde redox en service depuis"),
          this._chipsSetting(e.water_hardness, "Dureté de l'eau"),
        ]) : ""}
        ${e.duration_done && (kind === "time" || choc) ? `
        <div class="bar-label"><span>Production du jour</span><b>${hm(done)} / ${hm(target)}</b></div>
        <div class="bar"><div class="fill accent" style="width:${pct}%"></div></div>` : ""}
        ${options.length ? `<div class="seg" role="group" aria-label="Mode d'électrolyse" style="grid-template-columns:repeat(${options.length},minmax(0,1fr))">
          ${options.map((o) => `<button class="${mode.state === o ? "on" : ""}" aria-pressed="${mode.state === o}" data-select="${esc(e.mode_ely)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}
        </div>` : ""}
        ${e.mode_choc ? `<div class="row gap top">
          <button class="btn ${choc ? "primary" : ""}" aria-pressed="${choc}" data-toggle="${esc(e.mode_choc)}">${icon("bolt")}${choc ? "Arrêter le choc" : "Lancer un choc"}</button>
        </div>` : ""}
      </div>`;
  }

  _dosingHtml(d) {
    const injecting = this._on(d.inject_on);
    const sp = this._num(d.ph_setpoint) ?? this._num(d.orp_setpoint);
    const spText = sp === null ? "" : d.ph_setpoint ? ` · consigne ${this._fmt(sp, 2)}` : ` · consigne ${this._fmt(sp, 0)} mV`;
    const today = this._num(d.vol_24h), max = this._num(d.vol_max_24h);
    const dosePct = today !== null && max ? Math.min(100, (today / max) * 100) : 0;
    const maxReached = this._on(d.max_dose_reached);
    const tank = this._st(d.tank_remaining);
    const { left, cap, pct: tankPct, product } = this._tank(d);
    const days = tank && tank.attributes.days_left;
    return `
      <div class="section">
        <div class="row">
          <div><div class="h">${esc(d.title)}</div><div class="small">${esc(d.model)}${spText}</div></div>
          <div class="row gap">${d.inject_on ? `<div class="pill ${injecting ? "info" : ""}"><span class="dot ${injecting ? "info" : "idle"}"></span>${injecting ? "Injection en cours" : "Au repos"}</div>` : ""}${this._gear("dose_" + d.model, "Réglages " + d.title)}</div>
        </div>
        ${this._open.has("dose_" + d.model) ? this._configPanel(d.title === "Régulation pH" ? "Réglages de la régulation pH" : d.title === "Chlore liquide" ? "Réglages du chlore liquide" : "Réglages de l'injection", [
          d.ph_setpoint ? this._stepper(d.ph_setpoint, "Consigne pH", "", 2, 0.05) : "",
          d.orp_setpoint ? this._stepper(d.orp_setpoint, "Consigne redox", "mV", 0, 10) : "",
          this._stepper(d.vol_max_24h, "Dose max par jour", "L", 1, 0.1),
          this._stepper(d.vol_bac, "Volume du bidon (neuf)", "L", 1, 0.5, 20),
          d.ph_setpoint ? this._ageSetting(d.probe_date, "Sonde pH en service depuis") : "",
        ]) : ""}
        <div class="two">
          ${d.vol_24h ? `<div>
            <div class="bar-label"><span>Injecté aujourd'hui</span><b>${this._fmt(today, 2)}${max ? " / " + this._fmt(max, 2) : ""} L</b></div>
            <div class="bar"><div class="fill ${maxReached ? "bad" : "accent"}" style="width:${dosePct}%"></div></div>
          </div>` : ""}
          ${d.tank_remaining ? `<div>
            <div class="bar-label"><span>Bidon ${product}</span><b>${tankPct === null ? (left !== null ? this._fmt(left, 1) + " L" : d.vol_bac ? "à régler" : "—") : `${this._fmt(left, 1)} / ${this._fmt(cap, cap % 1 ? 1 : 0)} L`}</b></div>
            <div class="bar"><div class="fill ${tankPct !== null && tankPct < 20 ? "bad" : "amber"}" style="width:${tankPct ?? 0}%"></div></div>
          </div>` : ""}
        </div>
        ${d.tank_refilled || d.vol_bac ? `<div class="row gap top">
          <div class="small grow">${tankPct === null && d.vol_bac ? "Réglez le volume du bidon (⚙), puis « Bidon remplacé »" : days ? `Environ ${esc(days)} jours restants au rythme actuel` : "&nbsp;"}</div>
          ${d.tank_refilled ? `<button class="btn sm" data-press="${esc(d.tank_refilled)}">Bidon remplacé</button>` : ""}
        </div>` : ""}
      </div>`;
  }

  // State of the filtration pump, shared by the tile and the round button.
  _pumpInfo(v) {
    // Real pump state when known (Tild VP: "Filtration en marche"); the
    // switch drives the pump entity (Tild VP: continuous run).
    const on = v.pumpState ? this._on(v.pumpState) : v.pump ? this._on(v.pump) : true;
    const forced = v.pump ? this._on(v.pump) : false;
    const continuous = !!v.pump && !!v.pumpState && /marche continue/i.test(this._st(v.pump)?.attributes.friendly_name || "");
    const ps = this._st(v.pumpMode);
    let options = [], current = null, kind = null;
    if (ps) {
      const dom = v.pumpMode.split(".")[0];
      if (dom === "fan") { options = ps.attributes.preset_modes || []; current = ps.attributes.preset_mode; kind = "fan"; }
      else { options = ps.attributes.options || []; current = ps.state; kind = "select"; }
    }
    return { on, forced, continuous, options, current, kind };
  }

  _pumpTile(v) {
    const { on, forced, continuous, options, current, kind } = this._pumpInfo(v);
    const name = continuous ? (on ? "En marche" : "Arrêtée") + (forced ? " · marche continue" : "")
      : v.pump ? (this._st(v.pump)?.attributes.friendly_name || "Pompe") : v.pumpState && !on ? "Filtration arrêtée" : "Filtration";
    return `
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("fan", 18, "var(--vp-accent)")}Pompe</div>
            ${v.pump ? `<button class="switch ${forced ? "on" : ""}" role="switch" aria-checked="${forced}" aria-label="${continuous ? "Marche continue de la filtration" : "Pompe de filtration"}" title="${continuous ? "Marche continue" : ""}" data-toggle="${esc(v.pump)}"><span></span></button>` : ""}</div>
          <div class="small">${esc(name)}${current ? " · " + esc(current) : on || !v.pump || continuous ? "" : " · arrêtée"}</div>
          ${options.length ? `<div class="chips" style="grid-template-columns:repeat(${Math.min(options.length, 3)},minmax(0,1fr))">${options.map((o) =>
            `<button class="chip ${o === current && on ? "on" : ""}" aria-pressed="${o === current}" data-${kind === "fan" ? "preset" : "select"}="${esc(v.pumpMode)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
        </div>`;
  }

  // State of the heat pump, shared by the tile and the round button.
  _heatInfo(v) {
    const st = this._st(v.heat);
    const dom = v.heat.split(".")[0];
    const isClimate = dom === "climate" || dom === "water_heater";
    const on = isClimate ? !!st && st.state !== "off" && !UNAVAILABLE.has(st.state) : this._on(v.heat);
    const target = isClimate ? (st ? Number(st.attributes.temperature) : null) : this._num(v.heatSet);
    const water = this._num(v.heatTemp) ?? (isClimate && st ? Number(st.attributes.current_temperature) : null) ?? this._num(v.temp);
    const heating = isClimate ? st && (st.attributes.hvac_action === "heating" || st.state === "heat" && water !== null && target && water < target) : on;
    const active = on && !!heating && (target === null || water === null || water < target);
    return { on, target, water, active, canSet: isClimate || !!v.heatSet };
  }

  _heatTile(v) {
    const { on, target, water, active, canSet } = this._heatInfo(v);
    const status = !on ? "Arrêtée" : `${active ? "En chauffe" : "Consigne atteinte"}${water !== null && Number.isFinite(water) ? " · eau " + this._fmt(water, 1) + " °C" : ""}`;
    return `
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("heat", 18, "var(--vp-heat)")}Pompe à chaleur</div>
            <button class="switch heat ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="Pompe à chaleur" data-heat-toggle="${esc(v.heat)}"><span></span></button></div>
          <div class="small ${on ? "heat-text" : ""}">${status}</div>
          ${canSet ? `<div class="row stepper ${on ? "" : "dim"}">
            <button class="step" aria-label="Baisser la consigne" data-heat-step="-0.5" ${on ? "" : "disabled"}>−</button>
            <span class="big2">${target === null || !Number.isFinite(target) ? "—" : this._fmt(target, 1) + " °C"}</span>
            <button class="step" aria-label="Monter la consigne" data-heat-step="0.5" ${on ? "" : "disabled"}>+</button>
          </div>` : ""}
        </div>`;
  }

  _equipment(v) {
    if (!v.pump && !v.pumpMode && !v.heat) return "";
    const tiles = [];
    if (v.pump || v.pumpMode) tiles.push(this._pumpTile(v));
    if (v.heat) tiles.push(this._heatTile(v));
    return `<div class="section"><div class="row"><div class="h">Filtration &amp; chauffage</div>${this._schedGear(v.filtSched, "sched_filt", "Programmes de filtration")}</div>
      ${this._open.has("sched_filt") ? this._schedPanel(v.filtSched, "Programmes de filtration", true) : ""}
      <div class="eq-grid" style="grid-template-columns:repeat(${tiles.length},minmax(0,1fr))">${tiles.join("")}</div></div>`;
  }

  _lightOn(v) {
    const modeSt = this._st(v.lightMode);
    const mode = modeSt && !UNAVAILABLE.has(modeSt.state) ? modeSt.state : null;
    return v.light ? this._on(v.light) : v.lightState ? this._on(v.lightState) : !!mode && !/^off$/i.test(mode);
  }

  _lightHtml(v, head) {
    const st = this._st(v.light);
    const modeSt = this._st(v.lightMode);
    const modes = (modeSt && modeSt.attributes.options) || [];
    const mode = modeSt && !UNAVAILABLE.has(modeSt.state) ? modeSt.state : null;
    const on = this._lightOn(v);
    const colorModes = (st && st.attributes.supported_color_modes) || [];
    // Tild VP / Antea M: 4 intensity steps (select), shown as buttons even
    // when the light itself is dimmable (Vigipool Local 0.10.0).
    const levelSt = this._st(v.lightLevel);
    const dimmable = colorModes.some((m) => m !== "onoff") && !levelSt;
    const bright = st && st.attributes.brightness ? Math.round((st.attributes.brightness / 255) * 100) : 0;
    // Scenes: the light's own effects, else the Vigipool colour / sequence select.
    const codeSt = this._st(v.lightCode);
    const fromCode = !(st && (st.attributes.effect_list || []).length) && !!codeSt;
    const effects = fromCode ? codeSt.attributes.options || [] : (st && st.attributes.effect_list) || [];
    const effect = fromCode ? (UNAVAILABLE.has(codeSt.state) ? null : codeSt.state) : st && st.attributes.effect;
    const short = (fx) => String(fx).replace(/^s[ée]quence\s+/i, "");
    // Favourites from the editor, in the chosen order, matched to the real option names.
    const wanted = [].concat(this._config.light_favorites || []).map(sceneKey);
    const favs = wanted.map((k) => effects.find((fx) => sceneKey(fx) === k)).filter((fx, i, a) => fx && a.indexOf(fx) === i);
    const level = levelSt && !UNAVAILABLE.has(levelSt.state) ? levelSt.state : null;
    const speedSt = this._st(v.lightSpeed);
    const isSequence = !!effect && /^s[ée]quence/i.test(effect);
    const timer = this._num(v.lightTimer);
    const TIMERS = [0, 60, 120, 240];
    // − / + by quarter hours (1 h 15, 1 h 30...), from the time left.
    const tCur = timer || 0;
    const tMax = Number(this._st(v.lightTimer)?.attributes.max ?? 1440);
    const tLess = Math.max(0, Math.ceil(tCur / 15) * 15 - 15), tMore = Math.min(tMax, Math.floor(tCur / 15) * 15 + 15);
    const hm = (m) => m ? `${m >= 60 ? Math.floor(m / 60) + " h" : ""}${m % 60 ? (m >= 60 ? " " : "") + String(m % 60).padStart(m >= 60 ? 2 : 1, "0") + (m >= 60 ? "" : " min") : ""}` : "Off";
    const label = (on ? `Allumé${effect ? " · " + short(effect) : ""}${dimmable ? " · " + bright + " %" : level ? " · " + level : ""}${timer ? ` · s'éteint dans ${this._fmt(timer / 60, timer % 60 ? 1 : 0)} h` : ""}` : "Éteint")
      + (!v.light && mode ? ` · mode ${mode}` : "");
    const choice = (eid, stObj, cols) => {
      const opts = (stObj && stObj.attributes.options) || [];
      return opts.length ? `<div class="chips" style="grid-template-columns:repeat(${cols || opts.length},minmax(0,1fr))">${opts.map((o) =>
        `<button class="chip ${o === stObj.state ? "on" : ""}" aria-pressed="${o === stObj.state}" data-select="${esc(eid)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : "";
    };
    return `
      <div class="section">
        ${head ? head(label) : `<div class="row">
          <div><div class="h">Éclairage</div><div class="small">${esc(label)}</div></div>
          ${v.light ? `<button class="switch ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="Éclairage de la piscine" data-toggle="${esc(v.light)}"><span></span></button>` : ""}
        </div>`}
        ${!v.light && modes.length ? choice(v.lightMode, modeSt, Math.min(modes.length, 4)) : ""}
        ${dimmable ? `<div class="row gap top">
          <label class="small lbl" for="lum">Luminosité</label>
          <input id="lum" type="range" min="1" max="100" step="1" value="${bright}" data-bright="${esc(v.light)}">
          <b class="val">${on ? bright + " %" : "—"}</b>
        </div>` : ""}
        ${effects.length ? `<div class="row gap top">
          <span class="small lbl">Couleur</span>
          <span class="swatch big" style="background:${on && effect ? sceneColor(effect) : "transparent"}"></span>
          <select class="scene-select" aria-label="Couleur ou séquence" data-scene="${esc(fromCode ? v.lightCode : v.light)}" data-kind="${fromCode ? "select" : "effect"}" data-value="${on && effect ? esc(effect) : ""}">
            <option value="" disabled ${on && effect ? "" : "selected"}>Choisir…</option>
            ${effects.map((fx) => `<option value="${esc(fx)}" ${on && fx === effect ? "selected" : ""}>${esc(/^s[ée]quence\s/i.test(fx) ? "Séquence · " + short(fx) : fx)}</option>`).join("")}
          </select>
        </div>` : ""}
        ${favs.length ? `<div class="scenes">${favs.map((fx) =>
          `<button class="chip round ${on && fx === effect ? "on" : ""}" aria-pressed="${on && fx === effect}" ${fromCode ? `data-select="${esc(v.lightCode)}"` : `data-effect="${esc(v.light)}"`} data-option="${esc(fx)}"><span class="swatch" style="background:${sceneColor(fx)}"></span>${esc(short(fx))}</button>`).join("")}</div>` : ""}
        ${!dimmable && levelSt ? `<div class="row gap top"><span class="small lbl">Intensité</span><div class="grow">${choice(v.lightLevel, levelSt)}</div></div>` : ""}
        ${speedSt && isSequence ? `<div class="row gap top"><span class="small lbl">Vitesse</span><div class="grow">${choice(v.lightSpeed, speedSt)}</div></div>` : ""}
        ${v.lightTimer ? `<div class="row gap top"><span class="small lbl">Minuterie</span>${TIMERS.map((t) =>
          `<button class="chip ${timer === t || (!timer && t === 0) ? "on" : ""}" data-number="${esc(v.lightTimer)}" data-value="${t}">${t ? t / 60 + " h" : "Off"}</button>`).join("")}</div>
        <div class="row gap top"><span class="small lbl"></span>
          <button class="step" aria-label="Minuterie : 15 minutes de moins" data-number="${esc(v.lightTimer)}" data-value="${tLess}" ${tCur <= 0 ? "disabled" : ""}>−</button>
          <b class="grow timer-val">${hm(tCur)}</b>
          <button class="step" aria-label="Minuterie : 15 minutes de plus" data-number="${esc(v.lightTimer)}" data-value="${tMore}" ${tCur >= tMax ? "disabled" : ""}>+</button>
        </div>` : ""}
      </div>`;
  }

  // Friendly name without the device name in front ("Tild VP Auxiliaire" -> "Auxiliaire").
  _shortName(eid, fallback) {
    const st = this._st(eid);
    let name = (st && st.attributes.friendly_name) || fallback;
    const ent = this._hass && this._hass.entities && this._hass.entities[eid];
    const dev = ent && this._hass.devices && this._hass.devices[ent.device_id];
    const prefix = dev && (dev.name_by_user || dev.name);
    if (prefix && name.startsWith(prefix + " ")) name = name.slice(prefix.length + 1);
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : fallback;
  }

  _auxInfo({ ctrl, state }) {
    const st = this._st(ctrl);
    const dom = ctrl.split(".")[0];
    const name = this._shortName(ctrl, "Auxiliaire").replace(/^mode\s+a/i, "A");
    const stateSt = this._st(state);
    let on, status;
    if (stateSt && !UNAVAILABLE.has(stateSt.state)) {
      const isBinary = state.startsWith("binary_sensor.");
      on = isBinary ? this._on(state) : !/^arr[êe]t$/i.test(stateSt.state);
      status = isBinary ? (on ? "En marche" : "Arrêté") : stateSt.state;
    } else if (dom === "switch") {
      on = this._on(ctrl);
      status = on ? "En marche" : "Arrêté";
    } else {
      on = !!st && !/^off$/i.test(st.state);
      status = "";
    }
    return { st, dom, name, on, status };
  }

  _auxTile(aux) {
    const { ctrl } = aux;
    const { st, dom, name, on, status } = this._auxInfo(aux);
    const opts = dom === "select" ? (st && st.attributes.options) || [] : [];
    return `
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("bolt", 18, on ? "var(--vp-accent)" : "currentColor")}<button class="link" data-more="${esc(ctrl)}">${esc(name)}</button></div>
            ${dom === "switch" ? `<button class="switch ${this._on(ctrl) ? "on" : ""}" role="switch" aria-checked="${this._on(ctrl)}" aria-label="${esc(name)}" data-toggle="${esc(ctrl)}"><span></span></button>` : ""}</div>
          <div class="small">${esc(status || (st ? "Mode " + st.state : "—"))}</div>
          ${opts.length ? `<div class="chips" style="grid-template-columns:repeat(${Math.min(opts.length, 4)},minmax(0,1fr))">${opts.map((o) =>
            `<button class="chip ${o === st.state ? "on" : ""}" aria-pressed="${o === st.state}" data-select="${esc(ctrl)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
        </div>`;
  }

  _auxHtml(v) {
    const tiles = v.aux.map((aux) => this._auxTile(aux));
    return `<div class="section"><div class="row"><div class="h">Auxiliaires</div>${this._schedGear(v.auxSched, "sched_aux", "Programmes de l'auxiliaire")}</div>
      ${this._open.has("sched_aux") ? this._schedPanel(v.auxSched, "Programmes de l'auxiliaire", false) : ""}
      <div class="eq-grid" style="grid-template-columns:repeat(${Math.min(tiles.length, 2)},minmax(0,1fr))">${tiles.join("")}</div></div>`;
  }

  _footer(v) {
    const chips = [];
    if (v.flow) chips.push(`<button class="fchip" data-more="${esc(v.flow)}">${icon("wave", 14, "var(--vp-accent)")}${this._on(v.flow) ? "Débit OK" : "Pas de débit"}</button>`);
    if (v.winter) chips.push(`<button class="fchip" data-more="${esc(v.winters.find((e) => this._on(e)) || v.winter)}">${icon("snow", 14)}Hivernage ${v.winterOn ? "activé" : "désactivé"}</button>`);
    const rssi = this._num(v.rssi);
    if (v.rssi) chips.push(`<button class="fchip" data-more="${esc(v.rssi)}">${icon("wifi", 14)}Wi-Fi ${rssi === null ? "—" : this._fmt(rssi, 0) + " dBm"}</button>`);
    if (v.cover) {
      // Vigipool Local 0.9.0: "opening" sensor, on = open. Before: on = closed.
      const cst = this._st(v.cover);
      const closed = cst && cst.attributes.device_class === "opening" ? cst.state === "off" : this._on(v.cover);
      chips.push(`<button class="fchip" data-more="${esc(v.cover)}">${icon("cover", 14)}Couverture ${cst && UNAVAILABLE.has(cst.state) ? "—" : closed ? "fermée" : "ouverte"}</button>`);
    }
    if (v.clouds.length) {
      // Only the module acting as the hub is linked to the Vigipool cloud.
      const linked = v.clouds.find((e) => this._on(e));
      chips.push(`<button class="fchip" data-more="${esc(linked || v.clouds[0])}">${icon("cloud", 14)}Cloud ${linked ? "connecté" : "déconnecté"}</button>`);
    }
    return chips.length ? `<div class="footer">${chips.join("")}</div>` : "";
  }

  /* -------------------------- reduced layout ------------------------- */

  // "il y a 2 min", from a timestamp in ms.
  _ago(ts) {
    if (!Number.isFinite(ts)) return "";
    const min = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (min < 1) return "à l'instant";
    if (min < 60) return `il y a ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 48) return `il y a ${h} h`;
    return `il y a ${Math.floor(h / 24)} j`;
  }

  // When a measure was last taken. Without flow the probes stop: the last
  // measure dates from the moment the flow stopped. Otherwise the module's
  // own timestamp when it has one (`dateEid`), else the last change of value.
  _measureAge(eid, stale, v, dateEid) {
    const st = this._st(eid);
    if (!st || UNAVAILABLE.has(st.state)) return "";
    const flow = this._st(v.flow);
    const date = this._st(dateEid);
    let ts = NaN;
    if (stale && flow) ts = Date.parse(flow.last_changed);
    if (!Number.isFinite(ts) && date && !UNAVAILABLE.has(date.state)) ts = Date.parse(date.state);
    if (!Number.isFinite(ts)) ts = Date.parse(st.last_reported || st.last_updated || st.last_changed);
    const ago = this._ago(ts);
    return ago ? `dernière mesure ${ago}` : "";
  }

  // Reference time of the temperature trend: the last `trend_hour` o'clock.
  _trendRef() {
    const hour = Math.min(23, Math.max(0, Math.round(this._cfg("trend_hour", 6))));
    const ref = new Date();
    ref.setHours(hour, 0, 0, 0);
    const today = ref.getTime() <= Date.now();
    if (!today) ref.setDate(ref.getDate() - 1);
    return { ts: ref.getTime(), label: !today ? "depuis hier" : hour < 12 ? "depuis ce matin" : `depuis ${hour} h` };
  }

  // Water temperature at the reference time, read once from the history.
  _trendValue(eid) {
    const ref = this._trendRef();
    const key = `${eid}|${ref.ts}`;
    const t = this._trend;
    if (t && t.key === key) return { ...ref, value: t.value };
    if (!this._hass.callWS || (this._trendTry && this._trendTry.key === key && Date.now() - this._trendTry.at < 300000)) return { ...ref, value: null };
    this._trendTry = { key, at: Date.now() };
    Promise.resolve(this._hass.callWS({
      type: "history/history_during_period",
      start_time: new Date(ref.ts).toISOString(),
      end_time: new Date(ref.ts + 60000).toISOString(),
      entity_ids: [eid], minimal_response: true, no_attributes: true,
    })).then((res) => {
      const first = res && res[eid] && res[eid][0];
      const value = first && !UNAVAILABLE.has(String(first.s ?? first.state)) ? Number(first.s ?? first.state) : NaN;
      if (!Number.isFinite(value)) return;
      this._trend = { key, value };
      this._sig = null;
      this._render();
    }).catch(() => { /* no history: the card simply shows no trend */ });
    return { ...ref, value: null };
  }

  // Half-circle gauge: zones, the measure (dot) and the setpoint (triangle outside).
  _arc(g, label, unit, eid, digits, lo, hi, margin, setpoint, age) {
    const val = this._num(eid);
    const min = lo - 2 * margin, max = hi + 2 * margin;
    const pct = (x) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
    const a = pct(lo - margin), b = pct(lo), c = pct(hi), d = pct(hi + margin);
    const path = "M20 80A60 60 0 0 1 140 80";
    const band = (color, from, to) => `<path d="${path}" pathLength="100" stroke="${color}" stroke-dasharray="${(to - from).toFixed(2)} 100" stroke-dashoffset="${(-from).toFixed(2)}"/>`;
    let dot = "";
    if (val !== null) {
      const ang = Math.PI * (1 - pct(val) / 100);
      const x = (80 + 60 * Math.cos(ang)).toFixed(1), y = (80 - 60 * Math.sin(ang)).toFixed(1);
      dot = `<circle class="r-ring" cx="${x}" cy="${y}" r="9"/><circle class="r-val" cx="${x}" cy="${y}" r="6"/>`;
    }
    const mark = setpoint === null ? "" : `<path class="r-set" d="M80 12.5 74.5 3h11z" transform="rotate(${((pct(setpoint) - 50) * 1.8).toFixed(1)} 80 80)"/>`;
    const said = `${label} ${val === null ? "inconnu" : this._fmt(val, digits)}${unit ? " " + unit : ""}${setpoint === null ? "" : `, consigne ${this._fmt(setpoint, digits)}`}`;
    return `
      <button class="r-gauge${g.stale ? " stale" : ""}" data-more="${esc(eid)}" aria-label="${esc(said)}">
        <svg viewBox="0 0 160 92" aria-hidden="true">
          <g fill="none" stroke-width="10">
            <path d="${path}" stroke="var(--r-red)" stroke-linecap="round"/>
            ${band("var(--r-orange)", a, d)}${band("var(--r-green)", b, c)}
          </g>
          ${mark}${dot}
          <text class="r-num ${g.level}" x="80" y="76" text-anchor="middle">${val === null ? "—" : this._fmt(val, digits)}</text>
        </svg>
        <div class="r-glabel">${esc(label)}${unit ? ` <span>${esc(unit)}</span>` : ""}</div>
        <div class="r-gsub">${age || "&nbsp;"}</div>
      </button>`;
  }

  // One row of a settings panel for any entity added by hand.
  _entityRow(eid) {
    const st = this._st(eid);
    if (!st) return `<div class="setting wide"><span class="small">${esc(eid)} : entité introuvable</span></div>`;
    const dom = eid.split(".")[0];
    const name = this._shortName(eid, eid);
    if (dom === "select" || dom === "input_select") return this._chipsSetting(eid, name);
    if (dom === "number" || dom === "input_number") {
      const step = Number(st.attributes.step) || 1;
      const digits = (String(step).split(".")[1] || "").length;
      return this._stepper(eid, name, st.attributes.unit_of_measurement || "", digits, step);
    }
    let control;
    if (["switch", "input_boolean", "light", "fan", "automation", "siren", "humidifier"].includes(dom)) {
      const on = this._on(eid);
      control = `<button class="switch ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" data-toggle="${esc(eid)}"><span></span></button>`;
    } else if (dom === "button" || dom === "input_button") {
      control = `<button class="btn sm" data-press="${esc(eid)}">Lancer</button>`;
    } else if (dom === "script" || dom === "scene") {
      control = `<button class="btn sm" data-run="${esc(eid)}">Lancer</button>`;
    } else {
      control = `<button class="big2" data-more="${esc(eid)}">${esc(this._stateText(eid))}</button>`;
    }
    return `<div class="setting wide"><div class="row"><button class="small" data-more="${esc(eid)}">${esc(name)}</button>${control}</div></div>`;
  }

  // State of any entity, with its unit.
  _stateText(eid) {
    const st = this._st(eid);
    if (!st || UNAVAILABLE.has(st.state)) return "—";
    const unit = st.attributes.unit_of_measurement;
    const n = Number(st.state);
    if (unit !== undefined && Number.isFinite(n)) {
      const digits = st.attributes.display_precision ?? Math.min(2, (String(st.state).split(".")[1] || "").length);
      return `${this._fmt(n, digits)} ${unit}`;
    }
    if (st.state === "on") return "Activé";
    if (st.state === "off") return "Désactivé";
    return st.state;
  }

  _extraRows(list) {
    return list && list.length ? `<div class="config-grid r-extra">${list.map((e) => this._entityRow(e)).join("")}</div>` : "";
  }

  /* ---- settings panels of the reduced layout: all built from the same pieces ---- */

  _pSwitch(on, label, attrs) {
    return `<button class="switch ${on ? "on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${attrs}><span></span></button>`;
  }

  // Header: icon, name, state, then the switch or the main value.
  _pHead(ic, title, sub, right) {
    return `<div class="p-head"><span class="p-ic">${ic}</span>
        <div class="grow"><div class="h">${esc(title)}</div>${sub ? `<div class="small">${esc(sub)}</div>` : ""}</div>${right || ""}</div>`;
  }

  _pValue(eid, value, unit) {
    return `<button class="kpi" data-more="${esc(eid)}">${esc(value)}${unit ? `<span class="unit"> ${esc(unit)}</span>` : ""}</button>`;
  }

  // One choice among a few modes.
  _pModes(label, options, current, attr, eid) {
    if (!options.length) return "";
    return `<div class="chips" role="group" aria-label="${esc(label)}" style="grid-template-columns:repeat(${options.length <= 4 ? options.length : 3},minmax(0,1fr))">${options.map((o) =>
      `<button class="chip ${o === current ? "on" : ""}" aria-pressed="${o === current}" data-${attr}="${esc(eid)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
  }

  _pRow(label, control) {
    return `<div class="setting wide"><div class="row"><span class="small">${label}</span>${control}</div></div>`;
  }

  _pBar(label, value, pct, cls) {
    return `<div class="bar-label"><span>${esc(label)}</span><b>${esc(value)}</b></div><div class="bar"><div class="fill ${cls}" style="width:${pct}%"></div></div>`;
  }

  // Less used settings, folded.
  _pMore(id, label, content) {
    if (!content) return "";
    const open = this._open.has(id);
    return `<button class="p-more" data-config="${esc(id)}" aria-expanded="${open}"><span>${esc(label)}</span><span class="p-chev${open ? " open" : ""}" aria-hidden="true"></span></button>${open ? content : ""}`;
  }

  _pSched(eid, id, label, filtration) {
    return this._schedule(eid) ? this._pMore(id, label, this._schedPanel(eid, label, filtration)) : "";
  }

  _pumpPanel(v, ic) {
    const { on, forced, continuous, options, current, kind } = this._pumpInfo(v);
    const sub = `${on ? "En marche" : "Arrêtée"}${continuous && forced ? " · marche continue" : ""}${current ? ` · ${current}` : ""}`;
    const label = continuous ? "Marche continue de la filtration" : "Pompe de filtration";
    return `${this._pHead(ic, "Filtration", sub, v.pump ? this._pSwitch(forced, label, `data-toggle="${esc(v.pump)}"`) : "")}
      ${this._pModes("Vitesse de la pompe", options, current, kind === "fan" ? "preset" : "select", v.pumpMode)}
      ${this._extraRows(v.extra.filtration)}
      ${this._pSched(v.filtSched, "sched_filt", "Programmes de filtration", true)}`;
  }

  _heatPanel(v, ic) {
    const { on, target, water, active, canSet } = this._heatInfo(v);
    const sub = !on ? "Arrêté" : `${active ? "En chauffe" : "Consigne atteinte"}${water !== null && Number.isFinite(water) ? ` · eau ${this._fmt(water, 1)} °C` : ""}`;
    const step = (delta, sign, label) => `<button class="step" aria-label="${label} la consigne" data-heat-step="${delta}" ${on ? "" : "disabled"}>${sign}</button>`;
    return `${this._pHead(ic, "Chauffage", sub, this._pSwitch(on, "Pompe à chaleur", `data-heat-toggle="${esc(v.heat)}"`))}
      <div class="config-grid">${canSet ? `<div class="setting"><span class="small setting-label">Consigne</span><div class="row">${step(-0.5, "−", "Baisser")}
        <span class="big2">${target === null || !Number.isFinite(target) ? "—" : this._fmt(target, 1)}<span class="unit"> °C</span></span>${step(0.5, "+", "Monter")}</div></div>` : ""}</div>
      ${this._extraRows(v.extra.heating)}`;
  }

  _elyPanel(v, ic) {
    const e = v.ely;
    const prod = this._num(e.prod_chlore);
    const state = this._st(e.prod_state);
    const mode = this._st(e.mode_ely);
    const choc = this._on(e.mode_choc);
    const done = this._num(e.duration_done), target = this._num(e.duration_target);
    const hm = (min) => (min === null ? "—" : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")}`);
    const kind = this._modeKind(mode && mode.state);
    const volt = this._num(e.voltage), amp = this._num(e.current), hours = this._num(e.choc_duration);
    const cell = [volt === null ? "" : `${this._fmt(volt, 0)} V`, amp === null ? "" : `${this._fmt(amp, 1)} A`].filter(Boolean).join(" · ");
    const sub = choc ? "Chloration choc" : state && !UNAVAILABLE.has(state.state) ? state.state : "—";
    return `${this._pHead(ic, "Électrolyse", sub, e.prod_chlore ? this._pValue(e.prod_chlore, prod === null ? "—" : this._fmt(prod, 0), "g/h") : "")}
      ${this._pModes("Mode d'électrolyse", (mode && mode.attributes.options) || [], mode && mode.state, "select", e.mode_ely)}
      ${e.duration_done && (kind === "time" || choc) ? this._pBar("Production du jour", `${hm(done)} / ${hm(target)}`, done !== null && target ? Math.min(100, (done / target) * 100) : 0, "accent") : ""}
      <div class="config-grid">
        ${this._stepper(e.power_ely, "Puissance", "%", 0, 10)}
        ${e.mode_choc ? this._pRow(`Chloration choc${hours === null ? "" : ` (${this._fmt(hours, 0)} h)`}`, this._pSwitch(choc, "Chloration choc", `data-toggle="${esc(e.mode_choc)}"`)) : ""}
      </div>
      ${this._extraRows(v.extra.electrolysis)}
      ${this._pMore("ely", "Plus de réglages", `<div class="config-grid">${[
        this._stepper(e.duration_theo, "Durée de production", "h", 0, 1),
        this._stepper(e.consigne_orp, "Consigne redox (mode Régulé)", "mV", 0, 10),
        this._stepper(e.choc_duration, "Durée du choc", "h", 0, 1),
        this._stepper(e.temp_min_off, "Arrêt sous", "°C", 1, 0.5),
        this._ageSetting(e.orp_probe, "Sonde redox en service depuis"),
        cell ? this._pRow("Cellule", `<span class="big2">${esc(cell)}</span>`) : "",
        this._chipsSetting(e.water_hardness, "Dureté de l'eau"),
      ].join("")}</div>`)}`;
  }

  _dosePanel(v, d, ic, name, sub) {
    const ph = !!d.ph_setpoint || d.title === "Régulation pH";
    const eid = ph ? v.ph : v.orp;
    const val = this._num(eid);
    const today = this._num(d.vol_24h), max = this._num(d.vol_max_24h);
    const { left, cap, pct, product } = this._tank(d);
    const tank = left === null ? "à régler" : `${this._fmt(left, 1)}${pct === null ? "" : ` / ${this._fmt(cap, cap % 1 ? 1 : 0)}`} L`;
    const more = [
      this._stepper(d.vol_max_24h, "Dose max par jour", "L", 1, 0.1),
      this._stepper(d.vol_bac, "Volume du bidon (neuf)", "L", 1, 0.5, 20),
      d.ph_setpoint ? this._ageSetting(d.probe_date, "Sonde pH en service depuis") : "",
    ].join("");
    return `${this._pHead(ic, name, `${sub} · ${d.model}`, eid && val !== null ? this._pValue(eid, this._fmt(val, ph ? 2 : 0), ph ? "" : "mV") : "")}
      ${d.vol_24h ? this._pBar("Injecté aujourd'hui", `${this._fmt(today, 2)}${max ? ` / ${this._fmt(max, 2)}` : ""} L`, today !== null && max ? Math.min(100, (today / max) * 100) : 0, this._on(d.max_dose_reached) ? "bad" : "accent") : ""}
      <div class="config-grid">
        ${d.ph_setpoint ? this._stepper(d.ph_setpoint, "Consigne pH", "", 2, 0.05) : ""}
        ${d.orp_setpoint ? this._stepper(d.orp_setpoint, "Consigne redox", "mV", 0, 10) : ""}
        ${d.tank_refilled ? this._pRow(`Bidon ${esc(product)} · ${esc(tank)}`, `<button class="btn sm" data-press="${esc(d.tank_refilled)}">Bidon remplacé</button>`) : ""}
      </div>
      ${this._pMore(`dose_${d.model}`, "Plus de réglages", more && `<div class="config-grid">${more}</div>`)}`;
  }

  _lightPanel(v, ic) {
    return `${this._lightHtml(v, (label) => this._pHead(ic, "Éclairage", label,
      v.light ? this._pSwitch(this._lightOn(v), "Éclairage de la piscine", `data-toggle="${esc(v.light)}"`) : ""))}
      ${this._extraRows(v.extra.light)}`;
  }

  _auxPanel(v, aux, ic) {
    const { st, dom, name, status } = this._auxInfo(aux);
    return `${this._pHead(ic, name, status || (st ? `Mode ${st.state}` : "—"), dom === "switch" ? this._pSwitch(this._on(aux.ctrl), name, `data-toggle="${esc(aux.ctrl)}"`) : "")}
      ${dom === "select" ? this._pModes(name, (st && st.attributes.options) || [], st && st.state, "select", aux.ctrl) : ""}
      ${this._pSched(v.auxSched, "sched_aux", "Programmes de l'auxiliaire", false)}`;
  }

  // The round buttons: the functions of the pool, each with its state
  // (off, on, idle, sched, fault, unavail), what a long press toggles and the
  // content of its settings panel.
  _functions(v) {
    const fns = [];
    const down = (eid) => { const st = this._st(eid); return !!eid && (!st || st.state === "unavailable"); };
    const fault = (...models) => models.some((m) => v.faultModels.has(m));
    if (v.pump || v.pumpMode || v.pumpState) {
      const p = this._pumpInfo(v);
      const progs = this._schedule(v.filtSched) || [];
      const planned = !p.on && (progs.some((x) => x.actif) || /prog|auto/i.test(p.current || ""));
      const state = down(v.pump || v.pumpState || v.pumpMode) ? "unavail" : fault("Tild VP", "Antea M", "Antea VS") ? "fault" : p.on ? "on" : planned ? "sched" : "off";
      fns.push({
        id: "filtration", name: "Filtration", icon: icon("fan", 26), color: FN_COLORS.filtration, state, spin: p.on,
        sub: p.on ? p.current || "En marche" : planned ? "Programmée" : "Arrêtée",
        hold: v.pump ? `data-hold-toggle="${esc(v.pump)}"` : "",
        panel: (ic) => this._pumpPanel(v, ic),
      });
    }
    if (v.heat) {
      const h = this._heatInfo(v);
      fns.push({
        id: "heating", name: "Chauffage", icon: icon("heat", 26), color: FN_COLORS.heating,
        state: down(v.heat) ? "unavail" : !h.on ? "off" : h.active ? "on" : "idle",
        sub: !h.on ? "Arrêté" : h.target !== null && Number.isFinite(h.target) ? `${this._fmt(h.target, 1)} °C` : h.active ? "En chauffe" : "En attente",
        hold: `data-hold-heat="${esc(v.heat)}"`,
        panel: (ic) => this._heatPanel(v, ic),
      });
    }
    if (v.ely) {
      const e = v.ely;
      const prod = this._num(e.prod_chlore);
      const mode = this._st(e.mode_ely);
      const producing = e.production ? this._on(e.production) : prod !== null && prod > 0;
      const off = !!mode && this._modeKind(mode.state) === "off" && !this._on(e.mode_choc);
      fns.push({
        id: "electrolysis", name: "Électrolyse", icon: icon("bolt", 26), color: FN_COLORS.electrolysis,
        state: down(e.prod_chlore || e.mode_ely) ? "unavail" : fault("Zelia VP") ? "fault" : producing ? "on" : off ? "off" : "idle",
        sub: producing && prod !== null ? `${this._fmt(prod, 0)} g/h` : off ? "Arrêt" : mode && !UNAVAILABLE.has(mode.state) ? mode.state : "En attente",
        hold: "",
        panel: (ic) => this._elyPanel(v, ic),
      });
    }
    // Dosing modules regulate on their own: the button gives the state and opens
    // the settings, there is nothing to switch.
    for (const d of v.dosing) {
      const ph = d.title === "Régulation pH";
      const injecting = this._on(d.inject_on);
      const full = this._on(d.max_dose_reached);
      const bad = full || fault(d.model);
      const gone = down(d.inject_on || d.vol_24h || d.tank_remaining);
      const name = ph ? "pH" : d.title === "Chlore liquide" ? "Chlore" : "Injection";
      const sub = gone ? "Indisponible" : full ? "Dose max" : bad ? "Défaut" : injecting ? "Injection" : "Au repos";
      fns.push({
        id: `dose_${d.model}`, name, sub,
        icon: icon("drop", 26), color: ph ? FN_COLORS.ph : FN_COLORS.chlorine,
        state: gone ? "unavail" : bad ? "fault" : injecting ? "on" : "idle",
        hold: "",
        panel: (ic) => this._dosePanel(v, d, ic, name, sub),
      });
    }
    if (v.light || v.lightMode || v.lightCode) {
      const on = this._lightOn(v);
      const st = this._st(v.light);
      const code = this._st(v.lightCode);
      const effect = (st && st.attributes.effect) || (code && !UNAVAILABLE.has(code.state) ? code.state : "");
      fns.push({
        id: "light", name: "Éclairage", icon: icon("bulb", 26), color: FN_COLORS.light,
        state: down(v.light || v.lightMode || v.lightCode) ? "unavail" : on ? "on" : "off",
        sub: on ? String(effect || "Allumé").replace(/^s[ée]quence\s+/i, "") : "Éteint",
        hold: v.light ? `data-hold-toggle="${esc(v.light)}"` : "",
        panel: (ic) => this._lightPanel(v, ic),
      });
    }
    v.aux.forEach((aux, i) => {
      const a = this._auxInfo(aux);
      fns.push({
        id: `aux${i}`, name: a.name, icon: icon("plug", 26), color: FN_COLORS.aux,
        state: down(aux.ctrl) ? "unavail" : a.on ? "on" : "off",
        sub: a.status || (a.st ? a.st.state : "—"),
        hold: a.dom === "switch" ? `data-hold-toggle="${esc(aux.ctrl)}"` : "",
        panel: (ic) => this._auxPanel(v, aux, ic),
      });
    });
    for (const f of v.functions) {
      const st = this._st(f.entity);
      const dom = f.entity ? f.entity.split(".")[0] : "";
      const on = dom === "climate" || dom === "water_heater" ? !!st && st.state !== "off" && !UNAVAILABLE.has(st.state) : this._on(f.entity);
      // `toggle: false`: the entity only gives the state (a device driven by its mode, a dosing pump...).
      const togglable = ["switch", "input_boolean", "light", "fan", "automation", "siren", "humidifier", "climate", "water_heater", "cover", "valve"].includes(dom);
      const canToggle = togglable && f.toggle !== false;
      const name = f.name || this._shortName(f.entity, "Fonction");
      const color = Array.isArray(f.color) ? `rgb(${f.color.map(Number).join(",")})` : /^#[0-9a-f]{3,8}$/i.test(String(f.color || "")) ? f.color : FN_COLORS.custom;
      const sub = !f.entity ? "" : togglable ? (on ? "En marche" : "Arrêté") : this._stateText(f.entity);
      const heat = dom === "climate" || dom === "water_heater";
      fns.push({
        id: f.id, name, color, sub,
        icon: f.icon ? `<ha-icon icon="${esc(f.icon)}"></ha-icon>` : icon("plug", 26),
        state: f.entity && (!st || st.state === "unavailable") ? "unavail" : on ? "on" : "off",
        hold: !canToggle ? "" : dom === "climate" || dom === "water_heater" ? `data-hold-heat="${esc(f.entity)}"` : `data-hold-toggle="${esc(f.entity)}"`,
        panel: (ic) => `${this._pHead(ic, name, sub, canToggle ? this._pSwitch(on, name, `data-${heat ? "heat-toggle" : "toggle"}="${esc(f.entity)}"`) : "")}
          ${this._extraRows(f.settings) || (canToggle ? "" : `<div class="small top">Aucun réglage : ajoutez des entités à cette fonction.</div>`)}`,
      });
    }
    return fns;
  }

  _reduced(v, gauges, st) {
    const byRole = Object.fromEntries(gauges.map((g) => [g.role, g]));
    // ---- hero: title, state, water temperature
    const temp = byRole.temperature;
    const water = this._num(v.temp);
    let hero = "";
    if (temp) {
      const meta = [];
      if (water !== null) {
        const ref = this._trendValue(v.temp);
        if (ref.value !== null) {
          const delta = Math.round((water - ref.value) * 10) / 10;
          meta.push(`<span class="r-trend">${icon(delta > 0 ? "up" : delta < 0 ? "down" : "flat", 15)}${delta === 0 ? "stable" : `${delta > 0 ? "+" : "−"}${this._fmt(Math.abs(delta), 1)} °C`} ${ref.label}</span>`);
        }
      }
      const age = this._measureAge(v.temp, temp.stale, v);
      if (age) meta.push(`<span>${age}</span>`);
      hero = `
        <button class="r-temp${temp.stale ? " stale" : ""}" data-more="${esc(v.temp)}" aria-label="Température de l'eau">${water === null ? "—" : this._fmt(water, 1)}<span class="r-unit">°C</span></button>
        <div class="r-meta">${meta.join("") || "&nbsp;"}</div>`;
    }
    const dotKind = st.kind || "none";
    const pill = `<div class="r-pill ${dotKind}"${st.alerts.length ? ` title="${esc(st.alerts.join(" · "))}"` : ""}>${st.kind === "bad" ? icon("alert", 14) : `<span class="r-led"></span>`}<span class="pill-text">${esc(st.text)}</span>${st.alerts.length > 1 ? ` +${st.alerts.length - 1}` : ""}</div>`;

    // ---- pH and redox
    const arcs = [];
    if (byRole.ph) {
      arcs.push(this._arc(byRole.ph, "pH", "", v.ph, 2, this._cfg("ph_min", 7.0), this._cfg("ph_max", 7.4), this._cfg("ph_margin", 0.2),
        this._num(v.phSet), this._measureAge(v.ph, byRole.ph.stale, v)));
    }
    if (byRole.orp) {
      arcs.push(this._arc(byRole.orp, "Redox", "mV", v.orp, 0, this._cfg("orp_min", 650), this._cfg("orp_max", 750), this._cfg("orp_margin", 50),
        this._num(v.orpSet), this._measureAge(v.orp, byRole.orp.stale, v, v.orpDate)));
    }

    // ---- functions and their settings
    const fns = this._functions(v);
    const open = fns.find((f) => f.id === this._panel);
    const dots = fns.map((f) => {
      const sel = open === f;
      const said = `${f.name}${f.sub ? ", " + f.sub : ""}. Toucher : réglages.${f.hold ? " Appui long : marche ou arrêt." : ""}`;
      const badge = f.state === "sched" ? `<span class="r-badge">${icon("clock", 13)}</span>` : f.state === "fault" ? `<span class="r-badge bad">${icon("alert", 13)}</span>` : "";
      return `<button class="r-fn ${f.state}${sel ? " sel" : ""}${f.spin ? " spin" : ""}" style="--c:${esc(f.color)}" data-panel="${esc(f.id)}" ${f.hold} aria-expanded="${sel}" aria-label="${esc(said)}">
          <span class="r-dot">${f.icon}${badge}</span><span class="r-name">${esc(f.name)}</span><span class="r-sub">${esc(f.sub)}</span>
        </button>`;
    });

    // ---- lines: tanks, then the free information
    const lines = [];
    for (const d of v.dosing) {
      const id = `dose_${d.model}`;
      const t = this._tank(d);
      const today = this._num(d.vol_24h), max = this._num(d.vol_max_24h);
      const full = this._on(d.max_dose_reached);
      const lowDays = this._cfg("tank_alert_days", 7);
      const low = t.days !== null ? lowDays > 0 && t.days < lowDays : t.pct !== null && t.pct < 10;
      let left, right, pct, cls;
      if (full) {
        left = "Dose max du jour atteinte";
        right = today !== null ? `${this._fmt(today, 2)}${max ? " / " + this._fmt(max, 2) : ""} L injectés` : "";
        pct = 100; cls = "bad";
      } else if (d.tank_remaining && t.left !== null) {
        left = `Bidon ${t.product}`;
        right = `${this._fmt(t.left, 1)}${t.pct === null ? "" : " / " + this._fmt(t.cap, t.cap % 1 ? 1 : 0)} L${t.days !== null ? ` · environ ${this._fmt(t.days, 0)} jours` : ""}`;
        pct = t.pct; cls = low ? "bad" : "amber";
      } else continue; // no tank level: the round button says it all
      const sel = this._panel === id;
      lines.push(`<button class="r-line${full || low ? " alert" : ""}" data-panel="${esc(id)}" aria-expanded="${sel}">
          <span class="r-lrow"><b>${esc(left)}</b><span>${esc(right)}</span></span>
          ${pct === null ? "" : `<span class="bar"><span class="fill ${cls}" style="width:${pct}%"></span></span>`}
        </button>`);
    }
    for (const i of v.infos) {
      const pct = this._infoPct(i);
      const fill = i.color ? `style="width:${pct}%;background:${esc(i.color)}"` : `style="width:${pct}%"`;
      lines.push(`<button class="r-line" data-more="${esc(i.entity)}"><span class="r-lrow"><b>${esc(i.name || this._shortName(i.entity, i.entity))}</b><span>${esc(this._stateText(i.entity))}</span></span>
          ${pct === null ? "" : `<span class="bar"><span class="fill${i.color ? "" : " accent"}" ${fill}></span></span>`}</button>`);
    }

    const cols = dots.length <= 5 ? dots.length : dots.length === 6 ? 3 : 4;
    return `<div class="r">
      <div class="r-hero${hero ? "" : " bare"}">
        <svg class="r-wave" viewBox="0 0 440 232" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 150C60 128 120 172 200 150S340 128 440 152V232H0Z" fill="#0E5A85"/>
          <path d="M0 182C80 162 150 204 240 182S380 164 440 186V232H0Z" fill="#11699B"/>
          <path class="r-shore" d="M0 212C90 198 170 226 260 212S390 200 440 214V232H0Z"/>
        </svg>
        <div class="r-top"><div class="r-title">${esc(this._config.title || this._moduleName() || "Piscine")}</div>${pill}</div>
        ${hero}
      </div>
      ${arcs.length ? `<div class="r-gauges" style="grid-template-columns:repeat(${arcs.length},minmax(0,1fr))">${arcs.join("")}</div>` : ""}
      ${dots.length ? `<div class="r-fns${dots.length >= 5 ? " many" : ""}" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${dots.join("")}</div>` : ""}
      ${open ? `<div class="r-panel" style="--c:${esc(open.color)}">${open.panel(open.icon)}</div>` : ""}
      ${lines.length ? `<div class="r-lines">${lines.join("")}</div>` : `<div class="r-end"></div>`}
      ${this._config.show_footer === true ? this._footer(v) : ""}
    </div>`;
  }

  /* ----------------------------- actions ----------------------------- */

  _call(domain, service, data) {
    return this._hass.callService(domain, service, data);
  }

  // Long press on a round button: on / off without opening its settings.
  _holdStart(ev) {
    const el = ev.target.closest && ev.target.closest(".r-fn");
    this._holdEnd();
    if (!el || (ev.button !== undefined && ev.button !== 0)) return;
    const d = el.dataset;
    if (!d.holdToggle && !d.holdHeat) return;
    el.classList.add("pressing");
    this._hold = {
      el, x: ev.clientX, y: ev.clientY,
      timer: setTimeout(() => {
        this._hold = null;
        el.classList.remove("pressing");
        // The click that ends the press, however long it lasts, must not open the panel.
        this._held = true;
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(15);
        if (d.holdHeat) this._heatToggle(d.holdHeat);
        else this._toggle(d.holdToggle);
      }, HOLD_MS),
    };
  }

  _holdMove(ev) {
    const h = this._hold;
    if (h && Number.isFinite(ev.clientX) && Math.hypot(ev.clientX - h.x, ev.clientY - h.y) > 12) this._holdEnd();
  }

  _holdEnd() {
    // Released after a long press: its click follows at once, then touches count again.
    if (this._held && !this._heldTimer) this._heldTimer = setTimeout(() => { this._held = false; this._heldTimer = null; }, 400);
    if (!this._hold) return;
    clearTimeout(this._hold.timer);
    this._hold.el.classList.remove("pressing");
    this._hold = null;
  }

  // Share of its range a free information fills, or null when the range is
  // unknown: `min`/`max` of the line, else those of a number entity, else 0-100
  // for a percentage. `bar: false` keeps the line plain.
  _infoPct(i) {
    if (i.bar === false) return null;
    const st = this._st(i.entity);
    const val = this._num(i.entity);
    if (!st || val === null) return null;
    const a = st.attributes || {};
    const pick = (own, attr) => (own !== undefined && own !== null && own !== "" ? Number(own) : attr !== undefined ? Number(attr) : NaN);
    let min = pick(i.min, a.min), max = pick(i.max, a.max);
    if (a.unit_of_measurement === "%") { if (!Number.isFinite(min)) min = 0; if (!Number.isFinite(max)) max = 100; }
    if (Number.isFinite(max) && !Number.isFinite(min)) min = 0;
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return null;
    return Math.round(Math.max(0, Math.min(1, (val - min) / (max - min))) * 1000) / 10;
  }

  _toggle(eid) {
    this._call("homeassistant", this._on(eid) ? "turn_off" : "turn_on", { entity_id: eid });
  }

  _onClick(ev) {
    const el = ev.target.closest("button");
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.panel) {
      if (this._held) return;
      this._panel = this._panel === d.panel ? null : d.panel;
      this._sig = null;
      this._render();
    } else if (d.run) {
      this._call("homeassistant", "turn_on", { entity_id: d.run });
    } else if (d.sched) {
      this._schedAction(d);
    } else if (d.toggle) {
      this._toggle(d.toggle);
    } else if (d.select) {
      const dom = d.select.split(".")[0];
      this._call(dom, "select_option", { entity_id: d.select, option: d.option });
    } else if (d.preset) {
      this._call("fan", "set_preset_mode", { entity_id: d.preset, preset_mode: d.option });
    } else if (d.press) {
      const dom = d.press.split(".")[0];
      this._call(dom, "press", { entity_id: d.press });
    } else if (d.effect) {
      this._call("light", "turn_on", { entity_id: d.effect, effect: d.option });
    } else if (d.number) {
      const dom = d.number.split(".")[0];
      this._call(dom, "set_value", { entity_id: d.number, value: Number(d.value) });
    } else if (d.config) {
      if (this._open.has(d.config)) this._open.delete(d.config);
      else this._open.add(d.config);
      this._sig = null;
      this._render();
    } else if (d.num) {
      this._numStep(d.num, Number(d.delta), d.default === undefined ? undefined : Number(d.default));
    } else if (d.heatToggle) {
      this._heatToggle(d.heatToggle);
    } else if (d.heatStep) {
      this._heatStep(Number(d.heatStep));
    } else if (d.more) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: d.more }, bubbles: true, composed: true }));
    }
  }

  _numStep(eid, delta, dflt) {
    const st = this._st(eid);
    const cur = this._num(eid);
    if (!st) return;
    if (cur === null) {
      if (dflt !== undefined) this._call(eid.split(".")[0], "set_value", { entity_id: eid, value: dflt });
      return;
    }
    const min = Number(st.attributes.min ?? -Infinity), max = Number(st.attributes.max ?? Infinity);
    const decimals = (String(Math.abs(delta)).split(".")[1] || "").length;
    const next = Math.min(max, Math.max(min, Number((cur + delta).toFixed(decimals))));
    if (next !== cur) this._call(eid.split(".")[0], "set_value", { entity_id: eid, value: next });
  }

  _onChange(ev) {
    const el = ev.target;
    if (el.dataset && el.dataset.sched) {
      this._schedAction(el.dataset, el.value);
    } else if (el.dataset && el.dataset.scene && el.value) {
      if (el.dataset.kind === "effect") this._call("light", "turn_on", { entity_id: el.dataset.scene, effect: el.value });
      else this._call(el.dataset.scene.split(".")[0], "select_option", { entity_id: el.dataset.scene, option: el.value });
    } else if (el.dataset && el.dataset.bright) {
      this._call("light", "turn_on", { entity_id: el.dataset.bright, brightness_pct: Number(el.value) });
    }
  }

  _heatToggle(eid) {
    const dom = eid.split(".")[0];
    const st = this._st(eid);
    if (dom === "climate") {
      const on = st && st.state !== "off";
      const modes = (st && st.attributes.hvac_modes) || [];
      const mode = on ? "off" : modes.includes("heat") ? "heat" : modes.find((x) => x !== "off") || "heat";
      this._call("climate", "set_hvac_mode", { entity_id: eid, hvac_mode: mode });
    } else if (dom === "water_heater") {
      this._call("water_heater", st && st.state !== "off" ? "turn_off" : "turn_on", { entity_id: eid });
    } else {
      this._call("homeassistant", this._on(eid) ? "turn_off" : "turn_on", { entity_id: eid });
    }
  }

  _heatStep(delta) {
    const eid = this._config.heat_pump;
    const dom = eid.split(".")[0];
    if (dom === "climate" || dom === "water_heater") {
      const st = this._st(eid);
      const cur = Number(st && st.attributes.temperature);
      if (!Number.isFinite(cur)) return;
      const min = Number(st.attributes.min_temp ?? 5), max = Number(st.attributes.max_temp ?? 40);
      this._call(dom, "set_temperature", { entity_id: eid, temperature: Math.min(max, Math.max(min, cur + delta)) });
    } else if (this._config.heat_setpoint) {
      const sp = this._config.heat_setpoint;
      const st = this._st(sp);
      const cur = this._num(sp);
      if (cur === null) return;
      const min = Number(st.attributes.min ?? 5), max = Number(st.attributes.max ?? 40);
      this._call(sp.split(".")[0], "set_value", { entity_id: sp, value: Math.min(max, Math.max(min, cur + delta)) });
    }
  }
}

const LABELS = {
  title: "Titre",
  hub: "Centrale (pont) Vigipool",
  module: "Module affiché",
  layout: "Présentation",
  tank_alert_days: "Alerte bidon bas sous",
  trend_hour: "Tendance de température depuis",
  functions: "Fonctions personnalisées (boutons ronds)",
  infos: "Informations libres (lignes en bas de carte)",
  settings_filtration: "Réglages en plus : filtration",
  settings_heating: "Réglages en plus : chauffage",
  settings_electrolysis: "Réglages en plus : électrolyse",
  settings_light: "Réglages en plus : éclairage",
  pump: "Pompe de filtration (marche/arrêt)",
  pump_mode: "Vitesse / mode de la pompe",
  heat_pump: "Pompe à chaleur",
  heat_setpoint: "Consigne de la PAC (si la PAC est un interrupteur)",
  heat_temperature: "Température mesurée par la PAC",
  light: "Éclairage de la piscine",
  light_timer: "Minuterie de l'éclairage (minutes)",
  light_favorites: "Couleurs favorites (boutons sur la carte)",
  ph_min: "pH min", ph_max: "pH max", ph_margin: "Marge orange",
  orp_min: "Redox min", orp_max: "Redox max", orp_margin: "Marge orange",
  temp_min: "Eau min", temp_max: "Eau max", temp_margin: "Marge",
  temp_alert: "Alerte eau froide sous",
  ph: "pH", ph_setpoint: "Consigne pH", orp: "Redox", orp_setpoint: "Consigne redox", temperature: "Température de l'eau",
  gauge_ph: "Jauge pH", gauge_orp: "Jauge redox", gauge_temperature: "Jauge température",
  show_electrolyser: "Afficher l'électrolyseur", show_dosing: "Afficher le dosage", show_footer: "Afficher le pied de carte", show_auxiliaries: "Afficher les auxiliaires",
};
const HELPERS = {
  hub: "Avec plusieurs centrales : celle dont la carte affiche les modules. Vide = toutes. Les entités trouvées sont renseignées plus bas.",
  module: "Pour une carte par module (Tild VP, Oxeo VP…). Vide = tous les modules regroupés. Sans titre, la carte prend le nom du module.",
  layout: "Réduit : température, pH, redox et un bouton rond par fonction. Toucher un bouton ouvre ses réglages, un appui long le met en marche ou à l'arrêt.",
  tank_alert_days: "Jours restants au rythme actuel. 0 = pas d'alerte.",
  trend_hour: "Heure de référence de « +0,6 °C depuis ce matin » (6 = 6 h).",
  functions: "Un bouton rond par fonction : robot, volet, nage à contre-courant… Les réglages sont des entités (select, number, switch…).",
  infos: "Capteurs affichés tels quels : pression du filtre, consommation de la pompe…",
  settings_filtration: "Entités ajoutées au panneau de réglages de la filtration.",
  pump_mode: "Un select, un input_select ou un ventilateur avec préréglages. Ex. : Éco / Normal / Boost.",
  heat_pump: "Un thermostat (climate) ou un simple interrupteur.",
  light_timer: "Facultatif : nombre de minutes avant extinction (VigiBrio : détecté automatiquement).",
  light_favorites: "Les autres couleurs et séquences restent dans la liste déroulante. Vide = liste seule.",
  ph: "Renseigné par la détection, modifiable (sonde d'une autre marque…). Vide = détection automatique.",
  gauge_orp: "Automatique : la jauge n'apparaît que si la sonde existe (pas de sonde redox, pas de jauge redox).",
  temp_alert: "Pas d'alerte de température quand l'hivernage est actif.",
  temp_min: "Eau min, max et marge règlent l'étendue du thermomètre (du bleu au rouge), qui descend toujours 5 °C sous le seuil d'alerte.",
};

const STYLE = `
:host{--vp-accent:var(--vp-accent-color,#0B6FB8);--vp-heat:#EA580C;--vp-green:rgba(34,197,94,.45);--vp-orange:rgba(249,115,22,.45);--vp-red:rgba(239,68,68,.45);
  --vp-cold:rgba(37,99,235,.6);--vp-cool:rgba(56,189,248,.6);--vp-mild:rgba(250,204,21,.6);--vp-warm:rgba(249,115,22,.6);--vp-hot:rgba(220,38,38,.6);
  --vp-line:var(--divider-color,rgba(127,127,127,.2));--vp-soft:var(--secondary-background-color,rgba(127,127,127,.08));--vp-muted:var(--secondary-text-color,#64748B)}
ha-card{overflow:hidden;color:var(--primary-text-color)}
button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;text-align:inherit}
button:focus-visible,input:focus-visible{outline:2px solid var(--vp-accent);outline-offset:2px}
.head{display:flex;align-items:center;gap:14px;padding:18px 20px 14px}
.logo{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#0B6FB8,#14B3C7);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.grow{flex:1;min-width:0}
.title{font-size:19px;font-weight:700}
.sub,.small{font-size:12.5px;color:var(--vp-muted)}
.sub{display:flex;align-items:center;gap:6px;margin-top:2px}
.dot{width:7px;height:7px;border-radius:50%;background:#16A34A;display:inline-block;flex-shrink:0}
.dot.off{background:#DC2626}.dot.info{background:var(--vp-accent)}.dot.idle{background:var(--vp-muted)}
.pill{display:flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;font-size:12.5px;font-weight:600;background:var(--vp-soft);color:var(--vp-muted);white-space:nowrap}
.pill.bad{min-width:0;max-width:60%}.pill svg{flex-shrink:0}
.pill-text{overflow:hidden;text-overflow:ellipsis}
.pill.ok{background:rgba(16,185,129,.14);color:#059669}.pill.warn{background:rgba(249,115,22,.15);color:#C2410C}
.pill.bad{background:rgba(239,68,68,.14);color:#DC2626}.pill.info{background:rgba(11,111,184,.12);color:var(--vp-accent)}
.gauges{display:grid;gap:10px;padding:0 20px 16px}
.tile{display:block;width:100%;background:var(--vp-soft);border:1px solid var(--vp-line);border-radius:14px;padding:12px}
.tile.stale .tile-value,.tile.stale .track{opacity:.45}
.tile-label{font-size:12px;color:var(--vp-muted);font-weight:500}
.tile-value{display:flex;align-items:baseline;gap:4px;margin-top:4px}
.big{font-size:26px;font-weight:700;letter-spacing:-.02em}.unit{font-size:12px;color:var(--vp-muted);font-weight:500}
.track{position:relative;height:6px;border-radius:3px;margin-top:10px}
.mark{position:absolute;top:-4px;width:4px;height:14px;border-radius:2px;box-shadow:0 0 0 2px var(--card-background-color,#fff)}
.mark.temp{background:var(--primary-text-color,#0F172A)}.mark.ok{background:#15803D}.mark.warn{background:#C2410C}.mark.bad{background:#B91C1C}
.tile-hint{font-size:11.5px;color:var(--vp-muted);margin-top:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.section{border-top:1px solid var(--vp-line);padding:16px 20px}
.row{display:flex;align-items:center;justify-content:space-between}
.row.gap{gap:8px;justify-content:flex-start}.top{margin-top:12px}
.h{font-size:14.5px;font-weight:600}
.kpi{font-size:20px;font-weight:700}
.bar-label{display:flex;justify-content:space-between;font-size:12px;color:var(--vp-muted);margin-top:12px}
.bar-label b{color:var(--primary-text-color);font-weight:600}
.bar{height:8px;border-radius:4px;background:var(--vp-soft);margin-top:6px;overflow:hidden}
.fill{height:100%;border-radius:4px}.fill.accent{background:linear-gradient(90deg,#0B6FB8,#14B3C7)}
.fill.amber{background:#F59E0B}.fill.bad{background:#DC2626}
.seg{display:grid;gap:4px;background:var(--vp-soft);border-radius:12px;padding:4px;margin:14px 0 10px}
.seg button{min-height:40px;border-radius:9px;font-size:12.5px;font-weight:600;color:var(--vp-muted);text-align:center}
.seg button.on{background:var(--card-background-color,#fff);color:var(--vp-accent);box-shadow:0 1px 3px rgba(0,0,0,.15)}
.btn{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;font-size:13px;font-weight:600;border:1px solid var(--vp-line)}
.btn.primary{background:var(--vp-accent);border-color:var(--vp-accent);color:#fff}
.btn.sm{min-height:36px;padding:0 12px;font-size:12.5px;border-radius:10px}
.box{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--vp-line);border-radius:12px;padding:0 14px;min-height:44px;font-size:13px;color:var(--vp-muted)}
.box b{color:var(--primary-text-color)}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));column-gap:16px}
.eq-grid{display:grid;gap:10px;margin-top:12px}
.eq{border:1px solid var(--vp-line);border-radius:14px;padding:12px;min-width:0}
.eq .small{margin-top:6px}
.eq-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600}
.heat-text{color:#C2410C;font-weight:600}
.switch{position:relative;width:48px;height:28px;border-radius:999px;background:var(--vp-line);flex-shrink:0;transition:background .15s}
.switch span{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.switch.on{background:var(--vp-accent)}.switch.heat.on{background:var(--vp-heat)}.switch.on span{left:23px}
.chips{display:grid;gap:4px;margin-top:10px}
.chip{min-height:36px;padding:0 10px;border-radius:8px;font-size:12px;font-weight:600;border:1px solid var(--vp-line);color:var(--vp-muted);text-align:center}
.chip.on{background:rgba(11,111,184,.12);color:var(--vp-accent);border-color:rgba(11,111,184,.45)}
.chip.round{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:0 11px}
.link{all:unset;cursor:pointer}.link:focus-visible{outline:2px solid var(--vp-accent);border-radius:4px}
.swatch{width:12px;height:12px;border-radius:50%;display:inline-block;flex-shrink:0;border:1px solid var(--vp-line)}
.scenes{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.swatch.big{width:18px;height:18px}
.timer-val{text-align:center;font-size:14px}
.scene-select{flex:1;min-width:0;min-height:40px;padding:0 10px;border-radius:10px;border:1px solid var(--vp-line);background:var(--card-background-color,#fff);color:inherit;font:inherit;font-size:13.5px}
.stepper{margin-top:10px}.stepper.dim{opacity:.45}
.step{width:40px;height:40px;border-radius:10px;border:1px solid var(--vp-line);font-size:18px;text-align:center}
.big2{font-size:22px;font-weight:700}
.settings{display:grid;gap:10px;margin-top:2px}
.setting{border:1px solid var(--vp-line);border-radius:12px;padding:10px 10px 10px}
.setting-label{display:block;margin-bottom:8px}
.setting .big2{font-size:19px}
.hint{margin-top:10px}
.gear{width:36px;height:36px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:var(--vp-muted);flex-shrink:0}
.gear:hover,.gear.on{background:var(--vp-soft);color:var(--vp-accent)}
.config{margin-top:12px;padding:12px;border-radius:14px;background:var(--vp-soft)}
.config-title{font-size:12.5px;font-weight:600;margin-bottom:10px}
.config-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.config .setting{background:var(--card-background-color,#fff)}
.setting.wide{grid-column:1/-1}
.step:disabled{opacity:.4;cursor:default}
.sched .chips.days{grid-template-columns:repeat(7,minmax(0,1fr))}
.sched .chips.days .chip{padding:0}
.sched-name{font-weight:600;color:inherit}
.slot{display:flex;align-items:center;gap:8px;margin-top:8px}
.slot .time{flex:1;min-width:0;min-height:36px;padding:0 8px;border-radius:8px;border:1px solid var(--vp-line);background:var(--card-background-color,#fff);color:inherit;font:inherit;font-size:13px}
.slot .del{width:36px;height:36px;flex-shrink:0}
.sched .add{margin-top:8px}
.lbl{width:74px;flex-shrink:0}
input[type=range]{flex:1;accent-color:var(--vp-accent);height:28px;min-width:0}
.val{width:44px;text-align:right;font-size:13px}
.footer{display:flex;flex-wrap:wrap;gap:8px;padding:12px 20px 16px;border-top:1px solid var(--vp-line)}
.fchip{display:inline-flex;align-items:center;gap:6px;font-size:12px;border:1px solid var(--vp-line);border-radius:999px;padding:5px 10px;color:var(--secondary-text-color)}
.empty{display:flex;gap:14px;align-items:center;padding:20px;color:var(--vp-muted);font-size:14px;line-height:1.5}
@media (max-width:420px){.gauges{grid-template-columns:1fr!important}.eq-grid{grid-template-columns:1fr!important}}
/* reduced layout */
.r{container-type:inline-size}
@container (max-width:400px){.r-fns.many{grid-template-columns:repeat(3,minmax(0,1fr))!important}.r-temp{font-size:60px}}
:host{--r-red:#E5484D;--r-orange:#F5A524;--r-green:#3ECF8E;--r-card:var(--ha-card-background,var(--card-background-color,#fff))}
.r-hero{position:relative;background:#0C4A6E;color:#fff;padding:16px 18px 34px;overflow:hidden}
.r-hero.bare{padding-bottom:26px}
.r-wave{position:absolute;left:0;bottom:-1px;width:100%;height:100%}
.r-hero.bare .r-wave{display:none}
.r-shore{fill:var(--r-card)}
.r-top{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px}
.r-title{font-size:16px;font-weight:600;flex:0 0 auto;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.r-pill{display:flex;align-items:center;gap:7px;min-width:0;flex:0 1 auto;padding:5px 11px;border-radius:999px;background:rgba(3,20,33,.55);font-size:12.5px;font-weight:600;white-space:nowrap}
.r-pill svg{flex-shrink:0}
.r-pill.bad{background:#8F1D22}
.r-led{width:8px;height:8px;border-radius:50%;background:#94A3B8;flex-shrink:0}
.r-pill.ok .r-led{background:#4FD69C}.r-pill.warn .r-led{background:#FBBF24}.r-pill.info .r-led{background:#7DD3FC}
.r-temp{position:relative;display:block;margin:4px auto 0;text-align:center;font-size:68px;font-weight:700;line-height:1.05;letter-spacing:-.03em;color:#fff}
.r-temp.stale{opacity:.6}
.r-unit{font-size:28px;font-weight:500;letter-spacing:0;vertical-align:top;position:relative;top:9px;margin-left:5px;color:#BFE3F7}
.r-meta{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12.5px;color:#D6ECF9;margin-top:4px}
.r-trend{display:inline-flex;align-items:center;gap:5px;font-size:13.5px}
.r-gauges{display:grid;gap:8px;padding:6px 16px 0}
.r-gauge{display:block;width:100%;text-align:center;padding:6px 0 0}
.r-gauge svg{display:block;width:100%;max-width:176px;margin:0 auto}
.r-gauge.stale svg{opacity:.45}
.r-ring{fill:var(--r-card)}.r-val,.r-set{fill:var(--primary-text-color,#0F172A)}
.r-num{font-size:30px;font-weight:700;fill:var(--primary-text-color,#0F172A)}
.r-num.warn{fill:#D97706}.r-num.bad{fill:var(--r-red)}
.r-glabel{font-size:13.5px;font-weight:600;margin-top:2px}
.r-glabel span{font-weight:400;color:var(--vp-muted)}
.r-gsub{font-size:12px;color:var(--vp-muted);margin-top:2px}
.r-fns{display:grid;gap:14px 6px;padding:18px 12px 0}
.r-fn{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;text-align:center;
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
.r-dot{position:relative;width:58px;height:58px;box-sizing:border-box;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:var(--vp-soft);color:var(--vp-muted);--mdc-icon-size:26px;transition:transform .15s,background .15s,box-shadow .15s}
.r-fn.on .r-dot{background:var(--c);color:#fff}
.r-fn.idle .r-dot{border:3px solid var(--c);color:var(--c)}
.r-fn.fault .r-dot{background:#C4262D;color:#fff}
.r-fn.unavail .r-dot{background:none;border:2px dashed var(--vp-muted);opacity:.7}
.r-fn.sel .r-dot{box-shadow:0 0 0 3px var(--r-card),0 0 0 5px var(--primary-text-color,#0F172A)}
.r-fn.pressing .r-dot{transform:scale(1.12)}
.r-fn.spin .r-dot>svg{animation:r-spin 2.4s linear infinite}
@keyframes r-spin{to{transform:rotate(360deg)}}
.r-badge{position:absolute;right:-4px;top:-4px;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:var(--vp-accent);color:#fff;border:2px solid var(--r-card)}
.r-badge.bad{background:#7D1418}
.r-name{font-size:12.5px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.r-sub{font-size:12px;color:var(--vp-muted);margin-top:-4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.r-panel{margin:16px 16px 0;padding:14px;border:1px solid var(--vp-line);border-radius:16px}
.r-panel .section{border-top:0;padding:0}
.p-head{display:flex;align-items:center;gap:12px;min-height:40px}
.p-head .small{margin-top:1px}
.p-head .kpi{white-space:nowrap}
.p-ic{width:36px;height:36px;flex-shrink:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c);color:#fff;--mdc-icon-size:20px}
.p-ic svg{width:20px;height:20px}
.r-panel .switch.on{background:var(--c)}
.r-panel .fill.accent{background:var(--c)}
.r-panel input[type=range]{accent-color:var(--c)}
.r-panel .chips{gap:4px;margin-top:12px;padding:4px;border-radius:12px;background:var(--vp-soft)}
.r-panel .chip{min-height:38px;padding:0 4px;border:0;border-radius:9px;font-size:12px}
.r-panel .chip.on{background:var(--c);color:#fff}
.r-panel .row>.chip{flex:1;background:var(--vp-soft)}.r-panel .row>.chip.on{background:var(--c)}
.r-panel .chip.round{padding:0 12px;background:var(--vp-soft)}.r-panel .chip.round.on{background:var(--c)}
.r-panel .config{margin:0;padding:0;background:none}
.r-panel .config-title{display:none}
.r-panel .config-grid{display:block;margin-top:12px}
.r-panel .config-grid:empty{display:none}
.r-panel .config-grid+.config-grid{margin-top:0}
.r-panel .setting{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;padding:8px 0;border:0;border-top:1px solid var(--vp-line);border-radius:0;background:none}
.r-panel .setting.wide{display:block}
.r-panel .setting .row{gap:8px;min-height:40px}
.r-panel .setting .small{font-size:13px;color:var(--primary-text-color)}
.r-panel .setting-label{margin:0;min-width:0}
.r-panel .setting>.row{flex-shrink:0}
.r-panel .setting .big2{font-size:16px;text-align:center;white-space:nowrap}
.r-panel .setting:not(.wide) .row .big2{min-width:72px}
.p-more{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:44px;border-top:1px solid var(--vp-line);font-size:13px;font-weight:600;color:var(--vp-muted)}
.r-panel .p-more+*{margin-top:0}
.p-chev{width:8px;height:8px;margin-right:6px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-2px) rotate(45deg)}
.p-chev.open{transform:translateY(2px) rotate(225deg)}
.r-lines{display:grid;gap:8px;padding:16px}
.r-end{height:16px}
.r-line{display:block;width:100%;box-sizing:border-box;background:var(--vp-soft);border-radius:14px;padding:12px 14px}
.r-lrow{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:12.5px}
.r-lrow b{font-weight:600;white-space:nowrap}
.r-lrow span{color:var(--vp-muted);text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.r-line.alert b{color:var(--r-red)}
.r-line .bar{display:block;height:6px;margin-top:9px;background:var(--vp-line)}
.r-line .fill{display:block}
@media (prefers-reduced-motion:reduce){.r-dot{transition:none}.r-fn.spin .r-dot>svg{animation:none}}
`;

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

const EDITOR_STYLE = `
.detect{display:flex;align-items:center;gap:12px;margin:16px 0}
.detect button{font:inherit;font-size:14px;font-weight:500;cursor:pointer;flex-shrink:0;min-height:40px;padding:0 16px;border-radius:10px;
  border:1px solid var(--primary-color,#0B6FB8);background:none;color:var(--primary-color,#0B6FB8)}
.detect button:focus-visible{outline:2px solid var(--primary-color,#0B6FB8);outline-offset:2px}
.note{font-size:12.5px;line-height:1.4;color:var(--secondary-text-color,#64748B)}
`;
const DETECT_NOTE = "Remplit les champs vides avec les entités Vigipool trouvées. Chaque champ reste modifiable.";

// ha-form is only loaded once a core editor needed it.
async function loadHaForm() {
  if (customElements.get("ha-form")) return;
  try {
    if (!customElements.get("hui-button-card") && window.loadCardHelpers) {
      (await window.loadCardHelpers()).createCardElement({ type: "button", entity: "sun.sun" });
      await customElements.whenDefined("hui-button-card");
    }
    const button = customElements.get("hui-button-card");
    if (button && button.getConfigElement) await button.getConfigElement();
  } catch (err) { /* the forms show up as soon as Home Assistant loads ha-form */ }
}

// Same options as getConfigForm(), plus the detection: the entities found are
// written in the options when the centrale or the module changes, or on demand.
class VigipoolCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._sync();
  }

  set hass(hass) {
    this._hass = hass;
    this._sync();
  }

  connectedCallback() {
    if (this._forms) return;
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${EDITOR_STYLE}</style><ha-form></ha-form>
      <div class="detect"><button type="button">Détecter les entités</button><div class="note" role="status">${DETECT_NOTE}</div></div>
      <ha-form></ha-form>`;
    const { schema, computeLabel, computeHelper } = VigipoolCard.getConfigForm();
    const head = ["title", "hub", "module", "layout"];
    const parts = [schema.filter((s) => head.includes(s.name)), schema.filter((s) => !head.includes(s.name))];
    this._forms = [...root.querySelectorAll("ha-form")];
    this._forms.forEach((form, i) => {
      form.schema = parts[i];
      form.computeLabel = computeLabel;
      form.computeHelper = computeHelper;
      form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        this._changed(ev.detail.value);
      });
    });
    this._note = root.querySelector(".note");
    root.querySelector("button").addEventListener("click", () => this._detect());
    loadHaForm();
    this._sync();
  }

  _sync() {
    if (!this._forms || !this._config) return;
    for (const form of this._forms) {
      form.hass = this._hass;
      form.data = this._config;
    }
  }

  _changed(next) {
    const before = this._config || {};
    const scope = (c) => `${c.hub || ""}|${c.module || ""}`;
    const config = this._hass && scope(before) !== scope(next) ? refill(this._hass, before, next) : { ...next };
    this._note.textContent = DETECT_NOTE;
    this._emit(config);
  }

  _detect() {
    if (!this._hass || !this._config) return;
    const [config, count] = fillEmpty(this._hass, this._config);
    this._note.textContent = count ? `${count} champ${count > 1 ? "s" : ""} rempli${count > 1 ? "s" : ""}. Vérifiez-les plus bas.`
      : Object.keys(detect(this._hass, config.hub, config.module)).length ? "Rien à ajouter : les champs détectables sont déjà remplis."
      : "Aucune entité Vigipool Local trouvée pour ce choix.";
    if (count) this._emit(config);
  }

  _emit(config) {
    this._config = config;
    this._sync();
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
}

if (!customElements.get("vigipool-card-editor")) customElements.define("vigipool-card-editor", VigipoolCardEditor);
if (!customElements.get("vigipool-card")) customElements.define("vigipool-card", VigipoolCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "vigipool-card")) {
  window.customCards.push({
    type: "vigipool-card",
    name: "Vigipool",
    description: "Piscine Vigipool : pH, redox, électrolyseur, dosage, filtration, PAC et éclairage.",
    preview: true,
    documentationURL: "https://github.com/Geosr600/ha-vigipool-card",
  });
}
console.info(`%c VIGIPOOL-CARD %c ${VERSION} `, "background:#0B6FB8;color:#fff;font-weight:700", "background:#14B3C7;color:#fff");

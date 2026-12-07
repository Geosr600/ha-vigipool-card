/*
 * Vigipool Card — Lovelace card for the "Vigipool Local" integration.
 * https://github.com/Geosr600/ha-vigipool-card  (MIT)
 *
 * No build step, no dependency. Entities of the integration are found
 * automatically (device model + translation_key); every one can be
 * overridden in the card options, and non-Vigipool devices (filtration pump,
 * heat pump, light) are picked in the editor.
 */

const VERSION = "0.14.0";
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
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  fan: '<circle cx="12" cy="12" r="3"/><path d="M12 9c0-4 2-6 5-6M15 12c4 0 6 2 6 5M12 15c0 4-2 6-5 6M9 12c-4 0-6-2-6-5"/>',
  heat: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  wave: '<path d="M2 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  snow: '<path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5 4.9 17.5"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/>',
  cover: '<path d="M3 7h18M3 12h18M3 17h18"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5H7z"/>',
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
    return 10;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
      this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
    }
    this._render();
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
    const sig = this._signature(view.ids);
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
        if (!onlyMaxDose) v.faults.push(`Défaut ${model}${detail}`);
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
    return v;
  }

  // An entity picked in the options that is not a Vigipool Local one (probe of
  // another brand): it does not depend on the Vigipool flow.
  _foreign(eid) {
    if (!eid) return false;
    const ent = this._hass.entities && this._hass.entities[eid];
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
    // Only fresh pH / redox measures count. The water temperature raises a
    // single alert, when the water gets cold outside wintering, even without
    // flow (the last measure is then the best one available).
    const live = gauges.filter((g) => !g.stale && g.level !== "none");
    const chem = live.filter((g) => g.role !== "temperature");
    const alerts = [...v.faults];
    if (chem.some((g) => g.level === "bad")) alerts.push("Mesure hors plage");
    const cold = this._cfg("temp_alert", 15);
    const water = this._num(v.temp);
    if (!v.winterOn && water !== null && water < cold) {
      alerts.push(`Eau sous ${this._fmt(cold, Number.isInteger(cold) ? 0 : 1)} °C`);
    }
    let pill;
    if (alerts.length) pill = `<div class="pill bad" title="${esc(alerts.join(" · "))}">${icon("alert", 14)}<span class="pill-text">${esc(alerts[0])}</span>${alerts.length > 1 ? ` +${alerts.length - 1}` : ""}</div>`;
    else if (v.winterOn) pill = `<div class="pill info">${icon("snow", 14)}Hivernage</div>`;
    else if (chem.some((g) => g.level === "warn")) pill = `<div class="pill warn">À surveiller</div>`;
    else if (live.length) pill = `<div class="pill ok">Eau équilibrée</div>`;
    else if (gauges.some((g) => g.stale)) pill = `<div class="pill">Pas de débit</div>`;
    else pill = `<div class="pill">En attente des mesures</div>`;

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
    const left = this._num(d.tank_remaining);
    const cap = tank ? Number(tank.attributes.capacity) : NaN;
    const tankPct = left !== null && cap > 0 ? Math.min(100, (left / cap) * 100) : null;
    const days = tank && tank.attributes.days_left;
    const product = d.title === "Régulation pH" ? "pH−" : "chlore";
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

  _equipment(v) {
    if (!v.pump && !v.pumpMode && !v.heat) return "";
    const tiles = [];
    if (v.pump || v.pumpMode) {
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
      const name = continuous ? (on ? "En marche" : "Arrêtée") + (forced ? " · marche continue" : "")
        : v.pump ? (this._st(v.pump)?.attributes.friendly_name || "Pompe") : v.pumpState && !on ? "Filtration arrêtée" : "Filtration";
      tiles.push(`
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("fan", 18, "var(--vp-accent)")}Pompe</div>
            ${v.pump ? `<button class="switch ${forced ? "on" : ""}" role="switch" aria-checked="${forced}" aria-label="${continuous ? "Marche continue de la filtration" : "Pompe de filtration"}" title="${continuous ? "Marche continue" : ""}" data-toggle="${esc(v.pump)}"><span></span></button>` : ""}</div>
          <div class="small">${esc(name)}${current ? " · " + esc(current) : on || !v.pump || continuous ? "" : " · arrêtée"}</div>
          ${options.length ? `<div class="chips" style="grid-template-columns:repeat(${Math.min(options.length, 3)},minmax(0,1fr))">${options.map((o) =>
            `<button class="chip ${o === current && on ? "on" : ""}" aria-pressed="${o === current}" data-${kind === "fan" ? "preset" : "select"}="${esc(v.pumpMode)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
        </div>`);
    }
    if (v.heat) {
      const st = this._st(v.heat);
      const dom = v.heat.split(".")[0];
      const isClimate = dom === "climate" || dom === "water_heater";
      const on = isClimate ? !!st && st.state !== "off" && !UNAVAILABLE.has(st.state) : this._on(v.heat);
      const target = isClimate ? (st ? Number(st.attributes.temperature) : null) : this._num(v.heatSet);
      const water = this._num(v.heatTemp) ?? (isClimate && st ? Number(st.attributes.current_temperature) : null) ?? this._num(v.temp);
      const heating = isClimate ? st && (st.attributes.hvac_action === "heating" || st.state === "heat" && water !== null && target && water < target) : on;
      const status = !on ? "Arrêtée" : `${heating && (target === null || water === null || water < target) ? "En chauffe" : "Consigne atteinte"}${water !== null && Number.isFinite(water) ? " · eau " + this._fmt(water, 1) + " °C" : ""}`;
      const canSet = isClimate || v.heatSet;
      tiles.push(`
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("heat", 18, "var(--vp-heat)")}Pompe à chaleur</div>
            <button class="switch heat ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="Pompe à chaleur" data-heat-toggle="${esc(v.heat)}"><span></span></button></div>
          <div class="small ${on ? "heat-text" : ""}">${status}</div>
          ${canSet ? `<div class="row stepper ${on ? "" : "dim"}">
            <button class="step" aria-label="Baisser la consigne" data-heat-step="-0.5" ${on ? "" : "disabled"}>−</button>
            <span class="big2">${target === null || !Number.isFinite(target) ? "—" : this._fmt(target, 1) + " °C"}</span>
            <button class="step" aria-label="Monter la consigne" data-heat-step="0.5" ${on ? "" : "disabled"}>+</button>
          </div>` : ""}
        </div>`);
    }
    return `<div class="section"><div class="row"><div class="h">Filtration &amp; chauffage</div>${this._schedGear(v.filtSched, "sched_filt", "Programmes de filtration")}</div>
      ${this._open.has("sched_filt") ? this._schedPanel(v.filtSched, "Programmes de filtration", true) : ""}
      <div class="eq-grid" style="grid-template-columns:repeat(${tiles.length},minmax(0,1fr))">${tiles.join("")}</div></div>`;
  }

  _lightHtml(v) {
    const st = this._st(v.light);
    const modeSt = this._st(v.lightMode);
    const modes = (modeSt && modeSt.attributes.options) || [];
    const mode = modeSt && !UNAVAILABLE.has(modeSt.state) ? modeSt.state : null;
    const on = v.light ? this._on(v.light) : v.lightState ? this._on(v.lightState) : !!mode && !/^off$/i.test(mode);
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
        <div class="row">
          <div><div class="h">Éclairage</div><div class="small">${esc(label)}</div></div>
          ${v.light ? `<button class="switch ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="Éclairage de la piscine" data-toggle="${esc(v.light)}"><span></span></button>` : ""}
        </div>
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

  _auxHtml(v) {
    const tiles = v.aux.map(({ ctrl, state }) => {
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
      const opts = dom === "select" ? (st && st.attributes.options) || [] : [];
      return `
        <div class="eq">
          <div class="row"><div class="eq-title">${icon("bolt", 18, on ? "var(--vp-accent)" : "currentColor")}<button class="link" data-more="${esc(ctrl)}">${esc(name)}</button></div>
            ${dom === "switch" ? `<button class="switch ${this._on(ctrl) ? "on" : ""}" role="switch" aria-checked="${this._on(ctrl)}" aria-label="${esc(name)}" data-toggle="${esc(ctrl)}"><span></span></button>` : ""}</div>
          <div class="small">${esc(status || (st ? "Mode " + st.state : "—"))}</div>
          ${opts.length ? `<div class="chips" style="grid-template-columns:repeat(${Math.min(opts.length, 4)},minmax(0,1fr))">${opts.map((o) =>
            `<button class="chip ${o === st.state ? "on" : ""}" aria-pressed="${o === st.state}" data-select="${esc(ctrl)}" data-option="${esc(o)}">${esc(o)}</button>`).join("")}</div>` : ""}
        </div>`;
    });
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

  /* ----------------------------- actions ----------------------------- */

  _call(domain, service, data) {
    return this._hass.callService(domain, service, data);
  }

  _onClick(ev) {
    const el = ev.target.closest("button");
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.sched) {
      this._schedAction(d);
    } else if (d.toggle) {
      const on = this._on(d.toggle);
      this._call("homeassistant", on ? "turn_off" : "turn_on", { entity_id: d.toggle });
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
    const head = ["title", "hub", "module"];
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

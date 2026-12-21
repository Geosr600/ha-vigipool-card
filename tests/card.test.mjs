// DOM tests for vigipool-card with a fake `hass` mirroring a real install
// (Phileo VP + Zelia VP + Antea OX, Aquagem pump, heat pump, pool light).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const SRC = readFileSync(new URL("../src/vigipool-card.js", import.meta.url), "utf8");

function setup() {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  const w = dom.window;
  w.console.info = () => {};
  w.eval(SRC);
  return w;
}

function makeHass(overrides = {}) {
  const calls = [];
  const devices = {
    d1: { model: "Phileo VP" }, d2: { model: "Zelia VP" }, d3: { model: "Antea OX" },
  };
  const ent = (eid, device_id, key) => [eid, { entity_id: eid, device_id, platform: "vigipool_local", translation_key: key }];
  const entities = Object.fromEntries([
    ent("sensor.ph", "d1", "ph"), ent("number.ph_sp", "d1", "ph_setpoint"),
    ent("binary_sensor.inject", "d1", "inject_on"), ent("sensor.vol24", "d1", "vol_24h"),
    ent("number.volmax", "d1", "vol_max_24h"), ent("number.volbac", "d1", "vol_bac"),
    ent("sensor.tank", "d1", "tank_remaining"), ent("button.refill", "d1", "tank_refilled"),
    ent("binary_sensor.maxdose", "d1", "max_dose_reached"), ent("binary_sensor.phileo_fault", "d1", "fault"),
    ent("sensor.phileo_rssi", "d1", "rssi"),
    ent("sensor.temp", "d2", "water_temp"), ent("sensor.cond", "d2", "conductivity"),
    ent("sensor.prod", "d2", "prod_chlore"), ent("sensor.prod_state", "d2", "prod_state"),
    ent("sensor.done", "d2", "duration_done"), ent("sensor.target", "d2", "duration_target"),
    ent("select.mode", "d2", "mode_ely"), ent("switch.choc", "d2", "mode_choc"),
    ent("number.power", "d2", "power_ely"), ent("number.duration_theo", "d2", "duration_theo"),
    ent("number.zelia_orp", "d2", "consigne_orp"), ent("number.choc_duration", "d2", "choc_duration"),
    ent("number.temp_min", "d2", "temp_min_off"), ent("sensor.volt", "d2", "voltage"), ent("sensor.amp", "d2", "current"), ent("select.hardness", "d2", "water_hardness"), ent("binary_sensor.zelia_fault", "d2", "fault"),
    ent("switch.zelia_winter", "d2", "winter_mode"), ent("binary_sensor.cover", "d2", "cover"),
    ent("sensor.orp", "d3", "orp"), ent("binary_sensor.flow", "d3", "flow_on"),
  ]);
  const s = (state, attributes = {}) => ({ state: String(state), attributes });
  const states = {
    "sensor.ph": s(7.28), "number.ph_sp": s(7.2), "binary_sensor.inject": s("on"),
    "sensor.vol24": s(0.28), "number.volmax": s(0.4, { min: 0, max: 3, step: 0.1 }), "number.volbac": s(20, { min: 1, max: 60, step: 1 }),
    "sensor.tank": s(14, { capacity: 20, days_left: 47 }), "button.refill": s("unknown"),
    "binary_sensor.maxdose": s("off"), "binary_sensor.phileo_fault": s("off"), "sensor.phileo_rssi": s(-49),
    "sensor.temp": s(28.5), "sensor.cond": s(4.1), "sensor.prod": s(18), "sensor.prod_state": s("Production"),
    "sensor.done": s(192), "sensor.target": s(480),
    "select.mode": s("Auto", { options: ["Arrêt", "Programmé", "Auto", "Régulé"] }),
    "switch.choc": s("off"), "number.power": s(100, { min: 0, max: 100, step: 1 }),
    "number.duration_theo": s(8, { min: 1, max: 24, step: 1 }), "number.zelia_orp": s(700, { min: 500, max: 800, step: 10 }),
    "number.choc_duration": s(24, { min: 1, max: 24, step: 1 }),
    "sensor.volt": s(23), "sensor.amp": s(3.2),
    "number.temp_min": s(15, { min: 10, max: 25, step: 0.5 }),
    "select.hardness": s("Plutôt dure", { options: ["Très douce", "Douce", "Plutôt douce", "Plutôt dure", "Dure", "Très dure"] }), "binary_sensor.zelia_fault": s("off"),
    "switch.zelia_winter": s("off"), "binary_sensor.cover": s("off"),
    "sensor.orp": s(702), "binary_sensor.flow": s("on"),
    "switch.aquagem": s("on", { friendly_name: "Aquagem InverPro" }),
    "select.aquagem_speed": s("Normal", { options: ["Éco", "Normal", "Boost"] }),
    "climate.pac": s("heat", { hvac_modes: ["off", "heat"], temperature: 29, current_temperature: 28.5, hvac_action: "heating", min_temp: 15, max_temp: 35 }),
    "light.piscine": s("on", { brightness: 204, supported_color_modes: ["rgb"], effect_list: ["Blanc", "Lagon", "Émeraude", "Arc-en-ciel"], effect: "Lagon" }),
    "number.light_timer": s(120),
    ...overrides,
  };
  return {
    calls, devices, entities, states, language: "fr", locale: { language: "fr" },
    callService: (domain, service, data) => { calls.push(JSON.parse(JSON.stringify([domain, service, data]))); return Promise.resolve(); },
  };
}

function mount(w, config, hass) {
  const card = w.document.createElement("vigipool-card");
  card.setConfig(config);
  w.document.body.appendChild(card);
  card.hass = hass;
  return card;
}

const CONFIG = {
  title: "Piscine", pump: "switch.aquagem", pump_mode: "select.aquagem_speed",
  heat_pump: "climate.pac", light: "light.piscine", light_timer: "number.light_timer",
};

test("auto-discovers Vigipool modules and renders every section", () => {
  const w = setup();
  const hass = makeHass();
  const card = mount(w, CONFIG, hass);
  const text = card.shadowRoot.textContent.replace(/\s+/g, " ");
  for (const s of ["Piscine", "Eau équilibrée", "7,28", "Consigne 7,20", "702", "28,5", "Conductivité 4,1",
    "Électrolyseur", "18 g/h", "3 h 12 / 8 h 00", "Régulé", "Lancer un choc", "100 %",
    "Régulation pH", "Injection en cours", "0,28 / 0,40 L", "14,0 / 20 L", "Environ 47 jours",
    "Bidon remplacé", "Filtration & chauffage", "Aquagem InverPro · Normal", "En chauffe · eau 28,5 °C", "29,0 °C",
    "Éclairage", "Allumé · Lagon · 80 %", "s'éteint dans 2 h", "Débit OK", "Wi-Fi -49 dBm", "Couverture ouverte"]) {
    assert.ok(text.includes(s), `missing: ${s}`);
  }
  // three gauges: pH and redox in the green zone, water on the thermometer
  assert.equal(card.shadowRoot.querySelectorAll(".tile").length, 3);
  assert.equal(card.shadowRoot.querySelectorAll(".mark.ok").length, 2);
  assert.equal(card.shadowRoot.querySelectorAll(".mark.temp").length, 1);
});

test("zones: orange then red outside the ideal range, alert pill", () => {
  const w = setup();
  const hass = makeHass({ "sensor.ph": { state: "7.5", attributes: {} }, "sensor.orp": { state: "560", attributes: {} } });
  const card = mount(w, CONFIG, hass);
  assert.ok(card.shadowRoot.querySelector(".mark.warn"), "pH 7.5 should be orange");
  assert.ok(card.shadowRoot.querySelector(".mark.bad"), "ORP 560 should be red");
  assert.match(card.shadowRoot.querySelector(".pill.bad").textContent, /Mesure hors plage/);
});

test("faults and max dose surface in the header", () => {
  const w = setup();
  const hass = makeHass({ "binary_sensor.maxdose": { state: "on", attributes: {} } });
  const card = mount(w, CONFIG, hass);
  assert.match(card.shadowRoot.querySelector(".pill.bad").textContent, /Dose max atteinte/);
});

test("controls call the right services", () => {
  const w = setup();
  const hass = makeHass();
  const card = mount(w, CONFIG, hass);
  const q = (sel) => card.shadowRoot.querySelector(sel);
  q('[data-select="select.mode"][data-option="Régulé"]').click();
  q('[data-toggle="switch.choc"]').click();
  q('[data-press="button.refill"]').click();
  q('[data-toggle="switch.aquagem"]').click();
  q('[data-select="select.aquagem_speed"][data-option="Boost"]').click();
  q('[data-heat-toggle="climate.pac"]').click();
  q('[data-heat-step="0.5"]').click();
  const scene = q('select[data-scene="light.piscine"]');
  assert.equal(scene.value, "Lagon");
  scene.value = "Émeraude";
  scene.dispatchEvent(new w.Event("change", { bubbles: true }));
  q('[data-number="number.light_timer"][data-value="240"]').click();
  const range = q('input[data-bright="light.piscine"]');
  range.value = "50";
  range.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.deepEqual(hass.calls, [
    ["select", "select_option", { entity_id: "select.mode", option: "Régulé" }],
    ["homeassistant", "turn_on", { entity_id: "switch.choc" }],
    ["button", "press", { entity_id: "button.refill" }],
    ["homeassistant", "turn_off", { entity_id: "switch.aquagem" }],
    ["select", "select_option", { entity_id: "select.aquagem_speed", option: "Boost" }],
    ["climate", "set_hvac_mode", { entity_id: "climate.pac", hvac_mode: "off" }],
    ["climate", "set_temperature", { entity_id: "climate.pac", temperature: 29.5 }],
    ["light", "turn_on", { entity_id: "light.piscine", effect: "Émeraude" }],
    ["number", "set_value", { entity_id: "number.light_timer", value: 240 }],
    ["light", "turn_on", { entity_id: "light.piscine", brightness_pct: 50 }],
  ]);
});

test("heat pump as a plain switch + setpoint number", () => {
  const w = setup();
  const hass = makeHass({
    "switch.pac": { state: "off", attributes: {} },
    "input_number.pac_sp": { state: "28", attributes: { min: 15, max: 35 } },
  });
  const card = mount(w, { ...CONFIG, heat_pump: "switch.pac", heat_setpoint: "input_number.pac_sp" }, hass);
  const text = card.shadowRoot.textContent;
  assert.match(text, /Arrêtée/);
  assert.ok(card.shadowRoot.querySelector('[data-heat-step="0.5"]').disabled);
  card.shadowRoot.querySelector('[data-heat-toggle="switch.pac"]').click();
  assert.deepEqual(hass.calls.at(-1), ["homeassistant", "turn_on", { entity_id: "switch.pac" }]);
});

test("unconfigured optional sections are hidden; empty state without the integration", () => {
  const w = setup();
  const card = mount(w, { title: "Piscine" }, makeHass());
  const text = card.shadowRoot.textContent;
  assert.ok(!text.includes("Filtration & chauffage"));
  assert.ok(!text.includes("Éclairage"));
  const bare = makeHass();
  bare.entities = {};
  const card2 = mount(w, {}, bare);
  assert.match(card2.shadowRoot.textContent, /Aucun module/);
});

test("pending tank capacity and unavailable values do not break rendering", () => {
  const w = setup();
  const hass = makeHass({
    "sensor.tank": { state: "unknown", attributes: { capacity: null } },
    "sensor.ph": { state: "unknown", attributes: {} },
  });
  const card = mount(w, CONFIG, hass);
  const text = card.shadowRoot.textContent;
  assert.match(text, /Réglez le volume du bidon/);
  assert.match(text, /—/);
});

test("user-supplied names are escaped", () => {
  const w = setup();
  const hass = makeHass();
  const card = mount(w, { ...CONFIG, title: '<img src=x onerror="alert(1)">' }, hass);
  assert.equal(card.shadowRoot.querySelector("img"), null);
});

test("editor schema is exposed", () => {
  const w = setup();
  const form = w.customElements.get("vigipool-card").getConfigForm();
  assert.ok(Array.isArray(form.schema));
  assert.equal(form.computeLabel({ name: "heat_pump" }), "Pompe à chaleur");
  assert.ok(w.customCards.some((c) => c.type === "vigipool-card"));
});


test("electrolyser subtitle: model · state · power · voltage · current, no summary line", () => {
  const w = setup();
  const text = (card) => card.shadowRoot.textContent.replace(/\s+/g, " ");
  const mode = (state) => ({ "select.mode": { state, attributes: { options: ["Arrêt", "Programmé", "Auto", "Régulé"] } } });

  let card = mount(w, CONFIG, makeHass());
  assert.match(text(card), /Zelia VP · Production · 100 % · 23 V · 3,2 A/);
  card = mount(w, CONFIG, makeHass({ "sensor.prod_state": { state: "Arrêt", attributes: {} } }));
  assert.match(text(card), /Zelia VP · Arrêt · 100 % · 23 V · 3,2 A/);

  for (const m of ["Arrêt", "Auto", "Régulé"]) {
    card = mount(w, CONFIG, makeHass(mode(m)));
    assert.doesNotMatch(text(card), /Pilotée par le redox|Électrolyse à l'arrêt|Durée 8 h · puissance/);
    assert.equal(card.shadowRoot.querySelectorAll(".setting").length, 0);
  }
  assert.doesNotMatch(text(mount(w, CONFIG, makeHass(mode("Régulé")))), /Production du jour/);

  const hass = makeHass({ "switch.choc": { state: "on", attributes: {} } });
  card = mount(w, CONFIG, hass);
  assert.match(text(card), /Zelia VP · Chloration choc · 100 %/);
  assert.match(text(card), /Arrêter le choc/);
  card.shadowRoot.querySelector('[data-toggle="switch.choc"]').click();
  assert.deepEqual(hass.calls.at(-1), ["homeassistant", "turn_off", { entity_id: "switch.choc" }]);
});

test("⚙ buttons open the settings of the electrolyser and the pH regulation", () => {
  const w = setup();
  const hass = makeHass({ "number.volbac": { state: "unknown", attributes: { min: 1, max: 60 } } });
  const card = mount(w, CONFIG, hass);
  const root = card.shadowRoot;
  const text = () => root.textContent.replace(/\s+/g, " ");
  assert.equal(root.querySelectorAll(".config").length, 0, "closed by default");

  // Electrolyser panel
  root.querySelector('[data-config="ely"]').click();
  assert.equal(root.querySelector('[data-config="ely"]').getAttribute("aria-expanded"), "true");
  for (const s of ["Réglages de l'électrolyseur", "Durée de production − 8 h", "Consigne redox (mode Régulé) − 700 mV",
    "Durée du choc − 24 h", "Arrêt sous − 15,0 °C", "Dureté de l'eau", "Plutôt dure"]) {
    assert.ok(text().includes(s), `missing: ${s}`);
  }
  root.querySelector('.config [data-num="number.temp_min"][data-delta="0.5"]').click();
  root.querySelector('.config [data-select="select.hardness"][data-option="Très dure"]').click();

  // pH regulation panel; tank size unset -> "à régler", + sets the default 20 L
  root.querySelector('[data-config="dose_Phileo VP"]').click();
  assert.match(text(), /Consigne pH − 7,20 \+/);
  assert.match(text(), /Dose max par jour − 0,4 L \+/);
  assert.match(text(), /Volume du bidon \(neuf\) − à régler \+/);
  root.querySelector('[data-num="number.ph_sp"][data-delta="0.05"]').click();
  root.querySelector('[data-num="number.volmax"][data-delta="-0.1"]').click();
  root.querySelector('[data-num="number.volbac"][data-delta="0.5"]').click();

  assert.deepEqual(hass.calls, [
    ["number", "set_value", { entity_id: "number.temp_min", value: 15.5 }],
    ["select", "select_option", { entity_id: "select.hardness", option: "Très dure" }],
    ["number", "set_value", { entity_id: "number.ph_sp", value: 7.25 }],
    ["number", "set_value", { entity_id: "number.volmax", value: 0.3 }],
    ["number", "set_value", { entity_id: "number.volbac", value: 20 }],
  ]);

  // panels stay open across state updates, and close again
  card.hass = makeHass();
  assert.equal(root.querySelectorAll(".config").length, 2);
  root.querySelector('[data-config="ely"]').click();
  assert.equal(root.querySelectorAll(".config").length, 1);
});

const st = (state, attributes = {}) => ({ state: String(state), attributes });
const pill = (card) => card.shadowRoot.querySelector(".pill").textContent.replace(/\s+/g, " ").trim();

test("no flow: last measures are dimmed, labelled and raise no alert", () => {
  const w = setup();
  const hass = makeHass({ "binary_sensor.flow": st("off"), "sensor.orp": st(560) });
  const card = mount(w, CONFIG, hass);
  const tiles = [...card.shadowRoot.querySelectorAll(".tile")];
  assert.equal(tiles.filter((t) => t.classList.contains("stale")).length, 3);
  for (const t of tiles) assert.match(t.querySelector(".tile-hint").textContent, /^Dernière mesure$/);
  assert.equal(pill(card), "Pas de débit");

  // A measure picked by the user (another brand) does not depend on the Vigipool flow
  hass.states["sensor.autre_orp"] = st(560);
  const card2 = mount(w, { ...CONFIG, orp: "sensor.autre_orp" }, hass);
  assert.equal(card2.shadowRoot.querySelectorAll(".tile.stale").length, 2);
  assert.match(pill(card2), /Mesure hors plage/);

  // A Vigipool Local entity written in the options (editor detection) still depends on it
  const card3 = mount(w, { ...CONFIG, orp: "sensor.orp", ph: "sensor.ph" }, hass);
  assert.equal(card3.shadowRoot.querySelectorAll(".tile.stale").length, 3);
  assert.equal(pill(card3), "Pas de débit");
});

test("water temperature: alert only when cold, never while wintering", () => {
  const w = setup();
  // Outside the comfort range but not cold: no alert, no warning
  assert.equal(pill(mount(w, CONFIG, makeHass({ "sensor.temp": st(18) }))), "Eau équilibrée");
  assert.equal(pill(mount(w, CONFIG, makeHass({ "sensor.temp": st(34) }))), "Eau équilibrée");
  assert.match(pill(mount(w, CONFIG, makeHass({ "sensor.temp": st(14.5) }))), /Eau sous 15 °C/);
  assert.match(pill(mount(w, { ...CONFIG, temp_alert: 12.5 }, makeHass({ "sensor.temp": st(12) }))), /Eau sous 12,5 °C/);
  assert.equal(pill(mount(w, { ...CONFIG, temp_alert: 12.5 }, makeHass({ "sensor.temp": st(14) }))), "Eau équilibrée");

  // The cold alert stays without flow, on the last measure
  const noFlow = mount(w, CONFIG, makeHass({ "sensor.temp": st(9), "binary_sensor.flow": st("off") }));
  assert.match(pill(noFlow), /Eau sous 15 °C/);
  assert.equal(noFlow.shadowRoot.querySelectorAll(".tile.stale").length, 3);

  // Thermometer: blue to red, no green / orange / red zone, neutral mark
  for (const t of [6, 28.5, 38]) {
    const tile = mount(w, CONFIG, makeHass({ "sensor.temp": st(t) })).shadowRoot.querySelectorAll(".tile")[2];
    assert.match(tile.querySelector(".track").getAttribute("style"), /--vp-cold.*--vp-hot/);
    assert.doesNotMatch(tile.querySelector(".track").getAttribute("style"), /--vp-green/);
    assert.equal(tile.querySelectorAll(".mark.temp").length, 1);
    assert.equal(tile.querySelectorAll(".mark.bad,.mark.warn,.mark.ok").length, 0);
  }

  const winter = makeHass({ "sensor.temp": st(6), "switch.zelia_winter": st("on") });
  const card = mount(w, CONFIG, winter);
  assert.equal(pill(card), "Hivernage");
  assert.match(card.shadowRoot.textContent, /Hivernage activé/);
  // A real problem still wins over the wintering label
  winter.states["sensor.ph"] = st(8.2);
  assert.match(pill(mount(w, CONFIG, winter)), /Mesure hors plage/);
});

test("fault detail comes from the error sensor; max dose is not doubled", () => {
  const w = setup();
  const withError = (extra) => {
    const hass = makeHass(extra);
    hass.entities["sensor.zelia_error"] = { entity_id: "sensor.zelia_error", device_id: "d2", platform: "vigipool_local", translation_key: "error" };
    hass.entities["sensor.phileo_error"] = { entity_id: "sensor.phileo_error", device_id: "d1", platform: "vigipool_local", translation_key: "error" };
    return hass;
  };
  let card = mount(w, CONFIG, withError({ "binary_sensor.zelia_fault": st("on"), "sensor.zelia_error": st("E3+E5", { bits: [3, 5] }) }));
  assert.match(pill(card), /^Défaut Zelia VP : E3\+E5$/);

  card = mount(w, CONFIG, withError({
    "binary_sensor.phileo_fault": st("on"), "binary_sensor.maxdose": st("on"),
    "sensor.phileo_error": st("dose max journalière atteinte (E24)", { bits: [31] }),
  }));
  assert.equal(pill(card), "Dose max atteinte");

  // No error sensor (older integration): plain message
  card = mount(w, CONFIG, makeHass({ "binary_sensor.zelia_fault": st("on") }));
  assert.equal(pill(card), "Défaut Zelia VP");
});

test("registries are scanned once, and updates keep the existing elements", () => {
  const w = setup();
  const hass = makeHass();
  let scans = 0;
  const entities = hass.entities;
  Object.defineProperty(hass, "entities", { get() { scans++; return entities; } });
  const card = mount(w, CONFIG, hass);
  const root = card.shadowRoot;
  const toggle = root.querySelector('[data-toggle="switch.aquagem"]');
  const tile = root.querySelector(".tile");
  const before = scans;

  const next = { ...hass, states: { ...hass.states, "switch.aquagem": st("off", { friendly_name: "Aquagem InverPro" }), "sensor.ph": st(7.31) } };
  Object.defineProperty(next, "entities", { get() { scans++; return entities; } });
  card.hass = next;
  // one identity check, no new walk through the registry
  assert.ok(scans - before <= 2, `registry read ${scans - before} times`);
  assert.equal(root.querySelector('[data-toggle="switch.aquagem"]'), toggle, "same element, so the transition plays");
  assert.ok(!toggle.classList.contains("on"));
  assert.equal(root.querySelector(".tile"), tile);
  assert.match(tile.textContent, /7,31/);

  // a new registry object triggers a rescan
  const renamed = { ...next, entities: { ...entities } };
  delete renamed.entities["sensor.cond"];
  card.hass = renamed;
  assert.doesNotMatch(root.textContent, /Conductivité/);

  // sections can disappear and come back without leftovers
  card.setConfig({ title: "Piscine" });
  assert.ok(!root.textContent.includes("Éclairage"));
  card.setConfig(CONFIG);
  assert.equal(root.querySelectorAll('[data-toggle="light.piscine"]').length, 1);
  assert.equal(root.querySelectorAll("ha-card").length, 1);
});

test("a focused slider is not overwritten by a state update", () => {
  const w = setup();
  const hass = makeHass();
  const card = mount(w, CONFIG, hass);
  const range = card.shadowRoot.querySelector('input[data-bright="light.piscine"]');
  range.focus();
  range.value = "35";
  const dimmer = { ...hass.states["light.piscine"], attributes: { ...hass.states["light.piscine"].attributes, brightness: 128 } };
  card.hass = { ...hass, states: { ...hass.states, "light.piscine": dimmer } };
  assert.equal(range.value, "35");
  range.blur();
  card.hass = { ...hass, states: { ...hass.states, "light.piscine": { ...dimmer, attributes: { ...dimmer.attributes, brightness: 204 } } } };
  assert.equal(card.shadowRoot.querySelector('input[data-bright="light.piscine"]').value, "80");
});

test("0.5.0 data: probe age in ⚙ and cloud link in the footer", () => {
  const w = setup();
  const hass = makeHass();
  const add = (eid, device_id, key, state) => {
    hass.entities[eid] = { entity_id: eid, device_id, platform: "vigipool_local", translation_key: key };
    hass.states[eid] = state;
  };
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
  add("sensor.ph_probe", "d1", "probe_date", st(daysAgo(311)));
  add("sensor.orp_probe", "d3", "probe_date", st("unknown"));
  add("binary_sensor.phileo_cloud", "d1", "server_on", st("on"));
  add("binary_sensor.zelia_cloud", "d2", "server_on", st("off"));
  const card = mount(w, CONFIG, hass);
  const root = card.shadowRoot;
  const text = () => root.textContent.replace(/\s+/g, " ");
  assert.match(text(), /Cloud connecté/);
  assert.equal(root.querySelector(".fchip[data-more^='binary_sensor.'][data-more$='_cloud']").dataset.more, "binary_sensor.phileo_cloud");
  root.querySelector('[data-config="dose_Phileo VP"]').click();
  assert.match(text(), /Sonde pH en service depuis 10 mois/);
  root.querySelector('[data-config="ely"]').click();
  assert.doesNotMatch(text(), /Sonde redox/, "unknown date is not shown");

  hass.states["binary_sensor.phileo_cloud"] = st("off");
  assert.match(mount(w, CONFIG, hass).shadowRoot.textContent, /Cloud déconnecté/);
});

test("version is the same in the source and package.json", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(SRC, new RegExp(`const VERSION = "${pkg.version.replace(/\./g, "\\.")}";`));
});

const CODES = ["Blanc chaud", "Blanc froid", "Bleu", "Lagon", "Cyan", "Violet", "Magenta", "Rose", "Rouge", "Orange", "Vert", "Favori",
  "Séquence Dégradé", "Séquence Arc-en-ciel", "Séquence Parade", "Séquence Techno", "Séquence Horizon", "Séquence Aléatoire", "Séquence Magique"];
const MODES = ["OFF", "ON", "PROG", "AUTO"];

function addModule(hass, devId, model, devName, items) {
  hass.devices[devId] = { model, name: devName };
  for (const [eid, key, state] of items) {
    hass.entities[eid] = { entity_id: eid, device_id: devId, platform: "vigipool_local", translation_key: key };
    hass.states[eid] = state;
  }
}
const S = (state, attributes = {}) => ({ state: String(state), attributes });

test("0.6.0: Tild VP colours, level, speed and auxiliary", () => {
  const w = setup();
  const hass = makeHass();
  for (const k of ["light.piscine", "number.light_timer"]) delete hass.states[k];
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["switch.tild_filtration", "filtration", S("on", { friendly_name: "Tild VP Filtration" })],
    ["light.tild", "light", S("on", { supported_color_modes: ["onoff"], friendly_name: "Tild VP Éclairage" })],
    ["select.tild_code", "light_code", S("Séquence Arc-en-ciel", { options: CODES })],
    ["select.tild_level", "light_bright", S("75 %", { options: ["25 %", "50 %", "75 %", "100 %"] })],
    ["select.tild_speed", "light_speed", S("Normale", { options: ["Lente", "Normale", "Rapide"] })],
    ["switch.tild_aux", "auxiliary", S("off", { friendly_name: "Tild VP Auxiliaire (Traitement)" })],
    ["sensor.tild_aux_state", "aux_state", S("Asservi à la filtration")],
  ]);
  const card = mount(w, { title: "Piscine", light_favorites: ["Lagon", "Séquence Arc-en-ciel", "Inconnue"] }, hass);
  const text = card.shadowRoot.textContent.replace(/\s+/g, " ");
  const favs = [...card.shadowRoot.querySelectorAll('button[data-select="select.tild_code"]')].map((b) => b.dataset.option);
  assert.deepEqual(favs, ["Lagon", "Séquence Arc-en-ciel"]);
  assert.equal(card.shadowRoot.querySelectorAll('select[data-scene="select.tild_code"] option[value]:not([value=""])').length, CODES.length);
  for (const s of ["Allumé · Arc-en-ciel · 75 %", "Auxiliaires", "Auxiliaire (Traitement)", "Asservi à la filtration", "Intensité", "Vitesse", "Magique"]) {
    assert.ok(text.includes(s), `missing: ${s}`);
  }
  assert.ok(!text.includes("Tild VP Auxiliaire"));
  const q = (sel) => card.shadowRoot.querySelector(sel);
  assert.equal(q('[data-select="select.tild_code"][aria-pressed="true"]').dataset.option, "Séquence Arc-en-ciel");
  q('[data-select="select.tild_code"][data-option="Lagon"]').click();
  q('[data-select="select.tild_level"][data-option="100 %"]').click();
  q('[data-select="select.tild_speed"][data-option="Rapide"]').click();
  q('[data-toggle="switch.tild_aux"]').click();
  assert.deepEqual(hass.calls, [
    ["select", "select_option", { entity_id: "select.tild_code", option: "Lagon" }],
    ["select", "select_option", { entity_id: "select.tild_level", option: "100 %" }],
    ["select", "select_option", { entity_id: "select.tild_speed", option: "Rapide" }],
    ["homeassistant", "turn_on", { entity_id: "switch.tild_aux" }],
  ]);
});

test("0.6.0: Antea M light by mode, real filtration state, auxiliaries", () => {
  const w = setup();
  const hass = makeHass();
  for (const k of ["light.piscine", "number.light_timer"]) delete hass.states[k];
  addModule(hass, "m1", "Antea M", "Antea M", [
    ["select.am_filt_mode", "filt_mode", S("PROG", { options: MODES })],
    ["binary_sensor.am_filt", "filt_state", S("off")],
    ["select.am_light_mode", "light_mode", S("ON", { options: MODES })],
    ["binary_sensor.am_light", "light_state", S("on")],
    ["select.am_code", "light_code", S("Bleu", { options: CODES })],
    ["select.am_aux1", "aux1_mode", S("AUTO", { options: MODES, friendly_name: "Antea M Mode auxiliaire 1 (Traitement)" })],
    ["binary_sensor.am_aux1", "aux1_state", S("on")],
    ["select.am_aux2", "aux2_mode", S("OFF", { options: MODES, friendly_name: "Antea M Mode auxiliaire 2" })],
    ["binary_sensor.am_aux2", "aux2_state", S("off")],
  ]);
  const card = mount(w, { title: "Piscine" }, hass);
  const text = card.shadowRoot.textContent.replace(/\s+/g, " ");
  for (const s of ["filtration arrêtée", "Filtration arrêtée · PROG", "Allumé · Bleu · mode ON",
    "Auxiliaire 1 (Traitement)", "En marche", "Auxiliaire 2", "Arrêté"]) {
    assert.ok(text.includes(s), `missing: ${s}`);
  }
  const q = (sel) => card.shadowRoot.querySelector(sel);
  assert.equal(q('[data-toggle="select.am_light_mode"]'), null);
  q('[data-select="select.am_light_mode"][data-option="OFF"]').click();
  q('[data-select="select.am_aux1"][data-option="ON"]').click();
  assert.deepEqual(hass.calls, [
    ["select", "select_option", { entity_id: "select.am_light_mode", option: "OFF" }],
    ["select", "select_option", { entity_id: "select.am_aux1", option: "ON" }],
  ]);
});

test("gauges: automatic by sensor, forced on or off from the options", () => {
  const w = setup();
  const labels = (card) => [...card.shadowRoot.querySelectorAll(".tile-label")].map((e) => e.textContent);
  const cols = (card) => card.shadowRoot.querySelector(".gauges").style.gridTemplateColumns;

  // No redox probe: no redox gauge, the two others share the width
  const hass = makeHass();
  delete hass.entities["sensor.orp"];
  delete hass.states["sensor.orp"];
  const card = mount(w, CONFIG, hass);
  assert.deepEqual(labels(card), ["pH", "Eau"]);
  assert.match(cols(card), /repeat\(2/);

  // Forced on without a sensor: an empty gauge that says so
  const forced = mount(w, { ...CONFIG, gauge_orp: "show" }, hass);
  assert.deepEqual(labels(forced), ["pH", "Redox", "Eau"]);
  const tile = forced.shadowRoot.querySelectorAll(".tile")[1];
  assert.match(tile.textContent, /—/);
  assert.match(tile.querySelector(".tile-hint").textContent, /Aucune sonde/);

  // Hidden even though the sensor exists; "auto" behaves like no option
  const hidden = mount(w, { ...CONFIG, gauge_ph: "hide", gauge_temperature: "auto" }, makeHass());
  assert.deepEqual(labels(hidden), ["Redox", "Eau"]);

  // Every gauge hidden: no empty row
  const none = mount(w, { ...CONFIG, gauge_ph: "hide", gauge_orp: "hide", gauge_temperature: "hide" }, makeHass());
  assert.equal(none.shadowRoot.querySelector(".gauges"), null);
});

test("several centrales: the card shows the chosen one, all by default", () => {
  const w = setup();
  const hass = makeHass({ "sensor.ph_b": { state: "6.9", attributes: {} } });
  // Modules of the base install belong to centrale "A"; a second centrale "B"
  // also has a Phileo VP.
  for (const d of Object.values(hass.devices)) d.config_entries = ["A"];
  hass.devices.d9 = { model: "Phileo VP", config_entries: ["B"] };
  hass.entities = { ...hass.entities, "sensor.ph_b": { entity_id: "sensor.ph_b", device_id: "d9", platform: "vigipool_local", translation_key: "ph" } };

  const card = mount(w, { ...CONFIG, hub: "A" }, hass);
  const root = card.shadowRoot;
  assert.match(root.textContent, /7,28/);
  assert.doesNotMatch(root.textContent, /6,90/);
  assert.match(root.textContent, /Électrolyseur|Production/);

  card.setConfig({ ...CONFIG, hub: "B" });
  assert.match(root.textContent, /6,90/);
  assert.doesNotMatch(root.textContent, /7,28/);
  assert.doesNotMatch(root.textContent, /Conductivité/, "Zelia of centrale A is hidden");

  // No choice: every centrale, as before.
  card.setConfig(CONFIG);
  assert.match(root.textContent, /Conductivité/);

  const form = w.customElements.get("vigipool-card").getConfigForm();
  const hub = form.schema.find((s) => s.name === "hub");
  assert.deepEqual(JSON.parse(JSON.stringify(hub.selector)), { config_entry: { integration: "vigipool_local" } });
  assert.match(form.computeLabel(hub), /Centrale/);
});

test("0.8.0: Tild VP weekly programmes are edited from a ⚙ panel", () => {
  const w = setup();
  const hass = makeHass();
  hass.services = { vigipool_local: { set_schedule: {} } };
  const week = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  const filt = [
    { actif: false, jours: week, thermoregule: true, vitesse: "Auto", creneaux: [{ debut: "07:00", fin: "15:00" }, { debut: "15:00", fin: "22:00" }] },
    { actif: true, jours: week, thermoregule: true, vitesse: "Éco", creneaux: [{ debut: "04:00", fin: "06:00" }, { debut: "12:00", fin: "14:00" }, { debut: "20:00", fin: "22:00" }] },
  ];
  const aux = [{ actif: false, jours: ["samedi", "dimanche"], thermoregule: false, vitesse: "Auto", creneaux: [] }];
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["switch.tild_filtration", "filtration", S("on", { friendly_name: "Tild VP Filtration" })],
    ["switch.tild_aux", "auxiliary", S("off", { friendly_name: "Tild VP Auxiliaire (Chauffage)" })],
    ["sensor.tild_filt_sched", "filt_sched", S("P1 inactif", { programmes: filt })],
    ["sensor.tild_aux_sched", "aux_sched", S("P1 inactif", { programmes: aux })],
    ["sensor.tild_light_sched", "light_sched", S("Format inconnu", { trame: "023E" })],
  ]);
  const card = mount(w, { title: "Piscine" }, hass);
  const root = card.shadowRoot;
  const q = (sel) => root.querySelector(sel);
  const F = '[data-sched="sensor.tild_filt_sched"]', A = '[data-sched="sensor.tild_aux_sched"]';

  assert.equal(q(F), null, "panel closed by default");
  q('[data-config="sched_filt"]').click();
  assert.match(root.textContent, /Programmes de filtration/);
  assert.match(root.textContent, /Programme 1 · inactif/);
  // Current values are shown
  assert.equal(q(`${F}[data-prog="2"][data-field="speed"][aria-pressed="true"]`).dataset.value, "eco");
  assert.equal(q(`select${F}[data-prog="2"][data-slot="1"][data-field="start"]`).value, "12:00");
  assert.equal(root.querySelectorAll(`select${F}[data-prog="1"]`).length, 4);
  assert.equal(q(`${F}[data-prog="2"][data-field="add"]`), null, "3 slots: no more");

  const call = (data) => ["vigipool_local", "set_schedule", { entity_id: "sensor.tild_filt_sched", ...data }];
  q(`${F}[data-prog="1"][data-field="enabled"]`).click();
  q(`${F}[data-prog="1"][data-field="day"][data-value="sun"]`).click();
  q(`${F}[data-prog="2"][data-field="speed"][data-value="boost"]`).click();
  q(`${F}[data-prog="2"][data-field="thermo"]`).click();
  q(`${F}[data-prog="2"][data-slot="0"][data-field="remove"]`).click();
  q(`${F}[data-prog="1"][data-field="add"]`).click();
  const end = q(`select${F}[data-prog="1"][data-slot="0"][data-field="end"]`);
  // An end before the start cannot be picked
  assert.ok(![...end.options].some((o) => o.value <= "07:00"));
  assert.equal(end.options[end.options.length - 1].value, "24:00");
  end.value = "12:30";
  end.dispatchEvent(new w.Event("change", { bubbles: true }));
  assert.deepEqual(hass.calls, [
    call({ program: 1, enabled: true }),
    call({ program: 1, days: ["mon", "tue", "wed", "thu", "fri", "sat"] }),
    call({ program: 2, speed: "boost" }),
    call({ program: 2, thermoregulated: false }),
    call({ program: 2, slots: [{ start: "12:00", end: "14:00" }, { start: "20:00", end: "22:00" }] }),
    call({ program: 1, slots: [{ start: "07:00", end: "15:00" }, { start: "15:00", end: "22:00" }, { start: "22:00", end: "23:00" }] }),
    call({ program: 1, slots: [{ start: "07:00", end: "12:30" }, { start: "15:00", end: "22:00" }] }),
  ]);

  // Auxiliary: own ⚙, no speed nor thermoregulation; first slot defaults to 08:00
  hass.calls.length = 0;
  q('[data-config="sched_aux"]').click();
  assert.equal(q(`${A}[data-field="speed"]`), null);
  assert.equal(q(`${A}[data-field="thermo"]`), null);
  q(`${A}[data-field="day"][data-value="mon"]`).click();
  q(`${A}[data-field="add"]`).click();
  assert.deepEqual(hass.calls.map((c) => c[2]), [
    { entity_id: "sensor.tild_aux_sched", program: 1, days: ["sat", "sun", "mon"] },
    { entity_id: "sensor.tild_aux_sched", program: 1, slots: [{ start: "08:00", end: "09:00" }] },
  ]);

  // The panel follows the sensor once the box answers
  const next = filt.map((p) => ({ ...p }));
  next[0] = { ...next[0], actif: true, creneaux: [{ debut: "07:00", fin: "12:30" }] };
  card.hass = { ...hass, states: { ...hass.states, "sensor.tild_filt_sched": S("P1 07:00-12:30", { programmes: next }) } };
  assert.equal(q(`select${F}[data-prog="1"][data-slot="0"][data-field="end"]`).value, "12:30");
  assert.equal(q(`${F}[data-prog="1"][data-field="enabled"]`).getAttribute("aria-checked"), "true");
  assert.equal(root.querySelectorAll(`select${F}[data-prog="1"]`).length, 2);
});

test("no programme ⚙ without the action or with an unknown layout", () => {
  const w = setup();
  const progs = [{ actif: true, jours: [], thermoregule: false, vitesse: "Auto", creneaux: [] }];
  for (const [services, attributes] of [[undefined, { programmes: progs }], [{ vigipool_local: { set_schedule: {} } }, { trame: "023E" }]]) {
    const hass = makeHass();
    hass.services = services;
    addModule(hass, "t1", "Tild VP", "Tild VP", [
      ["switch.tild_filtration", "filtration", S("on")],
      ["sensor.tild_filt_sched", "filt_sched", S("x", attributes)],
    ]);
    const card = mount(w, { title: "Piscine" }, hass);
    assert.match(card.shadowRoot.textContent, /Filtration/);
    assert.equal(card.shadowRoot.querySelector('[data-config="sched_filt"]'), null);
    card.remove();
  }
});

test("0.9.1: cover as an opening sensor (on = open) and the old way (on = closed)", () => {
  const w = setup();
  const hass = makeHass();
  const card = mount(w, CONFIG, hass);
  const foot = () => card.shadowRoot.querySelector(".footer").textContent;
  assert.ok(foot().includes("Couverture ouverte"));  // old sensor, off
  card.hass = { ...hass, states: { ...hass.states, "binary_sensor.cover": { state: "on", attributes: { device_class: "opening" } } } };
  assert.ok(foot().includes("Couverture ouverte"));
  card.hass = { ...hass, states: { ...hass.states, "binary_sensor.cover": { state: "off", attributes: { device_class: "opening" } } } };
  assert.ok(foot().includes("Couverture fermée"));
});

test("0.10.0: Tild VP light with effects and stepped brightness keeps the intensity buttons", () => {
  const w = setup();
  const hass = makeHass();
  for (const k of ["light.piscine", "number.light_timer"]) delete hass.states[k];
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["light.tild", "light", S("on", { supported_color_modes: ["brightness"], brightness: 191, effect_list: CODES, effect: "Lagon", friendly_name: "Tild VP Éclairage" })],
    ["select.tild_code", "light_code", S("Lagon", { options: CODES })],
    ["select.tild_level", "light_bright", S("75 %", { options: ["25 %", "50 %", "75 %", "100 %"] })],
  ]);
  const card = mount(w, { title: "Piscine", light_favorites: ["Rouge"] }, hass);
  const q = (sel) => card.shadowRoot.querySelector(sel);
  assert.equal(q('input[data-bright]'), null);
  assert.ok(q('[data-select="select.tild_level"][data-option="100 %"]'));
  const scene = q('select[data-scene="light.tild"]');
  assert.equal(scene.dataset.kind, "effect");
  assert.equal(scene.value, "Lagon");
  assert.ok(card.shadowRoot.textContent.includes("Séquence · Magique"));
  q('[data-effect="light.tild"][data-option="Rouge"]').click();
  assert.deepEqual(hass.calls, [["light", "turn_on", { entity_id: "light.tild", effect: "Rouge" }]]);
});

test("0.11.0: Tild VP pump tile shows the real pump state and toggles the continuous run", () => {
  const w = setup();
  const hass = makeHass();
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["switch.tild_continu", "filtration", S("off", { friendly_name: "Tild VP Marche continue" })],
    ["binary_sensor.tild_running", "filtration_running", S("on", { friendly_name: "Tild VP Filtration en marche" })],
    ["number.tild_timer", "light_timer_minutes", S(90, { unit_of_measurement: "min" })],
    ["light.tild", "light", S("on", { supported_color_modes: ["onoff"], friendly_name: "Tild VP Éclairage" })],
  ]);
  const card = mount(w, { title: "Piscine", pump: "switch.tild_continu", light_timer: "number.tild_timer" }, hass);
  const q = (sel) => card.shadowRoot.querySelector(sel);
  const sw = q('[data-toggle="switch.tild_continu"]');
  assert.equal(sw.getAttribute("aria-checked"), "false");
  const text = card.shadowRoot.textContent.replace(/\s+/g, " ");
  assert.ok(text.includes("En marche"), text);
  assert.ok(text.includes("filtration en marche"));
  sw.click();
  assert.deepEqual(hass.calls[0], ["homeassistant", "turn_on", { entity_id: "switch.tild_continu" }]);
  // 0.12.0: − / + by quarter hours, from the 90 min left
  assert.ok(text.includes("1 h 30"));
  q('[data-number="number.tild_timer"][aria-label$="de plus"]').click();
  q('[data-number="number.tild_timer"][aria-label$="de moins"]').click();
  assert.deepEqual(hass.calls.slice(1), [
    ["number", "set_value", { entity_id: "number.tild_timer", value: 105 }],
    ["number", "set_value", { entity_id: "number.tild_timer", value: 75 }],
  ]);
});

test("0.13.0: card limited to one module, flow still read from the others", () => {
  const w = setup();
  const hass = makeHass();
  addModule(hass, "ox1", "Oxeo VP", "Oxeo VP", [
    ["sensor.ox_orp", "orp", S(680, { unit_of_measurement: "mV" })],
    ["number.ox_set", "orp_setpoint", S(650, { min: 500, max: 750 })],
    ["sensor.ox_tank", "tank_remaining", S(13, { capacity: 20 })],
    ["button.ox_refill", "tank_refilled", S("unknown")],
    ["number.ox_bac", "vol_bac", S(20, { min: 0.5, max: 60 })],
  ]);
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["light.tild", "light", S("on", { supported_color_modes: ["onoff"], friendly_name: "Tild VP Éclairage" })],
  ]);
  const card = mount(w, { module: "ox1" }, hass);
  const root = card.shadowRoot;
  const text = () => root.textContent.replace(/\s+/g, " ");
  assert.equal(root.querySelector(".title").textContent, "Oxeo VP");
  assert.ok(text().includes("Chlore liquide"));
  assert.ok(text().includes("13,0 / 20 L"));
  // Nothing of the other modules: no pH regulation, no lighting
  assert.ok(!text().includes("Régulation pH"));
  assert.equal(root.querySelector('[data-toggle="light.tild"]'), null);
  // The ⚙ button and its folded settings are kept
  root.querySelector('[data-config="dose_Oxeo VP"]').click();
  assert.match(text(), /Consigne redox − 650 mV \+/);
  // Back to every module
  card.setConfig({ title: "Piscine" });
  card.hass = hass;
  assert.equal(root.querySelector(".title").textContent, "Piscine");
  assert.ok(text().includes("Régulation pH"));
});

function mountEditor(w, config, hass) {
  const editor = w.customElements.get("vigipool-card").getConfigElement();
  const emitted = [];
  editor.addEventListener("config-changed", (ev) => emitted.push(JSON.parse(JSON.stringify(ev.detail.config))));
  editor.setConfig(config);
  editor.hass = hass;
  w.document.body.appendChild(editor);
  const forms = [...editor.shadowRoot.querySelectorAll("ha-form")];
  // What ha-form does when the user changes one field.
  const change = (patch) => forms[0].dispatchEvent(new w.CustomEvent("value-changed", { detail: { value: { ...forms[0].data, ...patch } } }));
  return { editor, emitted, forms, change, last: () => emitted[emitted.length - 1] };
}

test("0.14.0: the editor fills the options with the detected entities", () => {
  const w = setup();
  const hass = makeHass();
  for (const d of Object.values(hass.devices)) d.config_entries = ["A"];
  addModule(hass, "t1", "Tild VP", "Tild VP", [
    ["sensor.tild_temp", "water_temp", S(21)],
    ["switch.tild_filt", "filtration", S("off")],
    ["light.tild", "light", S("off")],
    ["number.tild_timer", "light_timer_minutes", S(0)],
  ]);
  hass.devices.t1.config_entries = ["B"];

  const e = mountEditor(w, { title: "Piscine" }, hass);
  // Two forms sharing the same options: title / centrale / module / layout, then the rest
  assert.equal(e.forms[0].schema.map((s) => s.name).join(), "title,hub,module,layout");
  assert.ok(e.forms[1].schema.length >= 4);
  assert.equal(e.forms[1].computeLabel({ name: "heat_pump" }), "Pompe à chaleur");
  assert.equal(e.forms[0].data.title, "Piscine");
  assert.equal(e.emitted.length, 0, "opening the editor changes nothing");

  // Choosing a centrale fills what it provides
  e.change({ hub: "A" });
  assert.deepEqual(e.last(), { title: "Piscine", hub: "A", ph: "sensor.ph", ph_setpoint: "number.ph_sp", orp: "sensor.orp",
    orp_setpoint: "number.zelia_orp", temperature: "sensor.temp" });
  assert.equal(e.forms[1].data.ph, "sensor.ph", "both forms follow");

  // A field changed by hand is kept when the centrale changes; the others follow
  e.change({ orp: "sensor.autre_orp" });
  e.change({ hub: "B" });
  assert.deepEqual(e.last(), { title: "Piscine", hub: "B", orp: "sensor.autre_orp", temperature: "sensor.tild_temp",
    pump: "switch.tild_filt", light: "light.tild", light_timer: "number.tild_timer" });

  // One module of that centrale, then a centrale it does not belong to: the module is dropped
  e.change({ module: "t1" });
  assert.equal(e.last().module, "t1");
  e.change({ hub: "A" });
  assert.equal(e.last().module, undefined);
  assert.equal(e.last().ph, "sensor.ph");
  assert.equal(e.last().pump, undefined);
  assert.equal(e.last().orp, "sensor.autre_orp");

  // Any other option leaves the entities alone
  const n = e.emitted.length;
  e.change({ ph: "", title: "Bassin" });
  assert.equal(e.emitted.length, n + 1);
  assert.equal(e.last().ph, "");
  assert.equal(e.last().title, "Bassin");
});

test("0.14.0: « Détecter les entités » fills the empty options only", () => {
  const w = setup();
  const hass = makeHass();
  const e = mountEditor(w, { title: "Piscine", ph: "sensor.autre_ph", pump: "switch.aquagem" }, hass);
  const button = e.editor.shadowRoot.querySelector(".detect button");
  const note = () => e.editor.shadowRoot.querySelector(".note").textContent;
  assert.match(note(), /champs vides/);
  button.click();
  assert.deepEqual(e.last(), { title: "Piscine", ph: "sensor.autre_ph", pump: "switch.aquagem", ph_setpoint: "number.ph_sp",
    orp: "sensor.orp", orp_setpoint: "number.zelia_orp", temperature: "sensor.temp" });
  assert.match(note(), /^4 champs remplis/);
  button.click();
  assert.equal(e.emitted.length, 1);
  assert.match(note(), /Rien à ajouter/);

  // Without the integration
  const e2 = mountEditor(w, { title: "Piscine" }, { ...hass, entities: {} });
  e2.editor.shadowRoot.querySelector(".detect button").click();
  assert.equal(e2.emitted.length, 0);
  assert.match(e2.editor.shadowRoot.querySelector(".note").textContent, /Aucune entité/);

  // The card renders the same with the filled options
  const card = mount(w, e.last(), hass);
  assert.match(card.shadowRoot.textContent, /702/);
});

/* ------------------------- reduced layout (0.15.0) ------------------------- */

const REDUCED = { ...CONFIG, layout: "reduced" };
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
// The reduced layout keeps a timer for "il y a 2 min": closing the window stops it.
function mountReduced(t, config = REDUCED, overrides = {}, extra = {}) {
  const w = setup();
  t.after(() => w.close());
  const hass = { ...makeHass(overrides), ...extra };
  return { w, hass, card: mount(w, config, hass), text: (card) => card.shadowRoot.textContent.replace(/\s+/g, " ") };
}
const press = (w, el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("0.15.0: the classic layout stays the default", () => {
  const w = setup();
  const card = mount(w, CONFIG, makeHass());
  assert.equal(card.shadowRoot.querySelector(".r-hero"), null);
  assert.ok(card.shadowRoot.querySelector(".head"));
  assert.equal(card.getCardSize(), 10);
  const form = w.customElements.get("vigipool-card").getConfigForm();
  const layout = form.schema.find((s) => s.name === "layout");
  assert.equal(layout.selector.select.options.map((o) => o.label).join(), "Classique,Réduit");
  assert.equal(form.computeLabel({ name: "layout" }), "Présentation");
});

test("0.15.0 reduced: water, gauges with their setpoint, one round button per function", (t) => {
  const { card, text } = mountReduced(t);
  const root = card.shadowRoot;
  assert.equal(root.querySelector(".head"), null, "no classic header");
  assert.equal(root.querySelector(".section"), null, "no section until a button is touched");
  assert.match(root.querySelector(".r-temp").textContent, /28,5\s*°C/);
  assert.match(root.querySelector(".r-pill.ok").textContent, /Eau équilibrée/);
  const gauges = [...root.querySelectorAll(".r-gauge")];
  assert.deepEqual(gauges.map((g) => g.querySelector(".r-num").textContent), ["7,28", "702"]);
  // Setpoints as a triangle outside the arc: pH 7,20 and redox 700 mV, both mid-scale
  assert.equal(gauges[0].querySelector(".r-set").getAttribute("transform"), "rotate(0.0 80 80)");
  assert.equal(gauges[1].querySelector(".r-set").getAttribute("transform"), "rotate(0.0 80 80)");
  assert.equal(gauges[0].querySelector(".r-set").parentNode.querySelectorAll("circle").length, 2, "the measure is the dot");
  assert.match(gauges[0].getAttribute("aria-label"), /pH 7,28, consigne 7,20/);
  const fns = [...root.querySelectorAll(".r-fn")];
  assert.deepEqual(fns.map((f) => f.querySelector(".r-name").textContent), ["Filtration", "Chauffage", "Électrolyse", "pH", "Éclairage"]);
  assert.deepEqual(fns.map((f) => f.querySelector(".r-sub").textContent), ["Normal", "29,0 °C", "18 g/h", "Injection", "Lagon"]);
  assert.ok(fns.every((f) => f.classList.contains("on")));
  assert.match(text(card), /Bidon pH−\s*14,0 \/ 20 L · environ 47 jours/);
  assert.equal(root.querySelector(".footer"), null, "footer only on request");
  assert.equal(card.getCardSize(), 6);

  // No setpoint, no triangle; a setpoint off the scale stays at its end
  const other = mountReduced(t, REDUCED, { "number.ph_sp": st("unavailable"), "number.zelia_orp": st(900) });
  const [ph, orp] = other.card.shadowRoot.querySelectorAll(".r-gauge");
  assert.equal(ph.querySelector(".r-set"), null);
  assert.equal(orp.querySelector(".r-set").getAttribute("transform"), "rotate(90.0 80 80)");
});

test("0.15.0 reduced: touching a button opens its settings, one panel at a time", (t) => {
  const { card, hass } = mountReduced(t);
  const root = card.shadowRoot;
  const fn = (id) => root.querySelector(`.r-fn[data-panel="${id}"]`);
  fn("heating").click();
  assert.ok(fn("heating").classList.contains("sel"));
  assert.equal(fn("heating").getAttribute("aria-expanded"), "true");
  assert.match(root.querySelector(".r-panel").textContent, /Chauffage.*Consigne/s);
  root.querySelector(".r-panel [data-heat-step='0.5']").click();
  assert.deepEqual(hass.calls.pop(), ["climate", "set_temperature", { entity_id: "climate.pac", temperature: 29.5 }]);

  fn("filtration").click();
  assert.equal(root.querySelectorAll(".r-panel").length, 1);
  assert.ok(!fn("heating").classList.contains("sel"));
  root.querySelector('.r-panel [data-select="select.aquagem_speed"][data-option="Boost"]').click();
  assert.deepEqual(hass.calls.pop(), ["select", "select_option", { entity_id: "select.aquagem_speed", option: "Boost" }]);
  root.querySelector('.r-panel [data-toggle="switch.aquagem"]').click();
  assert.deepEqual(hass.calls.pop(), ["homeassistant", "turn_off", { entity_id: "switch.aquagem" }]);

  fn("electrolysis").click();
  assert.match(root.querySelector(".r-panel").textContent, /Électrolyse.*Puissance.*Chloration choc.*Plus de réglages/s);
  fn("light").click();
  assert.match(root.querySelector(".r-panel").textContent, /Luminosité/);
  fn("light").click();
  assert.equal(root.querySelector(".r-panel"), null, "a second touch closes it");

  // The tank line opens the dosing settings
  root.querySelector('.r-line[data-panel="dose_Phileo VP"]').click();
  assert.match(root.querySelector(".r-panel").textContent, /pH.*Consigne pH.*Bidon remplacé/s);
  root.querySelector('.r-panel [data-press="button.refill"]').click();
  assert.deepEqual(hass.calls.pop(), ["button", "press", { entity_id: "button.refill" }]);
});

test("0.15.0 reduced: a long press turns a function on or off without opening it", async (t) => {
  const { w, card, hass } = mountReduced(t);
  const root = card.shadowRoot;
  const fn = (id) => root.querySelector(`.r-fn[data-panel="${id}"]`);

  press(w, fn("filtration"), "pointerdown");
  assert.ok(fn("filtration").classList.contains("pressing"));
  await sleep(700);
  assert.deepEqual(hass.calls, [["homeassistant", "turn_off", { entity_id: "switch.aquagem" }]]);
  await sleep(900); // the finger stays down well after the action
  press(w, fn("filtration"), "pointerup");
  fn("filtration").click(); // the click that ends the press
  assert.equal(root.querySelector(".r-panel"), null);
  assert.ok(!fn("filtration").classList.contains("pressing"));

  // heat pump: its own on / off
  press(w, fn("heating"), "pointerdown");
  await sleep(700);
  assert.deepEqual(hass.calls.pop(), ["climate", "set_hvac_mode", { entity_id: "climate.pac", hvac_mode: "off" }]);
  press(w, fn("heating"), "pointerup");

  // a short touch does nothing but open the settings
  hass.calls.length = 0;
  await sleep(900);
  press(w, fn("light"), "pointerdown");
  await sleep(100);
  press(w, fn("light"), "pointerup");
  fn("light").click();
  await sleep(700);
  assert.deepEqual(hass.calls, []);
  assert.ok(root.querySelector(".r-panel"));
  // the electrolyser has no on / off: nothing to hold
  assert.equal(fn("electrolysis").hasAttribute("data-hold-toggle"), false);
  assert.match(fn("filtration").getAttribute("aria-label"), /Toucher : réglages\. Appui long : marche ou arrêt\./);
});

test("0.15.0 reduced: the colour of a button follows its state", (t) => {
  const { card } = mountReduced(t, REDUCED, {
    "switch.aquagem": st("off", { friendly_name: "Aquagem InverPro" }),
    "select.aquagem_speed": st("Programme", { options: ["Éco", "Normal", "Programme"] }),
    "climate.pac": st("heat", { hvac_modes: ["off", "heat"], temperature: 28, current_temperature: 28.5, hvac_action: "idle" }),
    "binary_sensor.zelia_fault": st("on"),
    "light.piscine": st("unavailable"),
  });
  const cls = (id) => card.shadowRoot.querySelector(`.r-fn[data-panel="${id}"]`).className;
  assert.match(cls("filtration"), /\bsched\b/);
  assert.match(card.shadowRoot.querySelector('.r-fn[data-panel="filtration"] .r-sub').textContent, /Programmée/);
  assert.ok(card.shadowRoot.querySelector('.r-fn[data-panel="filtration"] .r-badge'));
  assert.match(cls("heating"), /\bidle\b/);
  assert.match(cls("electrolysis"), /\bfault\b/);
  assert.match(cls("light"), /\bunavail\b/);

  const off = mountReduced(t, REDUCED, {
    "climate.pac": st("off", { hvac_modes: ["off", "heat"], temperature: 28 }),
    "select.mode": st("Arrêt", { options: ["Arrêt", "Programmé", "Auto", "Régulé"] }), "sensor.prod": st(0),
    "light.piscine": st("off", {}),
  });
  for (const id of ["heating", "electrolysis", "light"]) {
    assert.match(off.card.shadowRoot.querySelector(`.r-fn[data-panel="${id}"]`).className, /\boff\b/, id);
  }
});

test("0.15.0: low tank and unreachable centrale alerts, in both layouts", (t) => {
  const low = { "sensor.tank": st(1.5, { capacity: 20, days_left: 4 }) };
  const { card } = mountReduced(t, REDUCED, low);
  assert.match(card.shadowRoot.querySelector(".r-pill.bad").textContent, /Bidon pH− bas/);
  assert.ok(card.shadowRoot.querySelector(".r-line.alert"));

  const w = setup();
  const classic = mount(w, CONFIG, makeHass(low));
  assert.match(classic.shadowRoot.querySelector(".pill.bad").textContent, /Bidon pH− bas/);
  // threshold in days, 0 = no alert; 47 days left is fine
  assert.equal(mount(setup(), { ...CONFIG, tank_alert_days: 0 }, makeHass(low)).shadowRoot.querySelector(".pill.bad"), null);
  assert.equal(mount(setup(), { ...CONFIG, tank_alert_days: 3 }, makeHass(low)).shadowRoot.querySelector(".pill.bad"), null);
  assert.match(mount(setup(), { ...CONFIG, tank_alert_days: 60 }, makeHass()).shadowRoot.querySelector(".pill.bad").textContent, /Bidon pH− bas/);
  // rate unknown: under 10 % of the tank
  assert.match(mount(setup(), CONFIG, makeHass({ "sensor.tank": st(1.5, { capacity: 20 }) })).shadowRoot.querySelector(".pill.bad").textContent, /Bidon pH− bas/);

  const down = { "sensor.ph": st("unavailable"), "sensor.temp": st("unavailable"), "sensor.orp": st("unavailable") };
  assert.match(mount(setup(), CONFIG, makeHass(down)).shadowRoot.querySelector(".pill.bad").textContent, /Centrale injoignable/);
  const r = mountReduced(t, REDUCED, down);
  assert.match(r.card.shadowRoot.querySelector(".r-pill.bad").textContent, /Centrale injoignable/);
  // a probe of another brand going away says nothing about the centrale
  const foreign = makeHass({ "sensor.autre_ph": st("unavailable") });
  assert.equal(mount(setup(), { ...CONFIG, ph: "sensor.autre_ph" }, foreign).shadowRoot.querySelector(".pill.bad"), null);
});

test("0.15.0 reduced: age of the measures and temperature trend", async (t) => {
  const at = (state, min, attributes = {}) => ({ state: String(state), attributes, last_updated: ago(min), last_changed: ago(min) });
  let asked = null;
  const { card, hass, text } = mountReduced(t, REDUCED, {
    "sensor.temp": at(28.5, 2), "sensor.ph": at(7.28, 12), "sensor.orp": at(702, 200),
  }, { callWS: (msg) => { asked = msg; return Promise.resolve({ "sensor.temp": [{ s: "27.9", lu: 0 }] }); } });
  const root = card.shadowRoot;
  assert.match(root.querySelector(".r-meta").textContent, /dernière mesure il y a 2 min/);
  const subs = [...root.querySelectorAll(".r-gsub")].map((e) => e.textContent);
  assert.deepEqual(subs, ["dernière mesure il y a 12 min", "dernière mesure il y a 3 h"]);
  assert.equal(asked.type, "history/history_during_period");
  assert.equal(asked.entity_ids.join(), "sensor.temp");
  await sleep(10);
  assert.match(text(card), /\+0,6 °C depuis (ce matin|hier)/);

  // Antea OX gives the time of its last redox measure
  hass.entities["sensor.orp_date"] = { entity_id: "sensor.orp_date", device_id: "d3", platform: "vigipool_local", translation_key: "last_measure" };
  card.hass = { ...hass, entities: { ...hass.entities }, states: { ...hass.states, "sensor.orp_date": at(ago(5), 5) } };
  assert.equal(root.querySelectorAll(".r-gsub")[1].textContent, "dernière mesure il y a 5 min");

  // Without flow the probes stopped when the flow did
  card.hass = { ...hass, entities: { ...hass.entities }, states: { ...hass.states, "binary_sensor.flow": at("off", 95) } };
  assert.deepEqual([...root.querySelectorAll(".r-gsub")].map((e) => e.textContent), ["dernière mesure il y a 1 h", "dernière mesure il y a 1 h"]);
  assert.ok(root.querySelector(".r-gauge.stale"));
  assert.match(root.querySelector(".r-pill").textContent, /Pas de débit/);

  // No history (or no answer): no trend, the card still renders
  const none = mountReduced(t, REDUCED, { "sensor.temp": at(28.5, 2) }, { callWS: () => Promise.reject(new Error("no recorder")) });
  await sleep(10);
  assert.doesNotMatch(none.text(none.card), /depuis ce matin|depuis hier/);
  assert.match(none.text(none.card), /28,5/);
});

test("0.15.0 reduced: functions, settings and information added by hand", (t) => {
  const config = {
    ...REDUCED,
    functions: [{ name: "Robot", icon: "mdi:robot-vacuum", entity: "switch.robot", color: "#7C5CD6", settings: ["select.robot_mode", "number.robot_time", "script.robot_home"] }],
    infos: ["sensor.pressure", { entity: "sensor.power", name: "Conso pompe" }],
    settings_filtration: ["sensor.power"],
  };
  const { card, hass, text } = mountReduced(t, config, {
    "switch.robot": st("off", { friendly_name: "Robot" }),
    "select.robot_mode": st("Fond", { options: ["Fond", "Parois"], friendly_name: "Mode du robot" }),
    "number.robot_time": st(90, { min: 30, max: 180, step: 15, unit_of_measurement: "min", friendly_name: "Durée du robot" }),
    "script.robot_home": st("off", { friendly_name: "Retour à la base" }),
    "sensor.pressure": st(0.82, { unit_of_measurement: "bar", friendly_name: "Pression du filtre" }),
    "sensor.power": st(412, { unit_of_measurement: "W", friendly_name: "Puissance pompe" }),
  });
  const root = card.shadowRoot;
  const robot = root.querySelector('.r-fn[data-panel="fn0"]');
  assert.equal(robot.querySelector(".r-name").textContent, "Robot");
  assert.equal(robot.querySelector(".r-sub").textContent, "Arrêté");
  assert.equal(robot.querySelector("ha-icon").getAttribute("icon"), "mdi:robot-vacuum");
  assert.equal(robot.style.getPropertyValue("--c"), "#7C5CD6");
  assert.equal(robot.getAttribute("data-hold-toggle"), "switch.robot");
  assert.equal(root.querySelectorAll(".r-fn").length, 6);

  robot.click();
  const panel = root.querySelector(".r-panel");
  panel.querySelector('[data-toggle="switch.robot"]').click();
  assert.deepEqual(hass.calls.pop(), ["homeassistant", "turn_on", { entity_id: "switch.robot" }]);
  panel.querySelector('[data-select="select.robot_mode"][data-option="Parois"]').click();
  assert.deepEqual(hass.calls.pop(), ["select", "select_option", { entity_id: "select.robot_mode", option: "Parois" }]);
  panel.querySelector('[data-num="number.robot_time"][data-delta="15"]').click();
  assert.deepEqual(hass.calls.pop(), ["number", "set_value", { entity_id: "number.robot_time", value: 105 }]);
  panel.querySelector('[data-run="script.robot_home"]').click();
  assert.deepEqual(hass.calls.pop(), ["homeassistant", "turn_on", { entity_id: "script.robot_home" }]);

  assert.match(text(card), /Pression du filtre\s*0,82 bar/);
  assert.match(text(card), /Conso pompe\s*412 W/);
  root.querySelector('.r-fn[data-panel="filtration"]').click();
  assert.match(root.querySelector(".r-panel").textContent, /Puissance pompe\s*412 W/);

  // A state change of an added entity refreshes the card
  card.hass = { ...hass, states: { ...hass.states, "sensor.pressure": st(1.1, { unit_of_measurement: "bar", friendly_name: "Pression du filtre" }) } };
  assert.match(text(card), /Pression du filtre\s*1,1 bar/);
});

test("0.15.0 reduced: only what exists is shown", (t) => {
  const { card } = mountReduced(t, { layout: "reduced", gauge_temperature: "hide", show_dosing: false, show_electrolyser: false });
  const root = card.shadowRoot;
  assert.equal(root.querySelector(".r-temp"), null);
  assert.ok(root.querySelector(".r-hero.bare"));
  assert.equal(root.querySelectorAll(".r-gauge").length, 2);
  assert.equal(root.querySelector(".r-fns"), null);
  assert.equal(root.querySelector(".r-lines"), null);
  // footer on request
  const f = mountReduced(t, { ...REDUCED, show_footer: true });
  assert.match(f.card.shadowRoot.querySelector(".footer").textContent, /Débit OK/);
});

test("0.16.0 reduced: free information drawn as a bar when its range is known", (t) => {
  const config = {
    ...REDUCED,
    infos: [
      "input_number.tank",
      { entity: "sensor.power", name: "Conso pompe", max: 1000, color: "#7C5CD6" },
      "sensor.battery",
      "sensor.pressure",
      { entity: "input_number.dose", bar: false },
    ],
  };
  const { card } = mountReduced(t, config, {
    "input_number.tank": st(15, { min: 0, max: 60, unit_of_measurement: "L", friendly_name: "Bidon" }),
    "sensor.power": st(250, { unit_of_measurement: "W", friendly_name: "Puissance pompe" }),
    "sensor.battery": st(140, { unit_of_measurement: "%", friendly_name: "Batterie" }),
    "sensor.pressure": st(0.82, { unit_of_measurement: "bar", friendly_name: "Pression du filtre" }),
    "input_number.dose": st(1, { min: 0, max: 3, unit_of_measurement: "L", friendly_name: "Dose" }),
  });
  const line = (eid) => card.shadowRoot.querySelector(`.r-line[data-more="${eid}"]`);
  const fill = (eid) => line(eid).querySelector(".bar .fill");
  assert.equal(fill("input_number.tank").style.width, "25%");
  assert.ok(fill("input_number.tank").classList.contains("accent"));
  assert.equal(fill("sensor.power").style.width, "25%");
  assert.ok(!fill("sensor.power").classList.contains("accent"));
  assert.equal(fill("sensor.battery").style.width, "100%");
  assert.equal(line("sensor.pressure").querySelector(".bar"), null);
  assert.equal(line("input_number.dose").querySelector(".bar"), null);
});

test("0.17.0 reduced: the filtration icon spins while the pump runs; a function can be state only", (t) => {
  const config = {
    ...REDUCED,
    pump: "switch.pump",
    functions: [{ name: "Dosage", entity: "input_boolean.dosing", toggle: false, settings: ["number.dose"] }],
  };
  const states = {
    "switch.pump": st("on", { friendly_name: "Pompe" }),
    "input_boolean.dosing": st("on", { friendly_name: "Pompe doseuse" }),
    "number.dose": st(1.5, { min: 0, max: 3, step: 0.1, unit_of_measurement: "L", friendly_name: "Dose max" }),
  };
  const { card, hass } = mountReduced(t, config, states);
  const root = card.shadowRoot;
  const filt = () => root.querySelector('.r-fn[data-panel="filtration"]');
  assert.ok(filt().classList.contains("spin"));
  const fn = root.querySelector('.r-fn[data-panel="fn0"]');
  assert.ok(fn.classList.contains("on"));
  assert.equal(fn.querySelector(".r-sub").textContent, "En marche");
  assert.equal(fn.getAttribute("data-hold-toggle"), null);
  fn.click();
  const panel = root.querySelector(".r-panel");
  assert.match(panel.textContent, /Dose max/);
  assert.equal(panel.querySelector('[data-toggle="input_boolean.dosing"]'), null);
  card.hass = { ...hass, states: { ...hass.states, "switch.pump": st("off", { friendly_name: "Pompe" }) } };
  assert.ok(!filt().classList.contains("spin"));
});

test("0.18.0 reduced: a round button per dosing module, without on/off", (t) => {
  const { card, hass } = mountReduced(t, REDUCED, { "binary_sensor.maxdose": st("off"), "binary_sensor.phileo_fault": st("off") });
  const root = card.shadowRoot;
  const btn = () => root.querySelector('.r-fn[data-panel="dose_Phileo VP"]');
  assert.equal(btn().querySelector(".r-name").textContent, "pH");
  assert.equal(btn().getAttribute("data-hold-toggle"), null);
  btn().click();
  assert.equal(root.querySelectorAll(".r-panel").length, 1);
  assert.match(root.querySelector(".r-panel").textContent, /Phileo VP/);
  card.hass = { ...hass, states: { ...hass.states, "binary_sensor.maxdose": st("on") } };
  assert.ok(btn().classList.contains("fault"));
  assert.equal(btn().querySelector(".r-sub").textContent, "Dose max");
});

test("0.19.0 reduced: every settings panel has the same header, extra settings are folded", (t) => {
  const { card, hass } = mountReduced(t, { ...REDUCED, functions: [{ name: "Robot", entity: "switch.robot" }] }, { "switch.robot": st("off", { friendly_name: "Robot" }) });
  const root = card.shadowRoot;
  const ids = [...root.querySelectorAll(".r-fn")].map((f) => f.dataset.panel);
  assert.ok(ids.length >= 6);
  for (const id of ids) {
    root.querySelector(`.r-fn[data-panel="${id}"]`).click();
    const panel = root.querySelector(".r-panel");
    assert.equal(panel.querySelectorAll(".p-head").length, 1, id);
    assert.equal(panel.querySelector(".p-head .h").textContent, root.querySelector(`.r-fn[data-panel="${id}"] .r-name`).textContent);
    assert.equal(panel.querySelector(".gear"), null, id);
  }
  root.querySelector('.r-fn[data-panel="dose_Phileo VP"]').click();
  assert.equal(root.querySelector('.r-panel [data-num="number.volmax"]'), null);
  root.querySelector('.r-panel [data-config="dose_Phileo VP"]').click();
  root.querySelector('.r-panel [data-num="number.volmax"][data-delta="0.1"]').click();
  assert.equal(hass.calls.pop()[2].entity_id, "number.volmax");
  root.querySelector('.r-fn[data-panel="electrolysis"]').click();
  root.querySelector('.r-panel [data-toggle="switch.choc"]').click();
  assert.equal(hass.calls.pop()[2].entity_id, "switch.choc");
});

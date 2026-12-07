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
  // Two forms sharing the same options: title / centrale / module, then the rest
  assert.equal(e.forms[0].schema.map((s) => s.name).join(), "title,hub,module");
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

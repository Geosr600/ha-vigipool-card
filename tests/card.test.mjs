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
    ent("number.temp_min", "d2", "temp_min_off"), ent("select.hardness", "d2", "water_hardness"), ent("binary_sensor.zelia_fault", "d2", "fault"),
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
  // three gauges, each with a mark in the green zone
  assert.equal(card.shadowRoot.querySelectorAll(".tile").length, 3);
  assert.equal(card.shadowRoot.querySelectorAll(".mark.ok").length, 3);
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
  q('[data-effect="light.piscine"][data-option="Émeraude"]').click();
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
  assert.match(text, /Réglez la contenance du bidon/);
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


test("electrolyser settings follow the mode", () => {
  const w = setup();
  const text = (card) => card.shadowRoot.textContent.replace(/\s+/g, " ");
  const mode = (state) => ({ "select.mode": { state, attributes: { options: ["Arrêt", "Programmé", "Auto", "Régulé"] } } });

  // Auto / Programmé: duration + power
  for (const m of ["Auto", "Programmé"]) {
    const card = mount(w, CONFIG, makeHass(mode(m)));
    assert.match(text(card), /Durée de production − 8 h \+/);
    assert.match(text(card), /Puissance − 100 % \+/);
    assert.doesNotMatch(text(card), /Consigne redox/);
  }
  // Régulé: redox setpoint + power, no daily duration bar
  let hass = makeHass(mode("Régulé"));
  let card = mount(w, CONFIG, hass);
  assert.match(text(card), /Consigne redox − 700 mV \+/);
  assert.match(text(card), /Puissance − 100 % \+/);
  assert.doesNotMatch(text(card), /Durée de production/);
  assert.doesNotMatch(text(card), /Production du jour/);
  assert.match(text(card), /Cible 700 mV/); // redox gauge hint uses the Zelia setpoint
  card.shadowRoot.querySelector('[data-num="number.zelia_orp"][data-delta="10"]').click();
  card.shadowRoot.querySelector('[data-num="number.power"][data-delta="10"]').click(); // already at max
  card.shadowRoot.querySelector('[data-num="number.power"][data-delta="-10"]').click();
  assert.deepEqual(hass.calls, [
    ["number", "set_value", { entity_id: "number.zelia_orp", value: 710 }],
    ["number", "set_value", { entity_id: "number.power", value: 90 }],
  ]);
  assert.ok(card.shadowRoot.querySelector('[data-num="number.power"][data-delta="10"]').disabled);

  // Arrêt: no settings, a hint
  card = mount(w, CONFIG, makeHass(mode("Arrêt")));
  assert.equal(card.shadowRoot.querySelectorAll(".setting").length, 0);
  assert.match(text(card), /Électrolyse à l'arrêt/);

  // Choc running: choc duration, stop button
  hass = makeHass({ "switch.choc": { state: "on", attributes: {} } });
  card = mount(w, CONFIG, hass);
  assert.match(text(card), /Durée du choc − 24 h \+/);
  assert.match(text(card), /Arrêter le choc/);
  card.shadowRoot.querySelector('[data-num="number.choc_duration"][data-delta="-1"]').click();
  assert.deepEqual(hass.calls.at(-1), ["number", "set_value", { entity_id: "number.choc_duration", value: 23 }]);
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
  assert.match(text(), /Contenance du bidon − à régler \+/);
  root.querySelector('[data-num="number.ph_sp"][data-delta="0.05"]').click();
  root.querySelector('[data-num="number.volmax"][data-delta="-0.1"]').click();
  root.querySelector('[data-num="number.volbac"][data-delta="1"]').click();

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

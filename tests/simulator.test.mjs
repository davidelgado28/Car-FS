import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { AircraftVisual } from "../js/cesiumSetup.js";
import { calibratedAirspeed, isaConditions } from "../js/atmosphere.js";
import { AIRCRAFT_PROFILE_IDS, getAircraftProfile, getAircraftStart } from "../js/aircraftProfiles.js";
import { AIRPORTS, DEFAULT_AIRPORT, getAirport, getAirportStart } from "../js/airports.js";
import { FlightModel } from "../js/flightModel.js";
import { GroundSampler } from "../js/groundSampler.js";
import { WindField } from "../js/windField.js";

test("aircraft profiles separate fighters from commercial aircraft", () => {
  const fighter = getAircraftProfile("assets/F16.glb");
  const airliner = getAircraftProfile("assets/A320.glb");

  assert.notEqual(fighter.mass, airliner.mass);
  assert.notEqual(fighter.wingArea, airliner.wingArea);
  assert.notEqual(fighter.staticThrust, airliner.staticThrust);
  assert.notEqual(fighter.Kail, airliner.Kail);
  assert.notEqual(fighter.flaps.length, airliner.flaps.length);
});

test("every selectable aircraft model has a profile and a local GLB asset", () => {
  const markup = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const selectedModels = [...markup.matchAll(/<option value="([^"]+\.glb)"/g)].map((match) => match[1]);

  assert.deepEqual(selectedModels, AIRCRAFT_PROFILE_IDS);
  for (const url of selectedModels) {
    assert.ok(existsSync(new URL(`../${url}`, import.meta.url)), `${url} should exist`);
  }
});

test("switching an aircraft profile clamps flap selection to its available positions", () => {
  const model = new FlightModel(getAircraftProfile("assets/A320.glb"));
  model.reset({ lat: 0, lon: 0, alt: 1265, headingDeg: 90, speed: 100 });
  model.flaps = 3;
  model.trim = 0.46;
  const alpha = Math.atan2(
    -model.vel.reduce((sum, component, index) => sum + component * model.U[index], 0),
    Math.max(model.vel.reduce((sum, component, index) => sum + component * model.F[index], 0), 1)
  );
  const fighter = getAircraftProfile("assets/F16.glb");
  model.setAircraft(getAircraftProfile("assets/F16.glb"));

  assert.equal(model.flaps, 1);
  assert.equal(model.ac.name, "F-16 Fighting Falcon");
  assert.ok(Math.abs(model.trim - (fighter.Kalpha * (alpha - fighter.alphaTrim)) / fighter.Kelev) < 1e-10);
  assert.notEqual(model.trim, 0.46);
});

test("aircraft starts at or above its profile-specific safe airspeed", () => {
  const start = { lat: 0, lon: 0, alt: 1265, headingDeg: 90, speed: 100 };
  const fighterStart = getAircraftStart("assets/F16.glb", start);
  const airlinerStart = getAircraftStart("assets/A320.glb", start);

  assert.ok(fighterStart.speed >= start.speed);
  assert.ok(airlinerStart.speed > start.speed);
  assert.notEqual(fighterStart.speed, airlinerStart.speed);
});

test("initial and in-flight location changes resolve only to listed airports", () => {
  const airport = getAirport(DEFAULT_AIRPORT);
  const start = getAirportStart(airport, "assets/A320.glb");

  assert.equal(AIRPORTS.includes(airport), true);
  assert.equal(start.lat, airport.lat);
  assert.equal(start.lon, airport.lon);
  assert.equal(start.alt, airport.elevation + 1000);
  assert.equal(getAirport("not-an-airport"), null);
  assert.throws(() => getAirportStart({ icao: "ZZZZ" }, "assets/A320.glb"), RangeError);
  const spoofed = getAirportStart({ ...airport, lat: 85, lon: 170 }, "assets/A320.glb");
  assert.equal(spoofed.lat, airport.lat);
  assert.equal(spoofed.lon, airport.lon);
});

test("wind direction and turbulence produce a variable airflow vector", () => {
  const field = new WindField();
  const steady = field.update(0.1, { speed: 20, direction: 90, turbulence: 0 });
  const gusty = field.update(1, { speed: 20, direction: 90, turbulence: 0.7 });

  assert.ok(Math.abs(steady[0] + 20 / 1.943844) < 1e-10);
  assert.ok(Math.abs(steady[1]) < 1e-10);
  assert.notDeepEqual(gusty, steady);
  assert.ok(gusty.every(Number.isFinite));
});

test("crosswind changes indicated airspeed and drifts the aircraft over ground", () => {
  const profile = getAircraftProfile("assets/A320.glb");
  const calm = new FlightModel(profile);
  const windy = new FlightModel(profile);
  const start = { lat: 0, lon: 0, alt: 1265, headingDeg: 90, speed: 100 };
  calm.reset(start);
  windy.reset(start);
  const controls = { pitch: 0, roll: 0, yaw: 0, brake: false };
  calm.step(1 / 120, controls, 0);
  windy.step(1 / 120, controls, 0, 0, [0, 12, 0]);

  assert.notEqual(calm.telemetry.ias, windy.telemetry.ias);
  assert.ok(windy.telemetry.crosswind < 0);
  assert.ok(windy.lat > calm.lat);
});

test("calibrated airspeed matches true airspeed near sea level and drops with altitude", () => {
  const seaLevel = calibratedAirspeed(100, isaConditions(0));
  const highAltitude = calibratedAirspeed(250, isaConditions(10000));

  assert.ok(Math.abs(seaLevel - 100) < 0.1);
  assert.ok(highAltitude > 0 && highAltitude < 250);
});

test("stall speed telemetry follows the active aircraft profile", () => {
  const speeds = ["assets/F16.glb", "assets/A320.glb", "assets/E190.glb"].map((url) => {
    const model = new FlightModel(getAircraftProfile(url));
    model.reset({ lat: 0, lon: 0, alt: 3000, headingDeg: 0, speed: 100 });
    model.step(1 / 120, { pitch: 0, roll: 0, yaw: 0, brake: false }, 0);
    return model.telemetry.stallIas;
  });

  assert.ok(speeds.every(Number.isFinite));
  assert.equal(new Set(speeds.map((speed) => Math.round(speed * 10))).size, 3);
});

test("aircraft reset initializes level-flight lift for the selected profile", () => {
  for (const url of ["assets/F16.glb", "assets/A320.glb", "assets/E190.glb"]) {
    const model = new FlightModel(getAircraftProfile(url));
    model.reset({ lat: 0, lon: 0, alt: 1265, headingDeg: 270, speed: 100 });
    const initialAltitude = model.alt;
    for (let i = 0; i < 30 * 120; i++) {
      model.step(1 / 120, { pitch: 0, roll: 0, yaw: 0, brake: false }, 1260);
    }

    assert.equal(model.crashed, false, `${url} should not crash immediately after reset`);
    assert.ok(Number.isFinite(model.telemetry.ias));
    assert.ok(Math.abs(model.alt - initialAltitude) < 25, `${url} should hold its initial altitude`);
    assert.ok(Math.abs(model.telemetry.vs) < 2, `${url} should settle into level flight`);
  }
});

test("ground sampling falls back safely and estimates slope only from valid terrain", () => {
  const previousCesium = globalThis.Cesium;
  globalThis.Cesium = { Cartographic: class Cartographic { longitude = 0; latitude = 0; } };
  try {
    const sampler = new GroundSampler({ getHeight: () => undefined }, 12);
    const fallback = sampler.sample(0, 0, 0);
    assert.deepEqual(fallback, { height: 12, slope: 0, terrainAvailable: false });

    const terrain = new GroundSampler({
      getHeight: (position) => Math.abs(position.latitude) < 1e-8 ? 100 : 104,
    });
    const sample = terrain.sample(0, 0, 0);
    assert.equal(sample.height, 100);
    assert.ok(sample.slope > 0 && sample.slope <= 0.1);
    assert.equal(sample.terrainAvailable, true);
  } finally {
    if (previousCesium === undefined) delete globalThis.Cesium;
    else globalThis.Cesium = previousCesium;
  }
});

test("in-flight aircraft selection downloads one model for concurrent requests", async () => {
  const previousCesium = globalThis.Cesium;
  const readyListeners = [];
  let downloads = 0;
  let additions = 0;
  const model = {
    show: false,
    readyEvent: { addEventListener: (listener) => readyListeners.push(listener) },
    errorEvent: { addEventListener: () => {} },
  };
  globalThis.Cesium = {
    Model: {
      fromGltfAsync: async () => {
        downloads += 1;
        return model;
      },
    },
  };
  const visual = Object.create(AircraftVisual.prototype);
  visual.pendingLoads = new Map();
  visual.modelCache = new Map();
  visual.scene = { primitives: { add: () => { additions += 1; } } };
  try {
    const [first, second] = await Promise.all([
      visual._loadModel("assets/F16.glb", {}, 1),
      visual._loadModel("assets/F16.glb", {}, 1),
    ]);
    assert.equal(first, second);
    assert.equal(downloads, 1);
    assert.equal(additions, 1);
    readyListeners[0]();
    assert.equal(await first.readyPromise, true);
  } finally {
    if (previousCesium === undefined) delete globalThis.Cesium;
    else globalThis.Cesium = previousCesium;
  }
});

test("the model instance cache evicts least-recently-used inactive aircraft", () => {
  const removed = [];
  const visual = Object.create(AircraftVisual.prototype);
  visual.modelCache = new Map(
    ["a", "b", "c", "active"].map((url) => [url, { model: { url } }])
  );
  visual.scene = { primitives: { remove: (model) => removed.push(model.url) } };

  visual._trimModelCache("active");

  assert.equal(visual.modelCache.size, 3);
  assert.deepEqual(removed, ["a"]);
  assert.ok(visual.modelCache.has("active"));
});

test("late model loads keep the instance cache bounded", async () => {
  const previousCesium = globalThis.Cesium;
  const removed = [];
  const model = {
    show: false,
    readyEvent: { addEventListener: () => {} },
    errorEvent: { addEventListener: () => {} },
  };
  const visual = Object.create(AircraftVisual.prototype);
  visual.currentUrl = "active";
  visual.pendingLoads = new Map();
  visual.modelCache = new Map(
    ["oldest", "middle", "newest"].map((url) => [url, { model: { url } }])
  );
  visual.scene = {
    primitives: {
      add: () => {},
      remove: (cachedModel) => removed.push(cachedModel.url),
    },
  };
  globalThis.Cesium = { Model: { fromGltfAsync: async () => model } };

  try {
    await visual._loadModel("active", {}, 1);
    assert.equal(visual.modelCache.size, 3);
    assert.deepEqual(removed, ["oldest"]);
  } finally {
    if (previousCesium === undefined) delete globalThis.Cesium;
    else globalThis.Cesium = previousCesium;
  }
});

test("generated flight audio files are valid PCM WAV assets with audible samples", () => {
  for (const name of ["engine.wav", "wind.wav", "stall.wav", "sonic-boom.wav"]) {
    const wav = readFileSync(new URL(`../assets/audio/${name}`, import.meta.url));
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    assert.equal(wav.readUInt16LE(20), 1);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt32LE(24), 22050);
    assert.ok(wav.length > 44);
    assert.ok(wav.subarray(44).some((sample) => sample !== 0));
  }
});

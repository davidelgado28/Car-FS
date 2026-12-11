import test from "node:test";
import assert from "node:assert/strict";
import { Autopilot, headingError } from "../js/autopilot.js";
import { AIRCRAFT } from "../js/config.js";
import { FlightModel } from "../js/flightModel.js";

function createModel(overrides = {}) {
  const model = {
    alt: 1000,
    onGround: false,
    crashed: false,
    trim: 0,
    ac: { alphaTrim: 0.02 },
    rates: { p: 0, q: 0 },
    telemetry: { heading: 90, pitch: 0.02, roll: 0, ias: 50, V: 50, vs: 0 },
    euler: () => ({ yaw: Math.PI / 2, pitch: 0.02, roll: 0 }),
    ...overrides,
  };
  return model;
}

test("heading error chooses the shortest direction across north", () => {
  assert.equal(headingError(1, 359), 2);
  assert.equal(headingError(359, 1), -2);
});

test("engagement captures current flight targets and adjusts them within valid ranges", () => {
  const autopilot = new Autopilot();
  const model = createModel();

  assert.equal(autopilot.engage(model), true);
  assert.equal(autopilot.targetHeading, 90);
  assert.equal(autopilot.targetAltitude, 1000);
  assert.equal(autopilot.targetIas, 50);

  autopilot.adjustHeading(-100);
  autopilot.adjustAltitude(-2000);
  assert.equal(autopilot.targetHeading, 350);
  assert.equal(autopilot.targetAltitude, 0);
});

test("flight guidance commands bank, pitch, and throttle within control limits", () => {
  const autopilot = new Autopilot();
  const model = createModel();
  autopilot.engage(model);
  autopilot.targetHeading = 120;
  autopilot.targetAltitude = 1200;
  autopilot.targetIas = 60;

  const controls = autopilot.update(model);

  assert.ok(controls.roll > 0);
  assert.ok(controls.pitch > 0);
  assert.ok(controls.throttleAxis > 0);
  assert.ok(controls.roll <= 1);
  assert.ok(controls.pitch <= 0.7);
  assert.ok(controls.throttleAxis <= 1);
  assert.equal(controls.yaw, 0);
});

test("autopilot cannot engage on the ground and disengages after landing", () => {
  const autopilot = new Autopilot();
  const model = createModel({ onGround: true });

  assert.equal(autopilot.engage(model), false);
  assert.equal(autopilot.update(model), null);

  model.onGround = false;
  assert.equal(autopilot.engage(model), true);
  model.onGround = true;
  assert.equal(autopilot.update(model), null);
  assert.equal(autopilot.engaged, false);
});

test("autopilot guides the existing flight model toward heading and altitude targets", () => {
  const model = new FlightModel(AIRCRAFT);
  model.reset({ lat: 0, lon: 0, alt: 3000, headingDeg: 90, speed: 60 });
  model.throttle = 0.6;
  model.step(1 / 120, { pitch: 0, roll: 0, yaw: 0, throttleAxis: 0 }, 0);

  const autopilot = new Autopilot();
  autopilot.engage(model);
  autopilot.targetHeading = 100;
  autopilot.targetAltitude = 3100;

  for (let i = 0; i < 60 * 120; i++) {
    const controls = autopilot.update(model);
    model.throttle = Math.max(0, Math.min(1, model.throttle + controls.throttleAxis * 0.35 / 120));
    model.step(1 / 120, controls, 0);
  }

  assert.equal(model.crashed, false);
  assert.ok(Math.abs(headingError(100, model.telemetry.heading)) < 2);
  assert.ok(Math.abs(model.alt - 3100) < 100);
});

import test from "node:test";
import assert from "node:assert/strict";
import { MobileControls } from "../js/mobileControls.js";

function makeElement(bounds = { left: 0, top: 0, width: 100, height: 100 }) {
  const listeners = new Map();
  return {
    style: {},
    dataset: {},
    listeners,
    addEventListener: (name, callback) => listeners.set(name, callback),
    setPointerCapture: () => {},
    getBoundingClientRect: () => bounds,
    setAttribute: () => {},
    classList: { toggle: () => {} },
  };
}

test("touch joystick maps drag to pitch and roll, then returns to neutral", () => {
  const joystick = makeElement();
  const knob = makeElement();
  const throttle = makeElement();
  const root = {
    querySelector: (selector) => selector === "#touch-joystick" ? joystick
      : selector === "#touch-joystick-knob" ? knob : throttle,
    querySelectorAll: () => [],
  };
  let manualInputs = 0;
  const controls = new MobileControls(root, {
    handlers: {},
    setThrottle: () => {},
    onManualInput: () => { manualInputs++; },
  });

  joystick.listeners.get("pointerdown")({
    pointerId: 7,
    clientX: 80,
    clientY: 20,
    preventDefault() {},
  });
  assert.ok(Math.abs(controls.read().roll - Math.SQRT1_2) < 0.001);
  assert.ok(Math.abs(controls.read().pitch - Math.SQRT1_2) < 0.001);
  assert.equal(controls.read().manualOverride, true);

  joystick.listeners.get("pointerup")({ pointerId: 7 });
  assert.deepEqual(controls.read(), {
    pitch: 0,
    roll: 0,
    yaw: 0,
    brake: false,
    throttleAxis: 0,
    manualOverride: false,
  });
  assert.equal(manualInputs, 1);
});

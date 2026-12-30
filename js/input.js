import { clamp } from "./math.js";

const MANUAL_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyQ", "KeyE", "KeyW", "KeyS", "KeyB", "Space"];

export class InputManager {
  constructor(handlers, invertPitch = true) {
    this.h = handlers; this.invert = invertPitch;
    this.touchControls = null;
    this.keys = new Set();
    this.v = { pitch: 0, roll: 0, yaw: 0 };
    const block = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
    addEventListener("keydown", (e) => {
      if (e.code === "KeyM" && document.activeElement?.matches("input, select, textarea, [contenteditable='true']")) return;
      if (block.includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      const map = { KeyC: "camera", KeyM: "map", Digit1: "cam1", Digit2: "cam2", Digit3: "cam3", Digit4: "cam4",
        Numpad1: "cam1", Numpad2: "cam2", Numpad3: "cam3", Numpad4: "cam4",
        KeyR: "reset", KeyP: "pause", KeyF: "flapsDown", KeyV: "flapsUp",
        KeyT: "trimUp", KeyG: "trimDown", KeyH: "help", KeyY: "autopilot" };
      const fn = map[e.code]; if (fn && this.h[fn]) this.h[fn]();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());
  }

  setTouchControls(touchControls) {
    this.touchControls = touchControls;
  }

  _axis(neg, pos) { return (this.keys.has(pos) ? 1 : 0) - (this.keys.has(neg) ? 1 : 0); }
  _ramp(cur, target, dt, up) {
    const rate = target === 0 ? 4 : up;
    return cur + clamp(target - cur, -rate * dt, rate * dt);
  }

  update(dt) {
    const pitchT = this._axis("ArrowUp", "ArrowDown") * (this.invert ? 1 : -1); 
    this.v.pitch = this._ramp(this.v.pitch, pitchT, dt, 1.2);
    this.v.roll = this._ramp(this.v.roll, this._axis("ArrowLeft", "ArrowRight"), dt, 2.5);
    this.v.yaw = this._ramp(this.v.yaw, this._axis("KeyQ", "KeyE"), dt, 2.5);
    const brake = this.keys.has("KeyB") || this.keys.has("Space");
    const throttleAxis = this._axis("KeyS", "KeyW");
    const manualOverride = MANUAL_KEYS.some((key) => this.keys.has(key));
    const touch = this.touchControls ? this.touchControls.read() : null;
    return {
      pitch: touch && touch.manualOverride ? touch.pitch : this.v.pitch,
      roll: touch && touch.manualOverride ? touch.roll : this.v.roll,
      yaw: touch && touch.manualOverride ? touch.yaw : this.v.yaw,
      brake: brake || Boolean(touch && touch.brake),
      throttleAxis,
      manualOverride: manualOverride || Boolean(touch && touch.manualOverride),
    };
  }
}

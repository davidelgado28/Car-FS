import { clamp } from "./math.js";

export class MobileControls {
  constructor(root, { handlers, setThrottle, onManualInput }) {
    this.root = root;
    this.handlers = handlers;
    this.setThrottle = setThrottle;
    this.onManualInput = onManualInput;
    this.stick = root.querySelector("#touch-joystick");
    this.knob = root.querySelector("#touch-joystick-knob");
    this.rudder = 0;
    this.brake = false;
    this.pitch = 0;
    this.roll = 0;
    this.activePointer = null;
    this._bindJoystick();
    this._bindThrottle();
    this._bindRudder();
    this._bindButtons();
  }

  _bindJoystick() {
    this.stick.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.activePointer = event.pointerId;
      this.stick.setPointerCapture(event.pointerId);
      this._moveStick(event);
    });
    this.stick.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.activePointer) this._moveStick(event);
    });
    const release = (event) => {
      if (event.pointerId !== this.activePointer) return;
      this.activePointer = null;
      this.pitch = 0;
      this.roll = 0;
      this.knob.style.transform = "translate(-50%, -50%)";
    };
    this.stick.addEventListener("pointerup", release);
    this.stick.addEventListener("pointercancel", release);
  }

  _moveStick(event) {
    const bounds = this.stick.getBoundingClientRect();
    const radius = Math.max(1, Math.min(bounds.width, bounds.height) * 0.36);
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const magnitude = Math.hypot(dx, dy);
    const scale = magnitude > radius ? radius / magnitude : 1;
    const x = dx * scale;
    const y = dy * scale;
    this.roll = clamp(x / radius, -1, 1);
    this.pitch = clamp(-y / radius, -1, 1);
    this.knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    if (Math.abs(this.pitch) > 0.05 || Math.abs(this.roll) > 0.05) this.onManualInput();
  }

  _bindThrottle() {
    const throttle = this.root.querySelector("#touch-throttle");
    throttle.addEventListener("input", () => {
      this.setThrottle(Number(throttle.value) / 100);
      this.onManualInput();
    });
  }

  _bindRudder() {
    for (const button of this.root.querySelectorAll("[data-rudder]")) {
      const direction = Number(button.dataset.rudder);
      const press = (event) => {
        event.preventDefault();
        this.rudder = direction;
        this.onManualInput();
      };
      const release = () => {
        if (this.rudder === direction) this.rudder = 0;
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("pointerleave", release);
    }
  }

  _bindButtons() {
    for (const button of this.root.querySelectorAll("[data-action]")) {
      button.addEventListener("click", () => {
        const action = button.dataset.action;
        if (action === "brake") {
          this.brake = !this.brake;
          button.setAttribute("aria-pressed", String(this.brake));
          button.classList.toggle("active", this.brake);
          this.onManualInput();
        } else if (this.handlers[action]) {
          this.handlers[action]();
        }
      });
    }
  }

  read() {
    const active = this.activePointer !== null;
    return {
      pitch: this.pitch,
      roll: this.roll,
      yaw: this.rudder,
      brake: this.brake,
      throttleAxis: 0,
      manualOverride: active || this.rudder !== 0 || this.brake,
    };
  }
}

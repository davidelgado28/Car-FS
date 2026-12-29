import { D2R, clamp } from "./math.js";

const MAX_BANK = 25 * D2R;

export function headingError(target, current) {
  return ((target - current + 540) % 360) - 180;
}

export class Autopilot {
  constructor() {
    this.engaged = false;
    this.targetHeading = null;
    this.targetAltitude = null;
    this.targetIas = null;
  }

  toggle(model) {
    if (this.engaged) {
      this.disengage();
      return false;
    }
    return this.engage(model);
  }

  engage(model) {
    if (model.crashed || model.onGround) return false;

    const attitude = model.euler();
    const telemetry = model.telemetry || {};
    this.targetHeading = Number.isFinite(telemetry.heading)
      ? telemetry.heading
      : (attitude.yaw / D2R + 360) % 360;
    this.targetAltitude = model.alt;
    const currentIas = Number.isFinite(telemetry.ias) ? telemetry.ias : (telemetry.V || 0);
    this.targetIas = Math.max(currentIas, (telemetry.stallIas || 0) * 1.3);
    this.engaged = true;
    return true;
  }

  disengage() {
    this.engaged = false;
  }

  adjustHeading(degrees) {
    if (!this.engaged || !Number.isFinite(degrees)) return;
    this.targetHeading = (this.targetHeading + degrees + 360) % 360;
  }

  adjustAltitude(meters) {
    if (!this.engaged || !Number.isFinite(meters)) return;
    this.targetAltitude = Math.max(0, this.targetAltitude + meters);
  }

  update(model) {
    if (!this.engaged) return null;
    if (model.crashed || model.onGround) {
      this.disengage();
      return null;
    }

    const telemetry = model.telemetry || {};
    const attitude = model.euler();
    const heading = Number.isFinite(telemetry.heading)
      ? telemetry.heading
      : (attitude.yaw / D2R + 360) % 360;
    const pitch = Number.isFinite(telemetry.pitch) ? telemetry.pitch : attitude.pitch;
    const roll = Number.isFinite(telemetry.roll) ? telemetry.roll : attitude.roll;
    const verticalSpeed = Number.isFinite(telemetry.vs) ? telemetry.vs : 0;
    const speed = Math.max(Number.isFinite(telemetry.V) ? telemetry.V : 0, 30);
    const currentIas = Number.isFinite(telemetry.ias) ? telemetry.ias : speed;
    const rates = model.rates || { p: 0, q: 0 };

    const turnError = headingError(this.targetHeading, heading) * D2R;
    const targetRoll = clamp(turnError * 0.9, -MAX_BANK, MAX_BANK);
    const rollCommand = clamp(
      (targetRoll - roll) * 2.2 - rates.p * 0.7,
      -1,
      1
    );

    const altitudeError = this.targetAltitude - model.alt;
    const targetVerticalSpeed = clamp(altitudeError * 0.06 - verticalSpeed * 0.5, -4, 4);
    const targetPitch = Math.asin(clamp(targetVerticalSpeed / speed, -0.15, 0.15))
      + (model.ac.alphaTrim || 0);
    const pitchCommand = clamp(
      (targetPitch - pitch) * 2.4 - rates.q * 0.5 - (model.trim || 0),
      -0.7,
      0.7
    );
    const throttleAxis = clamp((this.targetIas - currentIas) * 0.05, -1, 1);

    return { pitch: pitchCommand, roll: rollCommand, yaw: 0, brake: false, throttleAxis };
  }
}

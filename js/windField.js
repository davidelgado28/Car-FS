import { D2R, MS_TO_KT } from "./math.js";

const KT_TO_MS = 1 / MS_TO_KT;

export class WindField {
  constructor() {
    this.time = 0;
  }

  update(dt, settings) {
    this.time += Math.max(dt, 0);
    const direction = settings.direction * D2R;
    const speed = Math.max(settings.speed, 0) * KT_TO_MS;
    const turbulence = Math.max(0, Math.min(settings.turbulence, 1));
    const gust = turbulence * speed * (
      0.2 * Math.sin(this.time * 0.73)
      + 0.1 * Math.sin(this.time * 1.91 + 0.8)
    );
    const crossGust = turbulence * speed * 0.16 * Math.sin(this.time * 1.13 + 2.1);
    const toward = direction + Math.PI;

    return [
      Math.sin(toward) * (speed + gust) + Math.sin(direction) * crossGust,
      Math.cos(toward) * (speed + gust) + Math.cos(direction) * crossGust,
      turbulence * speed * 0.08 * Math.sin(this.time * 1.37),
    ];
  }
}

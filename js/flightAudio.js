import { clamp } from "./math.js";

const SOURCES = {
  engine: new URL("../assets/audio/engine.wav", import.meta.url),
  wind: new URL("../assets/audio/wind.wav", import.meta.url),
  stall: new URL("../assets/audio/stall.wav", import.meta.url),
};
const SONIC_BOOM_SOURCE = new URL("../assets/audio/sonic-boom.wav", import.meta.url);

export class FlightAudio {
  constructor() {
    this.context = null;
    this.active = false;
    this.nodes = null;
    this.sonicBoomBuffer = null;
  }

  async toggle() {
    if (this.active) {
      this.active = false;
      await this.context.suspend();
      return false;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("Web Audio API não está disponível neste navegador.");
    if (!this.context) {
      this.context = new AudioContextClass();
      try {
        this.nodes = await this._createNodes();
      } catch (error) {
        await this.context.close();
        this.context = null;
        throw error;
      }
    }
    await this.context.resume();
    this.active = true;
    return true;
  }

  update(model, paused) {
    if (!this.active || !this.nodes) return;
    const now = this.context.currentTime;
    const ac = model.ac;
    const throttle = clamp(model.throttle, 0, 1);
    const airspeed = model.telemetry.V || 0;
    const audible = !paused;
    this.nodes.engine.source.playbackRate.setTargetAtTime(
      clamp((0.72 + throttle * 0.9) * (ac.audioPitch || 1), 0.6, 2.4),
      now,
      0.25
    );
    this.nodes.engine.gain.gain.setTargetAtTime(
      audible ? 0.16 * throttle * (ac.audioGain || 1) : 0,
      now,
      0.18
    );
    this.nodes.wind.gain.gain.setTargetAtTime(
      audible ? clamp(airspeed / 260, 0, 1) * 0.2 : 0,
      now,
      0.3
    );
    const warning = model.telemetry.stalled || model.telemetry.stallWarn;
    this.nodes.stall.gain.gain.setTargetAtTime(audible && warning ? 0.45 : 0, now, 0.04);
  }

  async dispose() {
    if (!this.context) return;
    this.active = false;
    await this.context.close();
    this.context = null;
    this.nodes = null;
    this.sonicBoomBuffer = null;
  }

  triggerSonicBoom() {
    if (!this.active || !this.context || !this.sonicBoomBuffer) return false;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.sonicBoomBuffer;
    gain.gain.value = 0.9;
    source.connect(gain);
    gain.connect(this.context.destination);
    source.addEventListener("ended", () => {
      source.disconnect();
      gain.disconnect();
    }, { once: true });
    source.start();
    return true;
  }

  async _createNodes() {
    const buffers = await Promise.all([...Object.entries(SOURCES), ["sonicBoom", SONIC_BOOM_SOURCE]].map(async ([name, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Não foi possível carregar o áudio ${name}: HTTP ${response.status}`);
      return [name, await this.context.decodeAudioData(await response.arrayBuffer())];
    }));
    const boom = buffers.find(([name]) => name === "sonicBoom");
    this.sonicBoomBuffer = boom[1];
    return Object.fromEntries(buffers.filter(([name]) => name !== "sonicBoom").map(([name, buffer]) => {
      const source = this.context.createBufferSource();
      const gain = this.context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(this.context.destination);
      source.start();
      return [name, { source, gain }];
    }));
  }
}

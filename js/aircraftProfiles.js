import { AIRCRAFT } from "./config.js";
import { D2R } from "./math.js";
import { G0, RHO0, isaDensity } from "./atmosphere.js";

const jetliner = {
  ...AIRCRAFT,
  name: "Jato comercial",
  mass: 65000,
  wingArea: 122.6,
  CL0: 0.2,
  CLalpha: 5.2,
  alphaStall: 15 * D2R,
  alphaStallNeg: -10 * D2R,
  stallWidth: 7 * D2R,
  CD0: 0.025,
  k: 0.045,
  flaps: [
    { label: "0°", dCL: 0, dCD: 0 },
    { label: "10°", dCL: 0.3, dCD: 0.018 },
    { label: "20°", dCL: 0.55, dCD: 0.04 },
    { label: "30°", dCL: 0.75, dCD: 0.075 },
  ],
  staticThrust: 240000,
  propPower: 80000000,
  qRef: 3000,
  Kelev: 0.8,
  Kqd: 2.8,
  Kalpha: 4.2,
  Kail: 1.7,
  Kpd: 2.7,
  Krud: 0.8,
  Krd: 2,
  Kbeta: 2.5,
  gearHeight: 3.5,
  rollFriction: 0.02,
  brakeFriction: 0.42,
  steerRate: 0.2,
  crashSink: 5.5,
  audioPitch: 0.85,
  audioGain: 1,
};

const fighter = {
  ...AIRCRAFT,
  name: "Caça",
  mass: 12000,
  wingArea: 28,
  CL0: 0.22,
  CLalpha: 4.8,
  alphaStall: 19 * D2R,
  alphaStallNeg: -14 * D2R,
  stallWidth: 8 * D2R,
  CD0: 0.024,
  k: 0.05,
  flaps: [
    { label: "0°", dCL: 0, dCD: 0 },
    { label: "Pouso", dCL: 0.3, dCD: 0.04 },
  ],
  staticThrust: 85000,
  propPower: 30000000,
  qRef: 6500,
  Kelev: 2.2,
  Kqd: 3.5,
  Kalpha: 4.5,
  Kail: 5.5,
  Kpd: 3.3,
  Krud: 1.8,
  Krd: 2.7,
  Kbeta: 3.2,
  gearHeight: 2.5,
  rollFriction: 0.025,
  brakeFriction: 0.48,
  steerRate: 0.35,
  crashSink: 6,
  audioPitch: 1.35,
  audioGain: 1.1,
};

const overrides = {
  "assets/A318.glb": { ...jetliner, name: "Airbus A318", mass: 59500, staticThrust: 210000 },
  "assets/A319.glb": { ...jetliner, name: "Airbus A319", mass: 62500, staticThrust: 230000 },
  "assets/A320.glb": { ...jetliner, name: "Airbus A320", mass: 73500 },
  "assets/A321.glb": { ...jetliner, name: "Airbus A321", mass: 90000, staticThrust: 290000 },
  "assets/A350.glb": { ...jetliner, name: "Airbus A350", mass: 280000, wingArea: 443, staticThrust: 700000 },
  "assets/A380.glb": { ...jetliner, name: "Airbus A380", mass: 575000, wingArea: 845, staticThrust: 1200000 },
  "assets/B737.glb": { ...jetliner, name: "Boeing 737", mass: 70000, wingArea: 125 },
  "assets/B787.glb": { ...jetliner, name: "Boeing 787", mass: 220000, wingArea: 325, staticThrust: 600000 },
  "assets/DassaultMirage.glb": { ...fighter, name: "Dassault Mirage", mass: 10000, wingArea: 41, staticThrust: 65000 },
  "assets/F16.glb": { ...fighter, name: "F-16 Fighting Falcon", mass: 12000, wingArea: 28, staticThrust: 85000 },
  "assets/E190.glb": { ...jetliner, name: "Embraer E190", mass: 50000, wingArea: 92, staticThrust: 150000, gearHeight: 3.1 },
  "assets/E170.glb": { ...jetliner, name: "Embraer E170", mass: 39000, wingArea: 73, staticThrust: 120000, gearHeight: 3 },
};

export function getAircraftProfile(url) {
  const profile = overrides[url] || AIRCRAFT;
  return { ...profile, flaps: profile.flaps.map((flap) => ({ ...flap })) };
}

export function getAircraftStart(url, start) {
  const profile = getAircraftProfile(url);
  const cleanFlaps = profile.flaps[0];
  const maxLift = profile.CL0 + cleanFlaps.dCL + profile.CLalpha * profile.alphaStall;
  const stallIas = Math.sqrt((2 * profile.mass * G0) / (RHO0 * profile.wingArea * maxLift));
  const densityRatio = isaDensity(start.alt) / RHO0;
  return { ...start, speed: Math.max(start.speed, (stallIas / Math.sqrt(densityRatio)) * 1.45) };
}

export const AIRCRAFT_PROFILE_IDS = Object.freeze(Object.keys(overrides));

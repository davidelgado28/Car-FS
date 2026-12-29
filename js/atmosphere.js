export const G0 = 9.80665;   
export const RHO0 = 1.225;   
const R_AIR = 287.053;
const GAMMA = 1.4;

export function isaConditions(h) {
  h = Math.max(0, h);
  let temperature, pressure;
  if (h <= 11000) {
    temperature = 288.15 - 0.0065 * h;
    pressure = 101325 * Math.pow(temperature / 288.15, 5.25588);
  } else {
    temperature = 216.65;
    pressure = 22632.06 * Math.exp(-(h - 11000) / 6341.6);
  }
  return {
    temperature,
    pressure,
    density: pressure / (R_AIR * temperature),
    speedOfSound: Math.sqrt(GAMMA * R_AIR * temperature),
  };
}

export function isaDensity(h) {
  return isaConditions(h).density;
}

export function calibratedAirspeed(trueAirspeed, conditions) {
  const mach = Math.max(0, trueAirspeed) / conditions.speedOfSound;
  const impactPressure = conditions.pressure * (
    Math.pow(1 + ((GAMMA - 1) / 2) * mach * mach, GAMMA / (GAMMA - 1)) - 1
  );
  const seaLevelSoundSpeed = Math.sqrt(GAMMA * R_AIR * 288.15);
  return seaLevelSoundSpeed * Math.sqrt(
    (2 / (GAMMA - 1))
      * (Math.pow(impactPressure / 101325 + 1, (GAMMA - 1) / GAMMA) - 1)
  );
}

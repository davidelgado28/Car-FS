const EARTH_RADIUS = 6371000;

export class GroundSampler {
  constructor(globe, fallbackHeight = 0) {
    this.globe = globe;
    this.fallbackHeight = fallbackHeight;
    this.current = new Cesium.Cartographic();
    this.ahead = new Cesium.Cartographic();
    this.lastValid = null;
  }

  sample(longitude, latitude, headingDegrees) {
    this.current.longitude = longitude;
    this.current.latitude = latitude;
    const height = this.globe.getHeight(this.current);
    const groundHeight = Number.isFinite(height) ? height : this._nearbyHeight(longitude, latitude);
    const distance = 40;
    const heading = (headingDegrees * Math.PI) / 180;
    const cosLatitude = Math.max(Math.abs(Math.cos(latitude)), 0.05);
    this.ahead.latitude = latitude + (distance * Math.cos(heading)) / EARTH_RADIUS;
    this.ahead.longitude = longitude + (distance * Math.sin(heading)) / (EARTH_RADIUS * cosLatitude);
    const aheadHeight = this.globe.getHeight(this.ahead);
    const slope = Number.isFinite(height) && Number.isFinite(aheadHeight)
      ? Math.max(-1, Math.min(1, (aheadHeight - groundHeight) / distance))
      : 0;

    if (Number.isFinite(height)) {
      this.lastValid = { longitude, latitude, height };
    }

    return {
      height: groundHeight,
      slope,
      terrainAvailable: Number.isFinite(height),
    };
  }

  _nearbyHeight(longitude, latitude) {
    if (this.lastValid) {
      const northDistance = (latitude - this.lastValid.latitude) * EARTH_RADIUS;
      const eastDistance = (longitude - this.lastValid.longitude)
        * EARTH_RADIUS
        * Math.max(Math.abs(Math.cos(latitude)), 0.05);
      if (Math.hypot(northDistance, eastDistance) <= 200) return this.lastValid.height;
    }
    return this.fallbackHeight;
  }
}

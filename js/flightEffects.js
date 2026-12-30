import { D2R, clamp } from "./math.js";

const CLOUD_COUNT = 24;
const CLOUD_REFRESH_SECONDS = 12;
const CONTRAIL_MIN_ALTITUDE = 7500;
const CONTRAIL_SAMPLE_SECONDS = 0.18;
const CONTRAIL_MAX_POINTS = 100;
const BOOM_MACH = 1.02;
const BOOM_RESET_MACH = 0.97;

function localToWorld(model, east, north, up) {
  const position = Cesium.Cartesian3.fromRadians(model.lon, model.lat, model.alt);
  const frame = Cesium.Transforms.eastNorthUpToFixedFrame(position);
  return Cesium.Matrix4.multiplyByPoint(
    frame,
    new Cesium.Cartesian3(east, north, up),
    new Cesium.Cartesian3()
  );
}

function sunElevationDegrees(date, longitude, latitude) {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = Math.floor(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - yearStart) / 86400000
  );
  const declination = 23.44 * D2R * Math.sin((2 * Math.PI * (284 + day)) / 365);
  const solarHour = (date.getUTCHours() + date.getUTCMinutes() / 60 + longitude / 15 + 24) % 24;
  const hourAngle = (solarHour - 12) * 15 * D2R;
  const elevation = Math.asin(
    Math.sin(latitude) * Math.sin(declination)
      + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle)
  );
  return elevation / D2R;
}

export class FlightEffects {
  constructor(viewer, cityLightsLayer = null) {
    this.viewer = viewer;
    this.scene = viewer.scene;
    this.cityLightsLayer = cityLightsLayer;
    this.onSonicBoom = null;
    this.supersonic = false;
    this.cloudTime = CLOUD_REFRESH_SECONDS;
    this.contrailTime = 0;
    this.clouds = null;
    this.cloudEntries = [];
    this.trailPoints = [[], []];
    this.trails = null;
    this.boom = viewer.entities.add({
      show: false,
      position: Cesium.Cartesian3.ZERO,
      orientation: Cesium.Quaternion.IDENTITY,
      cylinder: {
        length: 240,
        topRadius: 0,
        bottomRadius: 80,
        slices: 48,
        material: new Cesium.Color(0.72, 0.88, 1, 0.16),
        outline: true,
        outlineColor: new Cesium.Color(0.82, 0.94, 1, 0.38),
        numberOfVerticalLines: 0,
      },
    });
    this._createClouds();
    this._createContrails();
  }

  update(dt, model, date, mach) {
    this._updateCityLights(date, model.lon, model.lat);
    this._updateClouds(dt, model);
    this._updateContrails(dt, model, mach);
    this._updateSonicBoom(model, mach);
  }

  _updateCityLights(date, longitude, latitude) {
    if (this.cityLightsLayer) {
      this.cityLightsLayer.show = sunElevationDegrees(date, longitude, latitude) < -6;
    }
  }

  _createClouds() {
    if (typeof Cesium.CloudCollection !== "function") return;
    this.clouds = this.scene.primitives.add(new Cesium.CloudCollection());
    const cloudCount = window.matchMedia("(pointer: coarse)").matches
      ? Math.floor(CLOUD_COUNT / 2)
      : CLOUD_COUNT;
    for (let index = 0; index < cloudCount; index++) {
      const phase = index * 2.399963229728653;
      const distance = 2200 + (index % 7) * 1050;
      const east = Math.cos(phase) * distance;
      const north = Math.sin(phase) * distance;
      const height = 900 + (index % 5) * 520;
      const cloud = this.clouds.add({
        position: Cesium.Cartesian3.ZERO,
        scale: new Cesium.Cartesian2(750 + (index % 4) * 240, 450 + (index % 3) * 170),
        maximumSize: new Cesium.Cartesian3(
          700 + (index % 4) * 220,
          520 + (index % 3) * 140,
          320 + (index % 5) * 60
        ),
        slice: 0.3 + (index % 4) * 0.08,
        brightness: 0.82 + (index % 4) * 0.05,
      });
      this.cloudEntries.push({ cloud, east, north, height });
    }
  }

  _updateClouds(dt, model) {
    if (!this.clouds) return;
    this.cloudTime += Math.max(dt, 0);
    if (this.cloudTime < CLOUD_REFRESH_SECONDS) return;
    this.cloudTime = 0;
    for (const entry of this.cloudEntries) {
      entry.cloud.position = localToWorld(model, entry.east, entry.north, entry.height);
    }
    this.scene.requestRender();
  }

  _createContrails() {
    this.trails = this.scene.primitives.add(new Cesium.PolylineCollection());
    for (let index = 0; index < 2; index++) {
      this.trails.add({
        positions: [],
        width: 3,
        show: false,
        material: Cesium.Material.fromType("Color", {
          color: new Cesium.Color(0.92, 0.96, 1, 0.38),
        }),
      });
    }
  }

  _updateContrails(dt, model, mach) {
    this.contrailTime += Math.max(dt, 0);
    if (!this.trails || this.contrailTime < CONTRAIL_SAMPLE_SECONDS) return;
    this.contrailTime = 0;
    const coldAir = model.telemetry.temperature < 238;
    const visible = model.alt > CONTRAIL_MIN_ALTITUDE && coldAir && mach > 0.62 && !model.onGround;
    const halfSpan = Math.sqrt(model.ac.wingArea) * 2.3;

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      const point = localToWorld(
        model,
        model.F[0] * -10 + model.R[0] * halfSpan * sign,
        model.F[1] * -10 + model.R[1] * halfSpan * sign,
        model.F[2] * -10 + model.R[2] * halfSpan * sign
      );
      this.trailPoints[side].push(point);
      if (this.trailPoints[side].length > CONTRAIL_MAX_POINTS) this.trailPoints[side].shift();
      const line = this.trails.get(side);
      line.show = visible && this.trailPoints[side].length > 2;
      line.positions = visible ? [...this.trailPoints[side]] : [];
      if (!visible) this.trailPoints[side].length = 0;
    }
    this.scene.requestRender();
  }

  _updateSonicBoom(model, mach) {
    if (mach < BOOM_RESET_MACH) this.supersonic = false;
    if (!this.supersonic && mach >= BOOM_MACH) {
      this.supersonic = true;
      if (this.onSonicBoom) this.onSonicBoom();
    }
    this.boom.show = mach >= 1 && !model.onGround && !model.crashed;
    if (!this.boom.show) return;

    const aircraftPosition = Cesium.Cartesian3.fromRadians(model.lon, model.lat, model.alt);
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(aircraftPosition);
    const direction = Cesium.Matrix4.multiplyByPointAsVector(
      enu,
      new Cesium.Cartesian3(model.F[0], model.F[1], model.F[2]),
      new Cesium.Cartesian3()
    );
    Cesium.Cartesian3.normalize(direction, direction);
    const axis = Cesium.Cartesian3.cross(
      Cesium.Cartesian3.UNIT_Z,
      direction,
      new Cesium.Cartesian3()
    );
    const axisLength = Cesium.Cartesian3.magnitude(axis);
    if (axisLength > 1e-8) Cesium.Cartesian3.divideByScalar(axis, axisLength, axis);
    else Cesium.Cartesian3.clone(Cesium.Cartesian3.UNIT_X, axis);
    const angle = Math.acos(clamp(Cesium.Cartesian3.dot(Cesium.Cartesian3.UNIT_Z, direction), -1, 1));
    this.boom.orientation = Cesium.Quaternion.fromAxisAngle(axis, angle, new Cesium.Quaternion());
    this.boom.position = Cesium.Cartesian3.add(
      aircraftPosition,
      Cesium.Cartesian3.multiplyByScalar(direction, -120, new Cesium.Cartesian3()),
      new Cesium.Cartesian3()
    );
    const opacity = clamp(0.12 + (mach - 1) * 0.035, 0.12, 0.24);
    this.boom.cylinder.material = new Cesium.Color(0.72, 0.88, 1, opacity);
  }

  destroy() {
    if (this.boom && !this.boom.isDestroyed()) this.viewer.entities.remove(this.boom);
    if (this.clouds && !this.clouds.isDestroyed()) this.scene.primitives.remove(this.clouds);
    if (this.trails && !this.trails.isDestroyed()) this.scene.primitives.remove(this.trails);
  }
}

import { AIRPORTS } from "./airports.js";

export class FlightMap {
  constructor(container, onAirportPicked) {
    this.onAirportPicked = onAirportPicked;
    this.lastLon = null;
    this.lastLat = null;
    this.lastHeading = null;
    this.cameraHeight = 60000;
    this.followAircraft = true;
    this.viewer = new Cesium.Viewer(container, {
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      sceneMode: Cesium.SceneMode.SCENE2D,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      baseLayer: new Cesium.ImageryLayer(
        new Cesium.OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" })
      ),
      requestRenderMode: true,
    });
    this.viewer.scene.screenSpaceCameraController.enableInputs = true;
    this.viewer.scene.globe.enableLighting = false;
    const aircraftIcon = document.createElement("canvas");
    aircraftIcon.width = 32;
    aircraftIcon.height = 32;
    const context = aircraftIcon.getContext("2d");
    context.translate(16, 16);
    context.beginPath();
    context.moveTo(0, -14);
    context.lineTo(4, 8);
    context.lineTo(0, 5);
    context.lineTo(-4, 8);
    context.closePath();
    context.fillStyle = "#ffd84d";
    context.strokeStyle = "#101820";
    context.lineWidth = 2;
    context.fill();
    context.stroke();
    this.aircraft = this.viewer.entities.add({
      id: "player-aircraft",
      position: Cesium.Cartesian3.fromDegrees(0, 0),
      billboard: {
        image: aircraftIcon,
        width: 28,
        height: 28,
        alignedAxis: Cesium.Cartesian3.UNIT_Z,
      },
    });
    this.airportEntities = AIRPORTS.map((airport) => this.viewer.entities.add({
      id: `airport:${airport.icao}`,
      position: Cesium.Cartesian3.fromDegrees(airport.lon, airport.lat),
      properties: { icao: airport.icao },
      point: {
        pixelSize: 9,
        color: Cesium.Color.fromCssColorString("#5cff8a"),
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: airport.icao,
        font: "12px sans-serif",
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(0, -14),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    }));
    this.inputHandler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    this.inputHandler.setInputAction(({ position }) => {
      const picked = this.viewer.scene.pick(position);
      const icao = picked?.id?.properties?.icao?.getValue(Cesium.JulianDate.now());
      if (!icao) return;
      const airport = AIRPORTS.find((entry) => entry.icao === icao);
      if (airport) this.onAirportPicked(airport);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  update(model) {
    const heading = model.telemetry.heading || 0;
    let changed = model.lon !== this.lastLon || model.lat !== this.lastLat;
    this.aircraft.position = Cesium.Cartesian3.fromRadians(model.lon, model.lat, 0);

    if (this.followAircraft && changed) {
      this.viewer.camera.setView({
        destination: Cesium.Cartesian3.fromRadians(model.lon, model.lat, this.cameraHeight),
        orientation: { heading: 0 },
      });
    }
    this.lastLon = model.lon;
    this.lastLat = model.lat;

    if (heading !== this.lastHeading) {
      this.aircraft.billboard.rotation = Cesium.Math.toRadians(-heading);
      this.lastHeading = heading;
      changed = true;
    }

    if (changed) this.viewer.scene.requestRender();
  }

  resize() {
    this.viewer.resize();
    this.viewer.scene.requestRender();
  }

  setFollowing(follow) {
    this.followAircraft = follow;
    if (follow) {
      this.lastLon = null;
      this.lastLat = null;
    }
  }
}

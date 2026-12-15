export class FlightMap {
  constructor(container, aircraftMarker) {
    this.marker = aircraftMarker;
    this.lastLon = null;
    this.lastLat = null;
    this.lastHeading = null;
    this.cameraHeight = 60000;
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
    this.viewer.scene.screenSpaceCameraController.enableInputs = false;
    this.viewer.scene.globe.enableLighting = false;
  }

  update(model) {
    const heading = model.telemetry.heading || 0;
    let changed = false;

    if (model.lon !== this.lastLon || model.lat !== this.lastLat) {
      this.viewer.camera.setView({
        destination: Cesium.Cartesian3.fromRadians(model.lon, model.lat, this.cameraHeight),
        orientation: { heading: 0 },
      });
      this.lastLon = model.lon;
      this.lastLat = model.lat;
      changed = true;
    }

    if (heading !== this.lastHeading) {
      this.marker.style.transform = `translate(-50%, -50%) rotate(${heading}deg)`;
      this.lastHeading = heading;
      changed = true;
    }

    if (changed) this.viewer.scene.requestRender();
  }

  resize() {
    this.viewer.resize();
    this.viewer.scene.requestRender();
  }
}

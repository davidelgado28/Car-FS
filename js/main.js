import { CONFIG, AIRCRAFT } from "./config.js";
import { clamp } from "./math.js";
import { createViewer, AircraftVisual, computePose } from "./cesiumSetup.js";
import { FlightModel } from "./flightModel.js";
import { InputManager } from "./input.js";
import { CameraController } from "./cameras.js";
import { HUD } from "./hud.js";
import { Autopilot } from "./autopilot.js";
import { FlightMap } from "./map.js";

(async function boot() {
  const { viewer, terrainOk, hasToken } = await createViewer();
  const banner = document.getElementById("banner");
  if (!hasToken) { banner.style.display = "block"; banner.textContent = "Sem token do Cesium ion: usando mapa OpenStreetMap e terreno plano (edite js/config.js)."; }
  else if (!terrainOk) { banner.style.display = "block"; banner.textContent = "Não foi possível carregar o World Terrain (verifique o token)."; }

  const visual = new AircraftVisual(viewer.scene);
  const planeSelect = document.getElementById("plane-select");
  await visual.load(planeSelect.value);

  planeSelect.onchange = async (e) => {
    await visual.load(e.target.value);
  };

  const model = new FlightModel(AIRCRAFT);
  model.reset(CONFIG.start);
  const cams = new CameraController(viewer, visual, CONFIG.camera);
  const hud = new HUD();
  const autopilot = new Autopilot();
  const flightMap = new FlightMap("mapContainer", document.getElementById("map-aircraft"));
  const ui = { paused: false, mapVisible: false };
  const setMapVisible = (visible) => {
    ui.mapVisible = visible;
    document.body.classList.toggle("map-open", visible);
    if (visible) {
      requestAnimationFrame(() => {
        if (!ui.mapVisible) return;
        viewer.resize();
        flightMap.resize();
        flightMap.update(model);
      });
    }
  };

  const refreshAutopilot = () => hud.updateAutopilot(autopilot, model);
  const toggleAutopilot = () => {
    autopilot.toggle(model);
    refreshAutopilot();
  };
  document.getElementById("ap-toggle").addEventListener("click", toggleAutopilot);
  document.getElementById("ap-heading-down").addEventListener("click", () => {
    autopilot.adjustHeading(-10);
    refreshAutopilot();
  });
  document.getElementById("ap-heading-up").addEventListener("click", () => {
    autopilot.adjustHeading(10);
    refreshAutopilot();
  });
  document.getElementById("ap-altitude-down").addEventListener("click", () => {
    autopilot.adjustAltitude(-500 / 3.28084);
    refreshAutopilot();
  });
  document.getElementById("ap-altitude-up").addEventListener("click", () => {
    autopilot.adjustAltitude(500 / 3.28084);
    refreshAutopilot();
  });

  const input = new InputManager({
    camera: () => cams.toggle(),
    map: () => setMapVisible(!ui.mapVisible),
    cam1: () => cams.setMode(0),
    cam2: () => cams.setMode(1),
    cam3: () => cams.setMode(2),
    cam4: () => cams.setMode(3),
    reset: () => { autopilot.disengage(); model.reset(CONFIG.start); cams.snap(); refreshAutopilot(); },
    pause: () => (ui.paused = !ui.paused),
    flapsDown: () => (model.flaps = clamp(model.flaps + 1, 0, AIRCRAFT.flaps.length - 1)),
    flapsUp: () => (model.flaps = clamp(model.flaps - 1, 0, AIRCRAFT.flaps.length - 1)),
    trimUp: () => (model.trim = clamp(model.trim + 0.02, -0.5, 0.5)),
    trimDown: () => (model.trim = clamp(model.trim - 0.02, -0.5, 0.5)),
    help: () => hud.toggleHelp(),
    autopilot: toggleAutopilot,
  }, CONFIG.invertPitchKeys);

  const globe = viewer.scene.globe;
  const carto = new Cesium.Cartographic(), cartoAhead = new Cesium.Cartographic();
  let groundH = CONFIG.start.alt - 3000, slope = 0;
  function sampleGround() {
    carto.longitude = model.lon; carto.latitude = model.lat;
    const h = globe.getHeight(carto); 
    if (h !== undefined) {
      groundH = h;
      const d = 40, psi = model.telemetry.heading ? (model.telemetry.heading * Math.PI) / 180 : 0;
      cartoAhead.latitude = model.lat + (d * Math.cos(psi)) / 6371000;
      cartoAhead.longitude = model.lon + (d * Math.sin(psi)) / (6371000 * Math.cos(model.lat));
      const h2 = globe.getHeight(cartoAhead);
      slope = h2 !== undefined ? clamp((h2 - h) / d, -1, 1) : 0;
    }
  }

  const rm = globe.tileLoadProgressEvent.addEventListener((n) => {
    if (n === 0) { document.getElementById("loading").classList.add("done"); rm(); }
  });
  setTimeout(() => document.getElementById("loading").classList.add("done"), 8000);

  let last = performance.now();
  viewer.scene.preRender.addEventListener(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    let ctrl = input.update(dt);

    if (!ui.paused) {
      if (autopilot.engaged && ctrl.manualOverride) autopilot.disengage();
      const autopilotControls = autopilot.update(model);
      if (autopilotControls) ctrl = { ...ctrl, ...autopilotControls };
      model.throttle = clamp(model.throttle + ctrl.throttleAxis * 0.35 * dt, 0, 1);
      sampleGround();
      for (let rem = dt; rem > 1e-6; ) { const h = Math.min(rem, 1 / 120); model.step(h, ctrl, groundH, slope); rem -= h; }
    }
    const { position, rot } = computePose(model);
    visual.setPose(position, rot);
    
    const hdgRad = ((model.telemetry.heading || 0) * Math.PI) / 180;
    cams.update(ui.paused ? 0 : dt, position, rot, hdgRad, model);
    
    hud.update(model.telemetry, model, ui, cams.label);
    refreshAutopilot();
    if (ui.mapVisible) flightMap.update(model);
  });
})();    

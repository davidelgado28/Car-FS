import { CONFIG } from "./config.js";
import { clamp } from "./math.js";
import { createViewer, AircraftVisual, computePose } from "./cesiumSetup.js";
import { FlightModel } from "./flightModel.js";
import { getAircraftProfile, getAircraftStart } from "./aircraftProfiles.js";
import { GroundSampler } from "./groundSampler.js";
import { FlightAudio } from "./flightAudio.js";
import { InputManager } from "./input.js";
import { CameraController } from "./cameras.js";
import { HUD } from "./hud.js";
import { Autopilot } from "./autopilot.js";
import { FlightMap } from "./map.js";

(async function boot() {
  const loading = document.getElementById("loading");
  const loadingStatus = document.getElementById("loading-status");
  const banner = document.getElementById("banner");
  const warnings = new Map();
  const renderWarnings = () => {
    banner.style.display = warnings.size ? "block" : "none";
    banner.textContent = [...warnings.values()].join(" · ");
  };
  let terrainReady = false;
  let aircraftReady = false;
  const finishLoading = () => {
    if (terrainReady && aircraftReady) {
      loading.classList.add("done");
      loading.setAttribute("aria-busy", "false");
    }
  };
  const { viewer, terrainOk, hasToken } = await createViewer({
    onTerrainStatus: ({ message, done, degraded = false }) => {
      loadingStatus.textContent = message;
      if (degraded) {
        warnings.set("terrain", message);
        renderWarnings();
      }
      if (done) {
        terrainReady = true;
        finishLoading();
      }
    },
  });
  if (!hasToken) warnings.set("terrain", "Sem token Cesium ion; usando OSM e terreno elipsoidal.");
  else if (!terrainOk) warnings.set("terrain", "World Terrain indisponível; usando superfície elipsoidal.");
  renderWarnings();

  const visual = new AircraftVisual(viewer.scene);
  const planeSelect = document.getElementById("plane-select");
  const model = new FlightModel(getAircraftProfile(planeSelect.value));
  model.reset(getAircraftStart(planeSelect.value, CONFIG.start));
  const initialModelLoaded = await visual.load(planeSelect.value);
  aircraftReady = true;
  if (!initialModelLoaded) {
    loadingStatus.textContent = "Aeronave indisponível; usando modelo de fallback.";
    warnings.set("aircraft", "Aeronave indisponível; usando modelo de fallback.");
  }
  renderWarnings();
  finishLoading();

  const cams = new CameraController(viewer, visual, CONFIG.camera);
  const hud = new HUD();
  const autopilot = new Autopilot();
  const flightMap = new FlightMap("mapContainer", document.getElementById("map-aircraft"));
  const flightAudio = new FlightAudio();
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

  let aircraftChangeSequence = 0;
  planeSelect.onchange = async (e) => {
    const changeSequence = ++aircraftChangeSequence;
    const url = e.target.value;
    model.setAircraft(getAircraftProfile(url));
    autopilot.disengage();
    const loaded = await visual.load(url);
    if (changeSequence !== aircraftChangeSequence) return;
    if (loaded) warnings.delete("aircraft");
    else warnings.set("aircraft", "Aeronave indisponível; usando modelo de fallback.");
    renderWarnings();
  };

  const audioToggle = document.getElementById("audio-toggle");
  const audioStatus = document.getElementById("audio-status");
  audioToggle.addEventListener("click", async () => {
    audioToggle.disabled = true;
    audioStatus.textContent = "Carregando sons…";
    try {
      const active = await flightAudio.toggle();
      audioToggle.textContent = active ? "Desativar áudio" : "Ativar áudio";
      audioToggle.setAttribute("aria-pressed", String(active));
      audioStatus.textContent = active ? "Motor e vento ativos" : "Áudio desligado";
    } catch (error) {
      console.error("Falha ao iniciar áudio:", error);
      audioStatus.textContent = error.message;
    } finally {
      audioToggle.disabled = false;
    }
  });
  addEventListener("pagehide", () => { flightAudio.dispose(); }, { once: true });

  const timeControl = document.getElementById("time-of-day");
  const timeLabel = document.getElementById("time-of-day-label");
  const baseSimulationDate = new Date(CONFIG.simTimeUtc);
  const updateTimeOfDay = () => {
    const hours = Number(timeControl.value);
    const hour = Math.floor(hours);
    const minute = Math.round((hours - hour) * 60);
    const simulationDate = new Date(baseSimulationDate);
    simulationDate.setUTCHours(hour, minute, 0, 0);
    viewer.clock.currentTime = Cesium.JulianDate.fromDate(simulationDate);
    timeLabel.value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} UTC`;
  };
  timeControl.value = String(Number(baseSimulationDate.getUTCHours()) + baseSimulationDate.getUTCMinutes() / 60);
  timeControl.addEventListener("input", updateTimeOfDay);
  updateTimeOfDay();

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
    reset: () => { autopilot.disengage(); model.reset(getAircraftStart(planeSelect.value, CONFIG.start)); cams.snap(); refreshAutopilot(); },
    pause: () => (ui.paused = !ui.paused),
    flapsDown: () => (model.flaps = clamp(model.flaps + 1, 0, model.ac.flaps.length - 1)),
    flapsUp: () => (model.flaps = clamp(model.flaps - 1, 0, model.ac.flaps.length - 1)),
    trimUp: () => (model.trim = clamp(model.trim + 0.02, -0.5, 0.5)),
    trimDown: () => (model.trim = clamp(model.trim - 0.02, -0.5, 0.5)),
    help: () => hud.toggleHelp(),
    autopilot: toggleAutopilot,
  }, CONFIG.invertPitchKeys);

  const globe = viewer.scene.globe;
  const groundSampler = new GroundSampler(globe);
  let groundH = 0, slope = 0;
  function sampleGround() {
    const sample = groundSampler.sample(model.lon, model.lat, model.telemetry.heading || 0);
    groundH = sample.height;
    slope = sample.slope;
  }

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
    cams.update(ui.paused ? 0 : dt, position, rot, hdgRad, model, model.telemetry.ias);
    flightAudio.update(model, ui.paused);
    
    hud.update(model.telemetry, model, ui, cams.label);
    refreshAutopilot();
    if (ui.mapVisible) flightMap.update(model);
  });
})().catch((error) => {
  console.error("Falha ao iniciar o simulador:", error);
  const banner = document.getElementById("banner");
  banner.style.display = "block";
  banner.textContent = "Falha ao iniciar o simulador. Atualize a página ou verifique a conexão.";
  document.getElementById("loading").setAttribute("aria-busy", "false");
  document.getElementById("loading").classList.add("done");
});

import { CONFIG } from "./config.js";
import { getAircraftProfile } from "./aircraftProfiles.js";

export async function createViewer({ onTerrainStatus = () => {} } = {}) {
  const hasToken = !CONFIG.ionToken.startsWith("COLE");
  Cesium.Ion.defaultAccessToken = CONFIG.ionToken;
  const options = {
    animation: false, timeline: false, baseLayerPicker: false, geocoder: false, homeButton: false,
    sceneModePicker: false, navigationHelpButton: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
  };
  if (!hasToken) {
    options.baseLayer = new Cesium.ImageryLayer(
      new Cesium.OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" })
    );
  }
  const viewer = new Cesium.Viewer("cesiumContainer", options);

  const scene = viewer.scene;
  const cityLightsLayer = viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_CityLights_2012/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpg",
    maximumLevel: 8,
    credit: new Cesium.Credit("NASA Global Imagery Browse Services"),
  }));
  cityLightsLayer.show = false;
  cityLightsLayer.alpha = 0.82;
  const buildingsPromise = hasToken && typeof Cesium.createOsmBuildingsAsync === "function"
    ? Cesium.createOsmBuildingsAsync().then((buildings) => {
      buildings.shadows = Cesium.ShadowMode.ENABLED;
      scene.primitives.add(buildings);
      return true;
    }).catch((error) => {
      console.warn("Falha ao carregar edifícios 3D:", error);
      return false;
    })
    : Promise.resolve(false);

  let terrainOk = false;
  let terrainProvider = new Cesium.EllipsoidTerrainProvider();
  if (hasToken) {
    onTerrainStatus({ message: "Conectando ao terreno Cesium ion…", done: false });
    let timeoutId;
    try {
      terrainProvider = await Promise.race([
        Cesium.createWorldTerrainAsync({ requestWaterMask: true, requestVertexNormals: true }),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error("Tempo limite ao inicializar o terreno")), CONFIG.terrainTimeoutMs);
        }),
      ]);
      viewer.terrainProvider = terrainProvider;
      terrainOk = true;
    } catch (error) {
      console.warn("Falha ao carregar World Terrain:", error);
      viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider();
      onTerrainStatus({ message: "Terreno indisponível; usando superfície elipsoidal.", done: true, degraded: true });
    } finally {
      clearTimeout(timeoutId);
    }
  } else {
    viewer.terrainProvider = terrainProvider;
    onTerrainStatus({ message: "Sem token Cesium ion; usando terreno elipsoidal.", done: true });
  }

  scene.globe.depthTestAgainstTerrain = true;
  scene.globe.enableLighting = true;
  scene.globe.showWaterEffect = true;
  scene.globe.showGroundAtmosphere = true;
  scene.skyAtmosphere.show = true;
  scene.fog.enabled = true;
  viewer.shadows = true;
  scene.shadowMap.enabled = true;
  scene.shadowMap.softShadows = true;
  scene.shadowMap.size = window.matchMedia("(pointer: coarse)").matches ? 512 : 2048;
  viewer.clock.currentTime = Cesium.JulianDate.fromIso8601(CONFIG.simTimeUtc);
  viewer.clock.shouldAnimate = false;

  if (terrainOk) {
    let sawPendingTiles = false;
    let finished = false;
    let removeTileListener;
    let removeErrorListener;
    let tileTimeout;
    const finish = (message, degraded = false) => {
      if (finished) return;
      finished = true;
      clearTimeout(tileTimeout);
      if (removeTileListener) removeTileListener();
      if (removeErrorListener) removeErrorListener();
      onTerrainStatus({ message, done: true, degraded });
    };
    removeTileListener = scene.globe.tileLoadProgressEvent.addEventListener((remaining) => {
      if (remaining > 0) {
        sawPendingTiles = true;
          onTerrainStatus({ message: `Carregando terreno… ${remaining} blocos pendentes.`, done: false });
      } else if (sawPendingTiles) {
        finish("Terreno carregado.");
      }
    });
    if (terrainProvider.errorEvent && terrainProvider.errorEvent.addEventListener) {
      removeErrorListener = terrainProvider.errorEvent.addEventListener((error) => {
        console.warn("Falha ao carregar bloco de terreno:", error);
        viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider();
        terrainOk = false;
        finish("Falha no terreno; usando superfície elipsoidal.", true);
      });
    }
    tileTimeout = setTimeout(() => {
      if (finished) return;
      viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider();
      terrainOk = false;
      finish("O terreno demorou; usando superfície elipsoidal.", true);
    }, CONFIG.terrainTimeoutMs);
  }
  
  scene.screenSpaceCameraController.enableInputs = true; 
  viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
  return { viewer, terrainOk, hasToken, cityLightsLayer, buildingsPromise };
}

export function computePose(model) {
  const position = Cesium.Cartesian3.fromRadians(model.lon, model.lat, model.alt);
  const enu = Cesium.Matrix4.getMatrix3(Cesium.Transforms.eastNorthUpToFixedFrame(position), new Cesium.Matrix3());
  const { F, R, U } = model;
  const body = new Cesium.Matrix3(F[0], -R[0], U[0], F[1], -R[1], U[1], F[2], -R[2], U[2]);
  return { position, rot: Cesium.Matrix3.multiply(enu, body, new Cesium.Matrix3()) };
}

export class AircraftVisual {
  constructor(scene) {
    this.scene = scene; this.model = null; this.parts = []; this.hiddenCockpit = false; this.modelReady = false;
    this.pose = new Cesium.Matrix4(); this.currentUrl = "";
    this.radius = 8; 
    this.orientationOffset = Cesium.Matrix4.IDENTITY;
    this.modelCache = new Map();
    this.pendingLoads = new Map();
    this.loadSequence = 0;
    this._buildFallback();
  }

  _buildFallback() {
    const C = Cesium;
    const defs = [
      { d: [7.5, 1.1, 1.3], o: [0, 0, 0], c: C.Color.WHITE },
      { d: [1.7, 10.8, 0.18], o: [0.8, 0, 0.4], c: C.Color.CRIMSON },
      { d: [1.0, 3.6, 0.12], o: [-3.6, 0, 0.3], c: C.Color.CRIMSON },
      { d: [1.3, 0.12, 1.6], o: [-3.6, 0, 1.0], c: C.Color.WHITE },
    ];
    for (const p of defs) {
      const prim = new C.Primitive({
        geometryInstances: new C.GeometryInstance({
          geometry: C.BoxGeometry.fromDimensions({ dimensions: new C.Cartesian3(...p.d), vertexFormat: C.PerInstanceColorAppearance.VERTEX_FORMAT }),
          attributes: { color: C.ColorGeometryInstanceAttribute.fromColor(p.c) },
        }),
        appearance: new C.PerInstanceColorAppearance({ translucent: false, closed: true }),
        asynchronous: false,
      });
      this.scene.primitives.add(prim);
      this.parts.push({ prim, offset: C.Matrix4.fromTranslation(new C.Cartesian3(...p.o)) });
    }
  }

  async load(url) {
    const loadSequence = ++this.loadSequence;
    this.currentUrl = url;
    this.modelReady = false;
    this.modelCache.forEach((entry) => { entry.model.show = false; });
    this.model = null;
    this._showFallback(true);

    const offsetCfg = CONFIG.modelOffsets[url] || { yaw: 0, pitch: 0, roll: 0 };
    const h = Cesium.Math.toRadians(offsetCfg.yaw || 0);
    const p = Cesium.Math.toRadians(offsetCfg.pitch || 0);
    const r = Cesium.Math.toRadians(offsetCfg.roll || 0);
    const hpr = new Cesium.HeadingPitchRoll(h, p, r);
    const scale = offsetCfg.scale ?? CONFIG.modelScale;
    const gearHeight = getAircraftProfile(url).gearHeight;
    const pivotUp = -(gearHeight + (offsetCfg.groundMinY || 0) * scale);
    this.orientationOffset = Cesium.Matrix4.fromRotationTranslation(
      Cesium.Matrix3.fromHeadingPitchRoll(hpr),
      new Cesium.Cartesian3(0, 0, pivotUp)
    );
    this.radius = offsetCfg.radius || 10;

    try {
      const entry = this.modelCache.get(url) || await this._loadModel(url, offsetCfg, scale);
      if (loadSequence !== this.loadSequence) return false;
      this.modelCache.delete(url);
      this.modelCache.set(url, entry);
      this.model = entry.model;
      this.model.show = true;
      this._trimModelCache(url);
      const ready = entry.ready || await entry.readyPromise;
      if (loadSequence !== this.loadSequence) return false;
      this.modelReady = ready;
      if (!ready) {
        this.modelCache.delete(url);
        this.scene.primitives.remove(entry.model);
        this.model = null;
      }
      this._showFallback(!ready);
      console.info("Modelo 3D carregado de", url);
      return ready;
    } catch (error) {
      if (loadSequence === this.loadSequence) {
        console.warn("Modelo indisponível:", url, error);
        this._showFallback(true);
      }
      return false; 
    }
  }

  async _loadModel(url, offsetCfg, scale) {
    const pending = this.pendingLoads.get(url);
    if (pending) return pending;
    const task = (async () => {
      let timeoutId;
      const model = await Promise.race([
        Cesium.Model.fromGltfAsync({
          url,
          scale,
          ...(Cesium.ShadowMode ? { shadows: Cesium.ShadowMode.ENABLED } : {}),
        }),
        new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error("Tempo limite ao carregar o modelo")), CONFIG.modelLoadTimeoutMs);
        }),
      ]).finally(() => clearTimeout(timeoutId));
      model.show = false;
      const entry = { model, ready: false, readyPromise: null };
      entry.readyPromise = new Promise((resolve) => {
        let settled = false;
        const settle = (ready) => {
          if (settled) return;
          settled = true;
          clearTimeout(readyTimeout);
          resolve(ready);
        };
        const readyTimeout = setTimeout(() => settle(false), CONFIG.modelLoadTimeoutMs);
        model.readyEvent.addEventListener(() => {
          entry.ready = true;
          settle(true);
        });
        model.errorEvent.addEventListener((error) => {
          console.warn("Erro no modelo:", error);
          entry.ready = false;
          if (this.model === model) {
            this.modelReady = false;
            this._showFallback(true);
          }
          settle(false);
        });
      });
      this.scene.primitives.add(model);
      this.modelCache.set(url, entry);
      this._trimModelCache(this.currentUrl);
      return entry;
    })();
    this.pendingLoads.set(url, task);
    try {
      return await task;
    } finally {
      this.pendingLoads.delete(url);
    }
  }

  _trimModelCache(activeUrl) {
    while (this.modelCache.size > CONFIG.modelCacheSize) {
      const oldestUrl = this.modelCache.keys().next().value;
      if (oldestUrl === activeUrl) {
        const entry = this.modelCache.get(oldestUrl);
        this.modelCache.delete(oldestUrl);
        this.modelCache.set(oldestUrl, entry);
        continue;
      }
      const entry = this.modelCache.get(oldestUrl);
      this.modelCache.delete(oldestUrl);
      this.scene.primitives.remove(entry.model);
    }
  }
  _showFallback(on) { this.parts.forEach((p) => (p.prim.show = on && !this.hiddenCockpit)); if (this.model) this.model.show = !on && !this.hiddenCockpit; }
  setHiddenForCockpit(h) { this.hiddenCockpit = h; this._showFallback(!this.modelReady); }

  setPose(position, rot) {
    Cesium.Matrix4.fromRotationTranslation(rot, position, this.pose);
    if (this.model) {
      Cesium.Matrix4.multiply(this.pose, this.orientationOffset || Cesium.Matrix4.IDENTITY, this.model.modelMatrix);
    }
    for (const p of this.parts) {
      Cesium.Matrix4.multiply(this.pose, p.offset, p.prim.modelMatrix);
    }
  }
}

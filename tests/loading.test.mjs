import test from "node:test";
import assert from "node:assert/strict";
import { hideLoadingWhenTilesReady } from "../js/loading.js";

function createGlobe() {
  const listeners = new Set();
  return {
    tilesLoaded: false,
    tileLoadProgressEvent: {
      addEventListener(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    emit(pendingTiles, tilesLoaded = false) {
      this.tilesLoaded = tilesLoaded;
      listeners.forEach((listener) => listener(pendingTiles));
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

function createLoadingElement() {
  const classes = new Set();
  const attributes = new Map();
  return {
    classList: { add: (value) => classes.add(value) },
    setAttribute: (name, value) => attributes.set(name, value),
    hasClass: (value) => classes.has(value),
    getAttribute: (name) => attributes.get(name),
  };
}

test("loading screen remains until Cesium reports all globe tiles loaded", () => {
  const globe = createGlobe();
  const loading = createLoadingElement();
  hideLoadingWhenTilesReady(globe, loading);

  globe.emit(12);
  globe.emit(0, false);
  assert.equal(loading.hasClass("done"), false);
  assert.equal(loading.getAttribute("aria-busy"), undefined);
  assert.equal(globe.listenerCount, 1);

  globe.emit(0, true);
  assert.equal(loading.hasClass("done"), true);
  assert.equal(loading.getAttribute("aria-busy"), "false");
  assert.equal(globe.listenerCount, 0);
});

test("already-loaded globe tiles dismiss the loading screen immediately", () => {
  const globe = createGlobe();
  globe.tilesLoaded = true;
  const loading = createLoadingElement();

  hideLoadingWhenTilesReady(globe, loading);

  assert.equal(loading.hasClass("done"), true);
  assert.equal(loading.getAttribute("aria-busy"), "false");
  assert.equal(globe.listenerCount, 0);
});

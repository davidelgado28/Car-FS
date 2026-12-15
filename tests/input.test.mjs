import test from "node:test";
import assert from "node:assert/strict";
import { InputManager } from "../js/input.js";

test("M toggles the map unless a form control has focus", () => {
  const registered = new Map();
  const previousAddEventListener = globalThis.addEventListener;
  const previousDocument = globalThis.document;
  let activeSelector = "body";
  const calls = [];

  globalThis.addEventListener = (name, callback) => registered.set(name, callback);
  globalThis.document = {
    activeElement: {
      matches: (selector) => selector.includes(activeSelector),
    },
  };

  try {
    new InputManager({
      map: () => calls.push("map"),
      cam1: () => calls.push("cam1"),
    });
    const keydown = registered.get("keydown");
    const press = (code) => keydown({ code, repeat: false, preventDefault() {} });

    press("KeyM");
    assert.deepEqual(calls, ["map"]);

    activeSelector = "select";
    press("KeyM");
    assert.deepEqual(calls, ["map"]);

    activeSelector = "input";
    press("KeyM");
    assert.deepEqual(calls, ["map"]);

    activeSelector = "body";
    press("Digit1");
    assert.deepEqual(calls, ["map", "cam1"]);
  } finally {
    globalThis.addEventListener = previousAddEventListener;
    globalThis.document = previousDocument;
  }
});

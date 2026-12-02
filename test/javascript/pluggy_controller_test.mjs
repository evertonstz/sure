import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("../../app/javascript/controllers/pluggy_controller.js", import.meta.url),
  "utf8",
)
  .replace('import { Controller } from "@hotwired/stimulus";', "")
  .replace(
    "export default class extends Controller",
    "globalThis.PluggyController = class extends Controller",
  );

function harness(init = async () => {}) {
  const calls = [];
  const errors = [];
  const context = vm.createContext({
    Controller: class {},
    console: { error: () => {} },
    PluggyConnect: class {
      constructor(config) {
        this.config = config;
      }
      async init(container) {
        calls.push({ config: this.config, container });
        await init();
      }
    },
  });
  vm.runInContext(source, context);
  const controller = new context.PluggyController();
  controller.element = { id: "pluggy-panel-inside-drawer" };
  controller.connectTokenValue = "dummy-connect-token";
  controller.autoOpenValue = false;
  controller.waitForPluggy = async () => {};
  controller.showError = (error) => errors.push(error);
  controller.connect();
  return { controller, calls, errors };
}

test("a button click renders the SDK inside its owning controller element", async () => {
  const { controller, calls, errors } = harness();
  await controller.open({ type: "click" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].config.connectToken, "dummy-connect-token");
  assert.equal(calls[0].container, controller.element);
  assert.equal(errors.length, 0);
});

test("a rejected SDK render still surfaces the failure", async () => {
  const expected = new Error("render failed");
  const { controller, errors } = harness(async () => {
    throw expected;
  });
  await controller.open();
  assert.deepEqual(errors, [expected]);
});

test("closing the drawer while the SDK loads prevents a stale render", async () => {
  const { controller, calls } = harness();
  let release;
  controller.waitForPluggy = () => new Promise((resolve) => {
    release = resolve;
  });
  const opening = controller.open({ type: "click" });
  controller.disconnect();
  release();
  await opening;
  assert.equal(calls.length, 0);
});

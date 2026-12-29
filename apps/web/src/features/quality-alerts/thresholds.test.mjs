import assert from "node:assert/strict";
import test from "node:test";
import { alertFor, defaults, thresholds, storageKey } from "./thresholds.ts";
test("progi i uszkodzone dane są izolowane", () => {
  assert.notEqual(storageKey("dataset1"), storageKey("dataset2"));
  assert.deepEqual(thresholds("bad"), defaults);
  assert.deepEqual(thresholds('{"accuracy":101,"uniqueness":"99"}'), defaults);
  assert.equal(thresholds('{"accuracy":0}').accuracy, 0);
});
test("porównanie przed zaokrągleniem i historia alarmów", () => {
  const check = (ratio, previousRatio, limit = 95) =>
    alertFor({ key: "completeness", value: { ratio }, previousRatio }, limit);
  assert.equal(check(0.95, 0.95).alert, false);
  assert.equal(check(0.949999, 0.95).alert, true);
  assert.equal(check(0.949999, 0.95, 90).alert, false);
  assert.match(check(0.8, 0.96).message, /Spadek/);
  assert.match(check(0.8, 0.9).message, /utrzymuje/);
  assert.match(check(0.8, null).message, /Pierwszy/);
  assert.match(check(0.95, 0.9).message, /Powrót/);
  assert.equal(check(null, 0.9).alert, false);
});

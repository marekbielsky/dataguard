import test from "node:test";
import assert from "node:assert/strict";
import { dashboard } from "./metrics.ts";
const report = (ratio) => ({ completeness: { ratio }, uniqueness: { ratio: null } });
test("zmiana jest wyrażana w punktach procentowych", () => {
  const cards = dashboard(report(0.75), report(0.8));
  assert.equal(cards[0].delta, -5);
  assert.match(cards[0].message, /Spadek o 5/);
  assert.equal(cards[1].message, "Brak pomiaru");
  assert.match(cards[2].message, /Starszy/);
});
test("utrata raportu i inna reguła nie tworzą sztucznego trendu", () => {
  assert.ok(dashboard(null, report(0.75)).every((v) => v.value === null));
  assert.equal(dashboard(report(0), null)[0].message, "Brak poprzedniego pomiaru");
  const other = { dimensions: { completeness: { rule: "NEW", ratio: 0.7 } } };
  assert.equal(dashboard(report(0.75), other)[0].delta, null);
  assert.equal(dashboard(report(0.75), other)[0].message, "Inna reguła pomiaru");
});

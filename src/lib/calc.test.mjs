import test from "node:test";
import assert from "node:assert/strict";

import {
  project,
  formatDop,
  HYPOTHETICAL_RATE_REDUCTION_PCT,
} from "./calc.ts";

test("calcula correctamente los dos escenarios", () => {
  const result = project({
    initial: 1000,
    monthly: 200,
    annualRate: 6,
    years: 1,
  });

  assert.ok(result);
  assert.ok(Math.abs(result.finalScenarioA - 3528.790286444479) < 0.000001);
  assert.ok(Math.abs(result.finalScenarioB - 3489.561275690868) < 0.000001);
  assert.equal(result.contributed, 3400);
  assert.ok(Math.abs(result.difference - 39.229010753610964) < 0.000001);
});

test("maneja una tasa anual de cero", () => {
  const result = project({
    initial: 10000,
    monthly: 0,
    annualRate: 0,
    years: 1,
  });

  assert.ok(result);
  assert.equal(result.finalScenarioA, 10000);
  assert.ok(Math.abs(result.finalScenarioB - 9821.4776) < 0.000001);
});

test("la tasa de 1,8 % deja el escenario B en cero", () => {
  const result = project({
    initial: 1000,
    monthly: 200,
    annualRate: 1.8,
    years: 1,
  });

  assert.ok(result);
  assert.equal(result.finalScenarioB, 3400);
});

test("genera un punto por cada año y conserva el capital aportado", () => {
  const result = project({
    initial: 1000,
    monthly: 200,
    annualRate: 6,
    years: 10,
  });

  assert.ok(result);
  assert.equal(result.points.length, 11);
  assert.equal(result.points[0].year, 0);
  assert.equal(result.points[10].year, 10);
  assert.equal(result.contributed, 25000);
});

test("conserva la reducción hipotética declarada", () => {
  assert.equal(HYPOTHETICAL_RATE_REDUCTION_PCT, 1.8);
});

test("formatea importes en pesos dominicanos", () => {
  assert.match(formatDop(3528.79), /3,529/);
});

test("mantiene resultados finitos en los límites permitidos", () => {
  const result = project({
    initial: 10000000,
    monthly: 1000000,
    annualRate: 25,
    years: 40,
  });

  assert.ok(result);
  assert.ok(Number.isFinite(result.finalScenarioA));
  assert.ok(Number.isFinite(result.finalScenarioB));
});

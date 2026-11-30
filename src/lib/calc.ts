import type { CalculatorInput } from "./validations";

/** Reducción hipotética de la tasa anual, expresada en puntos porcentuales. */
export const HYPOTHETICAL_RATE_REDUCTION_PCT = 1.8;

export interface YearPoint {
  year: number;
  scenarioA: number;
  scenarioB: number;
  contributed: number;
}

export interface Projection {
  points: YearPoint[];
  finalScenarioA: number;
  finalScenarioB: number;
  contributed: number;
  earnings: number;
  difference: number;
}

/** Interés compuesto mensual con aportes al cierre de cada mes. */
export function project(input: CalculatorInput): Projection | null {
  const { initial, monthly, annualRate, years } = input;

  const monthlyRateA = annualRate / 100 / 12;
  const monthlyRateB =
    (annualRate - HYPOTHETICAL_RATE_REDUCTION_PCT) / 100 / 12;

  let scenarioA = initial;
  let scenarioB = initial;

  const points: YearPoint[] = [
    { year: 0, scenarioA, scenarioB, contributed: initial },
  ];

  for (let month = 1; month <= years * 12; month += 1) {
    scenarioA = scenarioA * (1 + monthlyRateA) + monthly;
    scenarioB = scenarioB * (1 + monthlyRateB) + monthly;

    if (!Number.isFinite(scenarioA) || !Number.isFinite(scenarioB)) {
      return null;
    }

    if (month % 12 === 0) {
      const contributed = initial + monthly * month;
      if (!Number.isFinite(contributed)) return null;

      points.push({
        year: month / 12,
        scenarioA,
        scenarioB,
        contributed,
      });
    }
  }

  const contributed = initial + monthly * years * 12;
  if (!Number.isFinite(contributed)) return null;

  return {
    points,
    finalScenarioA: scenarioA,
    finalScenarioB: scenarioB,
    contributed,
    earnings: scenarioA - contributed,
    difference: scenarioA - scenarioB,
  };
}

const dop = new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0,
});

export function formatDop(value: number): string {
  return dop.format(Math.round(value));
}

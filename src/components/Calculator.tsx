"use client";

import { useId, useMemo, useState } from "react";
import { CALC_LIMITS, calculatorSchema, parseDecimalInput } from "@/lib/validations";
import { HYPOTHETICAL_RATE_REDUCTION_PCT, formatDop, project, type Projection } from "@/lib/calc";

type FieldKey = "initial" | "monthly" | "annualRate" | "years";
type Errors = Partial<Record<FieldKey, string>>;
type Outcome = { ok: true; projection: Projection } | { ok: false; errors: Errors };

const NUMBER_ERROR = "Escribe un número válido, por ejemplo 1500 o 1500,50.";

const percentFormatter = new Intl.NumberFormat("es-DO", {
  maximumFractionDigits: 2,
});

function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`;
}

function compute(initial: string, monthly: string, rate: string, years: number): Outcome {
  const raw = {
    initial: parseDecimalInput(initial),
    monthly: parseDecimalInput(monthly),
    annualRate: parseDecimalInput(rate),
    years,
  };

  const errors: Errors = {};
  if (raw.initial === null) errors.initial = NUMBER_ERROR;
  if (raw.monthly === null) errors.monthly = NUMBER_ERROR;
  if (raw.annualRate === null) errors.annualRate = NUMBER_ERROR;
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const parsed = calculatorSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as FieldKey | undefined;
      if (key && !errors[key]) errors[key] = issue.message;
    }
    return { ok: false, errors };
  }

  const projection = project(parsed.data);
  if (!projection) return { ok: false, errors: { monthly: "El resultado es demasiado grande. Reduce los montos." } };
  return { ok: true, projection };
}

function Field(props: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  suffix?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {props.label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={12}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          aria-invalid={props.error ? true : undefined}
          aria-describedby={props.error ? `${hintId} ${errId}` : hintId}
          className={`tabular w-full rounded-md border bg-white px-3 py-2.5 text-base text-slate-900 ${
            props.error ? "border-danger" : "border-line"
          }`}
        />
        {props.suffix ? (
          <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-600">
            {props.suffix}
          </span>
        ) : null}
      </div>
      <p id={hintId} className="mt-1 text-xs text-slate-600">
        {props.hint}
      </p>
      {props.error ? (
        <p id={errId} role="alert" className="mt-1 text-sm font-medium text-danger">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

function GrowthChart({ projection }: { projection: Projection }) {
  const W = 480;
  const H = 200;
  const PAD = { l: 8, r: 8, t: 12, b: 24 };
  const { points } = projection;
  const maxY = Math.max(...points.map((p) => p.scenarioA), 1);
  const minY = Math.min(...points.map((p) => p.scenarioB), 0);
  const maxX = Math.max(points.length - 1, 1);
  const x = (i: number) => PAD.l + (i / maxX) * (W - PAD.l - PAD.r);
  const y = (v: number) =>
    PAD.t + ((maxY - v) / (maxY - minY)) * (H - PAD.t - PAD.b);
  const line = (pick: (p: (typeof points)[number]) => number) =>
    points.map((p, i) => `${x(i).toFixed(1)},${y(pick(p)).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];

  return (
    <svg
      role="img"
      aria-label={`Comparación ilustrativa de dos escenarios de rendimiento anual.`}
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
    >
      <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="var(--color-line)" />
      <polyline points={line((p) => p.contributed)} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="5 4" />
      <polyline points={line((p) => p.scenarioB)} fill="none" stroke="var(--color-signal)" strokeWidth="2.5" />
      <polyline points={line((p) => p.scenarioA)} fill="none" stroke="var(--color-teal)" strokeWidth="3.5" strokeLinejoin="round" />
      {last ? <circle cx={x(points.length - 1)} cy={y(last.scenarioA)} r="4.5" fill="var(--color-teal)" /> : null}
      <text x={PAD.l} y={H - 6} fontSize="11" fill="#64748b">Hoy</text>
      <text x={W - PAD.r} y={H - 6} fontSize="11" textAnchor="end" fill="#64748b">
        {last ? `Año ${last.year}` : ""}
      </text>
    </svg>
  );
}

export function Calculator() {
  const [initial, setInitial] = useState("1000");
  const [monthly, setMonthly] = useState("200");
  const [rate, setRate] = useState("6");
  const [years, setYears] = useState(10);
  const yearsId = useId();

  const outcome = useMemo(() => compute(initial, monthly, rate, years), [initial, monthly, rate, years]);
  const errors: Errors = outcome.ok ? {} : outcome.errors;

  return (
    <section id="calculadora" aria-labelledby="calc-titulo" className="border-b border-line bg-[#F3F7FB]">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 id="calc-titulo" className="max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-[#142D4E] sm:text-4xl">
          Compara dos escenarios hipotéticos de rendimiento en una proyección de crecimiento.
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
          El escenario B aplica una reducción hipotética de {HYPOTHETICAL_RATE_REDUCTION_PCT.toString().replace(".", ",")} puntos porcentuales a la tasa anual del escenario A. La comparación no representa una comisión ni una tarifa verificada.
        </p>

        <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_1fr] lg:gap-8">
          <div className="space-y-5 rounded-2xl border border-[#DFE7EF] bg-white p-5 shadow-sm sm:p-6">
            <Field label="Monto inicial (RD$)" hint="Hasta 10.000.000. Puede ser 0." value={initial} onChange={setInitial} error={errors.initial} />
            <Field label="Aporte mensual (RD$)" hint="Hasta 1.000.000. Puede ser 0." value={monthly} onChange={setMonthly} error={errors.monthly} />
            <Field label="Rendimiento anual estimado" hint="Tasa nominal anual entre 0 % y 25 %, con capitalización mensual. Es una hipótesis, no una promesa." value={rate} onChange={setRate} error={errors.annualRate} suffix="%" />
            <div>
              <div>
                <label htmlFor={yearsId} className="block text-sm font-semibold">
                  Plazo de la proyección
                </label>
                <span className="mt-1 inline-flex rounded bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 tabular">
                  {years} {years === 1 ? "año" : "años"}
                </span>
              </div>
              <input
                id={yearsId}
                type="range"
                min={CALC_LIMITS.yearsMin}
                max={CALC_LIMITS.yearsMax}
                step={1}
                value={years}
                onChange={(e) => setYears(Number.parseInt(e.target.value, 10))}
                className="mt-2 w-full accent-teal"
              />
            </div>
          </div>

          <div aria-live="polite" className="min-w-0 rounded-2xl border border-[#DFE7EF] bg-white p-5 text-slate-900 shadow-sm sm:p-7">
            {outcome.ok ? (
              <>
                {Number(rate.replace(",", ".")) < HYPOTHETICAL_RATE_REDUCTION_PCT ? (
                  <p role="status" className="mb-4 border border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
                    La tasa del escenario A es {formatPercent(Number(rate.replace(",", ".")))}. Al reducirla en 1,8 puntos porcentuales, el escenario B queda en {formatPercent(Number(rate.replace(",", ".")) - HYPOTHETICAL_RATE_REDUCTION_PCT)}. Por eso presenta una tasa negativa. Es un supuesto matemático ilustrativo, no una comisión ni una predicción de resultados reales.
                  </p>
                ) : null}
                <p className="text-sm font-semibold text-slate-600">Escenario A · {formatPercent(Number(rate.replace(",", ".")))} anual</p>
                <p className="mt-1 text-sm text-slate-600">Valor proyectado al cabo de {years} {years === 1 ? "año" : "años"}</p>
                <p className="tabular mt-1 font-display text-5xl font-semibold text-emerald-700">{formatDop(outcome.projection.finalScenarioA)}</p>
                <dl className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-slate-600">Capital aportado</dt>
                    <dd className="tabular text-lg font-semibold">{formatDop(outcome.projection.contributed)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-600">Rendimiento del escenario A</dt>
                    <dd className="tabular text-lg font-semibold">{formatDop(outcome.projection.earnings)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-600">Diferencia estimada A − B</dt>
                    <dd className="tabular text-lg font-semibold text-emerald-700">
                      {formatDop(outcome.projection.difference)}
                      <span className="mt-2 block text-xs font-normal leading-relaxed text-slate-600">
                        Valor final del escenario A menos valor final del escenario B
                      </span>
                    </dd>
                  </div>
                </dl>
                <div className="mt-6">
                  <GrowthChart projection={outcome.projection} />
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                    <li><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-5 bg-teal align-middle" />Escenario A: {formatPercent(Number(rate.replace(",", ".")))}</li>
                    <li><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-5 bg-signal align-middle" />Escenario B: {formatPercent(Number(rate.replace(",", ".")) - HYPOTHETICAL_RATE_REDUCTION_PCT)} ({formatDop(outcome.projection.finalScenarioB)})</li>
                    <li><span aria-hidden="true" className="mr-1 inline-block h-0.5 w-5 border-t-2 border-dashed border-slate-400 align-middle" />Solo lo que aportas</li>
                  </ul>
                </div>
              </>
            ) : (
              <p className="py-10 text-slate-600">Corrige los campos marcados para ver tu proyección.</p>
            )}
            <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-slate-600">
              Simulación ilustrativa con tasa nominal anual, capitalización mensual y aportes al cierre de cada mes. El escenario B reduce la tasa en 1,8 puntos porcentuales como supuesto matemático; no modela una comisión real. No garantiza resultados futuros y el capital puede perder valor.
            </p>
            <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-relaxed text-slate-600">
                Explora el entorno de trabajo y organiza tu información financiera.
              </p>
              <a href="/registro" className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#142D4E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1d416b]">
                Crear cuenta <span aria-hidden="true" className="ml-2">→</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

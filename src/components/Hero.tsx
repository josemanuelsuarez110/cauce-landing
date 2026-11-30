import { LiveMetrics } from "./LiveMetrics";

const BADGES = [
  "Diseñado para RD$",
  "Claridad financiera",
  "Proyecciones ilustrativas",
] as const;

export function Hero() {
  return (
    <section
      aria-labelledby="hero-titulo"
      className="relative overflow-hidden border-b border-slate-800"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 py-16 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-24">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            FINANZAS MÁS CLARAS. DECISIONES MEJORES.
          </div>

          <h1
            id="hero-titulo"
            className="mt-7 font-display text-5xl font-semibold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-[4.25rem]"
          >
            Tu dinero merece una{" "}
            <span className="text-emerald-400">visión más clara.</span>
          </h1>

          <p className="mt-7 max-w-lg text-lg leading-8 text-slate-300">
            Una nueva forma de visualizar tus finanzas en pesos dominicanos.
            Explora escenarios, comprende tus números y toma decisiones con
            mayor claridad.
          </p>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-400">
            CAUCE es un proyecto en desarrollo. Esta experiencia es conceptual:
            las cuentas, inversiones y transferencias reales todavía no están
            habilitadas.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a
              href="#calculadora"
              className="rounded-xl bg-emerald-500 px-6 py-3.5 text-center text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/30 transition-all hover:-translate-y-0.5 hover:bg-emerald-400"
            >
              Explorar calculadora
              <span aria-hidden="true" className="ml-2">→</span>
            </a>
            <a
              href="#seguridad"
              className="rounded-xl border border-slate-700 bg-white/[0.03] px-6 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:border-emerald-400/50 hover:bg-white/[0.06]"
            >
              Conocer CAUCE
            </a>
          </div>

          <ul
            className="mt-9 flex flex-wrap gap-2"
            aria-label="Características de esta demostración"
          >
            {BADGES.map((label) => (
              <li
                key={label}
                className="rounded-full border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-400"
              >
                {label}
              </li>
            ))}
          </ul>
        </div>

        <LiveMetrics />
      </div>
    </section>
  );
}

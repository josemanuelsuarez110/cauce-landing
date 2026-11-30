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
      className="relative isolate overflow-hidden border-b border-white/10 bg-[#0B1F33] text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:py-28">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-xs font-semibold tracking-wide text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            FINANZAS MÁS CLARAS. DECISIONES MEJORES.
          </div>

          <h1
            id="hero-titulo"
            className="mt-7 max-w-2xl font-display text-5xl font-bold leading-[1.06] tracking-[-0.045em] text-white sm:text-6xl lg:text-[4.35rem]"
          >
            Tu dinero merece una{" "}
            <span className="text-emerald-400">visión más clara.</span>
          </h1>

          <p className="mt-7 max-w-lg text-base leading-8 text-slate-300 sm:text-lg">
            Una nueva forma de visualizar tus finanzas en pesos dominicanos.
            Explora escenarios, comprende tus números y toma decisiones con
            mayor claridad.
          </p>

          <p className="mt-5 max-w-lg rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-slate-300">
            CAUCE es un proyecto en desarrollo. Esta experiencia es conceptual:
            las cuentas, inversiones y transferencias reales todavía no están
            habilitadas.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a
              href="/registro"
              className="rounded-xl bg-emerald-400 px-6 py-3.5 text-center text-sm font-bold text-[#08251D] shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-300"
            >
              Crear mi cuenta
              <span aria-hidden="true" className="ml-2">→</span>
            </a>
            <a
              href="#calculadora"
              className="rounded-xl border border-white/20 bg-white/[0.06] px-6 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:border-emerald-300/60 hover:bg-white/10"
            >
              Explorar calculadora
            </a>
          </div>

          <p className="mt-5 text-sm text-slate-300">
            ¿Ya tienes una cuenta?{" "}
            <a href="/login" className="font-semibold text-emerald-300 underline underline-offset-4 hover:text-emerald-200">
              Inicia sesión en CAUCE
            </a>
          </p>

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

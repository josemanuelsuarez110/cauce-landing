export function LeadForm() {
  return (
    <section id="lista-de-espera" aria-labelledby="lead-titulo" className="border-t border-white/10 bg-[#0B1F33] text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-20 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
            Tu espacio de trabajo
          </p>
          <h2 id="lead-titulo" className="mt-3 max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Continúa tu experiencia con CAUCE.
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-8 text-slate-300">
            Puedes crear una cuenta para explorar el entorno de demostración o
            iniciar sesión si ya tienes acceso. CAUCE continúa en desarrollo y
            todavía no ofrece operaciones ni productos financieros reales.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <a href="/registro" className="rounded-xl bg-emerald-400 px-6 py-3.5 text-center text-sm font-bold text-[#08251D] transition-colors hover:bg-emerald-300">
            Crear mi cuenta
          </a>
          <a href="/login" className="rounded-xl border border-white/20 bg-white/[0.06] px-6 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:bg-white/10">
            Iniciar sesión
          </a>
        </div>
      </div>
    </section>
  );
}

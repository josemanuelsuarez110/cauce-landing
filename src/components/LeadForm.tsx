export function LeadForm() {
  return (
    <section id="lista-de-espera" aria-labelledby="lead-titulo" className="border-t border-slate-800 bg-paper text-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <h2 id="lead-titulo" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          Lista de espera todavía no habilitada.
        </h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-white/80">
          CAUCE continúa en desarrollo. En este momento no estamos recopilando nombres,
          correos electrónicos ni otros datos personales. Cuando el registro esté disponible,
          publicaremos previamente la información sobre el tratamiento de datos.
        </p>
      </div>
    </section>
  );
}

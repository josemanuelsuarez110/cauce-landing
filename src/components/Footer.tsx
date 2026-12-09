export function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-[#06111d] text-slate-300">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <a href="#contenido" className="inline-flex items-center gap-2 font-display text-2xl font-bold tracking-tight text-white">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">C</span>
              CAUCE<span className="text-emerald-300">.</span>
            </a>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">Una propuesta de experiencia financiera diseñada alrededor de la claridad, la transparencia y el contexto dominicano.</p>
            <nav aria-label="Información" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <a href="#aviso-riesgo" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Aviso de riesgo</a>
              <a href="/privacidad" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Privacidad</a>
              <a href="/cookies" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Cookies</a>
              <a href="/privacidad/solicitudes" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Solicitudes y bajas</a>
              <a href="/login" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Iniciar sesión</a>
              <a href="/registro" className="underline decoration-slate-600 underline-offset-4 hover:text-white">Crear cuenta</a>
            </nav>
          </div>
          <section aria-labelledby="estado-titulo" className="max-w-sm rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">Estado del producto</p>
            <h2 id="estado-titulo" className="mt-2 text-base font-semibold text-white">Experiencia conceptual</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">CAUCE es una demostración de software. No ofrece cuentas bancarias, custodia, inversiones ni transferencias financieras reales.</p>
          </section>
        </div>
        <div className="mt-12 space-y-4 border-t border-slate-800 pt-7 text-xs leading-relaxed text-slate-400">
          <p id="aviso-riesgo"><strong className="text-slate-300">Aviso de riesgo.</strong> Esta experiencia no confirma productos, alianzas ni autorización para prestar servicios financieros en República Dominicana. Las proyecciones son hipotéticas, no constituyen asesoría financiera ni garantizan resultados.</p>
          <p><strong className="text-slate-300">Datos personales.</strong> CAUCE permite crear cuentas de acceso y puede tratar datos de perfil, autenticación y datos que el usuario introduzca en el entorno de demostración. Consulta la <a className="underline" href="/privacidad">política de privacidad provisional</a> y la <a className="underline" href="/cookies">política de cookies</a>. Responsable: JOSE MANUEL SUAREZ. Contacto de privacidad: <a className="underline" href="mailto:josemanlsuareztoribio@gmail.com">josemanlsuareztoribio@gmail.com</a>.</p>
          <p>© {new Date().getFullYear()} CAUCE. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}

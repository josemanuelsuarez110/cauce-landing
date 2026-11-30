const LINKS = [
  { href: "#calculadora", label: "Calculadora" },
  { href: "#seguridad", label: "Seguridad" },
  { href: "#lista-de-espera", label: "Estado del registro" },
] as const;

export function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-200 bg-white/90 shadow-sm backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#contenido" className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight text-slate-950">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 text-emerald-700" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M3 8c3 0 3 4 6 4s3-4 6-4 3 4 6 4" />
            <path d="M3 15c3 0 3 4 6 4s3-4 6-4 3 4 6 4" opacity="0.5" />
          </svg>
          Cauce
        </a>

        <nav aria-label="Principal" className="hidden items-center gap-6 md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-950">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:inline-block"
          >
            Iniciar sesión
          </a>
          <a
            href="/dashboard"
            className="hidden rounded-lg bg-[#142D4E] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1d416b] sm:inline-block"
          >
            Panel de trabajo
          </a>
          <a
            href="#calculadora"
            className="hidden rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:inline-block"
          >
            Probar calculadora
          </a>
          <a
            href="#lista-de-espera"
            className="hidden rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white shadow-md shadow-emerald-900/10 transition-colors hover:bg-emerald-600 sm:inline-block"
          >
            Estado del registro
          </a>

          {/* Menú móvil sin JavaScript */}
          <details className="relative md:hidden">
            <summary aria-label="Abrir menú de navegación" className="cursor-pointer list-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
              Menú
            </summary>
            <nav aria-label="Móvil" className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {LINKS.map((l) => (
                <a key={l.href} href={l.href} className="block rounded-lg px-3 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950">
                  {l.label}
                </a>
              ))}
              <a href="/login" className="block rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Iniciar sesión
              </a>
              <a href="/dashboard" className="block rounded-lg px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
                Panel de trabajo
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

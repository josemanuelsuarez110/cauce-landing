const BARS = [28, 36, 32, 45, 40, 54, 49, 62, 57, 72, 67, 84] as const;

export function LiveMetrics() {
  return (
    <section
      aria-labelledby="dashboard-titulo"
      className="relative mx-auto w-full max-w-2xl"
    >
      <div
        aria-hidden="true"
        className="absolute -inset-5 rounded-[2.5rem] bg-emerald-500/[0.08] blur-2xl"
      />

      <div className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#f5f7f4] p-4 shadow-2xl shadow-black/40 sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#071d2a] text-lg font-bold text-emerald-400">
              C
            </div>
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-[#102b38]">
                CAUCE
              </p>
              <p className="text-[11px] text-slate-500">
                Tu panorama financiero
              </p>
            </div>
          </div>

          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            Vista de ejemplo
          </span>
        </div>

        <div className="mt-5 rounded-2xl bg-[#092334] p-5 text-white sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">
              Balance total de ejemplo
            </p>
            <span className="text-xs text-emerald-300">RD$ · DOP</span>
          </div>

          <p
            id="dashboard-titulo"
            className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl"
          >
            RD$485,250
          </p>

          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            Importe ficticio utilizado exclusivamente para ilustrar la
            interfaz.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
              <p className="text-[11px] text-slate-400">Ahorro de ejemplo</p>
              <p className="mt-1 text-lg font-semibold text-white">
                RD$325,000
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
              <p className="text-[11px] text-slate-400">Meta ilustrativa</p>
              <p className="mt-1 text-lg font-semibold text-emerald-300">
                RD$500,000
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_0.8fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#102b38]">
                  Evolución ilustrativa
                </h3>
                <p className="mt-1 text-[10px] text-slate-500">
                  Representación visual, no datos reales
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500">
                12 meses
              </span>
            </div>

            <div className="mt-5 flex h-28 items-end gap-1.5" aria-hidden="true">
              {BARS.map((height, index) => (
                <div key={index} className="flex h-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-sm bg-gradient-to-t from-emerald-700 to-emerald-400"
                    style={{ height: `${height}%` }}
                  />
                </div>
              ))}
            </div>

            <div className="mt-3 flex justify-between text-[9px] font-medium text-slate-600">
              <span>ENE</span>
              <span>MAR</span>
              <span>MAY</span>
              <span>JUL</span>
              <span>SEP</span>
              <span>DIC</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-[#102b38]">
              Meta de ahorro
            </h3>
            <p className="mt-1 text-[10px] text-slate-500">
              Progreso ficticio
            </p>

            <div className="mx-auto mt-5 flex h-28 w-28 items-center justify-center rounded-full"
              style={{
                background:
                  "conic-gradient(#059669 0% 68%, #e2e8f0 68% 100%)",
              }}
              role="img"
              aria-label="Progreso ilustrativo de una meta de ahorro: 68 por ciento"
            >
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white">
                <span className="text-2xl font-bold text-[#102b38]">68%</span>
              </div>
            </div>

            <p className="mt-3 text-center text-[10px] text-slate-500">
              Ejemplo de visualización
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
          <span aria-hidden="true" className="mt-0.5 text-amber-700">ⓘ</span>
          <p className="text-[10px] leading-relaxed text-amber-950">
            Panel demostrativo. Los balances, cantidades, porcentajes y
            gráficos son ficticios. No representan cuentas, clientes,
            operaciones ni rendimientos reales de CAUCE.
          </p>
        </div>
      </div>
    </section>
  );
}

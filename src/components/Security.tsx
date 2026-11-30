import {
  ShieldCheck,
  LockKeyhole,
  ClipboardCheck,
} from "lucide-react";

const PILLARS = [
  {
    Icon: ShieldCheck,
    title: "Alcance claramente definido",
    text: "CAUCE es actualmente una demostración conceptual. No ofrece cuentas financieras, custodia de fondos, pagos ni transferencias reales.",
  },
  {
    Icon: LockKeyhole,
    title: "Tratamiento responsable de datos",
    text: "El formulario de esta demostración no recibe registros. Antes de habilitar datos personales o financieros se deberán definir e implementar las medidas de protección correspondientes.",
  },
  {
    Icon: ClipboardCheck,
    title: "Seguridad verificable",
    text: "Los controles de seguridad deberán implementarse, probarse y documentarse antes de poner cualquier servicio financiero en funcionamiento.",
  },
] as const;

const REQUIREMENTS = [
  {
    title: "Identidad y control de acceso",
    text: "Definir mecanismos de autenticación, autorización y verificación de identidad adecuados al nivel de riesgo.",
  },
  {
    title: "Protección de la información",
    text: "Implementar protección de datos en tránsito y almacenamiento, gestión segura de claves y políticas de acceso y conservación.",
  },
  {
    title: "Monitoreo y respuesta",
    text: "Establecer mecanismos de detección de actividad sospechosa, gestión de incidentes y prevención del fraude.",
  },
  {
    title: "Pruebas y cumplimiento",
    text: "Realizar evaluaciones técnicas independientes y determinar las obligaciones legales y regulatorias aplicables.",
  },
] as const;

export function Security() {
  return (
    <section
      id="seguridad"
      aria-labelledby="seg-titulo"
      className="border-b border-slate-800"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-400">
            Protección y confianza
          </p>
          <h2
            id="seg-titulo"
            className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            La seguridad se demuestra, no se presume.
          </h2>
          <p className="mt-4 leading-relaxed text-muted">
            La confianza en un servicio financiero requiere controles reales,
            procesos documentados y verificaciones independientes. En CAUCE,
            estos requisitos forman parte del trabajo previo a cualquier
            operación real.
          </p>
        </div>

        <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_1fr]">
          <ul className="space-y-5">
            {PILLARS.map(({ Icon, title, text }) => (
              <li
                key={title}
                className="flex gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <span className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-1 max-w-md leading-relaxed text-muted">
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl shadow-black/20">
            <h3 className="text-lg font-semibold">
              Requisitos previos a una operación real
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Estas son áreas de trabajo pendientes, no funcionalidades
              disponibles actualmente.
            </p>

            <ol className="mt-6 space-y-5">
              {REQUIREMENTS.map((item, index) => (
                <li key={item.title} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/10 text-sm font-semibold text-emerald-300"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {item.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <p className="mt-8 border-l-2 border-emerald-500/50 pl-4 text-sm leading-relaxed text-muted">
          CAUCE no presenta certificaciones, auditorías ni mecanismos de
          seguridad como acreditados o implementados sin evidencia verificable.
          Cualquier servicio futuro estará sujeto a las validaciones técnicas,
          legales y regulatorias que correspondan.
        </p>
      </div>
    </section>
  );
}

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
      className="border-b border-[#DFE7EF] bg-[#F5F8FC] text-[#172B45]"
    >
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Protección y confianza
          </p>
          <h2
            id="seg-titulo"
            className="mt-3 max-w-3xl font-display text-3xl font-bold leading-tight tracking-tight text-[#142D4E] sm:text-4xl"
          >
            La seguridad se demuestra, no se presume.
          </h2>
          <p className="mt-4 max-w-3xl text-base leading-7 text-[#64748B]">
            La confianza en un servicio financiero requiere controles reales,
            procesos documentados y verificaciones independientes. En CAUCE,
            estos requisitos forman parte del trabajo previo a cualquier
            operación real.
          </p>
        </div>

        <div className="mt-12 grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
          <ul className="space-y-5">
            {PILLARS.map(({ Icon, title, text }) => (
              <li
                key={title}
                className="flex gap-4 rounded-2xl border border-[#DFE7EF] bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6"
              >
                <span className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F0] text-emerald-700">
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

          <div className="rounded-2xl border border-[#DFE7EF] bg-white p-6 shadow-sm sm:p-7">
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
                    className="tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-[#EAF4F0] text-sm font-bold text-emerald-800"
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

        <aside
          aria-labelledby="estado-seguridad-titulo"
          className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6"
        >
          <h3
            id="estado-seguridad-titulo"
            className="text-lg font-semibold text-amber-950"
          >
            Certificaciones y cifrado: estado no verificado
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-amber-950">
            Para evitar confusiones, esta demostración no afirma contar con las
            siguientes certificaciones o controles:
          </p>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-amber-950">
            <li><strong>PCI-DSS:</strong> certificación no confirmada.</li>
            <li><strong>ISO 27001:</strong> certificación no confirmada.</li>
            <li>
              <strong>Cifrado AES-256:</strong> implementación no verificada;
              no se anuncia como característica disponible.
            </li>
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-amber-950">
            No interpretes estos nombres como certificados ni garantías de
            seguridad.
          </p>
        </aside>

        <p className="mt-8 rounded-r-xl border-l-4 border-emerald-600 bg-white px-5 py-4 text-sm leading-relaxed text-[#52657C]">
          CAUCE no presenta certificaciones, auditorías ni mecanismos de
          seguridad como acreditados o implementados sin evidencia verificable.
          Cualquier servicio futuro estará sujeto a las validaciones técnicas,
          legales y regulatorias que correspondan.
        </p>

        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-[#DFE7EF] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-semibold text-[#142D4E]">Explora el entorno de CAUCE</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
              Crea una cuenta para acceder a la demostración o inicia sesión si ya tienes una.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href="/registro" className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-600">
              Crear cuenta
            </a>
            <a href="/login" className="rounded-lg border border-[#DFE7EF] px-5 py-3 text-sm font-semibold text-[#142D4E] transition-colors hover:bg-slate-50">
              Iniciar sesión
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

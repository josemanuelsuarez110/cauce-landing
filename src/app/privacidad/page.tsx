import Link from "next/link";
import { PrivacyRequestForm } from "@/components/PrivacyRequestForm";

export const metadata = {
  title: "Privacidad y datos personales | CAUCE",
  description: "Información sobre el tratamiento de datos personales en CAUCE y formulario para ejercer tus derechos.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-14 text-slate-900">
      <Link href="/" className="text-sm text-blue-700 underline">Volver a CAUCE</Link>
      <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-emerald-700">Transparencia</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Política de privacidad y datos personales</h1>
      <p className="mt-3 text-sm text-slate-600">Versión 1.0 · 7 de diciembre de 2026</p>

      <div className="mt-8 space-y-8 text-sm leading-7">
        <section>
          <h2 className="text-xl font-semibold">1. Responsable y alcance</h2>
          <p className="mt-2">Esta política describe cómo CAUCE trata información personal cuando una persona visita el sitio, crea una cuenta o utiliza el entorno de trabajo. CAUCE debe identificar antes de su operación comercial al titular legal responsable del tratamiento, su domicilio y un canal de contacto institucional. La identidad legal y el domicilio del responsable todavía deben completarse y validarse; no se sustituyen por el nombre comercial del proyecto.</p>
          <p className="mt-2">El marco de referencia para las personas en República Dominicana incluye la Ley núm. 172-13 sobre protección integral de datos personales. Esta información no constituye una opinión legal ni sustituye la revisión de un profesional habilitado.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">2. Datos que podemos tratar</h2>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Cuenta: nombre, correo electrónico, identificadores de usuario y datos necesarios para autenticación.</li>
            <li>Espacios de trabajo: nombres, configuración, miembros, roles y datos de entidades que el usuario decida registrar.</li>
            <li>Información contable y de tesorería: asientos, cuentas, períodos, saldos, conciliaciones y documentos o referencias que el usuario incorpore.</li>
            <li>Seguridad y operación: eventos técnicos, fecha y hora, identificadores de solicitud, datos de sesión y señales antifraude. Los registros de aplicación enmascaran el correo y la dirección IP cuando se registran esos campos; los proveedores de infraestructura pueden procesar registros técnicos propios.</li>
            <li>Solicitudes de privacidad: nombre y correo de contacto, tipo de solicitud y descripción limitada a lo necesario para tramitarla.</li>
          </ul>
          <p className="mt-2">No incluyas contraseñas, números completos de tarjetas, claves bancarias ni documentos de identidad en los campos de descripción de solicitudes.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">3. Finalidades</h2>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Crear y administrar cuentas y sesiones.</li>
            <li>Prestar las funciones de gestión financiera, contable y de tesorería solicitadas por el usuario.</li>
            <li>Proteger la plataforma, prevenir abuso, investigar incidentes y mantener la disponibilidad.</li>
            <li>Atender soporte, consultas y solicitudes de acceso, rectificación, cancelación u oposición.</li>
            <li>Enviar comunicaciones operativas necesarias para la cuenta y responder solicitudes.</li>
            <li>Enviar comunicaciones comerciales únicamente cuando exista una autorización opcional y separada; el usuario puede retirarla.</li>
          </ul>
          <p className="mt-2">CAUCE no declara que los datos se utilicen para vender perfiles ni para publicidad conductual. No se habilitarán finalidades nuevas incompatibles sin informar previamente y obtener el consentimiento que corresponda.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">4. Proveedores y destinatarios</h2>
          <p className="mt-2">La plataforma utiliza proveedores tecnológicos para alojamiento y entrega de la aplicación (Vercel), base de datos y autenticación (Supabase), y verificación antiabuso (Cloudflare Turnstile). Estos proveedores pueden tratar datos técnicos necesarios para prestar sus servicios, de acuerdo con sus condiciones y políticas. El uso de infraestructura de terceros puede implicar tratamiento o acceso desde otros países; la ubicación efectiva depende de la configuración de los proyectos y de los proveedores.</p>
          <p className="mt-2">Los datos no deben compartirse con terceros para sus propios fines comerciales. Podrán comunicarse cuando sea necesario para prestar el servicio, por instrucción del usuario, por obligación legal válida o para proteger derechos y seguridad.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">5. Conservación</h2>
          <p className="mt-2">Los datos se conservarán durante el tiempo necesario para las finalidades descritas, mantener la cuenta y atender obligaciones legales, contractuales, de seguridad o resolución de controversias. Las solicitudes de eliminación se revisan para identificar datos que deban conservarse legítimamente. Los plazos concretos de conservación por categoría y los plazos de los registros de los proveedores deben definirse y documentarse antes de la operación comercial; no se promete aquí un plazo técnico que aún no está configurado.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">6. Seguridad</h2>
          <p className="mt-2">CAUCE aplica controles de acceso, autenticación, separación de permisos, políticas de seguridad en base de datos, validación de entradas y medidas de protección contra abuso. Ningún sistema conectado a Internet puede garantizar seguridad absoluta. El usuario debe proteger sus credenciales y limitar la información que incorpora a espacios compartidos.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">7. Derechos de las personas</h2>
          <p className="mt-2">Conforme al marco aplicable, puedes solicitar acceso a tus datos, rectificación o actualización, cancelación o supresión cuando proceda y oposición al tratamiento en los casos previstos. También puedes retirar el consentimiento opcional para comunicaciones comerciales. La cancelación puede estar limitada cuando exista una obligación legal de conservación, una relación contractual vigente o derechos legítimos de terceros.</p>
          <p className="mt-2">La Ley 172-13 contempla plazos distintos según el derecho ejercido. CAUCE revisará la identidad, el alcance y la procedencia de cada solicitud y responderá conforme al plazo legal aplicable; el formulario no significa que la eliminación se ejecute automáticamente.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">8. Menores</h2>
          <p className="mt-2">CAUCE está dirigido a personas capaces de gestionar una cuenta conforme a la legislación aplicable. No se solicita deliberadamente información de menores.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold">9. Cambios y contacto</h2>
          <p className="mt-2">Esta política puede actualizarse para reflejar cambios funcionales, legales o de proveedores. La versión y fecha se mostrarán en esta página. Para consultas o ejercicio de derechos, utiliza el formulario de esta página. El responsable legal, su domicilio y el contacto institucional deben completarse antes de considerar esta política como versión legal definitiva.</p>
        </section>
      </div>

      <section className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <h2 className="text-xl font-semibold">Solicitar acceso, rectificación, cancelación u oposición</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Envía una solicitud. Por seguridad, CAUCE podrá pedir información adicional para verificar tu identidad antes de revelar, modificar o eliminar datos. No incluyas datos financieros sensibles en la descripción.</p>
        <div className="mt-6"><PrivacyRequestForm /></div>
      </section>

      <nav className="mt-10 flex flex-wrap gap-5 text-sm">
        <Link href="/cookies" className="text-blue-700 underline">Política de cookies</Link>
        <Link href="/registro" className="text-blue-700 underline">Crear cuenta</Link>
        <Link href="/login" className="text-blue-700 underline">Iniciar sesión</Link>
      </nav>
    </main>
  );
}

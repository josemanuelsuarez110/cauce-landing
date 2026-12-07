import Link from "next/link";

export const metadata = {
  title: "Política de cookies | CAUCE",
  description: "Información sobre cookies, almacenamiento local y tecnologías similares utilizadas por CAUCE.",
};

export default function CookiesPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-14 text-slate-900">
      <Link href="/" className="text-sm text-blue-700 underline">Volver a CAUCE</Link>
      <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-emerald-700">Transparencia</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Política de cookies</h1>
      <p className="mt-3 text-sm text-slate-600">Versión 1.0 · 7 de diciembre de 2026</p>

      <div className="mt-8 space-y-7 text-sm leading-7">
        <section>
          <h2 className="text-xl font-semibold">1. ¿Qué son?</h2>
          <p className="mt-2">Las cookies son pequeños archivos que un sitio puede almacenar en el navegador. También pueden utilizarse tecnologías similares, como almacenamiento de sesión, para recordar autenticación o proteger formularios.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">2. Tecnologías utilizadas por CAUCE</h2>
          <ul className="mt-2 list-disc space-y-2 pl-6">
            <li><strong>Autenticación y sesión:</strong> Supabase Auth utiliza cookies propias para mantener y renovar la sesión. Son necesarias para iniciar sesión y proteger las áreas privadas. Si se bloquean, el acceso autenticado puede dejar de funcionar.</li>
            <li><strong>Seguridad antiabuso:</strong> Cloudflare Turnstile se carga en los formularios de acceso y registro para distinguir tráfico automatizado. Cloudflare puede procesar señales técnicas del navegador y utilizar tecnologías necesarias para prestar la verificación, conforme a su documentación y política.</li>
            <li><strong>Preferencias:</strong> no se declara actualmente una cookie propia de preferencias de marketing.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-semibold">3. Analítica y publicidad</h2>
          <p className="mt-2">En el código de la aplicación revisado no se identificó una integración intencional de cookies de analítica, seguimiento publicitario ni píxeles de marketing. Si se incorporan en el futuro, esta política se actualizará y se habilitará el mecanismo de información y consentimiento que corresponda antes de activarlos.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">4. Gestión desde el navegador</h2>
          <p className="mt-2">Puedes consultar, bloquear o eliminar cookies desde la configuración del navegador. La eliminación de cookies de sesión cerrará tu sesión y puede requerir que vuelvas a autenticarte. Bloquear Turnstile puede impedir completar los formularios protegidos.</p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">5. Cambios y contacto</h2>
          <p className="mt-2">La lista y duración exacta de cookies pueden variar por la configuración del proyecto y por actualizaciones de los proveedores. Antes de añadir analítica o publicidad se documentarán el nombre, proveedor, finalidad, duración y base de uso de cada tecnología. Para consultas sobre privacidad, utiliza el <Link href="/privacidad" className="text-blue-700 underline">formulario de derechos</Link>.</p>
        </section>
      </div>
      <p className="mt-10 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">Esta política describe las integraciones detectadas en el código de CAUCE; no sustituye un inventario técnico de cookies del navegador en producción. La duración exacta y las cookies eventualmente establecidas por Cloudflare deben confirmarse con una prueba técnica del sitio desplegado.</p>
    </main>
  );
}

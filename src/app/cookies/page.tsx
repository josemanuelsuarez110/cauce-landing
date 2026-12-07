import Link from "next/link";
export const metadata = { title: "Política de cookies | CAUCE", description: "Información sobre cookies y almacenamiento de sesión en CAUCE." };
export default function CookiesPage() {
  return <main id="contenido" className="mx-auto max-w-4xl px-6 py-16 text-slate-800">
    <Link href="/" className="text-sm text-emerald-700 underline">Volver a CAUCE</Link>
    <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-amber-700">Documento provisional</p>
    <h1 className="mt-3 text-4xl font-bold tracking-tight">Política de cookies</h1>
    <p className="mt-4 text-sm text-slate-600">Versión provisional: 7 de diciembre de 2026.</p>
    <section className="mt-10 space-y-3"><h2 className="text-xl font-semibold">1. Uso actual</h2><p>CAUCE utiliza cookies técnicas asociadas a la autenticación y mantenimiento de la sesión mediante Supabase SSR. Son necesarias para iniciar sesión, mantener la sesión y proteger las rutas que requieren autenticación.</p></section>
    <section className="mt-8 space-y-3"><h2 className="text-xl font-semibold">2. Cookies no esenciales</h2><p>En la revisión del código de la aplicación no se identificaron integraciones propias de analítica publicitaria ni cookies de marketing. Esta afirmación se limita al código revisado y debe contrastarse con los servicios y configuraciones efectivamente habilitados en producción.</p><p>CAUCE no incorporará cookies de analítica o publicidad no esenciales sin informar previamente y habilitar el mecanismo de elección que corresponda.</p></section>
    <section className="mt-8 space-y-3"><h2 className="text-xl font-semibold">3. Gestión</h2><p>El usuario puede bloquear o eliminar cookies desde la configuración de su navegador. Si bloquea las cookies técnicas de sesión, algunas funciones, incluido el inicio de sesión, pueden dejar de funcionar.</p></section>
    <section className="mt-8 space-y-3"><h2 className="text-xl font-semibold">4. Información pendiente</h2><p>El inventario exacto de nombres, duración y atributos de las cookies de producción debe verificarse directamente en el navegador y en la configuración de los proveedores antes de cerrar esta política. La identidad legal y el contacto de privacidad también están pendientes.</p></section>
    <p className="mt-12 border-t pt-6 text-xs text-slate-500">Estado: borrador provisional sujeto a inventario técnico de producción y revisión legal.</p>
  </main>;
}

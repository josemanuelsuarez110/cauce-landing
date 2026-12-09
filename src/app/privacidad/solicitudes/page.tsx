import Link from "next/link";
import { submitPrivacyRequest } from "./actions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Solicitudes de privacidad | CAUCE", description: "Presenta una solicitud relacionada con tus datos personales." };

export default async function PrivacyRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; error?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <main id="contenido" className="mx-auto max-w-2xl px-6 py-16 text-slate-800">
    <Link href="/privacidad" className="text-sm text-emerald-700 underline">Leer política de privacidad</Link>
    <h1 className="mt-8 text-3xl font-bold">Centro de solicitudes de privacidad</h1>
    <p className="mt-3 text-sm leading-6 text-slate-600">Utiliza este formulario para solicitar acceso, rectificación o eliminación de tus datos, o para pedir la baja de comunicaciones promocionales. Debes iniciar sesión para verificar que la solicitud corresponde a tu cuenta.</p>
    {params.status === "received" && <p role="status" className="mt-6 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">Solicitud recibida. Será revisada; no se ejecutan eliminaciones automáticamente.</p>}
    {params.error && <p role="alert" className="mt-6 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">No se pudo registrar la solicitud. Verifica los datos e inténtalo nuevamente.</p>}
    {!user ? <div className="mt-8 rounded-xl border p-5"><p>Inicia sesión para presentar una solicitud asociada a tu cuenta.</p><Link className="mt-3 inline-block font-semibold text-emerald-700 underline" href="/login?next=/privacidad/solicitudes">Iniciar sesión</Link></div> :
    <form action={submitPrivacyRequest} className="mt-8 space-y-5">
      <p className="text-sm"><strong>Cuenta verificada:</strong> {user.email}</p>
      <div><label htmlFor="request_type" className="mb-2 block text-sm font-medium">Tipo de solicitud</label><select id="request_type" name="request_type" required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3"><option value="access">Acceso o copia de mis datos</option><option value="rectification">Rectificación de mis datos</option><option value="opposition">Oposición al tratamiento de mis datos</option><option value="deletion">Solicitud de eliminación de cuenta o datos</option><option value="communications_unsubscribe">Baja de comunicaciones promocionales</option></select></div>
      <div><label htmlFor="details" className="mb-2 block text-sm font-medium">Detalles (opcional)</label><textarea id="details" name="details" rows={5} maxLength={1000} className="w-full rounded-lg border border-slate-300 px-3 py-3" placeholder="Describe brevemente lo que solicitas. No incluyas contraseñas ni datos financieros sensibles." /></div>
      <p className="text-xs leading-5 text-slate-500">La solicitud se registra para revisión. CAUCE verificará su alcance y podrá solicitar información adicional por el correo oficial de privacidad: josemanlsuareztoribio@gmail.com. La eliminación de datos contables puede estar sujeta a obligaciones de conservación o a derechos de otros miembros del espacio de trabajo.</p>
      <button type="submit" className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white">Enviar solicitud</button>
    </form>}
    <p className="mt-8 text-xs text-slate-500">Las solicitudes de acceso se atenderán dentro del plazo máximo de cinco (5) días hábiles previsto en el artículo 12 de la Ley 172-13. Las demás solicitudes se tramitarán conforme a los plazos legales aplicables. El objetivo operativo interno de 15 días laborables nunca amplía un plazo legal más breve. Contacto de privacidad: josemanlsuareztoribio@gmail.com. La solicitud no produce una eliminación automática; se revisarán las obligaciones legales y los derechos de terceros.</p>
  </main>;
}

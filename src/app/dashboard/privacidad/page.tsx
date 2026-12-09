import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updatePrivacyRequestStatus } from "./actions";

export const metadata = {
  title: "Gestión de solicitudes de privacidad | CAUCE",
  robots: { index: false, follow: false },
};

const STATUS_LABELS: Record<string, string> = {
  received: "Recibida",
  in_review: "En revisión",
  responded: "Respondida",
  closed: "Cerrada",
};

const TYPE_LABELS: Record<string, string> = {
  access: "Acceso o copia de datos",
  rectification: "Rectificación",\n  opposition: "Oposición al tratamiento",
  deletion: "Eliminación",
  communications_unsubscribe: "Baja de comunicaciones",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-DO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Santo_Domingo",
  }).format(new Date(value));
}

export default async function PrivacyAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: admin, error: adminError } = await supabase
    .from("privacy_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (adminError || !admin) redirect("/dashboard");

  const { data: requests, error: requestsError } = await supabase
    .from("privacy_requests")
    .select("id, user_id, email, request_type, details, status, created_at, updated_at, updated_by")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-6 py-12 text-slate-800">
      <Link href="/dashboard" className="text-sm text-emerald-700 underline">Volver al panel de trabajo</Link>
      <header className="mt-6 border-b border-slate-200 pb-6">
        <p className="text-xs font-semibold tracking-widest text-emerald-700">ADMINISTRACIÓN</p>
        <h1 className="mt-2 text-3xl font-semibold">Solicitudes de privacidad</h1>
        <p className="mt-2 text-sm text-slate-600">Acceso restringido al administrador autorizado. Se muestran las últimas 100 solicitudes.</p>
      </header>

      {params.status === "updated" && <p role="status" className="mt-5 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">Estado actualizado.</p>}
      {params.error && <p role="alert" className="mt-5 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">No se pudo completar la operación. Verifica los datos e inténtalo nuevamente.</p>}

      <section className="mt-8 rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold">Criterio de conservación</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">El plazo de 24 meses de inactividad es un criterio interno pendiente de validación legal. No se ejecutan borrados automáticos desde este panel. Antes de eliminar una cuenta o información contable, verifica obligaciones de conservación, derechos de terceros, bloqueos y solicitudes relacionadas; documenta la decisión y limita la eliminación a los datos que puedan suprimirse legítimamente.</p>
        <p className="mt-2 text-sm text-slate-600">Objetivo operativo de respuesta: 15 días laborables; no sustituye los plazos legales aplicables.</p>
      </section>

      {requestsError ? (
        <p role="alert" className="mt-8 text-sm text-red-700">No fue posible cargar las solicitudes.</p>
      ) : !requests?.length ? (
        <p className="mt-8 rounded-xl border border-slate-200 p-6 text-sm text-slate-600">No hay solicitudes registradas.</p>
      ) : (
        <section className="mt-8 space-y-4" aria-label="Listado de solicitudes">
          {requests.map((request) => (
            <article key={request.id} className="rounded-xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{TYPE_LABELS[request.request_type] ?? request.request_type}</h2>
                  <p className="mt-1 text-sm text-slate-600">{request.email}</p>
                  <p className="mt-1 text-xs text-slate-500">Recibida: {formatDate(request.created_at)}</p>
                </div>
                <span className="rounded-full border border-slate-300 px-3 py-1 text-xs font-medium">{STATUS_LABELS[request.status] ?? request.status}</span>
              </div>
              {request.details && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6">{request.details}</p>}
              <p className="mt-3 text-xs text-slate-500">ID: {request.id}</p>
              <form action={updatePrivacyRequestStatus} className="mt-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name="request_id" value={request.id} />
                <div className="min-w-48 flex-1">
                  <label htmlFor={`status-${request.id}`} className="mb-1 block text-xs font-medium text-slate-600">Actualizar estado</label>
                  <select id={`status-${request.id}`} name="status" defaultValue={request.status} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="received">Recibida</option>
                    <option value="in_review">En revisión</option>
                    <option value="responded">Respondida</option>
                    <option value="closed">Cerrada</option>
                  </select>
                </div>
                <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Guardar estado</button>
              </form>
              <p className="mt-3 text-xs text-slate-500">Última actualización: {formatDate(request.updated_at)}</p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

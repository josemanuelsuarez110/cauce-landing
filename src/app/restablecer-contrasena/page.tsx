import Link from "next/link";
import { updatePasswordAction } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ error?: string }> };

export const metadata = { title: "Restablecer contraseña | CAUCE" };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Enlace no válido o vencido</h1>
      <p className="mt-3 text-sm text-gray-600">Solicita un nuevo enlace para restablecer tu contraseña.</p>
      <Link href="/recuperar" className="mt-6 font-medium text-blue-600 underline">Solicitar otro enlace</Link>
    </main>;
  }

  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
    <h1 className="text-3xl font-semibold tracking-tight">Crear nueva contraseña</h1>
    <p className="mt-2 text-sm text-gray-600">La nueva contraseña debe tener al menos 12 caracteres.</p>
    {params.error && <p role="alert" className="mt-5 rounded-lg border border-red-300 p-3 text-sm text-red-700">{params.error === "validation" ? "Las contraseñas deben coincidir y tener al menos 12 caracteres." : "No se pudo actualizar la contraseña. Si el enlace venció, solicita uno nuevo."}</p>}
    <form action={updatePasswordAction} className="mt-8 space-y-5">
      <div><label htmlFor="password" className="mb-2 block text-sm font-medium">Nueva contraseña</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <div><label htmlFor="password_confirmation" className="mb-2 block text-sm font-medium">Confirmar contraseña</label><input id="password_confirmation" name="password_confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 font-medium text-white">Actualizar contraseña</button>
    </form>
  </main>;
}

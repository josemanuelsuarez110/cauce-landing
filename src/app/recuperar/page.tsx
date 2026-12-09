import Link from "next/link";
import { requestPasswordResetAction } from "@/app/auth/actions";
import { TurnstileField } from "@/components/TurnstileField";

type Props = { searchParams: Promise<{ status?: string; error?: string }> };

export const metadata = { title: "Recuperar contraseña | CAUCE" };

export default async function RecoverPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
    <Link href="/login" className="mb-8 text-sm text-blue-600 underline">Volver al inicio de sesión</Link>
    <h1 className="text-3xl font-semibold tracking-tight">Recuperar contraseña</h1>
    <p className="mt-2 text-sm text-gray-600">Indica el correo asociado a tu cuenta. Si existe, recibirás un enlace para restablecer la contraseña.</p>
    {params.status === "sent" && <p role="status" className="mt-5 rounded-lg border border-emerald-300 p-3 text-sm text-emerald-800">Si el correo corresponde a una cuenta, enviaremos instrucciones. Revisa también la carpeta de spam.</p>}
    {params.error && <p role="alert" className="mt-5 rounded-lg border border-red-300 p-3 text-sm text-red-700">{params.error === "captcha" ? "Completa la verificación de seguridad." : "No se pudo procesar la solicitud. Revisa los datos e inténtalo nuevamente."}</p>}
    <form action={requestPasswordResetAction} className="mt-8 space-y-5">
      <div><label htmlFor="email" className="mb-2 block text-sm font-medium">Correo electrónico</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <TurnstileField />
      <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 font-medium text-white">Enviar instrucciones</button>
    </form>
  </main>;
}

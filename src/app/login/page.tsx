import Link from "next/link";
import { signInAction } from "@/app/auth/actions";
import { TurnstileField } from "@/components/TurnstileField";
type Props = { searchParams: Promise<{ error?: string; status?: string }> };
export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
    <Link href="/" className="mb-8 text-sm text-blue-600 hover:underline">CAUCE</Link>
    <h1 className="text-3xl font-semibold tracking-tight">Iniciar sesión</h1>
    <p className="mt-2 text-sm text-gray-600">Accede a tu espacio de trabajo.</p>
    {params.error && <p role="alert" className="mt-5 rounded-lg border border-red-300 p-3 text-sm text-red-700">{params.error === "captcha" ? "Completa la verificación de seguridad e inténtalo nuevamente." : "No se pudo iniciar sesión. Verifica tus datos e inténtalo nuevamente."}</p>}
    {params.status === "check-email" && <p role="status" className="mt-5 rounded-lg border border-blue-300 p-3 text-sm">Revisa tu correo para confirmar la cuenta antes de iniciar sesión.</p>}
    {params.status === "password-updated" && <p role="status" className="mt-5 rounded-lg border border-emerald-300 p-3 text-sm text-emerald-800">La contraseña se actualizó. Inicia sesión con la nueva contraseña.</p>}
    <form action={signInAction} className="mt-8 space-y-5">
      <div><label htmlFor="email" className="mb-2 block text-sm font-medium">Correo electrónico</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <div><label htmlFor="password" className="mb-2 block text-sm font-medium">Contraseña</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <TurnstileField />
      <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 font-medium text-white">Entrar</button>
    </form>
    <p className="mt-4 text-sm"><Link href="/recuperar" className="font-medium text-blue-600 hover:underline">¿Olvidaste tu contraseña?</Link></p>
    <p className="mt-6 text-sm text-gray-600">¿No tienes una cuenta? <Link href="/registro" className="font-medium text-blue-600 hover:underline">Crear cuenta</Link></p>
  </main>;
}

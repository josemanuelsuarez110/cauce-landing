import Link from "next/link";
import { signUpAction } from "@/app/auth/actions";
import { TurnstileField } from "@/components/TurnstileField";
type Props = { searchParams: Promise<{ error?: string }> };
export default async function RegisterPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
    <Link href="/" className="mb-8 text-sm text-blue-600 hover:underline">CAUCE</Link>
    <h1 className="text-3xl font-semibold tracking-tight">Crear cuenta</h1>
    <p className="mt-2 text-sm text-gray-600">Registra tu usuario para comenzar a utilizar CAUCE.</p>
    {params.error && <p role="alert" className="mt-5 rounded-lg border border-red-300 p-3 text-sm text-red-700">{params.error === "captcha" ? "Completa la verificación de seguridad e inténtalo nuevamente." : params.error === "privacy" ? "Debes aceptar la política de privacidad para crear una cuenta." : "No se pudo completar el registro. Verifica los datos e inténtalo nuevamente."}</p>}
    <form action={signUpAction} className="mt-8 space-y-5">
      <div><label htmlFor="display_name" className="mb-2 block text-sm font-medium">Nombre</label><input id="display_name" name="display_name" type="text" autoComplete="name" required minLength={2} maxLength={100} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <div><label htmlFor="email" className="mb-2 block text-sm font-medium">Correo electrónico</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className="w-full rounded-lg border border-gray-300 px-3 py-3" /></div>
      <div><label htmlFor="password" className="mb-2 block text-sm font-medium">Contraseña</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} className="w-full rounded-lg border border-gray-300 px-3 py-3" /><p className="mt-2 text-xs text-gray-500">Mínimo 12 caracteres.</p></div>
      <div className="space-y-3 rounded-lg border border-gray-200 p-4">
        <label className="flex items-start gap-3 text-sm leading-6">
          <input type="checkbox" name="privacy_consent" value="yes" required className="mt-1" />
          <span>He leído la <Link href="/privacidad" target="_blank" className="font-medium text-blue-700 underline">Política de privacidad</Link> y autorizo el tratamiento de mis datos para crear y administrar mi cuenta y prestar las funciones solicitadas. <strong>Obligatorio.</strong></span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-6">
          <input type="checkbox" name="marketing_consent" value="yes" className="mt-1" />
          <span>Quiero recibir novedades y comunicaciones comerciales de CAUCE. Es opcional y puedo retirar esta autorización posteriormente.</span>
        </label>
        <p className="text-xs leading-5 text-gray-500">La autorización comercial no condiciona la creación ni el uso de la cuenta.</p>
      </div>
      <TurnstileField />
      <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 font-medium text-white">Crear cuenta</button>
    </form>
    <p className="mt-6 text-sm text-gray-600">¿Ya tienes una cuenta? <Link href="/login" className="font-medium text-blue-600 hover:underline">Iniciar sesión</Link></p>
    <p className="mt-4 text-xs text-gray-500"><Link href="/cookies" className="underline">Política de cookies</Link></p>
  </main>;
}

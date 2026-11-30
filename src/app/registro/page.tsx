import Link from "next/link";
import { signUpAction } from "@/app/auth/actions";

type Props = {
  searchParams: Promise<{ error?: string }>;
};

export default async function RegisterPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <Link href="/" className="mb-8 text-sm text-blue-600 hover:underline">
        CAUCE
      </Link>

      <h1 className="text-3xl font-semibold tracking-tight">Crear cuenta</h1>
      <p className="mt-2 text-sm text-gray-600">
        Registra tu usuario para comenzar a utilizar CAUCE.
      </p>

      {params.error && (
        <p role="alert" className="mt-5 rounded-lg border border-red-300 p-3 text-sm text-red-700">
          No se pudo completar el registro. Verifica los datos e inténtalo nuevamente.
        </p>
      )}

      <form action={signUpAction} className="mt-8 space-y-5">
        <div>
          <label htmlFor="display_name" className="mb-2 block text-sm font-medium">Nombre</label>
          <input id="display_name" name="display_name" type="text" autoComplete="name"
            required minLength={2} maxLength={100}
            className="w-full rounded-lg border border-gray-300 px-3 py-3" />
        </div>

        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-medium">Correo electrónico</label>
          <input id="email" name="email" type="email" autoComplete="email"
            required maxLength={254} className="w-full rounded-lg border border-gray-300 px-3 py-3" />
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-medium">Contraseña</label>
          <input id="password" name="password" type="password" autoComplete="new-password"
            required minLength={12} maxLength={128}
            className="w-full rounded-lg border border-gray-300 px-3 py-3" />
          <p className="mt-2 text-xs text-gray-500">Mínimo 12 caracteres.</p>
        </div>

        <button type="submit" className="w-full rounded-lg bg-black px-4 py-3 font-medium text-white">
          Crear cuenta
        </button>
      </form>

      <p className="mt-6 text-sm text-gray-600">
        ¿Ya tienes una cuenta? <Link href="/login" className="font-medium text-blue-600 hover:underline">Iniciar sesión</Link>
      </p>
    </main>
  );
}

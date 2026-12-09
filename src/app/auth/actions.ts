"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function requireCaptchaToken(formData: FormData, destination: "/login" | "/registro" | "/recuperar") {
  const captchaToken = value(formData, "captchaToken");
  if (process.env.NODE_ENV === "production" && !captchaToken) redirect(`${destination}?error=captcha`);
  return captchaToken;
}

function authRedirectUrl(next: "/dashboard" | "/restablecer-contrasena") {
  const vercelHost = process.env.VERCEL_URL;
  const siteUrl = process.env.SITE_URL || (vercelHost ? `https://${vercelHost}` : "") || (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  try {
    const parsed = new URL(siteUrl);
    const localHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !localHttp) throw new Error("SITE_URL must use HTTPS, except localhost.");
    return new URL(`/auth/callback?next=${encodeURIComponent(next)}`, parsed).toString();
  } catch {
    return null;
  }
}

export async function signInAction(formData: FormData) {
  const email = value(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const captchaToken = requireCaptchaToken(formData, "/login");
  if (!email || !password || email.length > 254 || password.length > 128) redirect("/login?error=credentials");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password, ...(captchaToken ? { captchaToken } : {}) });
  if (error) redirect("/login?error=credentials");
  redirect("/dashboard");
}

export async function signUpAction(formData: FormData) {
  const displayName = value(formData, "display_name");
  const email = value(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const captchaToken = requireCaptchaToken(formData, "/registro");
  if (value(formData, "privacy_acknowledged") !== "on") redirect("/registro?error=privacy");
  if (displayName.length < 2 || displayName.length > 100 || !email || email.length > 254 || password.length < 12 || password.length > 128) redirect("/registro?error=validation");

  const redirectTo = authRedirectUrl("/dashboard");
  if (!redirectTo) redirect("/registro?error=config");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: { full_name: displayName, privacy_notice_acknowledged_at: new Date().toISOString(), privacy_notice_version: "provisional-2026-12-07" },
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) redirect("/registro?error=signup");
  if (data.session) redirect("/dashboard");
  redirect("/login?status=check-email");
}

export async function requestPasswordResetAction(formData: FormData) {
  const email = value(formData, "email").toLowerCase();
  const captchaToken = requireCaptchaToken(formData, "/recuperar");
  if (!email || email.length > 254) redirect("/recuperar?error=validation");
  const redirectTo = authRedirectUrl("/restablecer-contrasena");
  if (!redirectTo) redirect("/recuperar?error=config");

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
    ...(captchaToken ? { captchaToken } : {}),
  });
  if (error) redirect("/recuperar?error=submit");

  // Respuesta idéntica para cuentas existentes y no existentes.
  redirect("/recuperar?status=sent");
}

export async function updatePasswordAction(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  if (password.length < 12 || password.length > 128 || password !== confirmation) {
    redirect("/restablecer-contrasena?error=validation");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.id) redirect("/recuperar?error=expired");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/restablecer-contrasena?error=update");

  // Revoca las demás sesiones después de cambiar la contraseña.
  await supabase.auth.signOut();
  redirect("/login?status=password-updated");
}

export async function signOutAction() {
  let signOutFailed = false;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    signOutFailed = Boolean(error);
  } catch {
    signOutFailed = true;
  }
  if (signOutFailed) redirect("/dashboard?error=signout");
  redirect("/login");
}

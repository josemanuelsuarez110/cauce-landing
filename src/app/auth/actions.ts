"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function requireCaptchaToken(formData: FormData, destination: "/login" | "/registro") {
  const captchaToken = value(formData, "captchaToken");
  if (process.env.NODE_ENV === "production" && !captchaToken) {
    redirect(`${destination}?error=captcha`);
  }
  return captchaToken;
}

export async function signInAction(formData: FormData) {
  const email = value(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const captchaToken = requireCaptchaToken(formData, "/login");

  if (!email || !password || email.length > 254 || password.length > 128) {
    redirect("/login?error=credentials");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
    ...(captchaToken ? { captchaToken } : {}),
  });

  if (error) redirect("/login?error=credentials");
  redirect("/dashboard");
}

export async function signUpAction(formData: FormData) {
  const displayName = value(formData, "display_name");
  const email = value(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const captchaToken = requireCaptchaToken(formData, "/registro");
  const privacyConsent = value(formData, "privacy_consent") === "yes";
  const marketingConsent = value(formData, "marketing_consent") === "yes";

  if (!privacyConsent) redirect("/registro?error=privacy");

  if (
    displayName.length < 2 ||
    displayName.length > 100 ||
    !email ||
    email.length > 254 ||
    password.length < 12 ||
    password.length > 128
  ) {
    redirect("/registro?error=validation");
  }

  const vercelHost = process.env.VERCEL_URL;
  const siteUrl =
    process.env.SITE_URL ||
    (vercelHost ? `https://${vercelHost}` : "") ||
    (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  let redirectTo: string;

  try {
    const parsed = new URL(siteUrl);
    const localHttp =
      parsed.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(parsed.hostname);

    if (parsed.protocol !== "https:" && !localHttp) {
      throw new Error("SITE_URL must use HTTPS, except localhost.");
    }

    redirectTo = new URL("/auth/callback?next=/dashboard", parsed).toString();
  } catch {
    redirect("/registro?error=config");
  }

  const consentedAt = new Date().toISOString();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: displayName,
        privacy_notice_version: "1.0",
        privacy_consent_at: consentedAt,
        marketing_consent: marketingConsent,
        ...(marketingConsent ? { marketing_consent_at: consentedAt } : {}),
      },
      ...(captchaToken ? { captchaToken } : {}),
    },
  });

  if (error) redirect("/registro?error=signup");
  if (data.session) redirect("/dashboard");
  redirect("/login?status=check-email");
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

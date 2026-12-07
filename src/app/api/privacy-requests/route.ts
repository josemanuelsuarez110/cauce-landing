import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getClientIp, getLeadsRateLimiter } from "@/lib/rate-limit";
import { logEvent, maskEmail, maskIp } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES = new Set(["access", "rectification", "cancellation", "opposition", "unsubscribe"]);
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

function respond(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

function validOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const expected = process.env.SITE_URL ? new URL(process.env.SITE_URL).host : req.headers.get("host");
    return Boolean(expected && new URL(origin).host === expected);
  } catch {
    return false;
  }
}

async function verifyTurnstile(token: string, remoteIp: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp !== "unknown") body.set("remoteip", remoteIp);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const result = await response.json() as { success?: boolean; hostname?: string };
    const expectedHost = process.env.SITE_URL ? new URL(process.env.SITE_URL).hostname : null;
    return result.success === true && (!expectedHost || result.hostname === expectedHost);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const ip = getClientIp(req.headers);
  if (!validOrigin(req)) return respond({ ok: false, error: "Origen no permitido." }, 403);
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return respond({ ok: false, error: "Formato no admitido." }, 415);
  }

  const limiter = await getLeadsRateLimiter().limit(ip);
  if (!limiter.success) {
    return NextResponse.json(
      { ok: false, error: "Demasiados intentos. Inténtalo más tarde." },
      { status: 429, headers: { ...HEADERS, "Retry-After": String(limiter.retryAfter) } },
    );
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 4096) return respond({ ok: false, error: "La solicitud es demasiado grande." }, 413);

  let payload: unknown;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 4096) return respond({ ok: false, error: "La solicitud es demasiado grande." }, 413);
    payload = JSON.parse(raw);
  } catch {
    return respond({ ok: false, error: "Los datos enviados no son válidos." }, 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return respond({ ok: false, error: "Los datos enviados no son válidos." }, 400);
  }

  const data = payload as Record<string, unknown>;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const requestType = typeof data.requestType === "string" ? data.requestType : "";
  const details = typeof data.details === "string" ? data.details.trim() : "";
  const captchaToken = typeof data.captchaToken === "string" ? data.captchaToken : "";

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
    (name && name.length > 100) || !TYPES.has(requestType) ||
    details.length > 1000 || data.consent !== true
  ) {
    return respond({ ok: false, error: "Revisa el correo, el tipo de solicitud y el consentimiento." }, 422);
  }

  if (!(await verifyTurnstile(captchaToken, ip))) {
    logEvent("warn", "privacy_request.captcha_rejected", { requestId, ip: maskIp(ip) });
    return respond({ ok: false, error: "No se pudo validar la verificación de seguridad. Inténtalo nuevamente." }, 403);
  }

  try {
    const supabase = createAdminClient();
    const { data: inserted, error } = await supabase
      .from("privacy_requests")
      .insert({
        name: name || null,
        email,
        request_type: requestType,
        details: details || null,
        status: "pending_verification",
      })
      .select("id")
      .single();

    if (error || !inserted) {
      logEvent("error", "privacy_request.insert_failed", { requestId, code: error?.code ?? "unknown" });
      return respond({ ok: false, error: "No se pudo registrar la solicitud. Inténtalo más tarde." }, 500);
    }

    logEvent("info", "privacy_request.received", {
      requestId,
      reference: inserted.id,
      email: maskEmail(email),
      ip: maskIp(ip),
      requestType,
    });
    return respond({ ok: true, reference: inserted.id }, 201);
  } catch {
    logEvent("error", "privacy_request.unhandled", { requestId, ip: maskIp(ip) });
    return respond({ ok: false, error: "No se pudo registrar la solicitud. Inténtalo más tarde." }, 500);
  }
}

export function GET() {
  return NextResponse.json({ ok: false, error: "Método no permitido." }, {
    status: 405,
    headers: { ...HEADERS, Allow: "POST" },
  });
}

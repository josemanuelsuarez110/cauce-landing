import { NextResponse, type NextRequest } from "next/server";
import { leadSchema } from "@/lib/validations";
import { getClientIp, getLeadsRateLimiter } from "@/lib/rate-limit";
import { describeError, logEvent, maskEmail, maskIp } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4 * 1024;

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function respond(
  body: Record<string, unknown>,
  status: number,
  extra: Record<string, string> = {},
) {
  return NextResponse.json(body, {
    status,
    headers: { ...HEADERS, ...extra },
  });
}

async function readBoundedBody(
  req: NextRequest,
  maxBytes: number,
): Promise<{ body: string; tooLarge: boolean }> {
  const reader = req.body?.getReader();

  if (!reader) return { body: "", tooLarge: false };

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;

      if (total > maxBytes) {
        await reader.cancel();
        return { body: "", tooLarge: true };
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    body: new TextDecoder().decode(bytes),
    tooLarge: false,
  };
}

function isOriginAllowed(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;

  try {
    const originHost = new URL(origin).host;
    const allowed = new Set<string>();
    const host = req.headers.get("host");

    if (host) allowed.add(host);
    if (process.env.SITE_URL) {
      allowed.add(new URL(process.env.SITE_URL).host);
    }

    return allowed.has(originHost);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const requestId = crypto.randomUUID();
  const ip = getClientIp(req.headers);
  const loggedIp = maskIp(ip);

  // Bloqueo predeterminado: no recopilar datos durante el desarrollo.
  if (process.env.LEADS_ENABLED !== "true") {
    return respond(
      { ok: false, error: "La lista de espera todavía no está habilitada." },
      503,
    );
  }

  try {
    if (!isOriginAllowed(req)) {
      logEvent("warn", "leads.origin_rejected", { requestId, ip: loggedIp });
      return respond({ ok: false, error: "No se pudo procesar la solicitud." }, 403);
    }

    if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return respond({ ok: false, error: "Formato no admitido." }, 415);
    }

    const limiter = await getLeadsRateLimiter().limit(ip);

    if (!limiter.success) {
      logEvent("warn", "leads.rate_limited", { requestId, ip: loggedIp });
      return respond(
        { ok: false, error: "Demasiados intentos. Vuelve a intentarlo más tarde." },
        429,
        { "Retry-After": String(limiter.retryAfter) },
      );
    }

    const boundedBody = await readBoundedBody(req, MAX_BODY_BYTES);

    if (boundedBody.tooLarge) {
      return respond({ ok: false, error: "La solicitud es demasiado grande." }, 413);
    }

    const rawBody = boundedBody.body;

    let payload: unknown;

    try {
      payload = JSON.parse(rawBody);
    } catch {
      return respond({ ok: false, error: "Los datos enviados no son válidos." }, 400);
    }

    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      return respond({ ok: false, error: "Los datos enviados no son válidos." }, 400);
    }

    const record = payload as Record<string, unknown>;
    const trap = record.website;

    if (
      typeof trap === "string"
        ? trap.trim() !== ""
        : trap !== undefined && trap !== null
    ) {
      logEvent("info", "leads.honeypot_triggered", { requestId, ip: loggedIp });
      return respond({ ok: true }, 200);
    }

    const parsed = leadSchema.safeParse(payload);

    if (!parsed.success) {
      const fields = [
        ...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "form"))),
      ];

      logEvent("info", "leads.validation_failed", { requestId, ip: loggedIp, fields });

      return respond(
        { ok: false, error: "Revisa los datos ingresados.", fields },
        422,
      );
    }

    const privacyVersion = process.env.PRIVACY_NOTICE_VERSION?.trim();

    if (!privacyVersion || privacyVersion.length > 32) {
      logEvent("error", "leads.privacy_version_missing", { requestId });
      return respond({ ok: false, error: "El registro no está disponible." }, 503);
    }

    const supabase = createAdminClient();

    const { error } = await supabase.from("leads").insert({
      name: parsed.data.name,
      email: parsed.data.email,
      interest: parsed.data.interest,
      privacy_notice_version: privacyVersion,
    });

    if (error) {
      logEvent("error", "leads.database_error", {
        requestId,
        code: error.code ?? "unknown",
      });

      return respond(
        { ok: false, error: "No pudimos procesar tu solicitud. Inténtalo de nuevo." },
        500,
      );
    }

    logEvent("info", "leads.accepted", {
      requestId,
      interest: parsed.data.interest,
      email: maskEmail(parsed.data.email),
      ip: loggedIp,
    });

    return respond({ ok: true }, 200);
  } catch (error) {
    logEvent("error", "leads.unhandled_error", {
      requestId,
      ip: loggedIp,
      error: describeError(error),
    });

    return respond(
      { ok: false, error: "No pudimos procesar tu solicitud. Inténtalo de nuevo." },
      500,
    );
  }
}

export function GET() {
  return respond(
    { ok: false, error: "Método no permitido." },
    405,
    { Allow: "POST" },
  );
}

type Level = "info" | "warn" | "error";

/** Log JSON estructurado. No pasar PII completa ni secretos en `fields`. */
export function logEvent(level: Level, event: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ ...fields, ts: new Date().toISOString(), level, event });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Convierte un error desconocido en datos seguros para el log (solo servidor). */
export function describeError(err: unknown): { name: string; message: string } {
  if (err instanceof Error) {
    return {
      name: err.name.slice(0, 80),
      message: "Error interno; detalle omitido por seguridad.",
    };
  }
  return {
    name: "UnknownError",
    message: "Error interno no identificado.",
  };
}

/** Enmascara un email: j***@dominio.com */
export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 1)}***@${domain}`;
}


/** Enmascara IPv4 y omite IPv6 para evitar exponer direcciones completas. */
export function maskIp(ip: string): string {
  const parts = ip.split(".");

  const isValidIPv4 =
    parts.length === 4 &&
    parts.every(
      (part) => /^\d{1,3}$/.test(part) && Number(part) <= 255,
    );

  if (isValidIPv4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }

  if (ip.includes(":")) {
    return "[ipv6 omitida]";
  }

  return ip === "unknown" ? "unknown" : "[ip omitida]";
}

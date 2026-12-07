"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { TurnstileField } from "@/components/TurnstileField";

const REQUEST_TYPES = [
  ["access", "Acceso a mis datos"],
  ["rectification", "Rectificación o actualización"],
  ["cancellation", "Cancelación o eliminación"],
  ["opposition", "Oposición a un tratamiento"],
  ["unsubscribe", "Baja de comunicaciones comerciales"],
] as const;

export function PrivacyRequestForm() {
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [captchaKey, setCaptchaKey] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      requestType: String(data.get("requestType") ?? ""),
      details: String(data.get("details") ?? ""),
      captchaToken: String(data.get("captchaToken") ?? ""),
      consent: data.get("consent") === "on",
    };

    try {
      const response = await fetch("/api/privacy-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { ok?: boolean; error?: string; reference?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || "No se pudo enviar la solicitud.");
      form.reset();
      setCaptchaKey((key) => key + 1);
      setState("success");
      setMessage(`Solicitud recibida. Referencia: ${result.reference}. La solicitud queda pendiente de verificación de identidad; no se ha eliminado ningún dato automáticamente.`);
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "No se pudo enviar la solicitud.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="privacy-name" className="mb-1 block text-sm font-medium">Nombre (opcional)</label>
        <input id="privacy-name" name="name" maxLength={100} autoComplete="name" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3" />
      </div>
      <div>
        <label htmlFor="privacy-email" className="mb-1 block text-sm font-medium">Correo asociado a la cuenta o a los datos</label>
        <input id="privacy-email" name="email" type="email" required maxLength={254} autoComplete="email" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3" />
      </div>
      <div>
        <label htmlFor="privacy-type" className="mb-1 block text-sm font-medium">Tipo de solicitud</label>
        <select id="privacy-type" name="requestType" required className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3">
          {REQUEST_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="privacy-details" className="mb-1 block text-sm font-medium">Detalles (opcional)</label>
        <textarea id="privacy-details" name="details" rows={4} maxLength={1000} placeholder="Describe brevemente qué necesitas. No incluyas contraseñas ni datos financieros sensibles." className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3" />
      </div>
      <TurnstileField key={captchaKey} />
      <label className="flex items-start gap-3 text-sm leading-6">
        <input name="consent" type="checkbox" required className="mt-1" />
        <span>Autorizo el tratamiento de los datos incluidos en esta solicitud exclusivamente para verificar mi identidad, gestionar y responder esta petición.</span>
      </label>
      <button type="submit" disabled={state === "sending"} className="rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
        {state === "sending" ? "Enviando..." : "Enviar solicitud"}
      </button>
      {message && <p role={state === "success" ? "status" : "alert"} className="rounded-lg border border-slate-200 bg-white p-3 text-sm leading-6">{message}</p>}
    </form>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
type TurnstileApi = {
  render: (container: HTMLElement, options: { sitekey: string; theme?: "auto" | "light" | "dark"; callback: (token: string) => void; "expired-callback"?: () => void; "error-callback"?: () => void }) => string;
  remove: (widgetId: string) => void;
};
declare global { interface Window { turnstile?: TurnstileApi } }
const SCRIPT_ID = "cloudflare-turnstile-api";
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export function TurnstileField() {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey, theme: "auto",
        callback: (value) => { setToken(value); setReady(true); },
        "expired-callback": () => { setToken(""); setReady(false); },
        "error-callback": () => { setToken(""); setReady(false); },
      });
    };
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (window.turnstile) renderWidget();
    else if (existing) existing.addEventListener("load", renderWidget);
    else {
      const script = document.createElement("script");
      script.id = SCRIPT_ID; script.src = SCRIPT_URL; script.async = true; script.defer = true;
      script.onload = renderWidget; document.head.appendChild(script);
    }
    return () => {
      cancelled = true;
      if (existing) existing.removeEventListener("load", renderWidget);
      if (widgetIdRef.current && window.turnstile) { window.turnstile.remove(widgetIdRef.current); widgetIdRef.current = null; }
    };
  }, [siteKey]);
  if (!siteKey) return <p role="alert" className="text-sm text-red-700">La verificación de seguridad no está configurada. Contacta al administrador.</p>;
  return <div className="space-y-2">
    <div ref={containerRef} aria-label="Verificación de seguridad Cloudflare Turnstile" />
    <input type="hidden" name="captchaToken" value={token} />
    {!ready && <p role="status" className="text-xs text-gray-600">Completa la verificación de seguridad para continuar.</p>}
  </div>;
}
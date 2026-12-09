"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const TYPES = new Set(["access", "rectification", "opposition", "deletion", "communications_unsubscribe"]);

export async function submitPrivacyRequest(formData: FormData) {
  const type = String(formData.get("request_type") ?? "");
  const details = String(formData.get("details") ?? "").trim();
  if (!TYPES.has(type) || details.length > 1000) redirect("/privacidad/solicitudes?error=validation");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user?.id || !user.email) redirect("/login?next=/privacidad/solicitudes");

  const { error } = await supabase.from("privacy_requests").insert({
    user_id: user.id,
    email: user.email,
    request_type: type,
    details: details || null,
  });
  if (error) redirect("/privacidad/solicitudes?error=submit");
  redirect("/privacidad/solicitudes?status=received");
}

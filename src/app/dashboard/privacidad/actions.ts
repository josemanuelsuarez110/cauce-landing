"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(["received", "in_review", "responded", "closed"]);

async function requirePrivacyAdmin() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data: admin, error } = await supabase
    .from("privacy_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !admin) redirect("/dashboard");

  return { supabase, user };
}

export async function updatePrivacyRequestStatus(formData: FormData) {
  const requestId = String(formData.get("request_id") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!UUID.test(requestId) || !STATUSES.has(status)) {
    redirect("/dashboard/privacidad?error=validation");
  }

  const { supabase, user } = await requirePrivacyAdmin();
  const { data, error } = await supabase
    .from("privacy_requests")
    .update({
      status,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    })
    .eq("id", requestId)
    .select("id")
    .maybeSingle();

  if (error || !data) redirect("/dashboard/privacidad?error=update");

  revalidatePath("/dashboard/privacidad");
  redirect("/dashboard/privacidad?status=updated");
}

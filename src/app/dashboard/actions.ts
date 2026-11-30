"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/validations";

const ENTITY_TYPES = ["individual", "legal_entity", "nonprofit", "public_entity", "other"] as const;

export async function createWorkspaceAction(formData: FormData) {
  const name = sanitizeText(String(formData.get("name") ?? ""));
  const workspaceType = String(formData.get("workspace_type") ?? "");

  if (name.length < 2 || name.length > 120 ||
      !["personal", "family", "business"].includes(workspaceType)) {
    redirect("/dashboard?error=workspace-validation");
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) redirect("/login");

  const { error } = await supabase.from("workspaces").insert({
    name,
    workspace_type: workspaceType,
  });

  if (error) redirect("/dashboard?error=workspace");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=workspace-created");
}

export async function createBusinessEntityAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const legalName = sanitizeText(String(formData.get("legal_name") ?? ""));
  const commercialName = sanitizeText(String(formData.get("commercial_name") ?? ""));
  const entityType = String(formData.get("entity_type") ?? "");
  const legalForm = sanitizeText(String(formData.get("legal_form") ?? ""));
  const countryCode = String(formData.get("country_code") ?? "").trim().toUpperCase();
  const currency = String(formData.get("functional_currency_code") ?? "").trim().toUpperCase();
  const taxId = String(formData.get("tax_id") ?? "");

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const taxIdType = countryCode === "DO"
    ? (entityType === "individual" ? "cedula" : "rnc")
    : "foreign_id";
  const validTaxId = countryCode === "DO"
    ? (taxIdType === "rnc" ? /^\d{9}$/.test(taxId) : /^\d{11}$/.test(taxId))
    : /^[A-Za-z0-9]{3,32}$/.test(taxId);

  if (!uuid.test(workspaceId) || legalName.length < 2 || legalName.length > 180 ||
      commercialName.length > 180 || legalForm.length > 80 ||
      !(ENTITY_TYPES as readonly string[]).includes(entityType) ||
      !/^[A-Z]{2}$/.test(countryCode) || !["DOP", "USD"].includes(currency) ||
      !validTaxId) {
    redirect("/dashboard?error=entity-validation");
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) redirect("/login");

  const { error } = await supabase.rpc("create_business_entity_with_tax_id", {
    p_workspace_id: workspaceId,
    p_legal_name: legalName,
    p_commercial_name: commercialName || null,
    p_entity_type: entityType,
    p_legal_form: legalForm || null,
    p_country_code: countryCode,
    p_functional_currency_code: currency,
    p_tax_id_type: taxIdType,
    p_tax_id: taxId,
  });

  if (error) redirect("/dashboard?error=entity");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entity-created");
}

export async function updateBusinessEntityTaxIdAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const taxId = String(formData.get("tax_id") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuid.test(workspaceId) || !uuid.test(entityId) ||
      !/^[A-Za-z0-9]{3,32}$/.test(taxId)) {
    redirect("/dashboard?error=tax-id-validation");
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) redirect("/login");

  const { error } = await supabase.rpc("update_business_entity_tax_id", {
    p_workspace_id: workspaceId,
    p_business_entity_id: entityId,
    p_tax_id: taxId,
  });

  if (error) redirect("/dashboard?error=tax-id");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=tax-id-saved");
}


export async function updateBusinessEntityProfileAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const legalName = sanitizeText(String(formData.get("legal_name") ?? ""));
  const commercialName = sanitizeText(String(formData.get("commercial_name") ?? ""));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const address1 = sanitizeText(String(formData.get("address_line_1") ?? ""));
  const address2 = sanitizeText(String(formData.get("address_line_2") ?? ""));
  const city = sanitizeText(String(formData.get("city") ?? ""));
  const province = sanitizeText(String(formData.get("province") ?? ""));
  const postalCode = sanitizeText(String(formData.get("postal_code") ?? ""));

  if (
    !UUID_PATTERN.test(workspaceId) || !UUID_PATTERN.test(entityId) ||
    legalName.length < 2 || legalName.length > 180 ||
    commercialName.length > 180 ||
    (email && (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) ||
    phone.length > 32 || address1.length > 180 || address2.length > 180 ||
    city.length > 100 || province.length > 100 || postalCode.length > 20
  ) redirect("/dashboard?error=entity-profile");

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", authData.user.id)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership || !["owner", "admin"].includes(membership.role)) {
    redirect("/dashboard?error=entity-profile");
  }

  const { data: entity, error: entityError } = await supabase
    .from("business_entities")
    .select("id")
    .eq("id", entityId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (entityError || !entity) redirect("/dashboard?error=entity-profile");

  const { data: updatedEntity, error: entityUpdateError } = await supabase
    .from("business_entities")
    .update({
      legal_name: legalName,
      commercial_name: commercialName || null,
    })
    .eq("id", entityId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (entityUpdateError || !updatedEntity) redirect("/dashboard?error=entity-profile");

  const { data: updatedDetails, error: detailsUpdateError } = await supabase
    .from("business_entity_private_details")
    .update({
      email: email || null,
      phone: phone || null,
      address_line_1: address1 || null,
      address_line_2: address2 || null,
      city: city || null,
      province: province || null,
      postal_code: postalCode || null,
    })
    .eq("business_entity_id", entityId)
    .eq("workspace_id", workspaceId)
    .select("business_entity_id")
    .maybeSingle();

  if (detailsUpdateError || !updatedDetails) redirect("/dashboard?error=entity-profile");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=entity-profile-saved");
}

const ACCOUNT_TYPES = ["asset", "liability", "equity", "income", "expense"] as const;
const ACCOUNT_BALANCES = ["debit", "credit"] as const;

export async function createChartAccountAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const parentId = String(formData.get("parent_account_id") ?? "");
  const code = String(formData.get("account_code") ?? "").trim();
  const name = sanitizeText(String(formData.get("account_name") ?? ""));
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const type = String(formData.get("account_type") ?? "");
  const balance = String(formData.get("normal_balance") ?? "");
  const isGroup = formData.get("is_group") === "on";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (
    !uuid.test(workspaceId) || !uuid.test(entityId) ||
    (parentId && !uuid.test(parentId)) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(code) ||
    name.length < 2 || name.length > 180 || description.length > 500 ||
    !(ACCOUNT_TYPES as readonly string[]).includes(type) ||
    !(ACCOUNT_BALANCES as readonly string[]).includes(balance)
  ) redirect("/dashboard?error=account-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { data: entity, error: entityError } = await supabase
    .from("business_entities")
    .select("id")
    .eq("id", entityId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (entityError || !entity) redirect("/dashboard?error=account");

  if (parentId) {
    const { data: parent, error: parentError } = await supabase
      .from("chart_of_accounts")
      .select("id")
      .eq("id", parentId)
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .eq("is_group", true)
      .eq("is_active", true)
      .maybeSingle();

    if (parentError || !parent) redirect("/dashboard?error=account-validation");
  }

  const { error } = await supabase.from("chart_of_accounts").insert({
    workspace_id: workspaceId,
    business_entity_id: entityId,
    parent_account_id: parentId || null,
    account_code: code,
    account_name: name,
    description: description || null,
    account_type: type,
    normal_balance: balance,
    is_group: isGroup,
    allow_manual_entries: !isGroup,
    is_active: true,
  });

  if (error) redirect("/dashboard?error=account");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=account-created");
}


export async function updateChartAccountAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  const originalCode = String(formData.get("original_account_code") ?? "");
  const originalName = String(formData.get("original_account_name") ?? "");
  const originalDescription = String(formData.get("original_description") ?? "");
  const code = String(formData.get("account_code") ?? "").trim();
  const name = sanitizeText(String(formData.get("account_name") ?? ""));
  const rawDescription = sanitizeText(String(formData.get("description") ?? ""));
  const description = rawDescription || null;

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !UUID_PATTERN.test(accountId) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(code) ||
    name.length < 2 ||
    name.length > 180 ||
    rawDescription.length > 500
  ) redirect("/dashboard?error=account-state-validation");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (
    membershipError ||
    !membership ||
    !["owner", "admin"].includes(membership.role)
  ) redirect("/dashboard?error=account-state-permission");

  const { data: account, error: accountError } = await supabase
    .from("chart_of_accounts")
    .select("id, account_code, account_name, description")
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (accountError || !account) {
    redirect("/dashboard?error=account-state-conflict");
  }

  if (
    account.account_code !== originalCode ||
    account.account_name !== originalName ||
    (account.description ?? "") !== originalDescription
  ) redirect("/dashboard?error=account-state-conflict");

  const { data: duplicate, error: duplicateError } = await supabase
    .from("chart_of_accounts")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("account_code", code)
    .neq("id", accountId)
    .maybeSingle();

  if (duplicateError) redirect("/dashboard?error=account-state");
  if (duplicate) redirect("/dashboard?error=account-state-validation");

  let updateQuery = supabase
    .from("chart_of_accounts")
    .update({
      account_code: code,
      account_name: name,
      description,
    })
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("account_code", originalCode)
    .eq("account_name", originalName);

  updateQuery = originalDescription
    ? updateQuery.eq("description", originalDescription)
    : updateQuery.is("description", null);

  const { data: updated, error: updateError } = await updateQuery
    .select("id")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "55000") {
      redirect("/dashboard?error=account-posted");
    }
    if (updateError.code === "23505") {
      redirect("/dashboard?error=account-state-validation");
    }
    redirect("/dashboard?error=account-state");
  }

  if (!updated) redirect("/dashboard?error=account-state-conflict");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=account-updated");
}


export async function toggleChartAccountStatusAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  const desiredValue = String(formData.get("is_active") ?? "");

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !UUID_PATTERN.test(accountId) ||
    !["true", "false"].includes(desiredValue)
  ) redirect("/dashboard?error=account-state-validation");

  const desiredActive = desiredValue === "true";
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", authData.user.id)
    .eq("status", "active")
    .maybeSingle();

  if (
    membershipError ||
    !membership ||
    !["owner", "admin"].includes(membership.role)
  ) redirect("/dashboard?error=account-state-permission");

  const { data: account, error: accountError } = await supabase
    .from("chart_of_accounts")
    .select("id, is_active")
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (accountError || !account) {
    redirect("/dashboard?error=account-state");
  }

  if (account.is_active === desiredActive) {
    redirect("/dashboard?status=account-state-unchanged");
  }

  const { data: updated, error: updateError } = await supabase
    .from("chart_of_accounts")
    .update({ is_active: desiredActive })
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("is_active", account.is_active)
    .select("id")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23514") {
      redirect("/dashboard?error=account-hierarchy");
    }
    redirect("/dashboard?error=account-state");
  }

  if (!updated) redirect("/dashboard?error=account-state-conflict");

  revalidatePath("/dashboard");
  redirect(
    desiredActive
      ? "/dashboard?status=account-activated"
      : "/dashboard?status=account-deactivated"
  );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parts = value.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1000 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export async function createAccountingPeriodAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const periodCode = sanitizeText(String(formData.get("period_code") ?? ""));
  const periodName = sanitizeText(String(formData.get("period_name") ?? ""));
  const startDate = String(formData.get("start_date") ?? "").trim();
  const endDate = String(formData.get("end_date") ?? "").trim();

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(periodCode) ||
    periodName.length < 2 ||
    periodName.length > 120 ||
    !isValidCalendarDate(startDate) ||
    !isValidCalendarDate(endDate) ||
    endDate < startDate
  ) {
    redirect("/dashboard?error=period-validation");
  }

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { error } = await supabase.from("accounting_periods").insert({
    workspace_id: workspaceId,
    business_entity_id: entityId,
    period_code: periodCode,
    period_name: periodName,
    start_date: startDate,
    end_date: endDate,
    status: "open",
  });

  if (error) redirect("/dashboard?error=period");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=period-created");
}

export async function closeAccountingPeriodAction(formData: FormData) {
  const periodId = String(formData.get("period_id") ?? "");
  if (!UUID_PATTERN.test(periodId)) redirect("/dashboard?error=period-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { error } = await supabase.rpc("close_accounting_period", {
    p_period_id: periodId,
  });

  if (error) redirect("/dashboard?error=period-transition");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=period-closed");
}

export async function lockAccountingPeriodAction(formData: FormData) {
  const periodId = String(formData.get("period_id") ?? "");
  if (!UUID_PATTERN.test(periodId)) redirect("/dashboard?error=period-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { error } = await supabase.rpc("lock_accounting_period", {
    p_period_id: periodId,
  });

  if (error) redirect("/dashboard?error=period-transition");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=period-locked");
}

function parseAccountingAmount(value: string): boolean {
  if (!/^\d{1,14}(\.\d{1,6})?$/.test(value)) return false;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0;
}

async function validateEntryReferences(
  supabase: Awaited<ReturnType<typeof createClient>>,
  workspaceId: string,
  entityId: string,
  periodId: string,
  journalId: string,
  entryDate: string
) {
  const { data: period, error: periodError } = await supabase
    .from("accounting_periods")
    .select("id, start_date, end_date, status")
    .eq("id", periodId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (
    periodError ||
    !period ||
    period.status !== "open" ||
    entryDate < period.start_date ||
    entryDate > period.end_date
  ) return false;

  const { data: journal, error: journalError } = await supabase
    .from("accounting_journals")
    .select("id")
    .eq("id", journalId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("is_active", true)
    .maybeSingle();

  return !journalError && Boolean(journal);
}

async function validateManualAccount(
  supabase: Awaited<ReturnType<typeof createClient>>,
  accountId: string,
  workspaceId: string,
  entityId: string
) {
  const { data: account, error } = await supabase
    .from("chart_of_accounts")
    .select("id")
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("is_active", true)
    .eq("is_group", false)
    .eq("allow_manual_entries", true)
    .maybeSingle();

  return !error && Boolean(account);
}

export async function createAccountingEntryAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const periodId = String(formData.get("accounting_period_id") ?? "");
  const journalId = String(formData.get("accounting_journal_id") ?? "");
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const externalReference = sanitizeText(String(formData.get("external_reference") ?? ""));

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !UUID_PATTERN.test(periodId) ||
    !UUID_PATTERN.test(journalId) ||
    !isValidCalendarDate(entryDate) ||
    description.length < 1 ||
    description.length > 500 ||
    externalReference.length > 120
  ) redirect("/dashboard?error=entry-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const referencesValid = await validateEntryReferences(
    supabase, workspaceId, entityId, periodId, journalId, entryDate
  );
  if (!referencesValid) redirect("/dashboard?error=entry-validation");

  const { data: entry, error } = await supabase
    .from("accounting_entries")
    .insert({
      workspace_id: workspaceId,
      business_entity_id: entityId,
      accounting_period_id: periodId,
      accounting_journal_id: journalId,
      entry_date: entryDate,
      description,
      external_reference: externalReference || null,
      source_type: "manual",
    })
    .select("id")
    .single();

  if (error || !entry) redirect("/dashboard?error=entry");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entry-created");
}

export async function updateAccountingEntryAction(formData: FormData) {
  const entryId = String(formData.get("entry_id") ?? "");
  const periodId = String(formData.get("accounting_period_id") ?? "");
  const journalId = String(formData.get("accounting_journal_id") ?? "");
  const entryDate = String(formData.get("entry_date") ?? "").trim();
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const externalReference = sanitizeText(String(formData.get("external_reference") ?? ""));

  if (
    !UUID_PATTERN.test(entryId) ||
    !UUID_PATTERN.test(periodId) ||
    !UUID_PATTERN.test(journalId) ||
    !isValidCalendarDate(entryDate) ||
    description.length < 1 ||
    description.length > 500 ||
    externalReference.length > 120
  ) redirect("/dashboard?error=entry-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { data: current, error: currentError } = await supabase
    .from("accounting_entries")
    .select("id, workspace_id, business_entity_id, status")
    .eq("id", entryId)
    .maybeSingle();

  if (currentError || !current || current.status !== "draft") {
    redirect("/dashboard?error=entry");
  }

  const referencesValid = await validateEntryReferences(
    supabase,
    current.workspace_id,
    current.business_entity_id,
    periodId,
    journalId,
    entryDate
  );
  if (!referencesValid) redirect("/dashboard?error=entry-validation");

  const { data: updated, error } = await supabase
    .from("accounting_entries")
    .update({
      accounting_period_id: periodId,
      accounting_journal_id: journalId,
      entry_date: entryDate,
      description,
      external_reference: externalReference || null,
      updated_by: user.user.id,
    })
    .eq("id", entryId)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();

  if (error || !updated) redirect("/dashboard?error=entry");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entry-updated");
}

export async function createAccountingEntryLineAction(formData: FormData) {
  const entryId = String(formData.get("entry_id") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const debit = String(formData.get("debit_amount") ?? "").trim();
  const credit = String(formData.get("credit_amount") ?? "").trim();

  if (
    !UUID_PATTERN.test(entryId) ||
    !UUID_PATTERN.test(accountId) ||
    description.length > 500 ||
    !parseAccountingAmount(debit) ||
    !parseAccountingAmount(credit) ||
    ((Number(debit) > 0) === (Number(credit) > 0))
  ) redirect("/dashboard?error=entry-line-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { data: entry, error: entryError } = await supabase
    .from("accounting_entries")
    .select("id, workspace_id, business_entity_id, accounting_period_id, status")
    .eq("id", entryId)
    .maybeSingle();

  if (entryError || !entry || entry.status !== "draft") {
    redirect("/dashboard?error=entry-line");
  }

  const { data: period, error: periodError } = await supabase
    .from("accounting_periods")
    .select("id")
    .eq("id", entry.accounting_period_id)
    .eq("workspace_id", entry.workspace_id)
    .eq("business_entity_id", entry.business_entity_id)
    .eq("status", "open")
    .maybeSingle();

  if (periodError || !period) redirect("/dashboard?error=entry-line");

  const accountValid = await validateManualAccount(
    supabase, accountId, entry.workspace_id, entry.business_entity_id
  );
  if (!accountValid) redirect("/dashboard?error=entry-line-validation");

  let lineCreated = false;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: lastLine, error: linesError } = await supabase
      .from("accounting_entry_lines")
      .select("line_number")
      .eq("accounting_entry_id", entryId)
      .order("line_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (linesError) redirect("/dashboard?error=entry-line");

    const nextLineNumber = (lastLine?.line_number ?? 0) + 1;
    if (nextLineNumber > 2147483647) {
      redirect("/dashboard?error=entry-line");
    }

    const { error: insertError } = await supabase
      .from("accounting_entry_lines")
      .insert({
        workspace_id: entry.workspace_id,
        business_entity_id: entry.business_entity_id,
        accounting_entry_id: entryId,
        line_number: nextLineNumber,
        account_id: accountId,
        description: description || null,
        debit_amount: debit,
        credit_amount: credit,
      });

    if (!insertError) {
      lineCreated = true;
      break;
    }

    if (
      insertError.code !== "23505" ||
      !insertError.message.includes("accounting_entry_lines_entry_line_unique")
    ) {
      redirect("/dashboard?error=entry-line");
    }
  }

  if (!lineCreated) redirect("/dashboard?error=entry-line-conflict");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entry-line-created");
}

export async function updateAccountingEntryLineAction(formData: FormData) {
  const lineId = String(formData.get("line_id") ?? "");
  const entryId = String(formData.get("entry_id") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const debit = String(formData.get("debit_amount") ?? "").trim();
  const credit = String(formData.get("credit_amount") ?? "").trim();

  if (
    !UUID_PATTERN.test(lineId) ||
    !UUID_PATTERN.test(entryId) ||
    !UUID_PATTERN.test(accountId) ||
    description.length > 500 ||
    !parseAccountingAmount(debit) ||
    !parseAccountingAmount(credit) ||
    ((Number(debit) > 0) === (Number(credit) > 0))
  ) redirect("/dashboard?error=entry-line-validation");

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { data: line, error: lineError } = await supabase
    .from("accounting_entry_lines")
    .select("id, accounting_entry_id, workspace_id, business_entity_id")
    .eq("id", lineId)
    .eq("accounting_entry_id", entryId)
    .maybeSingle();

  if (lineError || !line) redirect("/dashboard?error=entry-line");

  const { data: entry, error: entryError } = await supabase
    .from("accounting_entries")
    .select("id, accounting_period_id, status")
    .eq("id", entryId)
    .maybeSingle();

  if (entryError || !entry || entry.status !== "draft") {
    redirect("/dashboard?error=entry-line");
  }

  const { data: period, error: periodError } = await supabase
    .from("accounting_periods")
    .select("id")
    .eq("id", entry.accounting_period_id)
    .eq("workspace_id", line.workspace_id)
    .eq("business_entity_id", line.business_entity_id)
    .eq("status", "open")
    .maybeSingle();

  if (periodError || !period) redirect("/dashboard?error=entry-line");

  const accountValid = await validateManualAccount(
    supabase, accountId, line.workspace_id, line.business_entity_id
  );
  if (!accountValid) redirect("/dashboard?error=entry-line-validation");

  const { data: updated, error } = await supabase
    .from("accounting_entry_lines")
    .update({
      account_id: accountId,
      description: description || null,
      debit_amount: debit,
      credit_amount: credit,
    })
    .eq("id", lineId)
    .eq("accounting_entry_id", entryId)
    .select("id")
    .maybeSingle();

  if (error || !updated) redirect("/dashboard?error=entry-line");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entry-line-updated");
}

export async function deleteAccountingEntryLineAction(formData: FormData) {
  const lineId = String(formData.get("line_id") ?? "");
  const entryId = String(formData.get("entry_id") ?? "");

  if (!UUID_PATTERN.test(lineId) || !UUID_PATTERN.test(entryId)) {
    redirect("/dashboard?error=entry-line-validation");
  }

  const supabase = await createClient();
  const { data: user, error: authError } = await supabase.auth.getUser();
  if (authError || !user.user) redirect("/login");

  const { data: deleted, error } = await supabase
    .from("accounting_entry_lines")
    .delete()
    .eq("id", lineId)
    .eq("accounting_entry_id", entryId)
    .select("id")
    .maybeSingle();

  if (error || !deleted) redirect("/dashboard?error=entry-line");
  revalidatePath("/dashboard");
  redirect("/dashboard?status=entry-line-deleted");
}


const JOURNAL_TYPES = [
  "general",
  "sales",
  "purchases",
  "cash_receipts",
  "cash_disbursements",
  "bank",
  "inventory",
  "payroll",
  "opening",
] as const;

async function requireJournalManager(workspaceId: string) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", authData.user.id)
    .eq("status", "active")
    .maybeSingle();

  if (
    membershipError ||
    !membership ||
    !["owner", "admin"].includes(membership.role)
  ) redirect("/dashboard?error=journal-permission");

  return supabase;
}

export async function createAccountingJournalAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const code = String(formData.get("journal_code") ?? "").trim();
  const name = sanitizeText(String(formData.get("journal_name") ?? ""));
  const type = String(formData.get("journal_type") ?? "");
  const rawDescription = sanitizeText(String(formData.get("description") ?? ""));

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(code) ||
    name.length < 2 ||
    name.length > 120 ||
    rawDescription.length > 500 ||
    !(JOURNAL_TYPES as readonly string[]).includes(type)
  ) redirect("/dashboard?error=journal-validation");

  const supabase = await requireJournalManager(workspaceId);

  const { data: entity, error: entityError } = await supabase
    .from("business_entities")
    .select("id")
    .eq("id", entityId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (entityError || !entity) redirect("/dashboard?error=journal");

  const { error } = await supabase.from("accounting_journals").insert({
    workspace_id: workspaceId,
    business_entity_id: entityId,
    journal_code: code,
    journal_name: name,
    journal_type: type,
    description: rawDescription || null,
    is_active: true,
  });

  if (error) {
    if (error.code === "23505") redirect("/dashboard?error=journal-validation");
    redirect("/dashboard?error=journal");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?status=journal-created");
}

export async function updateAccountingJournalAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const journalId = String(formData.get("journal_id") ?? "");
  const originalCode = String(formData.get("original_journal_code") ?? "");
  const originalName = String(formData.get("original_journal_name") ?? "");
  const originalType = String(formData.get("original_journal_type") ?? "");
  const originalDescription = String(formData.get("original_description") ?? "");
  const code = String(formData.get("journal_code") ?? "").trim();
  const name = sanitizeText(String(formData.get("journal_name") ?? ""));
  const type = String(formData.get("journal_type") ?? "");
  const rawDescription = sanitizeText(String(formData.get("description") ?? ""));

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !UUID_PATTERN.test(journalId) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(code) ||
    name.length < 2 ||
    name.length > 120 ||
    rawDescription.length > 500 ||
    !(JOURNAL_TYPES as readonly string[]).includes(type)
  ) redirect("/dashboard?error=journal-validation");

  const supabase = await requireJournalManager(workspaceId);

  const { data: journal, error: journalError } = await supabase
    .from("accounting_journals")
    .select("id, journal_code, journal_name, journal_type, description")
    .eq("id", journalId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (journalError || !journal) redirect("/dashboard?error=journal-conflict");

  if (
    journal.journal_code !== originalCode ||
    journal.journal_name !== originalName ||
    journal.journal_type !== originalType ||
    (journal.description ?? "") !== originalDescription
  ) redirect("/dashboard?error=journal-conflict");

  const { data: duplicate, error: duplicateError } = await supabase
    .from("accounting_journals")
    .select("id")
    .eq("business_entity_id", entityId)
    .eq("journal_code", code)
    .neq("id", journalId)
    .maybeSingle();

  if (duplicateError) redirect("/dashboard?error=journal");
  if (duplicate) redirect("/dashboard?error=journal-validation");

  const updateQuery = supabase
    .from("accounting_journals")
    .update({
      journal_code: code,
      journal_name: name,
      journal_type: type,
      description: rawDescription || null,
    })
    .eq("id", journalId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("journal_code", originalCode)
    .eq("journal_name", originalName)
    .eq("journal_type", originalType);

  const result = originalDescription
    ? await updateQuery
        .eq("description", originalDescription)
        .select("id")
        .maybeSingle()
    : await updateQuery
        .is("description", null)
        .select("id")
        .maybeSingle();

  if (result.error) {
    if (result.error.code === "55000") redirect("/dashboard?error=journal-posted");
    if (result.error.code === "23505") redirect("/dashboard?error=journal-validation");
    redirect("/dashboard?error=journal");
  }

  if (!result.data) redirect("/dashboard?error=journal-conflict");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=journal-updated");
}

export async function toggleAccountingJournalStatusAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const journalId = String(formData.get("journal_id") ?? "");
  const desiredValue = String(formData.get("is_active") ?? "");

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(entityId) ||
    !UUID_PATTERN.test(journalId) ||
    !["true", "false"].includes(desiredValue)
  ) redirect("/dashboard?error=journal-validation");

  const desiredActive = desiredValue === "true";
  const supabase = await requireJournalManager(workspaceId);

  const { data: journal, error: journalError } = await supabase
    .from("accounting_journals")
    .select("id, is_active")
    .eq("id", journalId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (journalError || !journal) redirect("/dashboard?error=journal");

  if (journal.is_active === desiredActive) {
    redirect("/dashboard?status=journal-state-unchanged");
  }

  const { data: updated, error: updateError } = await supabase
    .from("accounting_journals")
    .update({ is_active: desiredActive })
    .eq("id", journalId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .eq("is_active", journal.is_active)
    .select("id")
    .maybeSingle();

  if (updateError) redirect("/dashboard?error=journal");
  if (!updated) redirect("/dashboard?error=journal-conflict");

  revalidatePath("/dashboard");
  redirect(
    desiredActive
      ? "/dashboard?status=journal-activated"
      : "/dashboard?status=journal-deactivated"
  );
}

// =========================================================
// TESORERÍA
// =========================================================

const TREASURY_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TREASURY_AMOUNT = /^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/;

async function requireTreasuryRole(
  workspaceId: string,
  roles: string[] = ["owner", "admin", "member"]
) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", authData.user.id)
    .eq("status", "active")
    .maybeSingle();

  if (error || !membership || !roles.includes(membership.role)) {
    redirect("/dashboard?error=treasury-permission");
  }

  return { supabase, userId: authData.user.id };
}

function treasuryAmount(value: string) {
  const normalized = value.trim();
  return TREASURY_AMOUNT.test(normalized) &&
    normalized !== "0" &&
    !/^0(?:\.0+)?$/.test(normalized);
}

export async function createTreasuryAccountAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const chartAccountId = String(formData.get("chart_account_id") ?? "");
  const code = String(formData.get("account_code") ?? "").trim();
  const name = sanitizeText(String(formData.get("account_name") ?? ""));
  const type = String(formData.get("account_type") ?? "");
  const currency = String(formData.get("currency_code") ?? "").trim().toUpperCase();
  const bankName = sanitizeText(String(formData.get("bank_name") ?? ""));
  const bankReference = String(formData.get("bank_account_reference") ?? "").trim();
  const description = sanitizeText(String(formData.get("description") ?? ""));

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(entityId) ||
    !TREASURY_UUID.test(chartAccountId) ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$/.test(code) ||
    name.length < 2 || name.length > 120 ||
    !["cash", "bank"].includes(type) ||
    !/^[A-Z]{3}$/.test(currency) ||
    bankName.length > 120 ||
    bankReference.length > 120 ||
    description.length > 500
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase, userId} = await requireTreasuryRole(workspaceId, ["owner", "admin"]);

  const { data: entity, error: entityError } = await supabase
    .from("business_entities")
    .select("id, functional_currency_code")
    .eq("id", entityId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (entityError || !entity || entity.functional_currency_code !== currency) {
    redirect("/dashboard?error=treasury-validation");
  }

  const { error } = await supabase.from("treasury_accounts").insert({
    created_by: userId,
    workspace_id: workspaceId,
    business_entity_id: entityId,
    chart_account_id: chartAccountId,
    account_code: code,
    account_name: name,
    account_type: type,
    currency_code: currency,
    bank_name: bankName || null,
    bank_account_reference: bankReference || null,
    description: description || null,
  });

  if (error) {
    redirect(error.code === "23505"
      ? "/dashboard?error=treasury-duplicate"
      : "/dashboard?error=treasury-account");
  }

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-account-created");
}

export async function createTreasuryMovementAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const accountId = String(formData.get("treasury_account_id") ?? "");
  const periodId = String(formData.get("accounting_period_id") ?? "");
  const counterpartId = String(formData.get("counterpart_account_id") ?? "");
  const journalId = String(formData.get("accounting_journal_id") ?? "");
  const type = String(formData.get("movement_type") ?? "");
  const date = String(formData.get("movement_date") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const currency = String(formData.get("currency_code") ?? "").trim().toUpperCase();
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const reference = String(formData.get("external_reference") ?? "").trim();
  const counterparty = sanitizeText(String(formData.get("counterparty_name") ?? ""));
  const counterpartyReference = String(formData.get("counterparty_reference") ?? "").trim();

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(entityId) ||
    !TREASURY_UUID.test(accountId) ||
    !TREASURY_UUID.test(periodId) ||
    !TREASURY_UUID.test(counterpartId) ||
    !TREASURY_UUID.test(journalId) ||
    !["receipt", "payment", "adjustment_in", "adjustment_out"].includes(type) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !treasuryAmount(amount) ||
    !/^[A-Z]{3}$/.test(currency) ||
    description.length < 1 || description.length > 500 ||
    reference.length > 120 ||
    counterparty.length > 180 ||
    counterpartyReference.length > 120
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase, userId } = await requireTreasuryRole(workspaceId);

  const { data: account, error: accountError } = await supabase
    .from("treasury_accounts")
    .select("id, currency_code, is_active")
    .eq("id", accountId)
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .maybeSingle();

  if (accountError || !account || !account.is_active || account.currency_code !== currency) {
    redirect("/dashboard?error=treasury-validation");
  }

  const { error } = await supabase.from("treasury_movements").insert({
    workspace_id: workspaceId,
    business_entity_id: entityId,
    treasury_account_id: accountId,
    accounting_period_id: periodId,
    movement_type: type,
    movement_date: date,
    amount,
    currency_code: currency,
    description,
    external_reference: reference || null,
    counterparty_name: counterparty || null,
    counterparty_reference: counterpartyReference || null,
    counterpart_account_id: counterpartId,
    accounting_journal_id: journalId,
    created_by: userId,
    status: "draft",
  });

  if (error) redirect("/dashboard?error=treasury-movement");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-movement-created");
}

export async function postTreasuryMovementAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const movementId = String(formData.get("movement_id") ?? "");

  if (!TREASURY_UUID.test(workspaceId) || !TREASURY_UUID.test(movementId)) {
    redirect("/dashboard?error=treasury-validation");
  }

  const { supabase } = await requireTreasuryRole(workspaceId);
  const { error } = await supabase.rpc("post_treasury_movement", {
    p_movement_id: movementId,
  });

  if (error) redirect("/dashboard?error=treasury-posting");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-movement-posted");
}

export async function createTreasuryTransferAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const sourceId = String(formData.get("source_account_id") ?? "");
  const destinationId = String(formData.get("destination_account_id") ?? "");
  const periodId = String(formData.get("accounting_period_id") ?? "");
  const journalId = String(formData.get("accounting_journal_id") ?? "");
  const date = String(formData.get("transfer_date") ?? "");
  const amount = String(formData.get("amount") ?? "").trim();
  const currency = String(formData.get("currency_code") ?? "").trim().toUpperCase();
  const description = sanitizeText(String(formData.get("description") ?? ""));
  const reference = String(formData.get("reference") ?? "").trim();

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(entityId) ||
    !TREASURY_UUID.test(sourceId) ||
    !TREASURY_UUID.test(destinationId) ||
    sourceId === destinationId ||
    !TREASURY_UUID.test(periodId) ||
    !TREASURY_UUID.test(journalId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !treasuryAmount(amount) ||
    !/^[A-Z]{3}$/.test(currency) ||
    description.length < 1 || description.length > 500 ||
    reference.length > 120
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase, userId } = await requireTreasuryRole(workspaceId);

  const { data: accounts, error: accountsError } = await supabase
    .from("treasury_accounts")
    .select("id, currency_code, is_active")
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .in("id", [sourceId, destinationId]);

  if (
    accountsError ||
    !accounts ||
    accounts.length !== 2 ||
    accounts.some((account) => !account.is_active || account.currency_code !== currency)
  ) redirect("/dashboard?error=treasury-validation");

  const { error } = await supabase.from("treasury_transfers").insert({
    workspace_id: workspaceId,
    business_entity_id: entityId,
    source_account_id: sourceId,
    destination_account_id: destinationId,
    accounting_period_id: periodId,
    accounting_journal_id: journalId,
    transfer_date: date,
    amount,
    currency_code: currency,
    description,
    reference: reference || null,
    created_by: userId,
    status: "draft",
  });

  if (error) redirect("/dashboard?error=treasury-transfer");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-transfer-created");
}

export async function postTreasuryTransferAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const transferId = String(formData.get("transfer_id") ?? "");

  if (!TREASURY_UUID.test(workspaceId) || !TREASURY_UUID.test(transferId)) {
    redirect("/dashboard?error=treasury-validation");
  }

  const { supabase } = await requireTreasuryRole(workspaceId);
  const { error } = await supabase.rpc("post_treasury_transfer", {
    p_transfer_id: transferId,
  });

  if (error) redirect("/dashboard?error=treasury-posting");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-transfer-posted");
}

export async function createTreasuryReconciliationAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const entityId = String(formData.get("business_entity_id") ?? "");
  const accountId = String(formData.get("treasury_account_id") ?? "");
  const startDate = String(formData.get("statement_start_date") ?? "");
  const endDate = String(formData.get("statement_date") ?? "");
  const opening = String(formData.get("statement_opening_balance") ?? "").trim();
  const closing = String(formData.get("statement_closing_balance") ?? "").trim();
  const currency = String(formData.get("currency_code") ?? "").trim().toUpperCase();
  const reference = String(formData.get("statement_reference") ?? "").trim();
  const notes = sanitizeText(String(formData.get("notes") ?? ""));

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(entityId) ||
    !TREASURY_UUID.test(accountId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
    startDate > endDate ||
    !/^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/.test(opening) ||
    !/^(?:0|[1-9]\d{0,13})(?:\.\d{1,6})?$/.test(closing) ||
    !/^[A-Z]{3}$/.test(currency) ||
    reference.length > 120 ||
    notes.length > 1000
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase, userId} = await requireTreasuryRole(workspaceId);

  const { error } = await supabase.from("treasury_reconciliations").insert({
    created_by: userId,
    workspace_id: workspaceId,
    business_entity_id: entityId,
    treasury_account_id: accountId,
    statement_start_date: startDate,
    statement_date: endDate,
    statement_opening_balance: opening,
    statement_closing_balance: closing,
    currency_code: currency,
    statement_reference: reference || null,
    notes: notes || null,
    status: "draft",
  });

  if (error) redirect("/dashboard?error=treasury-reconciliation");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-reconciliation-created");
}

export async function addTreasuryReconciliationItemAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const reconciliationId = String(formData.get("reconciliation_id") ?? "");
  const movementId = String(formData.get("movement_id") ?? "");
  const amount = String(formData.get("matched_amount") ?? "").trim();

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(reconciliationId) ||
    !TREASURY_UUID.test(movementId) ||
    !treasuryAmount(amount)
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase } = await requireTreasuryRole(workspaceId);
  const { error } = await supabase.rpc("add_treasury_reconciliation_item", {
    p_reconciliation_id: reconciliationId,
    p_movement_id: movementId,
    p_matched_amount: amount,
  });

  if (error) redirect("/dashboard?error=treasury-reconciliation-item");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-reconciliation-item-added");
}

export async function removeTreasuryReconciliationItemAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const reconciliationId = String(formData.get("reconciliation_id") ?? "");
  const itemId = String(formData.get("item_id") ?? "");

  if (
    !TREASURY_UUID.test(workspaceId) ||
    !TREASURY_UUID.test(reconciliationId) ||
    !TREASURY_UUID.test(itemId)
  ) redirect("/dashboard?error=treasury-validation");

  const { supabase } = await requireTreasuryRole(workspaceId);
  const { error } = await supabase.rpc("remove_treasury_reconciliation_item", {
    p_reconciliation_id: reconciliationId,
    p_item_id: itemId,
  });

  if (error) redirect("/dashboard?error=treasury-reconciliation-item");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-reconciliation-item-removed");
}

export async function completeTreasuryReconciliationAction(formData: FormData) {
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const reconciliationId = String(formData.get("reconciliation_id") ?? "");

  if (!TREASURY_UUID.test(workspaceId) || !TREASURY_UUID.test(reconciliationId)) {
    redirect("/dashboard?error=treasury-validation");
  }

  const { supabase } = await requireTreasuryRole(workspaceId);
  const { error } = await supabase.rpc("complete_treasury_reconciliation", {
    p_reconciliation_id: reconciliationId,
  });

  if (error) redirect("/dashboard?error=treasury-reconciliation-completion");

  revalidatePath("/dashboard");
  redirect("/dashboard?status=treasury-reconciliation-completed");
}

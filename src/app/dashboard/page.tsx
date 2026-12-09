import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createWorkspaceAction, createBusinessEntityAction, updateBusinessEntityTaxIdAction, updateBusinessEntityProfileAction } from "./actions";
import { signOutAction } from "@/app/auth/actions";
import ChartOfAccounts from "./chart-of-accounts";
import AccountingPeriods from "./accounting-periods";
import AccountingJournals from "./accounting-journals";
import AccountingEntries from "./accounting-entries";
import AccountingTrialBalance from "./accounting-trial-balance";
import AccountingGeneralLedger from "./accounting-general-ledger";
import AccountingFinancialStatements from "./accounting-financial-statements";
import Treasury from "./treasury";

type Props = {
  searchParams: Promise<{ error?: string; status?: string }>;
};

const ENTITY_LABELS: Record<string, string> = {
  individual: "Persona física",
  legal_entity: "Sociedad / persona jurídica",
  nonprofit: "Entidad sin fines de lucro",
  public_entity: "Entidad pública",
  other: "Otra entidad",
};

export default async function DashboardPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect("/login");

  const { data: workspaces, error: workspacesError } = await supabase
    .from("workspaces")
    .select("id, name, workspace_type, status")
    .order("created_at", { ascending: true });

  const workspaceIds = workspacesError ? [] : (workspaces ?? []).map((workspace) => workspace.id);

  const { data: memberships, error: membershipsError } = workspaceIds.length
    ? await supabase
        .from("workspace_members")
        .select("workspace_id, role")
        .eq("user_id", authData.user.id)
        .eq("status", "active")
        .in("workspace_id", workspaceIds)
    : { data: [], error: null };

  const manageableWorkspaceIds = new Set(
    (memberships ?? [])
      .filter((membership) => ["owner", "admin"].includes(membership.role))
      .map((membership) => membership.workspace_id)
  );

  const editableEntryWorkspaceIds = new Set(
    (memberships ?? [])
      .filter((membership) => ["owner", "admin", "member"].includes(membership.role))
      .map((membership) => membership.workspace_id)
  );

  const { data: entities, error: entitiesError } = workspaceIds.length
    ? await supabase
        .from("business_entities")
        .select("id, workspace_id, legal_name, commercial_name, entity_type, country_code, functional_currency_code, status")
        .in("workspace_id", workspaceIds)
        .order("legal_name", { ascending: true })
    : { data: [], error: null };

  const manageableIds = Array.from(manageableWorkspaceIds);
  const { data: entityTaxDetails, error: entityTaxDetailsError } = manageableIds.length
    ? await supabase
        .from("business_entity_private_details")
        .select("business_entity_id, tax_id_type, tax_id, email, phone, address_line_1, address_line_2, city, province, postal_code")
        .in("workspace_id", manageableIds)
    : { data: [], error: null };

  const { data: accountingPeriods, error: periodsError } = workspaceIds.length
    ? await supabase
        .from("accounting_periods")
        .select("id, workspace_id, business_entity_id, period_code, period_name, start_date, end_date, status")
        .in("workspace_id", workspaceIds)
        .order("start_date", { ascending: false })
    : { data: [], error: null };

  const { data: accountingJournals, error: journalsError } = workspaceIds.length
    ? await supabase
        .from("accounting_journals")
        .select("id, workspace_id, business_entity_id, journal_code, journal_name, journal_type, description, is_active")
        .in("workspace_id", workspaceIds)
        .order("journal_code")
    : { data: [], error: null };

  const firstEntity = entities?.[0];

  const { data: privacyAdmin } = await supabase
    .from("privacy_admins")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .maybeSingle();

  return (
    <main className="cauce-dashboard mx-auto min-h-screen max-w-5xl px-6 py-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <Link href="/" className="text-sm text-blue-600 hover:underline">CAUCE</Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Panel de trabajo</h1>
        </div>
        <form action={signOutAction}>
          <button type="submit" className="rounded-lg border border-gray-300 px-4 py-2 text-sm">
            Cerrar sesión
          </button>
        </form>
      </header>

      <div className="cauce-dashboard-shell">
        <aside className="cauce-dashboard-sidebar" aria-label="Navegación del panel">
          <Link href="/" className="cauce-sidebar-brand">
            <span className="cauce-brand-mark">C</span>
            <span>
              <strong>CAUCE</strong>
              <small>GESTIÓN FINANCIERA</small>
            </span>
          </Link>

          <div className="cauce-sidebar-caption">GENERAL</div>
          <nav className="cauce-sidebar-nav" aria-label="Secciones generales">
            <a href="#espacios" className="cauce-sidebar-link">
              <span className="cauce-sidebar-icon">⌂</span> Espacios de trabajo
            </a>
            <a href="#entidades" className="cauce-sidebar-link">
              <span className="cauce-sidebar-icon">▦</span> Entidades
            </a>
            <a href="#crear-espacio" className="cauce-sidebar-link">
              <span className="cauce-sidebar-icon">＋</span> Crear espacio
            </a>
          </nav>

          {firstEntity ? (
            <>
              <div className="cauce-sidebar-caption">CONTABILIDAD</div>
              <nav className="cauce-sidebar-nav" aria-label="Módulos contables">
                <a href={`#periodos-${firstEntity.id}`} className="cauce-sidebar-link">Períodos</a>
                <a href={`#diarios-${firstEntity.id}`} className="cauce-sidebar-link">Diarios</a>
                <a href={`#catalogo-${firstEntity.id}`} className="cauce-sidebar-link">Catálogo de cuentas</a>
                <a href={`#asientos-${firstEntity.id}`} className="cauce-sidebar-link">Asientos</a>
                <a href={`#balance-${firstEntity.id}`} className="cauce-sidebar-link">Balance de comprobación</a>
                <a href={`#mayor-${firstEntity.id}`} className="cauce-sidebar-link">Libro mayor</a>
                <a href={`#estados-${firstEntity.id}`} className="cauce-sidebar-link">Estados financieros</a>
                <a href={`#tesoreria-${firstEntity.id}`} className="cauce-sidebar-link">Tesorería</a>
              </nav>
            </>
          ) : null}

          {privacyAdmin ? (
            <>
              <div className="cauce-sidebar-caption">PRIVACIDAD</div>
              <nav className="cauce-sidebar-nav" aria-label="Administración de privacidad">
                <Link href="/dashboard/privacidad" className="cauce-sidebar-link">Solicitudes de privacidad</Link>
              </nav>
            </>
          ) : null}

          <div className="cauce-sidebar-footer">
            <span className="cauce-sidebar-status" />
            Plataforma segura
          </div>
        </aside>

        <div className="cauce-dashboard-content">
          <div className="cauce-dashboard-page-heading">
            <div>
              <span className="cauce-dashboard-eyebrow">CENTRO DE CONTROL</span>
              <h2>Tu gestión financiera</h2>
              <p>Administra tus espacios, entidades y operaciones contables.</p>
            </div>
            <span className="cauce-dashboard-secure">Sesión protegida</span>
          </div>

      {params.error === "signout" ? (
        <p role="alert" className="mt-6 rounded-lg border border-red-300 p-3 text-sm text-red-700">
          No se pudo cerrar la sesión. Sigues en tu espacio de trabajo; inténtalo nuevamente.
        </p>
      ) : params.error ? (
        <p role="alert" className="mt-6 rounded-lg border border-red-300 p-3 text-sm text-red-700">
          {{
            "entry-validation": "Revisa los datos del asiento: fecha, período, diario o concepto no válidos.",
            "entry": "No se pudo guardar el asiento. Comprueba que siga en borrador y que el período y diario estén disponibles.",
            "entry-line-validation": "Revisa la línea: cuenta, descripción o importes no válidos. Debe existir un único importe positivo.",
            "entry-line": "No se pudo guardar o eliminar la línea. Verifica que el asiento siga en borrador y el período esté abierto.",
            "entry-line-conflict": "Otra operación agregó una línea al mismo tiempo. Vuelve a intentarlo.",
            "account-state-validation": "Los datos para cambiar el estado de la cuenta no son válidos.",
            "account-state-permission": "Solo propietarios y administradores pueden cambiar el estado de las cuentas.",
            "account-state-conflict": "La cuenta cambió durante la operación. Actualiza el panel e inténtalo nuevamente.",
            "account-hierarchy": "No se puede cambiar el estado: revisa las cuentas superiores o subordinadas activas.",
            "account-posted": "No se puede modificar el código o nombre: esta cuenta tiene asientos contabilizados.",
            "account-state": "No se pudo actualizar la cuenta. Comprueba los permisos y vuelve a intentarlo.",
            "journal-validation": "Revisa el código, nombre y tipo del diario. El código debe ser único dentro de la entidad.",
            "journal-permission": "Solo propietarios y administradores pueden administrar los diarios contables.",
            "journal-conflict": "El diario cambió durante la operación. Actualiza el panel e inténtalo nuevamente.",
            "journal-posted": "No se puede modificar el código, nombre o tipo: este diario tiene asientos contabilizados.",
            "journal": "No se pudo completar la operación del diario. Comprueba los permisos y vuelve a intentarlo."
          }[params.error] ?? (
            params.error.endsWith("validation")
              ? "Revisa los campos: hay datos vacíos, demasiado largos o no válidos."
              : "No se pudo completar la operación. Comprueba los datos y los permisos."
          )}
        </p>
      ) : null}

      {params.error === "entity-profile" && (
        <p role="alert" className="mt-6 rounded-lg border border-red-300 p-3 text-sm text-red-700">
          No se pudieron guardar los datos de la entidad. Comprueba los campos y tus permisos.
        </p>
      )}
      {params.status === "entity-profile-saved" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm text-green-800">
          Datos de la entidad actualizados correctamente.
        </p>
      )}
      {params.status === "workspace-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Espacio de trabajo creado.
        </p>
      )}
      {params.status === "entity-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Entidad creada correctamente.
        </p>
      )}
      {params.status === "account-updated" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Datos de la cuenta contable actualizados correctamente.
        </p>
      )}
      {params.status === "account-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Cuenta contable creada correctamente.
        </p>
      )}
      {["journal-created", "journal-updated", "journal-activated", "journal-deactivated", "journal-state-unchanged"].includes(params.status ?? "") && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          {params.status === "journal-created"
            ? "Diario contable creado correctamente."
            : params.status === "journal-updated"
              ? "Diario contable actualizado correctamente."
              : params.status === "journal-activated"
                ? "Diario contable activado correctamente."
                : params.status === "journal-deactivated"
                  ? "Diario contable desactivado correctamente."
                  : "El diario ya tenía ese estado."}
        </p>
      )}
      {["account-activated", "account-deactivated", "account-state-unchanged"].includes(params.status ?? "") && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          {params.status === "account-activated"
            ? "Cuenta contable activada correctamente."
            : params.status === "account-deactivated"
              ? "Cuenta contable desactivada correctamente."
              : "La cuenta ya tenía ese estado."}
        </p>
      )}
      {params.status === "period-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Período contable creado correctamente.
        </p>
      )}
      {params.status === "period-closed" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Período contable cerrado correctamente.
        </p>
      )}
      {params.status === "period-locked" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Período contable bloqueado correctamente.
        </p>
      )}
      {params.status === "entry-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Asiento creado como borrador.
        </p>
      )}
      {params.status === "entry-updated" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Cabecera del asiento actualizada.
        </p>
      )}
      {params.status === "entry-line-created" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Línea contable agregada.
        </p>
      )}
      {params.status === "entry-line-updated" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Línea contable actualizada.
        </p>
      )}
      {params.status === "entry-line-deleted" && (
        <p role="status" className="mt-6 rounded-lg border border-green-300 p-3 text-sm">
          Línea contable eliminada.
        </p>
      )}

      <section id="espacios" className="mt-10">
        <h2 className="text-xl font-semibold">Tus espacios de trabajo</h2>
        {workspacesError ? (
          <p className="mt-4 text-sm text-red-700">No fue posible cargar los espacios de trabajo.</p>
        ) : workspaces?.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {workspaces.map((workspace) => (
              <li key={workspace.id} className="rounded-xl border border-gray-200 p-5">
                <h3 className="font-semibold">{workspace.name}</h3>
                <p className="mt-1 text-sm text-gray-500">
                  {workspace.workspace_type} · {workspace.status}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-gray-600">
            Todavía no tienes espacios de trabajo. Crea uno para comenzar.
          </p>
        )}
      </section>

      {!workspacesError ? workspaces?.map((workspace) => (
        <section id="entidades" key={workspace.id} className="mt-10 rounded-xl border border-gray-200 p-6">
          <div className="cauce-workspace-heading">
            <div>
              <span className="cauce-dashboard-eyebrow">ESPACIO DE TRABAJO</span>
              <h2>Entidades · {workspace.name}</h2>
            </div>
            <span className="cauce-workspace-indicator">Activo</span>
          </div>

          {entitiesError ? (
            <p className="mt-3 text-sm text-red-700">No fue posible cargar las entidades.</p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {(entities ?? [])
                .filter((entity) => entity.workspace_id === workspace.id)
                .map((entity) => (
                  <li key={entity.id} className="rounded-lg border border-gray-200 p-4">
                    <h3 className="font-semibold">{entity.legal_name}</h3>
                    {entity.commercial_name && (
                      <p className="text-sm text-gray-600">{entity.commercial_name}</p>
                    )}
                    <p className="mt-1 text-sm text-gray-500">
                      {ENTITY_LABELS[entity.entity_type] ?? entity.entity_type}
                      {" · "}{entity.country_code}{" · "}{entity.functional_currency_code}
                    </p>
                    <p className="text-xs text-gray-500">{entity.status}</p>

                    {manageableWorkspaceIds.has(workspace.id) && (
                      entityTaxDetailsError ? (
                        <p className="mt-3 text-sm text-red-700">
                          No fue posible comprobar la identificación fiscal privada.
                        </p>
                      ) : !(entityTaxDetails ?? []).some(
                        (detail) => detail.business_entity_id === entity.id && Boolean(detail.tax_id)
                      ) ? (
                        <form action={updateBusinessEntityTaxIdAction}
                          className="mt-4 grid gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
                          <input type="hidden" name="workspace_id" value={workspace.id} />
                          <input type="hidden" name="business_entity_id" value={entity.id} />
                          <p className="text-sm font-semibold text-amber-900">
                            Identificación fiscal pendiente
                          </p>
                          <label htmlFor={`tax-id-existing-${entity.id}`} className="text-sm font-medium">
                            RNC / Cédula / Identificador fiscal
                          </label>
                          <input id={`tax-id-existing-${entity.id}`} name="tax_id"
                            type="text" required minLength={3} maxLength={32}
                            pattern="[A-Za-z0-9]{3,32}"
                            title="Escribe únicamente letras y números, sin guiones, espacios ni puntos."
                            autoComplete="off"
                            placeholder={entity.country_code === "DO"
                              ? "RNC de 9 o cédula de 11 dígitos, sin guiones ni espacios"
                              : "Identificador fiscal"}
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-3" />
                          <p className="text-xs text-amber-900">
                            {entity.country_code === "DO"
                              ? entity.entity_type === "individual"
                                ? "Persona física: cédula de 11 dígitos consecutivos, sin guiones ni espacios."
                                : "Persona jurídica: RNC de 9 dígitos consecutivos, sin guiones ni espacios."
                              : "Introduce el identificador fiscal usando solo letras y números, sin guiones ni espacios."}
                          </p>
                          <button type="submit"
                            className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
                            Guardar identificación fiscal
                          </button>
                        </form>
                      ) : (
                        <p className="mt-3 text-xs font-medium text-emerald-700">
                          Identificación fiscal registrada
                        </p>
                      )
                    )}

                    {manageableWorkspaceIds.has(workspace.id) && (
                      <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <summary className="cursor-pointer font-semibold text-slate-800">
                          Datos de la entidad · Ver y modificar
                        </summary>
                        {entityTaxDetailsError ? (
                          <p className="mt-3 text-sm text-red-700">No fue posible cargar los datos privados de esta entidad.</p>
                        ) : (() => {
                          const details = (entityTaxDetails ?? []).find((item) => item.business_entity_id === entity.id);
                          return (
                            <form action={updateBusinessEntityProfileAction} className="mt-4 grid gap-4 sm:grid-cols-2">
                              <input type="hidden" name="workspace_id" value={workspace.id} />
                              <input type="hidden" name="business_entity_id" value={entity.id} />
                              <div>
                                <label htmlFor={`legal-name-${entity.id}`} className="mb-1 block text-sm font-medium">Nombre legal</label>
                                <input id={`legal-name-${entity.id}`} name="legal_name" required minLength={2} maxLength={180} defaultValue={entity.legal_name} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`commercial-name-${entity.id}`} className="mb-1 block text-sm font-medium">Nombre comercial</label>
                                <input id={`commercial-name-${entity.id}`} name="commercial_name" maxLength={180} defaultValue={entity.commercial_name ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`entity-email-${entity.id}`} className="mb-1 block text-sm font-medium">Correo electrónico</label>
                                <input id={`entity-email-${entity.id}`} name="email" type="email" maxLength={254} defaultValue={details?.email ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`entity-phone-${entity.id}`} className="mb-1 block text-sm font-medium">Teléfono</label>
                                <input id={`entity-phone-${entity.id}`} name="phone" type="tel" maxLength={32} defaultValue={details?.phone ?? ""} placeholder="+1 809 000 0000" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div className="sm:col-span-2">
                                <label htmlFor={`address1-${entity.id}`} className="mb-1 block text-sm font-medium">Dirección</label>
                                <input id={`address1-${entity.id}`} name="address_line_1" maxLength={180} defaultValue={details?.address_line_1 ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div className="sm:col-span-2">
                                <label htmlFor={`address2-${entity.id}`} className="mb-1 block text-sm font-medium">Dirección complementaria</label>
                                <input id={`address2-${entity.id}`} name="address_line_2" maxLength={180} defaultValue={details?.address_line_2 ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`city-${entity.id}`} className="mb-1 block text-sm font-medium">Municipio / ciudad</label>
                                <input id={`city-${entity.id}`} name="city" maxLength={100} defaultValue={details?.city ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`province-${entity.id}`} className="mb-1 block text-sm font-medium">Provincia / estado</label>
                                <input id={`province-${entity.id}`} name="province" maxLength={100} defaultValue={details?.province ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div>
                                <label htmlFor={`postal-${entity.id}`} className="mb-1 block text-sm font-medium">Código postal</label>
                                <input id={`postal-${entity.id}`} name="postal_code" maxLength={20} defaultValue={details?.postal_code ?? ""} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                              </div>
                              <div className="sm:col-span-2">
                                <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Guardar datos de la entidad</button>
                              </div>
                            </form>
                          );
                        })()}
                      </details>
                    )}

                    <nav aria-label={`Módulos de ${entity.legal_name}`} className="cauce-module-nav mt-5 flex flex-wrap gap-2 border-b border-slate-200 pb-5">
                      <a href={`#periodos-${entity.id}`}>Períodos</a>
                      <a href={`#diarios-${entity.id}`}>Diarios</a>
                      <a href={`#catalogo-${entity.id}`}>Catálogo de cuentas</a>
                      <a href={`#asientos-${entity.id}`}>Asientos</a>
                      <a href={`#balance-${entity.id}`}>Balance de comprobación</a>
                      <a href={`#mayor-${entity.id}`}>Libro mayor</a>
                      <a href={`#estados-${entity.id}`}>Estados financieros</a>
                      <a href={`#tesoreria-${entity.id}`}>Tesorería</a>
                    </nav>
                   <div id={`periodos-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Períodos contables">
                   <AccountingPeriods
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     periods={(accountingPeriods ?? [])
                       .filter((period) =>
                         period.workspace_id === workspace.id &&
                         period.business_entity_id === entity.id
                       )
                       .map((period) => ({
                         id: period.id,
                         period_code: period.period_code,
                         period_name: period.period_name,
                         start_date: period.start_date,
                         end_date: period.end_date,
                         status: period.status as "open" | "closed" | "locked",
                       }))}
                     canManage={manageableWorkspaceIds.has(workspace.id) && !membershipsError}
                     loadError={Boolean(periodsError)}
                   />
                   </div>
                   <div id={`diarios-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Diarios contables">
                   <AccountingJournals
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     journals={(accountingJournals ?? [])
                       .filter((journal) =>
                         journal.workspace_id === workspace.id &&
                         journal.business_entity_id === entity.id
                       )
                       .map((journal) => ({
                         id: journal.id,
                         journal_code: journal.journal_code,
                         journal_name: journal.journal_name,
                         journal_type: journal.journal_type,
                         description: journal.description,
                         is_active: journal.is_active,
                       }))}
                     canManage={manageableWorkspaceIds.has(workspace.id) && !membershipsError}
                     loadError={Boolean(journalsError)}
                   />
                   </div>
                   <div id={`catalogo-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Catálogo de cuentas">
                   <ChartOfAccounts
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     canCreate={manageableWorkspaceIds.has(workspace.id) && !membershipsError}
                   />
                   </div>
                   <div id={`asientos-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Asientos contables">
                   <AccountingEntries
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     canEdit={editableEntryWorkspaceIds.has(workspace.id) && !membershipsError}
                   />
                   </div>
                   <div id={`balance-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Balance de comprobación">
                   <AccountingTrialBalance
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     currencyCode={entity.functional_currency_code}
                   />
                   </div>
                   <div id={`mayor-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Libro mayor">
                   <AccountingGeneralLedger
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     currencyCode={entity.functional_currency_code}
                   />
                   </div>
                   <div id={`estados-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Estados financieros">
                   <AccountingFinancialStatements
                     workspaceId={workspace.id}
                     entityId={entity.id}
                     currencyCode={entity.functional_currency_code}
                   />
                   </div>

                   <div id={`tesoreria-${entity.id}`} className="cauce-module-anchor scroll-mt-24" aria-label="Tesorería">
                   <Treasury

                     workspaceId={workspace.id}

                     entityId={entity.id}

                     currencyCode={entity.functional_currency_code}

                     canManage={manageableWorkspaceIds.has(workspace.id) && !membershipsError}

                     canOperate={editableEntryWorkspaceIds.has(workspace.id) && !membershipsError}

                   />
                   </div>
                  </li>
                ))}
            </ul>
          )}

          {membershipsError ? (
            <p className="mt-4 text-sm text-red-700">
              No se pudieron verificar los permisos del espacio de trabajo. Algunas funciones de consulta o edición están deshabilitadas.
            </p>
          ) : manageableWorkspaceIds.has(workspace.id) ? (
          <form action={createBusinessEntityAction} className="mt-6 grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="workspace_id" value={workspace.id} />

            <div>
              <label htmlFor={`legal-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Razón social / nombre legal
              </label>
              <input id={`legal-${workspace.id}`} name="legal_name" required minLength={2}
                maxLength={180} className="w-full rounded-lg border border-gray-300 px-3 py-3" />
            </div>

            <div>
              <label htmlFor={`tax-id-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Identificación fiscal · Obligatoria · Sin guiones, espacios ni puntos
              </label>
              <input
                id={`tax-id-${workspace.id}`}
                name="tax_id"
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9]{3,32}"
                title="Escribe únicamente letras y números, sin guiones, espacios ni puntos."
                inputMode="text"
                autoComplete="off"
                placeholder="Introduce el identificador fiscal"
                className="w-full rounded-lg border border-gray-300 px-3 py-3"
              />
              <p className="mt-1 text-xs text-gray-500">
                En República Dominicana: RNC de 9 dígitos para personas jurídicas o cédula de 11 para personas físicas. Escríbelos consecutivamente, sin guiones, espacios ni puntos. Otros países admiten su identificador fiscal.
              </p>
            </div>

            <div>
              <label htmlFor={`commercial-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Nombre comercial (opcional)
              </label>
              <input id={`commercial-${workspace.id}`} name="commercial_name" maxLength={180}
                className="w-full rounded-lg border border-gray-300 px-3 py-3" />
            </div>

            <div>
              <label htmlFor={`type-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Tipo de entidad
              </label>
              <select id={`type-${workspace.id}`} name="entity_type" required
                className="w-full rounded-lg border border-gray-300 px-3 py-3">
                <option value="legal_entity">Sociedad / persona jurídica</option>
                <option value="individual">Persona física</option>
                <option value="nonprofit">Entidad sin fines de lucro</option>
                <option value="public_entity">Entidad pública</option>
                <option value="other">Otra entidad</option>
              </select>
            </div>

            <div>
              <label htmlFor={`legal-form-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Forma legal (opcional)
              </label>
              <input id={`legal-form-${workspace.id}`} name="legal_form" maxLength={80}
                placeholder="SRL, SAS, EIRL..."
                className="w-full rounded-lg border border-gray-300 px-3 py-3" />
            </div>

            <div>
              <label htmlFor={`country-${workspace.id}`} className="mb-2 block text-sm font-medium">
                País (código ISO)
              </label>
              <input id={`country-${workspace.id}`} name="country_code" required minLength={2}
                maxLength={2} defaultValue="DO" pattern="[A-Za-z]{2}"
                className="w-full rounded-lg border border-gray-300 px-3 py-3" />
            </div>

            <div>
              <label htmlFor={`currency-${workspace.id}`} className="mb-2 block text-sm font-medium">
                Moneda funcional
              </label>
              <select id={`currency-${workspace.id}`} name="functional_currency_code" required
                className="w-full rounded-lg border border-gray-300 px-3 py-3">
                <option value="DOP">DOP · Peso dominicano</option>
                <option value="USD">USD · Dólar estadounidense</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <button type="submit" className="rounded-lg bg-black px-5 py-3 font-medium text-white">
                Crear entidad
              </button>
            </div>
          </form>
          ) : (
            <p className="mt-4 text-sm text-gray-600">
              Tu rol en este espacio no permite crear entidades. Contacta con un propietario o administrador.
            </p>
          )}
        </section>
      )) : null}

      <section id="crear-espacio" className="mt-12 max-w-xl rounded-xl border border-gray-200 p-6">
        <span className="cauce-dashboard-eyebrow">CONFIGURACIÓN</span>
        <h2 className="text-xl font-semibold">Crear espacio de trabajo</h2>
        <p className="mt-2 text-sm text-gray-600">
          Puedes crear un espacio personal, familiar o empresarial.
        </p>
        <form action={createWorkspaceAction} className="mt-5 space-y-4">
          <div>
            <label htmlFor="name" className="mb-2 block text-sm font-medium">Nombre</label>
            <input id="name" name="name" required minLength={2} maxLength={120}
              className="w-full rounded-lg border border-gray-300 px-3 py-3" />
          </div>
          <div>
            <label htmlFor="workspace_type" className="mb-2 block text-sm font-medium">Tipo</label>
            <select id="workspace_type" name="workspace_type" required
              className="w-full rounded-lg border border-gray-300 px-3 py-3">
              <option value="personal">Personal</option>
              <option value="family">Familiar</option>
              <option value="business">Empresarial</option>
            </select>
          </div>
          <button type="submit" className="rounded-lg bg-black px-5 py-3 font-medium text-white">
            Crear espacio
          </button>
        </form>
      </section>
        </div>
      </div>
    </main>
  );
}

import { createClient } from "@/lib/supabase/server";
import {
  createAccountingEntryAction,
  createAccountingEntryLineAction,
  deleteAccountingEntryLineAction,
  updateAccountingEntryAction,
  updateAccountingEntryLineAction,
} from "./actions";

type Props = {
  workspaceId: string;
  entityId: string;
  canEdit: boolean;
};

const JOURNAL_LABELS: Record<string, string> = {
  general: "General",
  sales: "Ventas",
  purchases: "Compras",
  cash_receipts: "Ingresos de caja",
  cash_disbursements: "Egresos de caja",
  bank: "Bancos",
  inventory: "Inventario",
  payroll: "Nómina",
  opening: "Apertura",
};

function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function formatMicros(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 1_000_000n;
  const fraction = (absolute % 1_000_000n).toString().padStart(6, "0");
  const visibleFraction = fraction.replace(/0+$/, "").padEnd(2, "0");
  const formatter = new Intl.NumberFormat("es-DO", {
    maximumFractionDigits: 0,
  });
  const formattedWhole = formatter.format(whole);
  const decimalSeparator = new Intl.NumberFormat("es-DO")
    .formatToParts(1.1)
    .find((part) => part.type == "decimal")?.value ?? ",";

  return (negative ? "-" : "") +
    formattedWhole + decimalSeparator + visibleFraction;
}

function formatAmount(value: number | string): string {
  const raw = String(value);
  if (!/^\d{1,14}(\.\d{1,6})?$/.test(raw)) return raw;

  const [whole = "0", fraction = ""] = raw.split(".");
  const micros = BigInt(whole) * 1_000_000n +
    BigInt((fraction + "000000").slice(0, 6));

  return formatMicros(micros);
}

function amountToMicros(value: number | string): bigint {
  const [whole, fraction = ""] = String(value).split(".");
  return BigInt(whole || "0") * 1_000_000n +
    BigInt((fraction + "000000").slice(0, 6));
}

export default async function AccountingEntries({
  workspaceId,
  entityId,
  canEdit,
}: Props) {
  const supabase = await createClient();

  const [
    { data: periods, error: periodsError },
    { data: journals, error: journalsError },
    { data: accounts, error: accountsError },
    { data: entries, error: entriesError },
    { data: lines, error: linesError },
  ] = await Promise.all([
    supabase
      .from("accounting_periods")
      .select("id, period_code, period_name, start_date, end_date, status")
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .order("start_date", { ascending: false }),
    supabase
      .from("accounting_journals")
      .select("id, journal_code, journal_name, journal_type, is_active")
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .order("journal_code"),
    supabase
      .from("chart_of_accounts")
      .select("id, account_code, account_name, is_active, is_group, allow_manual_entries")
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .order("account_code"),
    supabase
      .from("accounting_entries")
      .select("id, accounting_period_id, accounting_journal_id, entry_date, entry_number, description, external_reference, status, created_at")
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("accounting_entry_lines")
      .select("id, accounting_entry_id, line_number, account_id, description, debit_amount, credit_amount")
      .eq("workspace_id", workspaceId)
      .eq("business_entity_id", entityId)
      .order("line_number"),
  ]);

  const loadError = Boolean(
    periodsError || journalsError || accountsError || entriesError || linesError
  );
  const openPeriods = (periods ?? []).filter((period) => period.status === "open");
  const allJournals = journals ?? [];
  const activeJournals = allJournals.filter((journal) => journal.is_active);
  const allAccounts = accounts ?? [];
  const manualAccounts = allAccounts.filter(
    (account) => account.is_active && !account.is_group && account.allow_manual_entries
  );
  const allLines = lines ?? [];

  return (
    <section className="mt-6 border-t border-gray-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-gray-900">Asientos contables</h4>
          <p className="mt-1 text-xs text-gray-500">
            Registro de operaciones y movimientos contables en borrador.
          </p>
        </div>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
          {loadError
            ? "Datos no disponibles"
            : `${(entries ?? []).length} ${(entries ?? []).length === 1 ? "asiento" : "asientos"}`}
        </span>
      </div>

      {loadError ? (
        <p className="mt-4 text-sm text-red-700">
          No fue posible cargar toda la información contable de esta entidad.
        </p>
      ) : (
        <>
          {(entries ?? []).length ? (
            <div className="mt-4 space-y-4">
              {(entries ?? []).map((entry) => {
                const entryLines = allLines.filter(
                  (line) => line.accounting_entry_id === entry.id
                );
                const totalDebitMicros = entryLines.reduce(
                  (sum, line) => sum + amountToMicros(line.debit_amount), 0n
                );
                const totalCreditMicros = entryLines.reduce(
                  (sum, line) => sum + amountToMicros(line.credit_amount), 0n
                );
                const isBalanced =
                  entryLines.length >= 2 &&
                  totalDebitMicros > 0n &&
                  totalDebitMicros === totalCreditMicros;
                const period = (periods ?? []).find(
                  (item) => item.id === entry.accounting_period_id
                );
                const journal = allJournals.find(
                  (item) => item.id === entry.accounting_journal_id
                );

                return (
                  <article key={entry.id} className="rounded-lg border border-gray-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-gray-900">{entry.description}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          {formatDate(entry.entry_date)}
                          {" · "}{journal ? `${journal.journal_code} · ${journal.journal_name}` : "Diario"}
                          {" · "}{period ? period.period_name : "Período"}
                        </p>
                        {entry.external_reference && (
                          <p className="mt-1 text-xs text-gray-500">
                            Referencia: {entry.external_reference}
                          </p>
                        )}
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                        entry.status === "draft"
                          ? "bg-amber-50 text-amber-800"
                          : entry.status === "posted"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-gray-100 text-gray-700"
                      }`}>
                        {entry.status === "draft"
                          ? "Borrador"
                          : entry.status === "posted"
                            ? "Contabilizado"
                            : entry.status}
                      </span>
                    </div>

                    {canEdit && entry.status === "draft" && openPeriods.length > 0 && activeJournals.length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-slate-700">
                          Editar cabecera
                        </summary>
                        <form action={updateAccountingEntryAction} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-2">
                          <input type="hidden" name="entry_id" value={entry.id} />
                          <div>
                            <label className="mb-1 block text-xs font-medium">Fecha</label>
                            <input name="entry_date" type="date" required defaultValue={entry.entry_date}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium">Período abierto</label>
                            <select name="accounting_period_id" required
                              defaultValue={openPeriods.some((item) => item.id === entry.accounting_period_id) ? entry.accounting_period_id : ""}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                              {!openPeriods.some((item) => item.id === entry.accounting_period_id) && (
                                <option value="" disabled>Período anterior no disponible. Selecciona un período abierto.</option>
                              )}
                              {openPeriods.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.period_code} · {item.period_name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium">Diario</label>
                            <select name="accounting_journal_id" required
                              defaultValue={activeJournals.some((item) => item.id === entry.accounting_journal_id) ? entry.accounting_journal_id : ""}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                              {!activeJournals.some((item) => item.id === entry.accounting_journal_id) && (
                                <option value="" disabled>Diario anterior no disponible. Selecciona un diario activo.</option>
                              )}
                              {activeJournals.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.journal_code} · {item.journal_name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium">Concepto</label>
                            <input name="description" required maxLength={500} defaultValue={entry.description}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium">Referencia externa</label>
                            <input name="external_reference" maxLength={120} defaultValue={entry.external_reference ?? ""}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div className="sm:col-span-2">
                            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
                              Guardar cabecera
                            </button>
                          </div>
                        </form>
                      </details>
                    )}

                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-sm">
                        <thead className="border-b border-gray-200 text-xs text-gray-500">
                          <tr>
                            <th className="py-2 pr-3">Cuenta</th>
                            <th className="py-2 pr-3">Descripción</th>
                            <th className="py-2 pr-3 text-right">Débito</th>
                            <th className="py-2 text-right">Crédito</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entryLines.map((line) => {
                            const account = allAccounts.find(
                              (item) => item.id === line.account_id
                            );
                            return (
                              <tr key={line.id} className="border-b border-gray-100 align-top">
                                <td className="py-2 pr-3 font-mono text-xs">
                                  {account ? `${account.account_code} · ${account.account_name}` : "Cuenta"}
                                </td>
                                <td className="py-2 pr-3 text-xs">{line.description || "—"}</td>
                                <td className="py-2 pr-3 text-right tabular-nums">
                                  {formatAmount(line.debit_amount)}
                                </td>
                                <td className="py-2 text-right tabular-nums">
                                  {formatAmount(line.credit_amount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="border-t border-gray-300 font-semibold">
                          <tr>
                            <td colSpan={2} className="py-2 pr-3">Totales</td>
                            <td className="py-2 pr-3 text-right tabular-nums">{formatMicros(totalDebitMicros)}</td>
                            <td className="py-2 text-right tabular-nums">{formatMicros(totalCreditMicros)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {entryLines.length > 0 && canEdit && entry.status === "draft" && period?.status === "open" && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-slate-700">
                          Modificar o eliminar líneas
                        </summary>
                        <div className="mt-3 space-y-3">
                          {entryLines.map((line) => (
                            <div key={line.id} className="rounded-lg bg-gray-50 p-3">
                              <form action={updateAccountingEntryLineAction} className="grid gap-2 sm:grid-cols-2">
                                <input type="hidden" name="line_id" value={line.id} />
                                <input type="hidden" name="entry_id" value={entry.id} />
                                <div className="sm:col-span-2">
                                  <label className="mb-1 block text-xs font-medium">Cuenta contable</label>
                                  <select name="account_id" required
                                    defaultValue={manualAccounts.some((account) => account.id === line.account_id) ? line.account_id : ""}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                                    {!manualAccounts.some((account) => account.id === line.account_id) && (
                                      <option value="" disabled>
                                        Cuenta actual no disponible: {allAccounts.find((account) => account.id === line.account_id)?.account_name ?? "histórica"}. Selecciona una cuenta activa.
                                      </option>
                                    )}
                                    {manualAccounts.map((account) => (
                                      <option key={account.id} value={account.id}>
                                        {account.account_code} · {account.account_name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-medium">Débito</label>
                                  <input name="debit_amount" type="number" min="0" step="0.000001" required
                                    defaultValue={String(line.debit_amount)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-medium">Crédito</label>
                                  <input name="credit_amount" type="number" min="0" step="0.000001" required
                                    defaultValue={String(line.credit_amount)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="mb-1 block text-xs font-medium">Descripción de línea</label>
                                  <input name="description" maxLength={500} defaultValue={line.description ?? ""}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                                </div>
                                <div className="sm:col-span-2">
                                  <button type="submit" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-white">
                                    Guardar línea {line.line_number}
                                  </button>
                                </div>
                              </form>
                              <form action={deleteAccountingEntryLineAction} className="mt-2">
                                <input type="hidden" name="line_id" value={line.id} />
                                <input type="hidden" name="entry_id" value={entry.id} />
                                <button type="submit" className="text-xs font-medium text-red-700 hover:underline">
                                  Eliminar línea {line.line_number}
                                </button>
                              </form>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {canEdit && entry.status === "draft" && period?.status === "open" && manualAccounts.length > 0 && (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-sm font-medium text-slate-700">
                          Agregar línea contable
                        </summary>
                        <form action={createAccountingEntryLineAction} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-2">
                          <input type="hidden" name="entry_id" value={entry.id} />
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium">Cuenta contable</label>
                            <select name="account_id" required className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                              {manualAccounts.map((account) => (
                                <option key={account.id} value={account.id}>
                                  {account.account_code} · {account.account_name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium">Débito</label>
                            <input name="debit_amount" type="number" min="0" step="0.000001" required defaultValue="0"
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium">Crédito</label>
                            <input name="credit_amount" type="number" min="0" step="0.000001" required defaultValue="0"
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium">Descripción (opcional)</label>
                            <input name="description" maxLength={500}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" />
                          </div>
                          <div className="sm:col-span-2">
                            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
                              Agregar línea
                            </button>
                          </div>
                        </form>
                      </details>
                    )}

                    <p className={`mt-3 text-xs ${
                      entry.status === "posted" || isBalanced
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}>
                      {entry.status === "posted"
                        ? "Asiento contabilizado."
                        : entryLines.length < 2
                          ? "Pendiente: se requieren al menos dos líneas."
                          : !isBalanced
                            ? "Asiento descuadrado: los débitos y créditos deben coincidir."
                            : "Cuadrado provisionalmente. Aún no está contabilizado."}
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-sm text-gray-600">Todavía no hay asientos registrados.</p>
          )}

          {canEdit && (
            <div className="mt-5 border-t border-gray-200 pt-4">
              <h5 className="font-medium text-gray-900">Crear asiento en borrador</h5>
              {!openPeriods.length ? (
                <p className="mt-2 text-sm text-amber-700">Necesitas un período contable abierto.</p>
              ) : !activeJournals.length ? (
                <p className="mt-2 text-sm text-amber-700">No hay diarios contables activos para esta entidad.</p>
              ) : (
                <form action={createAccountingEntryAction} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="business_entity_id" value={entityId} />
                  <div>
                    <label className="mb-1 block text-sm font-medium">Fecha del asiento</label>
                    <input name="entry_date" type="date" required
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">Período contable</label>
                    <select name="accounting_period_id" required
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {openPeriods.map((period) => (
                        <option key={period.id} value={period.id}>
                          {period.period_code} · {period.period_name}
                          {" ("}{formatDate(period.start_date)} – {formatDate(period.end_date)}{")"}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-sm font-medium">Diario contable</label>
                    <select name="accounting_journal_id" required
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {activeJournals.map((journal) => (
                        <option key={journal.id} value={journal.id}>
                          {journal.journal_code} · {journal.journal_name}
                          {" · "}{JOURNAL_LABELS[journal.journal_type] ?? journal.journal_type}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-sm font-medium">Concepto del asiento</label>
                    <input name="description" required minLength={1} maxLength={500}
                      placeholder="Descripción de la operación"
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-sm font-medium">Referencia externa (opcional)</label>
                    <input name="external_reference" maxLength={120}
                      placeholder="Factura, recibo, comprobante..."
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800">
                      Crear borrador
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {!canEdit && (
            <p className="mt-3 text-xs text-gray-500">
              Tu rol permite consultar los asientos, pero no modificarlos.
            </p>
          )}
        </>
      )}
    </section>
  );
}

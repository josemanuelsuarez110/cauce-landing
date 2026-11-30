import { createClient } from "@/lib/supabase/server";
import {
  addTreasuryReconciliationItemAction,
  completeTreasuryReconciliationAction,
  createTreasuryAccountAction,
  createTreasuryMovementAction,
  createTreasuryReconciliationAction,
  createTreasuryTransferAction,
  postTreasuryMovementAction,
  postTreasuryTransferAction,
  removeTreasuryReconciliationItemAction,
} from "./actions";

type Props = {
  workspaceId: string;
  entityId: string;
  currencyCode: string;
  canManage: boolean;
  canOperate: boolean;
};

const MOVEMENT_LABELS: Record<string, string> = {
  receipt: "Ingreso",
  payment: "Pago",
  adjustment_in: "Ajuste de entrada",
  adjustment_out: "Ajuste de salida",
  transfer_in: "Transferencia recibida",
  transfer_out: "Transferencia enviada",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  posted: "Contabilizado",
  completed: "Completada",
  void: "Anulado",
};

function money(value: string | number, currency: string) {
  const raw = String(value).trim();
  if (!/^-?\\d+(?:\\.\\d{1,6})?$/.test(raw)) return `${currency} —`;

  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ""] = unsigned.split(".");
  const integer = BigInt(whole ?? "0");
  const formattedInteger = new Intl.NumberFormat("es-DO", {
    maximumFractionDigits: 0,
  }).format(integer);

  const decimals = fraction.padEnd(2, "0").replace(/0+$/, "");
  return `${currency} ${negative ? "-" : ""}${formattedInteger}${decimals ? `.${decimals}` : ""}`;
}

function dateLabel(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function Field({
  label,
  name,
  type = "text",
  required = true,
  defaultValue,
  children,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  children?: React.ReactNode;
}) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {children ?? (
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={defaultValue}
          step={type === "number" ? "0.000001" : undefined}
          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
        />
      )}
    </label>
  );
}

export default async function Treasury({
  workspaceId,
  entityId,
  currencyCode,
  canManage,
  canOperate,
}: Props) {
  const supabase = await createClient();

  const [
    accountsResult,
    movementsResult,
    transfersResult,
    reconciliationsResult,
    periodsResult,
    journalsResult,
    chartResult,
    itemsResult,
  ] = await Promise.all([
    supabase.from("treasury_accounts")
      .select("id,account_code,account_name,account_type,currency_code,bank_name,bank_account_reference,is_active,chart_account_id")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .order("account_code"),
    supabase.from("treasury_movements")
      .select("id,treasury_account_id,accounting_period_id,movement_type,movement_date,amount,currency_code,description,status,accounting_entry_id,accounting_journal_id,counterpart_account_id")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .order("movement_date", { ascending: false }).limit(100),
    supabase.from("treasury_transfers")
      .select("id,source_account_id,destination_account_id,transfer_date,amount,currency_code,description,status")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .order("transfer_date", { ascending: false }).limit(100),
    supabase.from("treasury_reconciliations")
      .select("id,treasury_account_id,statement_start_date,statement_date,statement_opening_balance,statement_closing_balance,currency_code,status,statement_reference")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .order("statement_date", { ascending: false }).limit(50),
    supabase.from("accounting_periods")
      .select("id,period_code,period_name,start_date,end_date,status")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .eq("status", "open").order("start_date", { ascending: false }),
    supabase.from("accounting_journals")
      .select("id,journal_code,journal_name,is_active")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .eq("is_active", true).order("journal_code"),
    supabase.from("chart_of_accounts")
      .select("id,account_code,account_name,account_type,is_group,is_active,allow_manual_entries")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId)
      .eq("account_type", "asset").eq("is_group", false).eq("is_active", true)
      .order("account_code"),
    supabase.from("treasury_reconciliation_items")
      .select("id,reconciliation_id,treasury_movement_id,matched_amount")
      .eq("workspace_id", workspaceId).eq("business_entity_id", entityId),
  ]);

  const failed = [
    accountsResult.error, movementsResult.error, transfersResult.error,
    reconciliationsResult.error, periodsResult.error, journalsResult.error,
    chartResult.error, itemsResult.error,
  ].some(Boolean);

  const accounts = accountsResult.data ?? [];
  const movements = movementsResult.data ?? [];
  const transfers = transfersResult.data ?? [];
  const reconciliations = reconciliationsResult.data ?? [];
  const periods = periodsResult.data ?? [];
  const journals = journalsResult.data ?? [];
  const chartAccounts = chartResult.data ?? [];
  const items = itemsResult.data ?? [];

  const accountName = (id: string) =>
    accounts.find((account) => account.id === id)?.account_name ?? "Cuenta no disponible";

  const activeAccounts = accounts.filter((account) => account.is_active);
  const postedMovements = movements.filter((movement) => movement.status === "posted");
  const draftMovements = movements.filter((movement) => movement.status === "draft");
  const draftTransfers = transfers.filter((transfer) => transfer.status === "draft");
  const draftReconciliations = reconciliations.filter((item) => item.status === "draft");

  const unmatchedMovements = (reconciliationId: string) => {
    const reconciliation = reconciliations.find((item) => item.id === reconciliationId);
    if (!reconciliation) return [];
    const alreadyMatched = new Set(
      items.filter((item) => item.reconciliation_id === reconciliationId)
        .map((item) => item.treasury_movement_id)
    );
    return postedMovements.filter((movement) =>
      movement.treasury_account_id === reconciliation.treasury_account_id &&
      movement.currency_code === reconciliation.currency_code &&
      movement.movement_date >= (reconciliation.statement_start_date ?? "") &&
      movement.movement_date <= reconciliation.statement_date &&
      !alreadyMatched.has(movement.id)
    );
  };

  return (
    <section className="mt-8 border-t border-gray-200 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Tesorería</h3>
          <p className="mt-1 text-sm text-gray-500">
            Efectivo, bancos, movimientos, transferencias y conciliaciones.
          </p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          {currencyCode}
        </span>
      </div>

      {failed ? (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          No se pudieron cargar todos los datos de tesorería. Se ocultan los formularios para evitar operaciones con información incompleta.
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">Cuentas activas</p>
              <p className="mt-1 text-2xl font-semibold">{activeAccounts.length}</p>
            </div>
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">Movimientos contabilizados</p>
              <p className="mt-1 text-2xl font-semibold">{postedMovements.length}</p>
            </div>
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">Operaciones pendientes</p>
              <p className="mt-1 text-2xl font-semibold">
                {draftMovements.length + draftTransfers.length + draftReconciliations.length}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-gray-900">Cuentas de tesorería</h4>
              <span className="text-xs text-gray-500">{accounts.length} registradas</span>
            </div>

            {accounts.length ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {accounts.map((account) => (
                  <article key={account.id} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{account.account_code} · {account.account_name}</p>
                        <p className="mt-1 text-sm text-gray-500">
                          {account.account_type === "bank" ? "Banco" : "Efectivo"}
                          {account.bank_name ? ` · ${account.bank_name}` : ""}
                        </p>
                        {account.bank_account_reference && (
                          <p className="mt-1 text-xs text-gray-500">
                            Referencia: ••••{account.bank_account_reference.slice(-4)}
                          </p>
                        )}
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs ${
                        account.is_active ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"
                      }`}>
                        {account.is_active ? "Activa" : "Inactiva"}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-gray-500">
                      Moneda: {account.currency_code}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-gray-500">Todavía no hay cuentas de tesorería.</p>
            )}

            {canManage && (
              <details className="mt-4 rounded-xl border border-gray-200 p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                  Registrar cuenta de efectivo o banco
                </summary>
                <form action={createTreasuryAccountAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="business_entity_id" value={entityId} />
                  <Field label="Código" name="account_code" />
                  <Field label="Nombre" name="account_name" />
                  <Field label="Tipo" name="account_type">
                    <select name="account_type" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      <option value="bank">Banco</option>
                      <option value="cash">Efectivo</option>
                    </select>
                  </Field>
                  <Field label="Cuenta contable de control" name="chart_account_id">
                    <select name="chart_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      <option value="">Seleccionar cuenta auxiliar de activo</option>
                      {chartAccounts.filter((account) => !account.allow_manual_entries).map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.account_code} · {account.account_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Banco (opcional)" name="bank_name" required={false} />
                  <Field label="Referencia bancaria (opcional)" name="bank_account_reference" required={false} />
                  <Field label="Descripción (opcional)" name="description" required={false} />
                  <input type="hidden" name="currency_code" value={currencyCode} />
                  <div className="sm:col-span-2">
                    <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
                      Crear cuenta
                    </button>
                  </div>
                </form>
              </details>
            )}
          </div>

          <div className="mt-7 border-t border-gray-200 pt-5">
            <h4 className="font-semibold text-gray-900">Movimientos</h4>
            {movements.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-gray-200 text-xs text-gray-500">
                    <tr>
                      <th className="py-2 pr-3">Fecha</th>
                      <th className="py-2 pr-3">Cuenta</th>
                      <th className="py-2 pr-3">Tipo</th>
                      <th className="py-2 pr-3">Descripción</th>
                      <th className="py-2 pr-3 text-right">Importe</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((movement) => (
                      <tr key={movement.id} className="border-b border-gray-100">
                        <td className="py-3 pr-3">{dateLabel(movement.movement_date)}</td>
                        <td className="py-3 pr-3">{accountName(movement.treasury_account_id)}</td>
                        <td className="py-3 pr-3">{MOVEMENT_LABELS[movement.movement_type] ?? movement.movement_type}</td>
                        <td className="py-3 pr-3">{movement.description}</td>
                        <td className="py-3 pr-3 text-right tabular-nums">{money(movement.amount, movement.currency_code)}</td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{STATUS_LABELS[movement.status] ?? movement.status}</span>
                            {canOperate && movement.status === "draft" && (
                              <form action={postTreasuryMovementAction}>
                                <input type="hidden" name="workspace_id" value={workspaceId} />
                                <input type="hidden" name="movement_id" value={movement.id} />
                                <button className="rounded border border-emerald-300 px-2 py-1 text-xs text-emerald-800">
                                  Contabilizar
                                </button>
                              </form>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-gray-500">No hay movimientos registrados.</p>
            )}

            {canOperate && activeAccounts.length > 0 && periods.length > 0 && journals.length > 0 && (
              <details className="mt-4 rounded-xl border border-gray-200 p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                  Registrar movimiento
                </summary>
                <form action={createTreasuryMovementAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="business_entity_id" value={entityId} />
                  <input type="hidden" name="currency_code" value={currencyCode} />
                  <Field label="Cuenta de tesorería" name="treasury_account_id">
                    <select name="treasury_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Tipo de movimiento" name="movement_type">
                    <select name="movement_type" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      <option value="receipt">Ingreso</option>
                      <option value="payment">Pago</option>
                      <option value="adjustment_in">Ajuste de entrada</option>
                      <option value="adjustment_out">Ajuste de salida</option>
                    </select>
                  </Field>
                  <Field label="Fecha" name="movement_date" type="date" />
                  <Field label="Importe" name="amount" type="number" />
                  <Field label="Período contable" name="accounting_period_id">
                    <select name="accounting_period_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {periods.map((period) => <option key={period.id} value={period.id}>{period.period_code} · {period.period_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Diario contable" name="accounting_journal_id">
                    <select name="accounting_journal_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {journals.map((journal) => <option key={journal.id} value={journal.id}>{journal.journal_code} · {journal.journal_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Cuenta contable de contrapartida" name="counterpart_account_id">
                    <select name="counterpart_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      <option value="">Seleccionar cuenta</option>
                      {chartAccounts.filter((account) => account.allow_manual_entries).map((account) => (
                        <option key={account.id} value={account.id}>{account.account_code} · {account.account_name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Descripción" name="description" />
                  <Field label="Referencia externa" name="external_reference" required={false} />
                  <Field label="Contraparte" name="counterparty_name" required={false} />
                  <Field label="Referencia de contraparte" name="counterparty_reference" required={false} />
                  <div className="sm:col-span-2">
                    <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
                      Guardar borrador
                    </button>
                    <p className="mt-2 text-xs text-gray-500">
                      El movimiento no afecta el mayor hasta que se contabilice.
                    </p>
                  </div>
                </form>
              </details>
            )}
          </div>

          <div className="mt-7 border-t border-gray-200 pt-5">
            <h4 className="font-semibold text-gray-900">Transferencias entre cuentas</h4>
            {transfers.length ? (
              <ul className="mt-3 space-y-2">
                {transfers.map((transfer) => (
                  <li key={transfer.id} className="rounded-lg border border-gray-200 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {accountName(transfer.source_account_id)} → {accountName(transfer.destination_account_id)}
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          {dateLabel(transfer.transfer_date)} · {transfer.description}
                        </p>
                        <p className="mt-1 text-sm font-semibold tabular-nums">
                          {money(transfer.amount, transfer.currency_code)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        {STATUS_LABELS[transfer.status] ?? transfer.status}
                        {canOperate && transfer.status === "draft" && (
                          <form action={postTreasuryTransferAction}>
                            <input type="hidden" name="workspace_id" value={workspaceId} />
                            <input type="hidden" name="transfer_id" value={transfer.id} />
                            <button className="rounded border border-emerald-300 px-2 py-1 text-xs text-emerald-800">
                              Contabilizar
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-gray-500">No hay transferencias registradas.</p>
            )}

            {canOperate && activeAccounts.length > 1 && periods.length > 0 && journals.length > 0 && (
              <details className="mt-4 rounded-xl border border-gray-200 p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                  Registrar transferencia
                </summary>
                <form action={createTreasuryTransferAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="business_entity_id" value={entityId} />
                  <input type="hidden" name="currency_code" value={currencyCode} />
                  <Field label="Cuenta de origen" name="source_account_id">
                    <select name="source_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Cuenta de destino" name="destination_account_id">
                    <select name="destination_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Fecha" name="transfer_date" type="date" />
                  <Field label="Importe" name="amount" type="number" />
                  <Field label="Período contable" name="accounting_period_id">
                    <select name="accounting_period_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {periods.map((period) => <option key={period.id} value={period.id}>{period.period_code} · {period.period_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Diario contable" name="accounting_journal_id">
                    <select name="accounting_journal_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {journals.map((journal) => <option key={journal.id} value={journal.id}>{journal.journal_code} · {journal.journal_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Descripción" name="description" />
                  <Field label="Referencia" name="reference" required={false} />
                  <div className="sm:col-span-2">
                    <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
                      Guardar transferencia
                    </button>
                    <p className="mt-2 text-xs text-gray-500">
                      Al contabilizar, se generan dos movimientos y un único asiento contable.
                    </p>
                  </div>
                </form>
              </details>
            )}
          </div>

          <div className="mt-7 border-t border-gray-200 pt-5">
            <h4 className="font-semibold text-gray-900">Conciliaciones bancarias</h4>
            {reconciliations.length ? (
              <div className="mt-3 space-y-3">
                {reconciliations.map((reconciliation) => {
                  const reconciliationItems = items.filter((item) => item.reconciliation_id === reconciliation.id);
                  const available = unmatchedMovements(reconciliation.id);
                  return (
                    <article key={reconciliation.id} className="rounded-xl border border-gray-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{accountName(reconciliation.treasury_account_id)}</p>
                          <p className="mt-1 text-sm text-gray-500">
                            {reconciliation.statement_start_date ? dateLabel(reconciliation.statement_start_date) : "Sin fecha inicial"}
                            {" – "}{dateLabel(reconciliation.statement_date)}
                            {reconciliation.statement_reference ? ` · ${reconciliation.statement_reference}` : ""}
                          </p>
                          <p className="mt-1 text-sm">
                            Saldo inicial: {money(reconciliation.statement_opening_balance, reconciliation.currency_code)}
                            {" · "}Saldo final: {money(reconciliation.statement_closing_balance, reconciliation.currency_code)}
                          </p>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-xs ${
                          reconciliation.status === "completed" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                        }`}>
                          {STATUS_LABELS[reconciliation.status] ?? reconciliation.status}
                        </span>
                      </div>

                      <p className="mt-3 text-sm text-gray-600">
                        {reconciliationItems.length} movimientos conciliados · {available.length} pendientes de incluir
                      </p>

                      {reconciliationItems.length > 0 && (
                        <ul className="mt-3 space-y-2">
                          {reconciliationItems.map((item) => {
                            const movement = movements.find((entry) => entry.id === item.treasury_movement_id);
                            return (
                              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
                                <span>{movement ? `${dateLabel(movement.movement_date)} · ${movement.description}` : "Movimiento registrado"}</span>
                                <span className="font-medium tabular-nums">{money(item.matched_amount, reconciliation.currency_code)}</span>
                                {canOperate && reconciliation.status === "draft" && (
                                  <form action={removeTreasuryReconciliationItemAction}>
                                    <input type="hidden" name="workspace_id" value={workspaceId} />
                                    <input type="hidden" name="reconciliation_id" value={reconciliation.id} />
                                    <input type="hidden" name="item_id" value={item.id} />
                                    <button className="text-xs text-red-700 underline">Retirar</button>
                                  </form>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {canOperate && reconciliation.status === "draft" && (
                        <div className="mt-4 grid gap-3">
                          {available.length > 0 && (
                            <form action={addTreasuryReconciliationItemAction} className="grid gap-2 sm:grid-cols-[1fr_160px_auto]">
                              <input type="hidden" name="workspace_id" value={workspaceId} />
                              <input type="hidden" name="reconciliation_id" value={reconciliation.id} />
                              <select name="movement_id" required className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                                {available.map((movement) => (
                                  <option key={movement.id} value={movement.id}>
                                    {dateLabel(movement.movement_date)} · {movement.description} · {money(movement.amount, movement.currency_code)}
                                  </option>
                                ))}
                              </select>
                              <input name="matched_amount" required type="number" step="0.000001"
                                placeholder="Importe exacto" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                              <button className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium">
                                Añadir partida
                              </button>
                            </form>
                          )}
                          <form action={completeTreasuryReconciliationAction}>
                            <input type="hidden" name="workspace_id" value={workspaceId} />
                            <input type="hidden" name="reconciliation_id" value={reconciliation.id} />
                            <button className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white">
                              Completar conciliación
                            </button>
                            <p className="mt-2 text-xs text-gray-500">
                              Solo se completará si todos los movimientos del intervalo están incluidos y el saldo final coincide exactamente.
                            </p>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-sm text-gray-500">No hay conciliaciones registradas.</p>
            )}

            {canOperate && activeAccounts.length > 0 && (
              <details className="mt-4 rounded-xl border border-gray-200 p-4">
                <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                  Crear conciliación
                </summary>
                <form action={createTreasuryReconciliationAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="workspace_id" value={workspaceId} />
                  <input type="hidden" name="business_entity_id" value={entityId} />
                  <input type="hidden" name="currency_code" value={currencyCode} />
                  <Field label="Cuenta" name="treasury_account_id">
                    <select name="treasury_account_id" required className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                      {activeAccounts.map((account) => <option key={account.id} value={account.id}>{account.account_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Referencia del extracto" name="statement_reference" required={false} />
                  <Field label="Fecha inicial" name="statement_start_date" type="date" />
                  <Field label="Fecha final" name="statement_date" type="date" />
                  <Field label="Saldo inicial" name="statement_opening_balance" type="number" defaultValue="0" />
                  <Field label="Saldo final del extracto" name="statement_closing_balance" type="number" />
                  <div className="sm:col-span-2">
                    <Field label="Notas" name="notes" required={false} />
                  </div>
                  <div className="sm:col-span-2">
                    <button className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">
                      Crear conciliación
                    </button>
                  </div>
                </form>
              </details>
            )}
          </div>
        </>
      )}
    </section>
  );
}

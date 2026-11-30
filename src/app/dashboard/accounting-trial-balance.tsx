import { createClient } from "@/lib/supabase/server";

type Props = {
  workspaceId: string;
  entityId: string;
  currencyCode: string;
};

type PageResult<T> = {
  data: T[];
  error: string | null;
};

type PeriodRow = {
  id: string;
  period_code: string;
  period_name: string;
  start_date: string;
  end_date: string;
};

type AccountRow = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  is_group: boolean;
  is_active: boolean;
};

type EntryRow = {
  id: string;
  accounting_period_id: string;
};

type LineRow = {
  accounting_entry_id: string;
  account_id: string;
  debit_amount: number | string;
  credit_amount: number | string;
};

type TrialBalanceRow = AccountRow & {
  debit: bigint;
  credit: bigint;
  debitBalance: bigint;
  creditBalance: bigint;
};

async function loadPages<T>(
  loadPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>
): Promise<PageResult<T>> {
  const result: T[] = [];

  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await loadPage(offset, offset + 999);

    if (error) {
      return { data: [], error: error.message };
    }

    const batch = data ?? [];
    result.push(...batch);

    if (batch.length < 1000) break;
  }

  return { data: result, error: null };
}

function toMicros(value: number | string): bigint {
  const raw = String(value);

  if (!/^\d{1,14}(\.\d{1,6})?$/.test(raw)) {
    throw new Error("Importe contable no válido.");
  }

  const [whole, fraction = ""] = raw.split(".");
  return BigInt(whole ?? "0") * 1_000_000n +
    BigInt((fraction + "000000").slice(0, 6));
}

function formatMicros(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 1_000_000n;
  const fraction = (absolute % 1_000_000n)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");

  const formattedWhole = new Intl.NumberFormat("es-DO", {
    maximumFractionDigits: 0,
  }).format(whole);

  const separator = new Intl.NumberFormat("es-DO")
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")?.value ?? ",";

  return `${negative ? "-" : ""}${formattedWhole}${separator}${fraction}`;
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  asset: "Activo",
  liability: "Pasivo",
  equity: "Patrimonio",
  income: "Ingreso",
  expense: "Gasto",
};

export default async function AccountingTrialBalance({
  workspaceId,
  entityId,
  currencyCode,
}: Props) {
  const supabase = await createClient();

  const [periodResult, accountResult, entryResult, lineResult] =
    await Promise.all([
      loadPages<PeriodRow>((from, to) =>
        supabase
          .from("accounting_periods")
          .select("id, period_code, period_name, start_date, end_date")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("start_date", { ascending: false })
          .order("id")
          .range(from, to)
      ),
      loadPages<AccountRow>((from, to) =>
        supabase
          .from("chart_of_accounts")
          .select("id, account_code, account_name, account_type, is_group, is_active")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("account_code")
          .range(from, to)
      ),
      loadPages<EntryRow>((from, to) =>
        supabase
          .from("accounting_entries")
          .select("id, accounting_period_id")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .eq("status", "posted")
          .order("id")
          .range(from, to)
      ),
      loadPages<LineRow>((from, to) =>
        supabase
          .from("accounting_entry_lines")
          .select("id, accounting_entry_id, account_id, debit_amount, credit_amount")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("id")
          .range(from, to)
      ),
    ]);

  const loadError =
    periodResult.error ||
    accountResult.error ||
    entryResult.error ||
    lineResult.error;

  const postedEntryIds = new Set(
    entryResult.data.map((entry) => entry.id)
  );
  const accountById = new Map(
    accountResult.data.map((account) => [account.id, account] as const)
  );

  const hasInvalidPostedLines = lineResult.data.some((line) => {
    if (!postedEntryIds.has(line.accounting_entry_id)) return false;

    const account = accountById.get(line.account_id);
    return !account || account.is_group;
  });

  return (
    <section className="mt-6 border-t border-gray-200 pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-gray-900">
            Balance de comprobación
          </h4>
          <p className="mt-1 text-xs text-gray-500">
            Movimientos contabilizados por período · {currencyCode}
          </p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-800">
          Reporte contable
        </span>
      </div>

      {loadError || hasInvalidPostedLines ? (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 p-3 text-sm text-red-700">
          {hasInvalidPostedLines
            ? "Se detectaron líneas contabilizadas asociadas a cuentas inexistentes o de agrupación. El balance no se mostrará."
            : "No fue posible cargar todos los datos del balance. No se mostrarán cifras parciales."}
        </p>
      ) : periodResult.data.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          Esta entidad todavía no tiene períodos contables.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {periodResult.data.map((period, index) => {
            const entries = entryResult.data.filter(
              (entry) => entry.accounting_period_id === period.id
            );

            const entryIds = new Set(entries.map((entry) => entry.id));
            const accounts = new Map<string, AccountRow>(
              accountResult.data
                .filter((account) => !account.is_group)
                .map((account) => [account.id, account] as const)
            );

            const balances = new Map<
              string,
              { debit: bigint; credit: bigint }
            >();

            for (const line of lineResult.data) {
              if (!entryIds.has(line.accounting_entry_id)) continue;
              if (!accounts.has(line.account_id)) continue;

              const current = balances.get(line.account_id) ?? {
                debit: 0n,
                credit: 0n,
              };

              current.debit += toMicros(line.debit_amount);
              current.credit += toMicros(line.credit_amount);
              balances.set(line.account_id, current);
            }

            const rows: TrialBalanceRow[] = [...balances.entries()]
              .map(([accountId, amounts]) => {
                const account = accounts.get(accountId)!;
                const net = amounts.debit - amounts.credit;

                return {
                  ...account,
                  debit: amounts.debit,
                  credit: amounts.credit,
                  debitBalance: net > 0n ? net : 0n,
                  creditBalance: net < 0n ? -net : 0n,
                };
              })
              .filter((row) =>
                row.debit !== 0n || row.credit !== 0n
              )
              .sort((a, b) =>
                a.account_code.localeCompare(b.account_code, "es", {
                  numeric: true,
                })
              );

            const totalDebit = rows.reduce(
              (sum, row) => sum + row.debit,
              0n
            );
            const totalCredit = rows.reduce(
              (sum, row) => sum + row.credit,
              0n
            );
            const totalDebitBalance = rows.reduce(
              (sum, row) => sum + row.debitBalance,
              0n
            );
            const totalCreditBalance = rows.reduce(
              (sum, row) => sum + row.creditBalance,
              0n
            );

            const hasMovements = rows.length > 0;
            const isBalanced =
              totalDebit === totalCredit &&
              totalDebitBalance === totalCreditBalance;

            return (
              <details
                key={period.id}
                open={index === 0}
                className="rounded-lg border border-gray-200"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                  <span>{period.period_code} · {period.period_name}</span>
                  <span className="ml-2 text-xs font-normal text-gray-500">
                    {formatDate(period.start_date)} – {formatDate(period.end_date)}
                  </span>
                </summary>

                <div className="border-t border-gray-200 p-4">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-gray-500">
                      {entries.length} asientos contabilizados · {rows.length} cuentas con movimientos
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs ${
                      !hasMovements
                        ? "bg-gray-100 text-gray-600"
                        : isBalanced
                          ? "bg-green-50 text-green-800"
                          : "bg-amber-50 text-amber-800"
                    }`}>
                      {!hasMovements
                        ? "Sin movimientos"
                        : isBalanced
                          ? "Movimientos cuadrados"
                          : "Diferencia detectada"}
                    </span>
                  </div>

                  {rows.length === 0 ? (
                    <p className="py-4 text-sm text-gray-500">
                      No hay movimientos contabilizados en este período.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] text-left text-xs">
                        <thead className="border-b border-gray-200 bg-gray-50 text-gray-600">
                          <tr>
                            <th className="px-3 py-3">Código</th>
                            <th className="px-3 py-3">Cuenta</th>
                            <th className="px-3 py-3">Tipo</th>
                            <th className="px-3 py-3 text-right">Débitos</th>
                            <th className="px-3 py-3 text-right">Créditos</th>
                            <th className="px-3 py-3 text-right">Saldo deudor</th>
                            <th className="px-3 py-3 text-right">Saldo acreedor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {rows.map((row) => (
                            <tr key={row.id}>
                              <td className="whitespace-nowrap px-3 py-3 font-medium">
                                {row.account_code}
                              </td>
                              <td className="px-3 py-3">
                                <span>{row.account_name}</span>
                                {!row.is_active && (
                                  <span className="ml-2 text-gray-400">
                                    (Inactiva)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3 text-gray-500">
                                {ACCOUNT_TYPE_LABELS[row.account_type] ?? row.account_type}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                                {formatMicros(row.debit)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                                {formatMicros(row.credit)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                                {formatMicros(row.debitBalance)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                                {formatMicros(row.creditBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 border-gray-300 bg-gray-50 font-semibold">
                          <tr>
                            <td colSpan={3} className="px-3 py-3">
                              Totales
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              {formatMicros(totalDebit)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              {formatMicros(totalCredit)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              {formatMicros(totalDebitBalance)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              {formatMicros(totalCreditBalance)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}

                  <p className="mt-3 text-xs text-gray-400">
                    Informe de movimientos del período. No representa saldos iniciales ni acumulados de períodos anteriores.
                  </p>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}

import { createClient } from "@/lib/supabase/server";

type Props = {
  workspaceId: string;
  entityId: string;
  currencyCode: string;
};

async function loadPages<T>(
  loadPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>
): Promise<{ data: T[]; error: string | null }> {
  const result: T[] = [];

  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await loadPage(offset, offset + 999);
    if (error) return { data: [], error: error.message };

    const batch = data ?? [];
    result.push(...batch);
    if (batch.length < 1000) break;
  }

  return { data: result, error: null };
}

function toMicros(value: string | number): bigint {
  const raw = String(value);
  if (!/^\d{1,14}(\.\d{1,6})?$/.test(raw)) {
    throw new Error("Importe contable no válido.");
  }

  const parts = raw.split(".");
  const whole = parts[0] ?? "0";
  const fraction = parts[1] ?? "";
  return BigInt(whole) * 1_000_000n +
    BigInt((fraction + "000000").slice(0, 6));
}

function formatMicros(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = new Intl.NumberFormat("es-DO", {
    maximumFractionDigits: 0,
  }).format(absolute / 1_000_000n);

  const fraction = (absolute % 1_000_000n)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");

  const separator = new Intl.NumberFormat("es-DO")
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")?.value ?? ",";

  return `${negative ? "-" : ""}${whole}${separator}${fraction}`;
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function signedMovement(
  debit: bigint,
  credit: bigint
): bigint {
  return debit - credit;
}

export default async function AccountingGeneralLedger({
  workspaceId,
  entityId,
  currencyCode,
}: Props) {
  const supabase = await createClient();

  const [periodsResult, accountsResult, entriesResult, linesResult, journalsResult] =
    await Promise.all([
      loadPages((from, to) =>
        supabase.from("accounting_periods")
          .select("id, period_code, period_name, start_date, end_date")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("start_date", { ascending: false })
          .order("id")
          .range(from, to)
      ),
      loadPages((from, to) =>
        supabase.from("chart_of_accounts")
          .select("id, account_code, account_name, normal_balance, is_group, is_active")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("account_code")
          .order("id")
          .range(from, to)
      ),
      loadPages((from, to) =>
        supabase.from("accounting_entries")
          .select("id, accounting_period_id, accounting_journal_id, entry_date, entry_number, description")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .eq("status", "posted")
          .order("entry_date")
          .order("id")
          .range(from, to)
      ),
      loadPages((from, to) =>
        supabase.from("accounting_entry_lines")
          .select("id, accounting_entry_id, account_id, line_number, description, debit_amount, credit_amount")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("id")
          .range(from, to)
      ),
      loadPages((from, to) =>
        supabase.from("accounting_journals")
          .select("id, journal_code, journal_name")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("journal_code")
          .range(from, to)
      ),
    ]);

  const loadError =
    periodsResult.error || accountsResult.error || entriesResult.error ||
    linesResult.error || journalsResult.error;

  const entryById = new Map(
    entriesResult.data.map((entry) => [entry.id, entry] as const)
  );
  const accountById = new Map(
    accountsResult.data.map((account) => [account.id, account] as const)
  );
  const journalById = new Map(
    journalsResult.data.map((journal) => [journal.id, journal] as const)
  );

  const invalidLines = linesResult.data.some((line) => {
    if (!entryById.has(line.accounting_entry_id)) return false;
    const account = accountById.get(line.account_id);
    return !account || account.is_group;
  });

  const periodById = new Map(
    periodsResult.data.map((period) => [period.id, period] as const)
  );

  const invalidPeriodDates = entriesResult.data.some((entry) => {
    const period = periodById.get(entry.accounting_period_id);
    return !period ||
      entry.entry_date < period.start_date ||
      entry.entry_date > period.end_date;
  });

  const invalidJournals = entriesResult.data.some(
    (entry) => !journalById.has(entry.accounting_journal_id)
  );

  return (
    <section className="mt-6 border-t border-gray-200 pt-5">
      <div>
        <h4 className="font-semibold text-gray-900">Mayor general</h4>
        <p className="mt-1 text-xs text-gray-500">
          Libro auxiliar por cuenta · {currencyCode} · Asientos contabilizados
        </p>
      </div>

      {loadError || invalidLines || invalidJournals || invalidPeriodDates ? (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 p-3 text-sm text-red-700">
          {invalidPeriodDates
            ? "Se detectaron asientos contabilizados sin período válido o con fechas fuera de los límites del período. El mayor general no mostrará cifras."
            : "No fue posible verificar la integridad de todos los datos. El mayor general no mostrará cifras parciales."}
        </p>
      ) : periodsResult.data.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">No existen períodos contables.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {periodsResult.data.map((period, periodIndex) => {
            const periodEntries = entriesResult.data.filter(
              (entry) => entry.accounting_period_id === period.id
            );
            const periodEntryIds = new Set(periodEntries.map((entry) => entry.id));

            const priorLines = linesResult.data.filter((line) => {
              const entry = entryById.get(line.accounting_entry_id);
              return entry && entry.entry_date < period.start_date;
            });

            const currentLines = linesResult.data.filter(
              (line) => periodEntryIds.has(line.accounting_entry_id)
            );

            const accounts = accountsResult.data.filter(
              (account) => !account.is_group
            );

            return (
              <details
                key={period.id}
                open={periodIndex === 0}
                className="rounded-lg border border-gray-200"
              >
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                  {period.period_code} · {period.period_name}
                  <span className="ml-2 text-xs font-normal text-gray-500">
                    {formatDate(period.start_date)} – {formatDate(period.end_date)}
                  </span>
                </summary>

                <div className="space-y-3 border-t border-gray-200 p-4">
                  <p className="text-xs text-gray-500">
                    {periodEntries.length} asientos contabilizados. El saldo inicial considera movimientos contabilizados anteriores a la fecha de inicio.
                  </p>

                  {accounts.map((account) => {
                    const opening = priorLines
                      .filter((line) => line.account_id === account.id)
                      .reduce(
                        (sum, line) => sum + signedMovement(
                          toMicros(line.debit_amount),
                          toMicros(line.credit_amount)
                        ),
                        0n
                      );

                    const movements = currentLines
                      .filter((line) => line.account_id === account.id)
                      .sort((a, b) => {
                        const entryA = entryById.get(a.accounting_entry_id)!;
                        const entryB = entryById.get(b.accounting_entry_id)!;
                        return entryA.entry_date.localeCompare(entryB.entry_date) ||
                          (entryA.entry_number ?? "").localeCompare(
                            entryB.entry_number ?? "", "es", { numeric: true }
                          ) ||
                          a.line_number - b.line_number ||
                          a.id.localeCompare(b.id);
                      });

                    if (opening === 0n && movements.length === 0) return null;

                    let running = opening;
                    const openingDebit = opening > 0n ? opening : 0n;
                    const openingCredit = opening < 0n ? -opening : 0n;

                    return (
                      <details key={account.id} className="rounded-lg border border-gray-200">
                        <summary className="cursor-pointer px-3 py-3 text-sm">
                          <span className="font-semibold">{account.account_code}</span>
                          <span className="ml-2">{account.account_name}</span>
                          {!account.is_active && (
                            <span className="ml-2 text-xs text-gray-400">(Inactiva)</span>
                          )}
                          <span className="ml-2 text-xs text-gray-500">
                            {movements.length} movimientos
                          </span>
                        </summary>

                        <div className="overflow-x-auto border-t border-gray-100">
                          <table className="w-full min-w-[850px] text-left text-xs">
                            <thead className="bg-gray-50 text-gray-600">
                              <tr>
                                <th className="px-3 py-2">Fecha</th>
                                <th className="px-3 py-2">Asiento</th>
                                <th className="px-3 py-2">Diario</th>
                                <th className="px-3 py-2">Concepto</th>
                                <th className="px-3 py-2 text-right">Débito</th>
                                <th className="px-3 py-2 text-right">Crédito</th>
                                <th className="px-3 py-2 text-right">Saldo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              <tr className="bg-gray-50 font-medium">
                                <td className="px-3 py-2" colSpan={4}>Saldo inicial</td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {formatMicros(openingDebit)}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {formatMicros(openingCredit)}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">
                                  {formatMicros(opening < 0n ? -opening : opening)}
                                  {opening < 0n ? " A" : " D"}
                                </td>
                              </tr>

                              {movements.map((line) => {
                                const entry = entryById.get(line.accounting_entry_id)!;
                                const journal = journalById.get(entry.accounting_journal_id)!;
                                const debit = toMicros(line.debit_amount);
                                const credit = toMicros(line.credit_amount);
                                running += signedMovement(debit, credit);

                                return (
                                  <tr key={line.id}>
                                    <td className="whitespace-nowrap px-3 py-2">
                                      {formatDate(entry.entry_date)}
                                    </td>
                                    <td className="px-3 py-2">
                                      {entry.entry_number || "—"}
                                    </td>
                                    <td className="px-3 py-2">
                                      {journal.journal_code}
                                    </td>
                                    <td className="px-3 py-2">
                                      {line.description || entry.description || "—"}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums">
                                      {formatMicros(debit)}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums">
                                      {formatMicros(credit)}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums">
                                      {formatMicros(running < 0n ? -running : running)}
                                      {running < 0n ? " A" : " D"}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}

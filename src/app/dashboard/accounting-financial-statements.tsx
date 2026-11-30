import { createClient } from "@/lib/supabase/server";
import AccountingReportActions from "./accounting-report-actions";

type Props = {
  workspaceId: string;
  entityId: string;
  currencyCode: string;
};

type Period = {
  id: string;
  period_code: string;
  period_name: string;
  start_date: string;
  end_date: string;
};

type Account = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  is_group: boolean;
  is_active: boolean;
};

type Entry = {
  id: string;
  accounting_period_id: string;
  entry_date: string;
  entry_number: number | null;
};

type Line = {
  id: string;
  accounting_entry_id: string;
  account_id: string;
  debit_amount: string | number;
  credit_amount: string | number;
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

  const [whole = "0", fraction = ""] = raw.split(".");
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

function formatPercent(current: bigint, previous: bigint): string {
  if (previous === 0n) return current === 0n ? "—" : "Nuevo";

  const scaled = (current - previous) * 10_000n /
    (previous < 0n ? -previous : previous);
  const negative = scaled < 0n;
  const absolute = negative ? -scaled : scaled;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");

  return `${negative ? "-" : ""}${whole},${fraction}%`;
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function accountMovement(
  accountType: string,
  normalBalance: string,
  debit: bigint,
  credit: bigint
): bigint {
  const expectedNormal =
    accountType === "asset" || accountType === "expense"
      ? "debit"
      : "credit";

  const naturalBalance =
    normalBalance === "debit" ? debit - credit : credit - debit;

  return normalBalance === expectedNormal
    ? naturalBalance
    : -naturalBalance;
}

function ReportTable({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: string[][];
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {headers.map((header) => (
                <th key={header} className="px-4 py-3 font-semibold">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr key={`${title}-${index}`} className="hover:bg-slate-50/70">
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className={`px-4 py-3 ${
                      cellIndex > 0
                        ? "text-right tabular-nums whitespace-nowrap"
                        : "text-slate-700"
                    }`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function AccountingFinancialStatements({
  workspaceId,
  entityId,
  currencyCode,
}: Props) {
  const supabase = await createClient();

  const [periodsResult, accountsResult, entriesResult, linesResult] =
    await Promise.all([
      loadPages<Period>((from, to) =>
        supabase.from("accounting_periods")
          .select("id, period_code, period_name, start_date, end_date")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("start_date", { ascending: false })
          .order("id")
          .range(from, to)
      ),
      loadPages<Account>((from, to) =>
        supabase.from("chart_of_accounts")
          .select("id, account_code, account_name, account_type, normal_balance, is_group, is_active")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("account_code")
          .order("id")
          .range(from, to)
      ),
      loadPages<Entry>((from, to) =>
        supabase.from("accounting_entries")
          .select("id, accounting_period_id, entry_date, entry_number")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .eq("status", "posted")
          .order("entry_date")
          .order("id")
          .range(from, to)
      ),
      loadPages<Line>((from, to) =>
        supabase.from("accounting_entry_lines")
          .select("id, accounting_entry_id, account_id, debit_amount, credit_amount")
          .eq("workspace_id", workspaceId)
          .eq("business_entity_id", entityId)
          .order("id")
          .range(from, to)
      ),
    ]);

  const errors = [
    periodsResult.error,
    accountsResult.error,
    entriesResult.error,
    linesResult.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 p-5">
        <h2 className="font-semibold text-red-900">Estados financieros no disponibles</h2>
        <p className="mt-1 text-sm text-red-800">
          No fue posible verificar toda la información contable. No se mostrarán cifras parciales.
        </p>
      </section>
    );
  }

  const periods = periodsResult.data;
  const accounts = accountsResult.data.filter((account) => !account.is_group);
  const entries = entriesResult.data;
  const lines = linesResult.data;

  if (periods.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Estados financieros</h2>
        <p className="mt-1 text-sm text-slate-500">
          No existen períodos contables para esta entidad.
        </p>
      </section>
    );
  }

  const periodById = new Map(periods.map((period) => [period.id, period]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));

  const validAccountTypes = new Set([
    "asset", "liability", "equity", "income", "expense",
  ]);

  const invalidAccounts = accounts.filter((account) =>
    !validAccountTypes.has(account.account_type) ||
    !["debit", "credit"].includes(account.normal_balance)
  );

  const invalidEntries = entries.filter((entry) => {
    const period = periodById.get(entry.accounting_period_id);
    return !period || entry.entry_date < period.start_date ||
      entry.entry_date > period.end_date;
  });

  const postedLines = lines.filter((line) =>
    entryById.has(line.accounting_entry_id)
  );

  const invalidLines = postedLines.filter((line) => {
    const account = accountById.get(line.account_id);
    return !account || account.is_group;
  });

  const totalsByEntry = new Map<string, { debit: bigint; credit: bigint }>();

  try {
    for (const line of postedLines) {
      const debit = toMicros(line.debit_amount);
      const credit = toMicros(line.credit_amount);
      const current = totalsByEntry.get(line.accounting_entry_id) ?? {
        debit: 0n,
        credit: 0n,
      };
      current.debit += debit;
      current.credit += credit;
      totalsByEntry.set(line.accounting_entry_id, current);
    }
  } catch {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 p-5">
        <h2 className="font-semibold text-red-900">Estados financieros bloqueados</h2>
        <p className="mt-1 text-sm text-red-800">
          Se detectaron importes contables con formato inválido.
        </p>
      </section>
    );
  }

  const unbalancedEntries = entries.filter((entry) => {
    const totals = totalsByEntry.get(entry.id);
    return !totals || totals.debit <= 0n ||
      totals.credit <= 0n || totals.debit !== totals.credit;
  });

  if (
    invalidAccounts.length > 0 ||
    invalidEntries.length > 0 ||
    invalidLines.length > 0 ||
    unbalancedEntries.length > 0
  ) {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 p-5">
        <h2 className="font-semibold text-red-900">Estados financieros bloqueados</h2>
        <p className="mt-1 text-sm text-red-800">
          Se detectaron asientos contabilizados con períodos, cuentas o partidas
          inconsistentes. Corrige esas inconsistencias antes de consultar los informes.
        </p>
      </section>
    );
  }

  const orderedPeriods = [...periods].sort((a, b) =>
    b.end_date.localeCompare(a.end_date) ||
    b.start_date.localeCompare(a.start_date) ||
    a.id.localeCompare(b.id)
  );

  const currentPeriod = orderedPeriods[0];

  if (!currentPeriod) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Estados financieros</h2>
        <p className="mt-1 text-sm text-slate-500">
          No se pudo determinar un período contable válido.
        </p>
      </section>
    );
  }

  const previousPeriod = orderedPeriods.find((period) =>
    period.end_date < currentPeriod.start_date
  ) ?? null;

  const currentEntries = entries.filter((entry) =>
    entry.accounting_period_id === currentPeriod.id
  );
  const previousEntries = previousPeriod
    ? entries.filter((entry) =>
        entry.accounting_period_id === previousPeriod.id
      )
    : [];

  const currentEntryIds = new Set(currentEntries.map((entry) => entry.id));
  const previousEntryIds = new Set(previousEntries.map((entry) => entry.id));

  const currentLines = postedLines.filter((line) =>
    currentEntryIds.has(line.accounting_entry_id)
  );
  const previousLines = postedLines.filter((line) =>
    previousEntryIds.has(line.accounting_entry_id)
  );
  const cumulativeLines = postedLines.filter((line) => {
    const entry = entryById.get(line.accounting_entry_id);
    return Boolean(entry && entry.entry_date <= currentPeriod.end_date);
  });
  const previousCumulativeLines = previousPeriod
    ? postedLines.filter((line) => {
        const entry = entryById.get(line.accounting_entry_id);
        return Boolean(entry && entry.entry_date <= previousPeriod.end_date);
      })
    : [];

  function balancesFor(source: Line[]) {
    const balances = new Map<string, { debit: bigint; credit: bigint }>();
    for (const line of source) {
      const current = balances.get(line.account_id) ?? {
        debit: 0n,
        credit: 0n,
      };
      current.debit += toMicros(line.debit_amount);
      current.credit += toMicros(line.credit_amount);
      balances.set(line.account_id, current);
    }
    return balances;
  }

  const currentBalances = balancesFor(currentLines);
  const previousBalances = balancesFor(previousLines);
  const cumulativeBalances = balancesFor(cumulativeLines);
  const previousCumulativeBalances = balancesFor(previousCumulativeLines);

  const incomeAccounts = accounts.filter((account) => account.account_type === "income");
  const expenseAccounts = accounts.filter((account) => account.account_type === "expense");
  const assetAccounts = accounts.filter((account) => account.account_type === "asset");
  const liabilityAccounts = accounts.filter((account) => account.account_type === "liability");
  const equityAccounts = accounts.filter((account) => account.account_type === "equity");

  function amountFor(
    account: Account,
    balances: Map<string, { debit: bigint; credit: bigint }>
  ): bigint {
    const balance = balances.get(account.id);
    return balance
      ? accountMovement(
          account.account_type,
          account.normal_balance,
          balance.debit,
          balance.credit
        )
      : 0n;
  }

  function totalFor(
    selected: Account[],
    balances: Map<string, { debit: bigint; credit: bigint }>
  ): bigint {
    return selected.reduce(
      (total, account) => total + amountFor(account, balances),
      0n
    );
  }

  const currentIncome = totalFor(incomeAccounts, currentBalances);
  const currentExpenses = totalFor(expenseAccounts, currentBalances);
  const currentResult = currentIncome - currentExpenses;

  const previousIncome = totalFor(incomeAccounts, previousBalances);
  const previousExpenses = totalFor(expenseAccounts, previousBalances);
  const previousResult = previousIncome - previousExpenses;

  const currentAssets = totalFor(assetAccounts, cumulativeBalances);
  const currentLiabilities = totalFor(liabilityAccounts, cumulativeBalances);
  const currentEquity = totalFor(equityAccounts, cumulativeBalances);
  const currentUnclosedResult =
    totalFor(incomeAccounts, cumulativeBalances) -
    totalFor(expenseAccounts, cumulativeBalances);
  const currentTotalEquity = currentEquity + currentUnclosedResult;

  const previousAssets = totalFor(assetAccounts, previousCumulativeBalances);
  const previousLiabilities = totalFor(liabilityAccounts, previousCumulativeBalances);
  const previousEquity = totalFor(equityAccounts, previousCumulativeBalances);
  const previousUnclosedResult =
    totalFor(incomeAccounts, previousCumulativeBalances) -
    totalFor(expenseAccounts, previousCumulativeBalances);
  const previousTotalEquity = previousEquity + previousUnclosedResult;

  const currentDifference = currentAssets - currentLiabilities - currentTotalEquity;
  const previousDifference = previousAssets - previousLiabilities - previousTotalEquity;

  const incomeRows = incomeAccounts
    .filter((account) => amountFor(account, currentBalances) !== 0n ||
      amountFor(account, previousBalances) !== 0n)
    .map((account) => [
      `${account.account_code} · ${account.account_name}`,
      formatMicros(amountFor(account, currentBalances)),
      formatMicros(amountFor(account, previousBalances)),
      formatMicros(
        amountFor(account, currentBalances) -
        amountFor(account, previousBalances)
      ),
      formatPercent(
        amountFor(account, currentBalances),
        amountFor(account, previousBalances)
      ),
    ]);

  const expenseRows = expenseAccounts
    .filter((account) => amountFor(account, currentBalances) !== 0n ||
      amountFor(account, previousBalances) !== 0n)
    .map((account) => [
      `${account.account_code} · ${account.account_name}`,
      formatMicros(amountFor(account, currentBalances)),
      formatMicros(amountFor(account, previousBalances)),
      formatMicros(
        amountFor(account, currentBalances) -
        amountFor(account, previousBalances)
      ),
      formatPercent(
        amountFor(account, currentBalances),
        amountFor(account, previousBalances)
      ),
    ]);

  const balanceRows = (
    selected: Account[],
    current: Map<string, { debit: bigint; credit: bigint }>,
    previous: Map<string, { debit: bigint; credit: bigint }>
  ) => selected
    .filter((account) => amountFor(account, current) !== 0n ||
      amountFor(account, previous) !== 0n)
    .map((account) => [
      `${account.account_code} · ${account.account_name}`,
      formatMicros(amountFor(account, current)),
      formatMicros(amountFor(account, previous)),
      formatMicros(amountFor(account, current) - amountFor(account, previous)),
      formatPercent(amountFor(account, current), amountFor(account, previous)),
    ]);

  const resultRows = [
    ["Ingresos", formatMicros(currentIncome), formatMicros(previousIncome),
      formatMicros(currentIncome - previousIncome),
      formatPercent(currentIncome, previousIncome)],
    ["Gastos", formatMicros(currentExpenses), formatMicros(previousExpenses),
      formatMicros(currentExpenses - previousExpenses),
      formatPercent(currentExpenses, previousExpenses)],
    ["Resultado neto", formatMicros(currentResult), formatMicros(previousResult),
      formatMicros(currentResult - previousResult),
      formatPercent(currentResult, previousResult)],
  ];

  const comparativeRows = [
    ...incomeRows,
    ...expenseRows,
    ...resultRows,
  ];

  const balanceSummaryRows = [
    ["Total activos", formatMicros(currentAssets), formatMicros(previousAssets),
      formatMicros(currentAssets - previousAssets),
      formatPercent(currentAssets, previousAssets)],
    ["Total pasivos", formatMicros(currentLiabilities), formatMicros(previousLiabilities),
      formatMicros(currentLiabilities - previousLiabilities),
      formatPercent(currentLiabilities, previousLiabilities)],
    ["Patrimonio contable", formatMicros(currentEquity), formatMicros(previousEquity),
      formatMicros(currentEquity - previousEquity),
      formatPercent(currentEquity, previousEquity)],
    ["Resultado acumulado no cerrado", formatMicros(currentUnclosedResult),
      formatMicros(previousUnclosedResult),
      formatMicros(currentUnclosedResult - previousUnclosedResult),
      formatPercent(currentUnclosedResult, previousUnclosedResult)],
    ["Total patrimonio y resultado", formatMicros(currentTotalEquity),
      formatMicros(previousTotalEquity),
      formatMicros(currentTotalEquity - previousTotalEquity),
      formatPercent(currentTotalEquity, previousTotalEquity)],
  ];

  const financialReports = [
    {
      title: "Estado de resultados",
      headers: ["Cuenta", "Período actual", "Período anterior", "Variación", "Variación %"],
      rows: [
        ...incomeRows,
        ["Total ingresos", formatMicros(currentIncome), formatMicros(previousIncome),
          formatMicros(currentIncome - previousIncome),
          formatPercent(currentIncome, previousIncome)],
        ...expenseRows,
        ["Total gastos", formatMicros(currentExpenses), formatMicros(previousExpenses),
          formatMicros(currentExpenses - previousExpenses),
          formatPercent(currentExpenses, previousExpenses)],
        ["RESULTADO NETO", formatMicros(currentResult), formatMicros(previousResult),
          formatMicros(currentResult - previousResult),
          formatPercent(currentResult, previousResult)],
      ],
    },
    {
      title: "Balance general",
      headers: [
        "Cuenta / concepto",
        `Saldo al ${formatDate(currentPeriod.end_date)}`,
        previousPeriod ? `Saldo al ${formatDate(previousPeriod.end_date)}` : "Saldo anterior",
        "Variación",
        "Variación %",
      ],
      rows: [
        ...balanceRows(assetAccounts, cumulativeBalances, previousCumulativeBalances),
        ["TOTAL ACTIVOS", formatMicros(currentAssets), formatMicros(previousAssets),
          formatMicros(currentAssets - previousAssets),
          formatPercent(currentAssets, previousAssets)],
        ...balanceRows(liabilityAccounts, cumulativeBalances, previousCumulativeBalances),
        ["TOTAL PASIVOS", formatMicros(currentLiabilities), formatMicros(previousLiabilities),
          formatMicros(currentLiabilities - previousLiabilities),
          formatPercent(currentLiabilities, previousLiabilities)],
        ...balanceRows(equityAccounts, cumulativeBalances, previousCumulativeBalances),
        ...balanceSummaryRows.slice(2),
        ["TOTAL PASIVO + PATRIMONIO", formatMicros(currentLiabilities + currentTotalEquity),
          formatMicros(previousLiabilities + previousTotalEquity),
          formatMicros(currentLiabilities + currentTotalEquity -
            previousLiabilities - previousTotalEquity),
          formatPercent(currentLiabilities + currentTotalEquity,
            previousLiabilities + previousTotalEquity)],
        ["Diferencia de comprobación", formatMicros(currentDifference),
          formatMicros(previousDifference), "—", "—"],
      ],
    },
    {
      title: "Comparativo financiero",
      headers: ["Indicador", "Período actual", "Período anterior", "Variación importe", "Variación %"],
      rows: [...resultRows, ...balanceSummaryRows],
    },
  ];

  const currency = currencyCode || "Moneda funcional";

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Estados financieros</h2>
          <p className="mt-1 text-sm text-slate-500">
            Informes basados exclusivamente en asientos contabilizados · {currency}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
          Validación estructural
        </span>
      </div>

      <AccountingReportActions
        reports={financialReports}
        currency={currency}
        currentPeriod={`${currentPeriod.period_name} (${currentPeriod.period_code})`}
        previousPeriod={previousPeriod
          ? `${previousPeriod.period_name} (${previousPeriod.period_code})`
          : "No disponible"}
      />

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Período actual
          </p>
          <p className="mt-1 font-semibold text-slate-900">
            {currentPeriod.period_name} ({currentPeriod.period_code})
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {formatDate(currentPeriod.start_date)} – {formatDate(currentPeriod.end_date)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Período comparativo
          </p>
          <p className="mt-1 font-semibold text-slate-900">
            {previousPeriod
              ? `${previousPeriod.period_name} (${previousPeriod.period_code})`
              : "No disponible"}
          </p>
          {previousPeriod && (
            <p className="mt-1 text-sm text-slate-500">
              {formatDate(previousPeriod.start_date)} – {formatDate(previousPeriod.end_date)}
            </p>
          )}
        </div>
      </div>

      <ReportTable
        title="1. Estado de resultados"
        headers={["Cuenta", "Período actual", "Período anterior", "Variación", "Variación %"]}
        rows={[
          ...incomeRows,
          ["Total ingresos", formatMicros(currentIncome), formatMicros(previousIncome),
            formatMicros(currentIncome - previousIncome),
            formatPercent(currentIncome, previousIncome)],
          ...expenseRows,
          ["Total gastos", formatMicros(currentExpenses), formatMicros(previousExpenses),
            formatMicros(currentExpenses - previousExpenses),
            formatPercent(currentExpenses, previousExpenses)],
          ["RESULTADO NETO", formatMicros(currentResult), formatMicros(previousResult),
            formatMicros(currentResult - previousResult),
            formatPercent(currentResult, previousResult)],
        ]}
      />

      <ReportTable
        title={`2. Balance general al ${formatDate(currentPeriod.end_date)}`}
        headers={[
          "Cuenta / concepto",
          `Saldo al ${formatDate(currentPeriod.end_date)}`,
          previousPeriod
            ? `Saldo al ${formatDate(previousPeriod.end_date)}`
            : "Saldo anterior",
          "Variación",
          "Variación %",
        ]}
        rows={[
          ...balanceRows(assetAccounts, cumulativeBalances, previousCumulativeBalances),
          ["TOTAL ACTIVOS", formatMicros(currentAssets), formatMicros(previousAssets),
            formatMicros(currentAssets - previousAssets),
            formatPercent(currentAssets, previousAssets)],
          ...balanceRows(liabilityAccounts, cumulativeBalances, previousCumulativeBalances),
          ["TOTAL PASIVOS", formatMicros(currentLiabilities), formatMicros(previousLiabilities),
            formatMicros(currentLiabilities - previousLiabilities),
            formatPercent(currentLiabilities, previousLiabilities)],
          ...balanceRows(equityAccounts, cumulativeBalances, previousCumulativeBalances),
          ...balanceSummaryRows.slice(2),
          ["TOTAL PASIVO + PATRIMONIO", formatMicros(currentLiabilities + currentTotalEquity),
            formatMicros(previousLiabilities + previousTotalEquity),
            formatMicros(
              currentLiabilities + currentTotalEquity -
              previousLiabilities - previousTotalEquity
            ),
            formatPercent(
              currentLiabilities + currentTotalEquity,
              previousLiabilities + previousTotalEquity
            )],
          ["Diferencia de comprobación", formatMicros(currentDifference),
            formatMicros(previousDifference), "—", "—"],
        ]}
      />

      <ReportTable
        title="3. Comparativo financiero"
        headers={["Indicador", "Período actual", "Período anterior", "Variación importe", "Variación %"]}
        rows={[
          ...resultRows,
          ...balanceSummaryRows,
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        <p className="font-medium text-slate-800">Criterios de presentación</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>El estado de resultados presenta movimientos del período seleccionado.</li>
          <li>El balance general acumula movimientos contabilizados hasta la fecha de cierre.</li>
          <li>El resultado no cerrado se incorpora al patrimonio para comprobar la ecuación contable.</li>
          <li>El comparativo utiliza el período cronológicamente anterior disponible; no ajusta diferencias de duración.</li>
          <li>Cuando el período anterior tiene saldo cero, la variación porcentual se muestra como “Nuevo”.</li>
        </ul>
        {currentDifference !== 0n && (
          <p className="mt-3 font-medium text-amber-800">
            Advertencia: el balance presenta una diferencia de {formatMicros(currentDifference)}.
            Revisa saldos iniciales, cuentas y asientos de cierre.
          </p>
        )}
      </div>
    </section>
  );
}

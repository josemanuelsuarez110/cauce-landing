import {
  closeAccountingPeriodAction,
  createAccountingPeriodAction,
  lockAccountingPeriodAction,
} from "./actions";

type AccountingPeriod = {
  id: string;
  period_code: string;
  period_name: string;
  start_date: string;
  end_date: string;
  status: "open" | "closed" | "locked";
};

type Props = {
  workspaceId: string;
  entityId: string;
  periods: AccountingPeriod[];
  canManage: boolean;
  loadError: boolean;
};

const STATUS_LABELS: Record<AccountingPeriod["status"], string> = {
  open: "Abierto",
  closed: "Cerrado",
  locked: "Bloqueado",
};

function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export default function AccountingPeriods({
  workspaceId,
  entityId,
  periods,
  canManage,
  loadError,
}: Props) {
  return (
    <section className="mt-6 border-t border-gray-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-gray-900">Períodos contables</h4>
          <p className="mt-1 text-xs text-gray-500">
            Administración del ejercicio y control del cierre contable.
          </p>
        </div>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
          {periods.length} {periods.length === 1 ? "período" : "períodos"}
        </span>
      </div>

      {loadError ? (
        <p className="mt-4 text-sm text-red-700">
          No fue posible consultar los períodos contables.
        </p>
      ) : periods.length ? (
        <ul className="mt-4 space-y-3">
          {periods.map((period) => (
            <li key={period.id} className="rounded-lg border border-gray-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-gray-900">
                    {period.period_code} · {period.period_name}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {formatDate(period.start_date)} – {formatDate(period.end_date)}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                  period.status === "open"
                    ? "bg-emerald-50 text-emerald-800"
                    : period.status === "closed"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-gray-100 text-gray-700"
                }`}>
                  {STATUS_LABELS[period.status]}
                </span>
              </div>

              {canManage && period.status === "open" && (
                <form action={closeAccountingPeriodAction} className="mt-3">
                  <input type="hidden" name="period_id" value={period.id} />
                  <button
                    type="submit"
                    className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50"
                  >
                    Cerrar período
                  </button>
                  <p className="mt-2 text-xs text-gray-500">
                    El cierre será rechazado si quedan asientos en borrador.
                  </p>
                </form>
              )}

              {canManage && period.status === "closed" && (
                <form action={lockAccountingPeriodAction} className="mt-3">
                  <input type="hidden" name="period_id" value={period.id} />
                  <button
                    type="submit"
                    className="rounded-lg border border-gray-400 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
                  >
                    Bloquear período
                  </button>
                  <p className="mt-2 text-xs text-gray-500">
                    El bloqueo completa el ciclo de cierre.
                  </p>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-gray-600">
          No hay períodos contables registrados para esta entidad.
        </p>
      )}

      {canManage && (
        <form action={createAccountingPeriodAction} className="mt-5 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
          <input type="hidden" name="workspace_id" value={workspaceId} />
          <input type="hidden" name="business_entity_id" value={entityId} />

          <div>
            <label htmlFor={`period-code-${entityId}`} className="mb-1 block text-sm font-medium">
              Código
            </label>
            <input
              id={`period-code-${entityId}`}
              name="period_code"
              required
              maxLength={32}
              pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}"
              placeholder="2026"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor={`period-name-${entityId}`} className="mb-1 block text-sm font-medium">
              Nombre del período
            </label>
            <input
              id={`period-name-${entityId}`}
              name="period_name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Ejercicio fiscal 2026"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor={`period-start-${entityId}`} className="mb-1 block text-sm font-medium">
              Fecha inicial
            </label>
            <input
              id={`period-start-${entityId}`}
              name="start_date"
              type="date"
              required
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor={`period-end-${entityId}`} className="mb-1 block text-sm font-medium">
              Fecha final
            </label>
            <input
              id={`period-end-${entityId}`}
              name="end_date"
              type="date"
              required
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Crear período contable
            </button>
          </div>
        </form>
      )}

      {!canManage && (
        <p className="mt-3 text-xs text-gray-500">
          Tu rol permite consultar los períodos, pero no administrarlos.
        </p>
      )}
    </section>
  );
}

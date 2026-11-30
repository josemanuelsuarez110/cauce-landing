import {
  createAccountingJournalAction,
  toggleAccountingJournalStatusAction,
  updateAccountingJournalAction,
} from "./actions";

type AccountingJournal = {
  id: string;
  journal_code: string;
  journal_name: string;
  journal_type: string;
  description: string | null;
  is_active: boolean;
};

type Props = {
  workspaceId: string;
  entityId: string;
  journals: AccountingJournal[];
  canManage: boolean;
  loadError: boolean;
};

const TYPE_LABELS: Record<string, string> = {
  general: "General",
  sales: "Ventas",
  purchases: "Compras",
  cash_receipts: "Cobros",
  cash_disbursements: "Pagos",
  bank: "Bancos",
  inventory: "Inventario",
  payroll: "Nómina",
  opening: "Apertura",
};

export default function AccountingJournals({
  workspaceId,
  entityId,
  journals,
  canManage,
  loadError,
}: Props) {
  const activeCount = journals.filter((journal) => journal.is_active).length;

  return (
    <section className="mt-6 border-t border-gray-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-gray-900">Diarios contables</h4>
          <p className="mt-1 text-xs text-gray-500">
            Catálogo de diarios para clasificar las operaciones contables.
          </p>
        </div>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700">
          {activeCount} activos · {journals.length} registrados
        </span>
      </div>

      {loadError ? (
        <p className="mt-4 text-sm text-red-700">
          No fue posible consultar los diarios contables.
        </p>
      ) : journals.length ? (
        <ul className="mt-4 space-y-3">
          {journals.map((journal) => (
            <li key={journal.id} className="rounded-lg border border-gray-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-gray-900">
                    {journal.journal_code} · {journal.journal_name}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {TYPE_LABELS[journal.journal_type] ?? journal.journal_type}
                  </p>
                  {journal.description && (
                    <p className="mt-1 text-sm text-gray-500">{journal.description}</p>
                  )}
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                  journal.is_active
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-gray-100 text-gray-600"
                }`}>
                  {journal.is_active ? "Activo" : "Inactivo"}
                </span>
              </div>

              {canManage && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <details className="min-w-0 flex-1">
                    <summary className="cursor-pointer text-sm font-medium text-slate-700 hover:underline">
                      Editar diario
                    </summary>
                    <form action={updateAccountingJournalAction} className="mt-3 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                      <input type="hidden" name="workspace_id" value={workspaceId} />
                      <input type="hidden" name="business_entity_id" value={entityId} />
                      <input type="hidden" name="journal_id" value={journal.id} />
                      <input type="hidden" name="original_journal_code" value={journal.journal_code} />
                      <input type="hidden" name="original_journal_name" value={journal.journal_name} />
                      <input type="hidden" name="original_journal_type" value={journal.journal_type} />
                      <input type="hidden" name="original_description" value={journal.description ?? ""} />

                      <div>
                        <label htmlFor={`journal-edit-code-${journal.id}`} className="mb-1 block text-sm font-medium">Código</label>
                        <input id={`journal-edit-code-${journal.id}`} name="journal_code" required maxLength={32}
                          pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}" defaultValue={journal.journal_code}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor={`journal-edit-name-${journal.id}`} className="mb-1 block text-sm font-medium">Nombre</label>
                        <input id={`journal-edit-name-${journal.id}`} name="journal_name" required minLength={2} maxLength={120}
                          defaultValue={journal.journal_name}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor={`journal-edit-type-${journal.id}`} className="mb-1 block text-sm font-medium">Tipo</label>
                        <select id={`journal-edit-type-${journal.id}`} name="journal_type" required defaultValue={journal.journal_type}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                          {Object.entries(TYPE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`journal-edit-description-${journal.id}`} className="mb-1 block text-sm font-medium">Descripción</label>
                        <input id={`journal-edit-description-${journal.id}`} name="description" maxLength={500}
                          defaultValue={journal.description ?? ""}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
                      </div>
                      <div className="sm:col-span-2">
                        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
                          Guardar cambios
                        </button>
                      </div>
                    </form>
                  </details>

                  <form action={toggleAccountingJournalStatusAction}>
                    <input type="hidden" name="workspace_id" value={workspaceId} />
                    <input type="hidden" name="business_entity_id" value={entityId} />
                    <input type="hidden" name="journal_id" value={journal.id} />
                    <input type="hidden" name="is_active" value={String(!journal.is_active)} />
                    <button type="submit" className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                      journal.is_active
                        ? "border-amber-300 text-amber-800 hover:bg-amber-50"
                        : "border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                    }`}>
                      {journal.is_active ? "Desactivar" : "Activar"}
                    </button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-gray-600">
          No hay diarios registrados para esta entidad.
        </p>
      )}

      {canManage && (
        <form action={createAccountingJournalAction} className="mt-5 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
          <input type="hidden" name="workspace_id" value={workspaceId} />
          <input type="hidden" name="business_entity_id" value={entityId} />

          <div>
            <label htmlFor={`journal-code-${entityId}`} className="mb-1 block text-sm font-medium">Código</label>
            <input id={`journal-code-${entityId}`} name="journal_code" required maxLength={32}
              pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}" placeholder="GJ"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
          </div>
          <div>
            <label htmlFor={`journal-name-${entityId}`} className="mb-1 block text-sm font-medium">Nombre del diario</label>
            <input id={`journal-name-${entityId}`} name="journal_name" required minLength={2} maxLength={120}
              placeholder="Diario general"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
          </div>
          <div>
            <label htmlFor={`journal-type-${entityId}`} className="mb-1 block text-sm font-medium">Tipo</label>
            <select id={`journal-type-${entityId}`} name="journal_type" required defaultValue="general"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`journal-description-${entityId}`} className="mb-1 block text-sm font-medium">Descripción (opcional)</label>
            <input id={`journal-description-${entityId}`} name="description" maxLength={500}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800">
              Crear diario contable
            </button>
          </div>
        </form>
      )}

      {!canManage && !loadError && (
        <p className="mt-3 text-xs text-gray-500">
          Tu rol permite consultar los diarios, pero no administrarlos.
        </p>
      )}
    </section>
  );
}

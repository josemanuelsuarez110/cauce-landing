import { createClient } from "@/lib/supabase/server";
import {
  createChartAccountAction,
  updateChartAccountAction,
  toggleChartAccountStatusAction,
} from "./actions";

const TYPES: Record<string, string> = {
  asset: "Activo",
  liability: "Pasivo",
  equity: "Patrimonio",
  income: "Ingresos",
  expense: "Gastos",
};

type Props = {
  workspaceId: string;
  entityId: string;
  canCreate: boolean;
};

export default async function ChartOfAccounts({
  workspaceId,
  entityId,
  canCreate,
}: Props) {
  const supabase = await createClient();
  const { data: accounts, error } = await supabase
    .from("chart_of_accounts")
    .select("id, parent_account_id, account_code, account_name, description, account_type, normal_balance, is_group, is_active")
    .eq("workspace_id", workspaceId)
    .eq("business_entity_id", entityId)
    .order("account_code");

  const groups = (accounts ?? []).filter((account) => account.is_group && account.is_active);

  return (
    <div className="mt-5 border-t border-gray-200 pt-4">
      <h4 className="font-semibold">Catálogo de cuentas</h4>

      {error ? (
        <p className="mt-3 text-sm text-red-700">No fue posible cargar las cuentas.</p>
      ) : accounts?.length ? (
        <div className="mt-3 space-y-2">
          {accounts.map((account) => {
            const parent = accounts.find((item) => item.id === account.parent_account_id);
            return (
              <div key={account.id} className="rounded-lg border border-gray-200 p-3">
                <p className="font-mono text-sm font-semibold">
                  {account.account_code} · {account.account_name}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  {TYPES[account.account_type] ?? account.account_type}
                  {" · Saldo "}{account.normal_balance === "debit" ? "deudor" : "acreedor"}
                  {" · "}{account.is_group ? "Grupo" : "Imputable"}
                  {" · "}{account.is_active ? "Activa" : "Inactiva"}
                </p>
                {parent && (
                  <p className="mt-1 text-xs text-gray-500">
                    Superior: {parent.account_code} · {parent.account_name}
                  </p>
                )}
                {account.description && (
                  <p className="mt-1 text-xs text-gray-500">{account.description}</p>
                )}
                {canCreate && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-medium text-blue-700">
                      Editar datos de la cuenta
                    </summary>
                    <form action={updateChartAccountAction} className="mt-3 grid gap-2">
                      <input type="hidden" name="workspace_id" value={workspaceId} />
                      <input type="hidden" name="business_entity_id" value={entityId} />
                      <input type="hidden" name="account_id" value={account.id} />
                      <input type="hidden" name="original_account_code" value={account.account_code} />
                      <input type="hidden" name="original_account_name" value={account.account_name} />
                      <input type="hidden" name="original_description" value={account.description ?? ""} />
                      <label className="text-xs font-medium">
                        Código
                        <input name="account_code" required maxLength={32}
                          pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}"
                          defaultValue={account.account_code}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium">
                        Nombre
                        <input name="account_name" required minLength={2} maxLength={180}
                          defaultValue={account.account_name}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <label className="text-xs font-medium">
                        Descripción
                        <input name="description" maxLength={500}
                          defaultValue={account.description ?? ""}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                      </label>
                      <button type="submit"
                        className="w-fit rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800">
                        Guardar cambios
                      </button>
                    </form>
                  </details>
                )}
                {canCreate && (
                  <form action={toggleChartAccountStatusAction} className="mt-3">
                    <input type="hidden" name="workspace_id" value={workspaceId} />
                    <input type="hidden" name="business_entity_id" value={entityId} />
                    <input type="hidden" name="account_id" value={account.id} />
                    <input
                      type="hidden"
                      name="is_active"
                      value={account.is_active ? "false" : "true"}
                    />
                    <button
                      type="submit"
                      className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                    >
                      {account.is_active ? "Desactivar cuenta" : "Activar cuenta"}
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-sm text-gray-500">Todavía no hay cuentas contables.</p>
      )}

      {canCreate && !error && (
        <form action={createChartAccountAction} className="mt-5 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="workspace_id" value={workspaceId} />
          <input type="hidden" name="business_entity_id" value={entityId} />

          <div>
            <label htmlFor={`code-${entityId}`} className="mb-1 block text-sm font-medium">Código</label>
            <input id={`code-${entityId}`} name="account_code" required maxLength={32}
              pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,31}" placeholder="1.1.01"
              className="w-full rounded-lg border border-gray-300 px-3 py-2" />
          </div>

          <div>
            <label htmlFor={`name-${entityId}`} className="mb-1 block text-sm font-medium">Nombre</label>
            <input id={`name-${entityId}`} name="account_name" required minLength={2} maxLength={180}
              className="w-full rounded-lg border border-gray-300 px-3 py-2" />
          </div>

          <div>
            <label htmlFor={`type-${entityId}`} className="mb-1 block text-sm font-medium">Clasificación</label>
            <select id={`type-${entityId}`} name="account_type" required
              className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="asset">Activo</option>
              <option value="liability">Pasivo</option>
              <option value="equity">Patrimonio</option>
              <option value="income">Ingresos</option>
              <option value="expense">Gastos</option>
            </select>
          </div>

          <div>
            <label htmlFor={`balance-${entityId}`} className="mb-1 block text-sm font-medium">Naturaleza del saldo</label>
            <select id={`balance-${entityId}`} name="normal_balance" required
              className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="debit">Deudor</option>
              <option value="credit">Acreedor</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor={`parent-${entityId}`} className="mb-1 block text-sm font-medium">Cuenta superior (opcional)</label>
            <select id={`parent-${entityId}`} name="parent_account_id"
              className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="">Sin cuenta superior</option>
              {groups.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.account_code} · {account.account_name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor={`description-${entityId}`} className="mb-1 block text-sm font-medium">Descripción (opcional)</label>
            <input id={`description-${entityId}`} name="description" maxLength={500}
              className="w-full rounded-lg border border-gray-300 px-3 py-2" />
          </div>

          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="is_group" />
            Cuenta de grupo (no admite movimientos directos)
          </label>

          <div className="sm:col-span-2">
            <button type="submit" className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white">
              Crear cuenta
            </button>
          </div>
        </form>
      )}
      {!canCreate && (
        <p className="mt-3 text-xs text-gray-500">Solo propietarios y administradores pueden crear cuentas.</p>
      )}
    </div>
  );
}

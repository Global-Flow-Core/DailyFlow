"use client";

import { useMemo, useState } from "react";

import { saveOrganizationRolePermissions } from "@/app/actions/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PermissionOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

type RolePermissionFormProps = {
  roleId: string;
  roleName: string;
  roleCode?: string;
  permissions: PermissionOption[];
  selectedPermissionIds: string[];
  isCustomized: boolean;
};

const CATEGORY_LABELS: Record<string, string> = {
  dashboard: "Pilotage",
  reports: "Pilotage",
  assistant: "Pilotage et IA",
  sales: "Commerce",
  products: "Commerce",
  categories: "Commerce",
  stock: "Commerce",
  customers: "Commerce",
  suppliers: "Commerce",
  invoices: "Finances",
  quotes: "Finances",
  finance: "Finances",
  finances: "Finances",
  expenses: "Finances",
  revenues: "Finances",
  budgets: "Finances",
  locations: "Entreprise",
  members: "Équipe et accès",
  employees: "Équipe et accès",
  hr: "Équipe et accès",
  permissions: "Équipe et accès",
  connect: "Communication",
  notifications: "Communication",
  settings: "Paramètres",
  subscription: "Abonnement",
  promotions: "Promotions",
  feedback: "Avis clients",
  career: "Espace personnel",
};

function categoryFor(permission: PermissionOption) {
  const prefix = permission.code.split(".")[0];
  return CATEGORY_LABELS[prefix] ?? "Autres droits";
}

const ROLE_PROTECTED_PERMISSION_CODES = new Set([
  "permissions.manage", "members.manage", "locations.manage", "organization.manage",
]);

const PERSONAL_ALWAYS_AVAILABLE_PERMISSION_CODES = new Set(["settings.read"]);

export function RolePermissionForm({
  roleId,
  roleName,
  roleCode,
  permissions,
  selectedPermissionIds,
  isCustomized,
}: RolePermissionFormProps) {
  const canonicalFinanceReadId = permissions.find((permission) => permission.code === "finances.read")?.id;
  const legacyFinanceReadId = permissions.find((permission) => permission.code === "finance.read")?.id;
  const visiblePermissions = useMemo(
    () => permissions.filter((permission) => permission.code !== "finance.read" || !canonicalFinanceReadId),
    [canonicalFinanceReadId, permissions],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (!canonicalFinanceReadId || !legacyFinanceReadId || !selectedPermissionIds.includes(legacyFinanceReadId)) {
      return selectedPermissionIds;
    }
    return [...new Set([
      ...selectedPermissionIds.filter((id) => id !== legacyFinanceReadId),
      canonicalFinanceReadId,
    ])];
  });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const categories = useMemo(
    () => [...new Set(visiblePermissions.map(categoryFor))].sort((a, b) => a.localeCompare(b, "fr")),
    [visiblePermissions],
  );
  const filteredPermissions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    return visiblePermissions.filter((permission) => {
      const matchesCategory = category === "all" || categoryFor(permission) === category;
      const haystack = [permission.name, permission.code, permission.description ?? ""]
        .join(" ")
        .toLocaleLowerCase("fr");
      return matchesCategory && (!query || haystack.includes(query));
    });
  }, [category, visiblePermissions, search]);

  const selected = new Set(selectedIds);
  const selectedCount = selectedIds.length;
  const visibleSelectedCount = filteredPermissions.filter((permission) => selected.has(permission.id)).length;
  const manageableVisiblePermissions = filteredPermissions.filter((permission) =>
    !ROLE_PROTECTED_PERMISSION_CODES.has(permission.code) &&
    !PERSONAL_ALWAYS_AVAILABLE_PERMISSION_CODES.has(permission.code));
  const allVisibleSelected = manageableVisiblePermissions.length > 0 &&
    manageableVisiblePermissions.every((permission) => selected.has(permission.id));

  function togglePermission(permissionId: string, checked: boolean) {
    setSelectedIds((current) => checked
      ? [...new Set([...current, permissionId])]
      : current.filter((id) => id !== permissionId));
  }

  function toggleVisiblePermissions(checked: boolean) {
    const visibleIds = new Set(manageableVisiblePermissions.map((permission) => permission.id));
    setSelectedIds((current) => checked
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id)));
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{roleName}</CardTitle>
            <CardDescription>
              {isCustomized
                ? "Droits personnalisés pour cette entreprise."
                : "Profil standard actuellement hérité. Enregistrer créera une configuration propre à cette entreprise."}
            </CardDescription>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary" aria-live="polite">
            {selectedCount} droit(s) activé(s) sur {visiblePermissions.length}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <form action={saveOrganizationRolePermissions} className="space-y-4">
          <input type="hidden" name="roleId" value={roleId} />
          {selectedIds.map((permissionId) => (
            <input key={permissionId} type="hidden" name="permissionIds" value={permissionId} />
          ))}

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Rechercher un droit</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ex. consulter les ventes, stock.manage…"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Catégorie</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="all">Toutes les catégories</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {filteredPermissions.length} droit(s) affiché(s) · {visibleSelectedCount} activé(s) dans cette sélection
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={filteredPermissions.length === 0}
              onClick={() => toggleVisiblePermissions(!allVisibleSelected)}
            >
              {allVisibleSelected ? "Désélectionner cette liste" : "Sélectionner cette liste"}
            </Button>
          </div>

          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-muted-foreground">Les droits financiers sont indépendants : vous pouvez autoriser séparément la consultation des dépenses, factures, budgets ou finances. Le droit « Voir le total de ses ventes » reste limité aux ventes créées par la personne. Les permissions fondamentales d’administration restent réservées au propriétaire.</p>

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPermissions.map((permission) => {
              const restricted = ROLE_PROTECTED_PERMISSION_CODES.has(permission.code);
              const personalAlwaysAvailable = PERSONAL_ALWAYS_AVAILABLE_PERMISSION_CODES.has(permission.code) ||
                (permission.code === "career.read" && roleCode === "employee");
              const employeeOnly = permission.code === "career.read" && roleCode !== "employee";
              return (
              <label key={permission.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm transition-colors hover:bg-muted/30">
                <input
                  type="checkbox"
                  checked={personalAlwaysAvailable || (!employeeOnly && selected.has(permission.id))}
                  disabled={restricted || personalAlwaysAvailable || employeeOnly}
                  onChange={(event) => togglePermission(permission.id, event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  {restricted ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Réservé au propriétaire</span> : null}
                  {personalAlwaysAvailable ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-primary">Toujours accessible</span> : null}
                  {employeeOnly ? <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Réservé aux employés</span> : null}
                  <span className="block font-medium">{permission.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {permission.description ?? permission.code}
                  </span>
                  <span className="mt-1 block break-all font-mono text-[10px] text-muted-foreground">
                    {permission.code}
                  </span>
                </span>
              </label>
              );
            })}
            {filteredPermissions.length === 0 ? (
              <p className="col-span-full rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Aucun droit ne correspond à cette recherche.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="max-w-xl text-xs text-muted-foreground">
              Les changements concernent uniquement les membres de ce rôle dans cette entreprise. Les permissions fondamentales réservées au propriétaire sont également refusées par le serveur.
            </p>
            <Button type="submit" size="sm">Enregistrer les droits</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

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
};

function categoryFor(permission: PermissionOption) {
  const prefix = permission.code.split(".")[0];
  return CATEGORY_LABELS[prefix] ?? "Autres droits";
}

export function RolePermissionForm({
  roleId,
  roleName,
  permissions,
  selectedPermissionIds,
  isCustomized,
}: RolePermissionFormProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(selectedPermissionIds);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const categories = useMemo(
    () => [...new Set(permissions.map(categoryFor))].sort((a, b) => a.localeCompare(b, "fr")),
    [permissions],
  );
  const filteredPermissions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    return permissions.filter((permission) => {
      const matchesCategory = category === "all" || categoryFor(permission) === category;
      const haystack = [permission.name, permission.code, permission.description ?? ""]
        .join(" ")
        .toLocaleLowerCase("fr");
      return matchesCategory && (!query || haystack.includes(query));
    });
  }, [category, permissions, search]);

  const selected = new Set(selectedIds);
  const selectedCount = selectedIds.length;
  const visibleSelectedCount = filteredPermissions.filter((permission) => selected.has(permission.id)).length;
  const allVisibleSelected = filteredPermissions.length > 0 && visibleSelectedCount === filteredPermissions.length;

  function togglePermission(permissionId: string, checked: boolean) {
    setSelectedIds((current) => checked
      ? [...new Set([...current, permissionId])]
      : current.filter((id) => id !== permissionId));
  }

  function toggleVisiblePermissions(checked: boolean) {
    const visibleIds = new Set(filteredPermissions.map((permission) => permission.id));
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
            {selectedCount} droit(s) activé(s) sur {permissions.length}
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

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {filteredPermissions.map((permission) => (
              <label key={permission.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm transition-colors hover:bg-muted/30">
                <input
                  type="checkbox"
                  checked={selected.has(permission.id)}
                  onChange={(event) => togglePermission(permission.id, event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block font-medium">{permission.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {permission.description ?? permission.code}
                  </span>
                  <span className="mt-1 block break-all font-mono text-[10px] text-muted-foreground">
                    {permission.code}
                  </span>
                </span>
              </label>
            ))}
            {filteredPermissions.length === 0 ? (
              <p className="col-span-full rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Aucun droit ne correspond à cette recherche.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="max-w-xl text-xs text-muted-foreground">
              Les changements concernent uniquement les membres de ce rôle dans cette entreprise. Les droits financiers et sensibles doivent être attribués avec prudence.
            </p>
            <Button type="submit" size="sm">Enregistrer les droits</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

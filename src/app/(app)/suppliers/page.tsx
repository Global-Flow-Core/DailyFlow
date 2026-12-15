import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Truck } from "lucide-react";

import { createSupplier, updateSupplier } from "@/app/actions/crm";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Fournisseurs" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

export default async function SuppliersPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("suppliers");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const [permissions, suppliersResult] = await Promise.all([
    getUserPermissionCodes(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
    context.supabase
      .from("suppliers")
      .select("id, name, contact_name, email, phone, tax_number, address_line, city, country_code, notes, is_active, created_at")
      .eq("organization_id", context.activeOrganization.id)
      .order("name"),
  ]);
  const canManage = permissions.has("suppliers.manage");
  const { data: suppliers, error } = suppliersResult;

  if (error) {
    throw new Error("Impossible de charger les fournisseurs.");
  }

  const supplierList = suppliers ?? [];
  const errorMessages: Record<string, string> = {
    invalid: "Vérifiez les champs obligatoires, le pays et le format de l'adresse e-mail.",
    forbidden: "Votre rôle ne permet pas de créer un fournisseur.",
    save: "Le fournisseur n'a pas pu être enregistré. Réessayez.",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fournisseurs"
        description="Centralisez les coordonnées de vos fournisseurs pour vos achats et votre gestion de stock."
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/customers"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
          >
            Clients <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La fiche fournisseur a été mise à jour.</p> : null}
      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le fournisseur a été enregistré.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMessages[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ajouter un fournisseur</CardTitle>
            <CardDescription>Les fournisseurs sont partagés entre les établissements de votre entreprise.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createSupplier} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-sm font-medium">
                Nom du fournisseur *
                <Input name="name" required minLength={1} maxLength={180} placeholder="Nom de l'entreprise" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Personne à contacter
                <Input name="contact_name" maxLength={160} placeholder="Nom du contact" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Adresse e-mail
                <Input name="email" type="email" maxLength={254} placeholder="contact@fournisseur.com" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Téléphone
                <Input name="phone" maxLength={40} placeholder="+225…" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Numéro fiscal
                <Input name="tax_number" maxLength={80} placeholder="Facultatif" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Adresse
                <Input name="address_line" maxLength={240} placeholder="Rue, quartier…" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Ville
                <Input name="city" maxLength={120} placeholder="Abidjan" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Pays (code ISO)
                <Input name="country_code" maxLength={2} minLength={2} pattern="[A-Za-z]{2}" defaultValue={context.activeOrganization.country_code} />
              </label>
              <div className="sm:col-span-2 xl:col-span-4">
                <Button type="submit"><Truck aria-hidden="true" /> Enregistrer le fournisseur</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter les fournisseurs, mais pas en créer.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste des fournisseurs</CardTitle>
          <CardDescription>{supplierList.length} fournisseur(s) enregistré(s) dans cette entreprise.</CardDescription>
        </CardHeader>
        <CardContent>
          {supplierList.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Truck className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucun fournisseur pour le moment</p>
              <p className="mt-1 text-xs text-muted-foreground">Ajoutez vos fournisseurs pour les retrouver dans vos achats.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-lg border" role="region" aria-label="Liste des fournisseurs, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Fournisseur</th>
                    <th scope="col" className="px-4 py-3 font-medium">Contact</th>
                    <th scope="col" className="px-4 py-3 font-medium">Ville / Pays</th>
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {supplierList.map((supplier) => (
                    <tr key={supplier.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <p className="font-medium">{supplier.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{supplier.tax_number || "Aucun numéro fiscal"}</p>
                        {canManage ? (
                          <details className="mt-2 max-w-sm rounded-lg border border-border/70 p-2">
                            <summary className="cursor-pointer text-xs font-medium text-primary">Modifier la fiche</summary>
                            <form action={updateSupplier} className="mt-3 grid gap-2">
                              <input type="hidden" name="supplier_id" value={supplier.id} />
                              <label className="grid gap-1 text-xs">Nom<Input name="name" required maxLength={180} defaultValue={supplier.name} /></label>
                              <label className="grid gap-1 text-xs">Contact<Input name="contact_name" maxLength={160} defaultValue={supplier.contact_name ?? ""} /></label>
                              <label className="grid gap-1 text-xs">E-mail<Input name="email" type="email" defaultValue={supplier.email ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Téléphone<Input name="phone" maxLength={40} defaultValue={supplier.phone ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Numéro fiscal<Input name="tax_number" maxLength={80} defaultValue={supplier.tax_number ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Adresse<Input name="address_line" maxLength={240} defaultValue={supplier.address_line ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Ville<Input name="city" maxLength={120} defaultValue={supplier.city ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Notes<Input name="notes" maxLength={1000} defaultValue={supplier.notes ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Pays<Input name="country_code" maxLength={2} defaultValue={supplier.country_code ?? context.activeOrganization.country_code} /></label>
                              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={supplier.is_active} className="size-4 accent-primary" /> Fournisseur actif</label>
                              <Button size="sm" type="submit">Enregistrer</Button>
                            </form>
                          </details>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <p>{supplier.contact_name || "—"}</p>
                        <p className="mt-0.5 text-xs">{supplier.email || supplier.phone || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {[supplier.city, supplier.country_code].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={supplier.is_active ? "success" : "secondary"}>
                          {supplier.is_active ? "Actif" : "Inactif"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

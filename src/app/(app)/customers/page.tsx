import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Users } from "lucide-react";

import { createCustomer, updateCustomer } from "@/app/actions/crm";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Clients" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

export default async function CustomersPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("customers");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const [permissions, customersResult] = await Promise.all([
    getUserPermissionCodes(
      context.supabase,
      context.activeOrganization.id,
      context.user.id,
    ),
    context.supabase
      .from("customers")
      .select("id, customer_type, name, company_name, email, phone, tax_number, address_line, city, country_code, notes, is_active, created_at")
      .eq("organization_id", context.activeOrganization.id)
      .order("name"),
  ]);
  const canManage = permissions.has("customers.manage");
  const { data: customers, error } = customersResult;

  if (error) {
    throw new Error("Impossible de charger les clients.");
  }

  const customerList = customers ?? [];
  const activeCustomers = customerList.filter((customer) => customer.is_active).length;
  const inactiveCustomers = customerList.length - activeCustomers;
  const companyCustomers = customerList.filter((customer) => customer.customer_type === "company").length;
  const individualCustomers = customerList.length - companyCustomers;
  const companyShare = customerList.length ? (companyCustomers / customerList.length) * 100 : 0;
  const errorMessages: Record<string, string> = {
    invalid: "Vérifiez les champs obligatoires, le pays et le format de l'adresse e-mail.",
    forbidden: "Votre rôle ne permet pas de créer un client.",
    save: "Le client n'a pas pu être enregistré. Réessayez.",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description="Centralisez les contacts de vos clients dans toute l&apos;entreprise."
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/suppliers"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
          >
            Fournisseurs <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Total clients</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{customerList.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">Dans toute l&apos;entreprise</p>
          </CardContent>
        </Card>
        <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Clients actifs</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{activeCustomers}</p>
            <p className="mt-1 text-xs text-muted-foreground">{customerList.length ? Math.round(activeCustomers / customerList.length * 100) : 0}% du portefeuille</p>
          </CardContent>
        </Card>
        <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Particuliers</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{individualCustomers}</p>
            <p className="mt-1 text-xs text-muted-foreground">Clients individuels</p>
          </CardContent>
        </Card>
        <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <CardContent className="p-5">
            <p className="text-sm text-muted-foreground">Entreprises clientes</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{companyCustomers}</p>
            <p className="mt-1 text-xs text-muted-foreground">Clients professionnels</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Composition du portefeuille</CardTitle>
          <CardDescription>Répartition des clients selon leur type, calculée sur les fiches de l&apos;entreprise.</CardDescription>
        </CardHeader>
        <CardContent>
          {customerList.length > 0 ? (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
              <div
                className="flex size-40 shrink-0 items-center justify-center rounded-full"
                role="img"
                aria-label={`Répartition : ${individualCustomers} particuliers et ${companyCustomers} entreprises clientes`}
                style={{ background: `conic-gradient(var(--chart-1) 0% ${companyShare}%, var(--chart-3) ${companyShare}% 100%)` }}
              >
                <div className="flex size-24 flex-col items-center justify-center rounded-full bg-card text-center">
                  <span className="text-2xl font-semibold tabular-nums">{customerList.length}</span>
                  <span className="text-xs text-muted-foreground">Clients</span>
                </div>
              </div>
              <div className="grid w-full max-w-sm gap-4">
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm" style={{ background: "var(--chart-3)" }} />
                  <span className="text-muted-foreground">Particuliers</span>
                  <strong className="ml-auto tabular-nums">{individualCustomers}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm" style={{ background: "var(--chart-1)" }} />
                  <span className="text-muted-foreground">Entreprises</span>
                  <strong className="ml-auto tabular-nums">{companyCustomers}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="size-3 rounded-sm bg-muted-foreground/40" />
                  <span className="text-muted-foreground">Fiches inactives</span>
                  <strong className="ml-auto tabular-nums">{inactiveCustomers}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              Les statistiques apparaîtront après l&apos;ajout des premiers clients.
            </div>
          )}
        </CardContent>
      </Card>

      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La fiche client a été mise à jour.</p> : null}
      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          Le client a été enregistré.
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
            <CardTitle className="text-base">Ajouter un client</CardTitle>
            <CardDescription>Les clients sont partagés entre les établissements de votre entreprise.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createCustomer} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="grid gap-1.5 text-sm font-medium">
                Type de client
                <select name="customer_type" defaultValue="individual" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="individual">Particulier</option>
                  <option value="company">Entreprise</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Nom du client *
                <Input name="name" required minLength={1} maxLength={180} placeholder="Nom complet ou raison sociale" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Nom de l&apos;entreprise
                <Input name="company_name" maxLength={180} placeholder="Facultatif" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Adresse e-mail
                <Input name="email" type="email" maxLength={254} placeholder="client@exemple.com" />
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
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 xl:col-span-3">
                Notes
                <Input name="notes" maxLength={1000} placeholder="Informations complémentaires" />
              </label>
              <div className="sm:col-span-2 xl:col-span-4">
                <Button type="submit"><Users aria-hidden="true" /> Enregistrer le client</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter les clients, mais pas en créer.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Liste des clients</CardTitle>
          <CardDescription>{customerList.length} client(s) enregistré(s) dans cette entreprise.</CardDescription>
        </CardHeader>
        <CardContent>
          {customerList.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Users className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucun client pour le moment</p>
              <p className="mt-1 text-xs text-muted-foreground">Ajoutez votre premier client pour le retrouver dans vos opérations.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-lg border" role="region" aria-label="Liste des clients, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Client</th>
                    <th scope="col" className="px-4 py-3 font-medium">Contact</th>
                    <th scope="col" className="px-4 py-3 font-medium">Ville / Pays</th>
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {customerList.map((customer) => (
                    <tr key={customer.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3">
                        <p className="font-medium">{customer.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {customer.customer_type === "company" ? "Entreprise" : "Particulier"}
                          {customer.company_name ? " · " + customer.company_name : ""}
                        </p>
                        {canManage ? (
                          <details className="mt-2 max-w-sm rounded-lg border border-border/70 p-2">
                            <summary className="cursor-pointer text-xs font-medium text-primary">Modifier la fiche</summary>
                            <form action={updateCustomer} className="mt-3 grid gap-2">
                              <input type="hidden" name="customer_id" value={customer.id} />
                              <label className="grid gap-1 text-xs">Nom<Input name="name" required maxLength={180} defaultValue={customer.name} /></label>
                              <label className="grid gap-1 text-xs">Entreprise<Input name="company_name" maxLength={180} defaultValue={customer.company_name ?? ""} /></label>
                              <label className="grid gap-1 text-xs">E-mail<Input name="email" type="email" defaultValue={customer.email ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Téléphone<Input name="phone" maxLength={40} defaultValue={customer.phone ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Numéro fiscal<Input name="tax_number" maxLength={80} defaultValue={customer.tax_number ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Adresse<Input name="address_line" maxLength={240} defaultValue={customer.address_line ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Ville<Input name="city" maxLength={120} defaultValue={customer.city ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Notes<Input name="notes" maxLength={1000} defaultValue={customer.notes ?? ""} /></label>
                              <label className="grid gap-1 text-xs">Pays<Input name="country_code" maxLength={2} defaultValue={customer.country_code ?? context.activeOrganization.country_code} /></label>
                              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={customer.is_active} className="size-4 accent-primary" /> Client actif</label>
                              <Button size="sm" type="submit">Enregistrer</Button>
                            </form>
                          </details>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <p>{customer.email || "—"}</p>
                        <p className="mt-0.5 text-xs">{customer.phone || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {[customer.city, customer.country_code].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={customer.is_active ? "success" : "secondary"}>
                          {customer.is_active ? "Actif" : "Inactif"}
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

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Tags } from "lucide-react";

import { createCategory, updateCategory } from "@/app/actions/catalog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Catégories" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

export default async function CategoriesPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("categories");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = permissions.has("categories.manage");

  const { data: categories, error } = await context.supabase
    .from("product_categories")
    .select("id, name, description, parent_id, is_active, created_at")
    .eq("organization_id", context.activeOrganization.id)
    .order("name");

  if (error) {
    throw new Error("Impossible de charger les catégories.");
  }

  const categoryList = categories ?? [];
  const categoryNames = new Map(categoryList.map((category) => [category.id, category.name]));

  const errorMessages: Record<string, string> = {
    invalid: "Le nom doit contenir entre 2 et 120 caractères.",
    duplicate: "Une catégorie porte déjà ce nom.",
    forbidden: "Votre rôle ne permet pas de créer une catégorie.",
    save: "La catégorie n'a pas pu être enregistrée. Réessayez.",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catégories"
        description="Organisez le catalogue de votre entreprise avec des catégories et sous-catégories."
        badge={<Badge variant="info">Données réelles</Badge>}
        actions={
          <Link
            href="/products"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-accent"
          >
            Voir les produits <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La catégorie a été mise à jour.</p> : null}
      {params.success === "created" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          La catégorie a été créée.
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
            <CardTitle className="text-base">Nouvelle catégorie</CardTitle>
            <CardDescription>Les catégories sont partagées entre les établissements de votre entreprise.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createCategory} className="grid gap-4 md:grid-cols-[1fr_1fr_1.2fr_auto] md:items-end">
              <label className="grid gap-1.5 text-sm font-medium">
                Nom *
                <Input name="name" required minLength={2} maxLength={120} placeholder="Ex. Boissons" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Catégorie parente
                <select
                  name="parent_id"
                  defaultValue=""
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Aucune</option>
                  {categoryList.filter((category) => category.is_active).map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Description
                <Input name="description" maxLength={500} placeholder="Description facultative" />
              </label>
              <Button type="submit"><Tags aria-hidden="true" /> Créer</Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Badge variant="outline">Lecture seule</Badge>
            <p className="text-sm text-muted-foreground">Votre rôle peut consulter le catalogue, mais pas créer des catégories.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Catégories de l&apos;entreprise</CardTitle>
          <CardDescription>{categoryList.length} catégorie(s) enregistrée(s), toutes accessibles selon vos droits.</CardDescription>
        </CardHeader>
        <CardContent>
          {categoryList.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Tags className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucune catégorie pour le moment</p>
              <p className="mt-1 text-xs text-muted-foreground">Créez une catégorie pour organiser vos produits.</p>
            </div>
          ) : (
            <div className="df-table-scroll overflow-x-auto rounded-lg border" role="region" aria-label="Catégories, tableau défilant" tabIndex={0}>
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Catégorie</th>
                    <th scope="col" className="px-4 py-3 font-medium">Catégorie parente</th>
                    <th scope="col" className="px-4 py-3 font-medium">Description</th>
                    <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {categoryList.map((category) => (
                    <tr key={category.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">
                        {category.name}
                        {canManage ? (
                          <details className="mt-2 max-w-sm rounded-lg border border-border/70 p-2">
                            <summary className="cursor-pointer text-xs font-medium text-primary">Modifier</summary>
                            <form action={updateCategory} className="mt-3 grid gap-2">
                              <input type="hidden" name="category_id" value={category.id} />
                              <label className="grid gap-1 text-xs">Nom<Input name="name" required minLength={2} maxLength={120} defaultValue={category.name} /></label>
                              <label className="grid gap-1 text-xs">Catégorie parente
                                <select name="parent_id" defaultValue={category.parent_id ?? ""} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                                  <option value="">Aucune</option>
                                  {categoryList.filter((item) => item.is_active && item.id !== category.id && !item.parent_id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                                </select>
                              </label>
                              <label className="grid gap-1 text-xs">Description<Input name="description" maxLength={500} defaultValue={category.description ?? ""} /></label>
                              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={category.is_active} className="size-4 accent-primary" /> Catégorie active</label>
                              <Button size="sm" type="submit">Enregistrer</Button>
                            </form>
                          </details>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {category.parent_id ? categoryNames.get(category.parent_id) ?? "—" : "—"}
                      </td>
                      <td className="max-w-sm px-4 py-3 text-muted-foreground">{category.description || "—"}</td>
                      <td className="px-4 py-3">
                        <Badge variant={category.is_active ? "success" : "secondary"}>
                          {category.is_active ? "Active" : "Archivée"}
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

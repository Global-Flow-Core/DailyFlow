import type { Metadata } from "next";
import { Plus, Tags } from "lucide-react";

import { createCategory, setCategoryActive } from "@/app/actions/catalog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserOrganizationPermissions } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Catégories" };

type CategoriesPageProps = {
  searchParams: Promise<{ created?: string; updated?: string; error?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "Vérifiez le nom et la catégorie parente.",
  duplicate: "Une catégorie porte déjà ce nom dans cette entreprise.",
  forbidden: "Votre rôle ne permet pas de gérer les catégories.",
  save: "La catégorie n'a pas pu être enregistrée. Réessayez.",
};

export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const [categoriesResult, productsResult, permissions] = await Promise.all([
    context.supabase.from("product_categories")
      .select("id, name, description, parent_id, is_active")
      .eq("organization_id", context.activeOrganization.id)
      .order("name"),
    context.supabase.from("products")
      .select("category_id")
      .eq("organization_id", context.activeOrganization.id),
    getUserOrganizationPermissions(context.supabase, context.activeOrganization.id, context.user.id),
  ]);

  if (categoriesResult.error || productsResult.error) throw new Error("Impossible de charger les catégories.");
  const categories = categoriesResult.data ?? [];
  const products = productsResult.data ?? [];
  const canManage = permissions.includes("catalog.manage");
  const productCounts = new Map<string, number>();
  for (const product of products) {
    if (product.category_id) productCounts.set(product.category_id, (productCounts.get(product.category_id) ?? 0) + 1);
  }
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  return (
    <div className="space-y-6">
      <PageHeader title="Catégories" description={"Organisez le catalogue de " + context.activeOrganization.name + "."} badge={<Badge variant="outline">{categories.length} catégorie(s)</Badge>} />
      {params.created === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">La catégorie a été créée.</p> : null}
      {params.updated === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Le statut de la catégorie a été mis à jour.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{errorMessages[params.error] ?? "Une erreur est survenue."}</p> : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2"><Plus className="size-5 text-primary" /><CardTitle className="text-base">Nouvelle catégorie</CardTitle></div>
            <CardDescription>Les catégories sont communes à tous les établissements de l&apos;entreprise.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createCategory} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><label htmlFor="name" className="text-sm font-medium">Nom *</label><Input id="name" name="name" placeholder="Ex. : Informatique" maxLength={120} required /></div>
              <div className="space-y-2"><label htmlFor="parentId" className="text-sm font-medium">Catégorie parente</label><select id="parentId" name="parentId" defaultValue="" className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"><option value="">Aucune</option>{categories.filter((category) => category.is_active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
              <div className="space-y-2 sm:col-span-2"><label htmlFor="description" className="text-sm font-medium">Description</label><textarea id="description" name="description" rows={2} maxLength={1000} className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" placeholder="Description facultative" /></div>
              <div className="sm:col-span-2"><Button type="submit">Créer la catégorie</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><div className="flex items-center gap-2"><Tags className="size-5 text-primary" /><CardTitle className="text-base">Vos catégories</CardTitle></div><CardDescription>Une catégorie inactive reste liée à ses produits historiques.</CardDescription></CardHeader>
        <CardContent>
          {categories.length === 0 ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center"><Tags className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-medium">Aucune catégorie créée</p><p className="mt-1 text-sm text-muted-foreground">{canManage ? "Créez des catégories pour organiser vos produits." : "Les catégories de votre entreprise apparaîtront ici."}</p></div>
          ) : (
            <div className="space-y-2">
              {categories.map((category) => (
                <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0"><p className="font-medium">{category.name}</p><p className="text-xs text-muted-foreground">{category.parent_id ? "Sous-catégorie de " + (categoryNames.get(category.parent_id) ?? "catégorie") : "Catégorie principale"} · {productCounts.get(category.id) ?? 0} produit(s){category.description ? " · " + category.description : ""}</p></div>
                  <div className="flex items-center gap-2"><Badge variant={category.is_active ? "success" : "secondary"}>{category.is_active ? "Active" : "Inactive"}</Badge>{canManage ? <form action={setCategoryActive}><input type="hidden" name="categoryId" value={category.id} /><input type="hidden" name="isActive" value={String(!category.is_active)} /><Button type="submit" size="sm" variant="outline">{category.is_active ? "Désactiver" : "Réactiver"}</Button></form> : null}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

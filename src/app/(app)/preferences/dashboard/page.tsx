import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LayoutDashboard } from "lucide-react";

import { DashboardLayoutEditor, type DashboardShortcutOption, type DashboardWidgetOption } from "@/components/dashboard/dashboard-layout-editor";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { MODULES, moduleReadPermission } from "@/config/modules";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Personnaliser mon tableau de bord" };
type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

const widgetDefinitions = {
  context: { label: "Contexte de l'entreprise", description: "Établissement actif et informations de contexte." },
  kpis: { label: "Indicateurs clés", description: "Encaissements, dépenses, solde et nombre d'opérations." },
  analytics: { label: "Graphiques et analyses", description: "Évolution et répartition des données financières." },
  finance_details: { label: "Détails financiers", description: "Activité financière et périmètre des données." },
  operations: { label: "Suivi des opérations", description: "Ventes, stocks, consignes et signalements opérationnels." },
  shortcuts: { label: "Mes raccourcis", description: "Accès rapides aux modules autorisés par votre rôle." },
} as const;

export default async function DashboardPreferencesPage({ searchParams }: Props) {
  await requireModuleReadPermission("dashboard");
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canSeeFinancialDashboard = permissions.has("finances.read") && permissions.has("sales.read");
  const allowedIds = canSeeFinancialDashboard
    ? ["context", "kpis", "analytics", "finance_details", "shortcuts"]
    : ["context", "operations", "shortcuts"];
  const { data } = await context.supabase
    .from("user_interface_preferences")
    .select("dashboard_widget_order, dashboard_hidden_widgets, dashboard_shortcuts")
    .eq("user_id", context.user.id)
    .maybeSingle();
  const storedOrder = (data?.dashboard_widget_order ?? ["context", "kpis", "analytics", "finance_details", "operations", "shortcuts"]) as string[];
  const hidden = (data?.dashboard_hidden_widgets ?? []) as string[];
  const orderedIds = [...storedOrder.filter((id) => allowedIds.includes(id)), ...allowedIds.filter((id) => !storedOrder.includes(id))];
  const widgets: DashboardWidgetOption[] = orderedIds.map((id) => ({
    id,
    ...widgetDefinitions[id as keyof typeof widgetDefinitions],
    visible: !hidden.includes(id),
  }));
  const availableShortcuts = MODULES.filter((module) => module.slug !== "dashboard" && permissions.has(moduleReadPermission(module.slug)));
  const selectedShortcutIds = data?.dashboard_shortcuts == null ? availableShortcuts.map((module) => module.slug) : data.dashboard_shortcuts as string[];
  const shortcuts: DashboardShortcutOption[] = availableShortcuts.map((module) => ({ slug: module.slug, label: module.label, enabled: selectedShortcutIds.includes(module.slug) }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon tableau de bord"
        description="Déplacez les blocs, masquez ceux qui ne vous servent pas et gardez vos raccourcis utiles."
        actions={<Link href="/preferences" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent"><ArrowLeft className="size-4" /> Personnalisation</Link>}
      />
      {params.saved === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Votre tableau de bord a été enregistré.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">Impossible d’enregistrer vos préférences. Vérifiez que la migration est appliquée puis réessayez.</p> : null}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2"><LayoutDashboard className="size-5 text-primary" /><CardTitle className="text-base">Organiser mes blocs</CardTitle></div>
          <CardDescription>Utilisez les flèches pour modifier l&apos;ordre et le bouton Affiché/Masqué pour choisir les blocs visibles.</CardDescription>
        </CardHeader>
        <CardContent><DashboardLayoutEditor widgets={widgets} shortcuts={shortcuts} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Raccourcis disponibles</CardTitle><CardDescription>Ils dépendent de vos permissions et ne peuvent pas ouvrir un module qui vous est interdit.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {shortcuts.filter((shortcut) => shortcut.enabled).map((shortcut) => <span key={shortcut.slug} className="rounded-full border bg-muted/40 px-3 py-1.5 text-xs">{shortcut.label}</span>)}
        </CardContent>
      </Card>
    </div>
  );
}

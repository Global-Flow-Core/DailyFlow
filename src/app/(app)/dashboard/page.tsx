import type { Metadata } from "next";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Landmark,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { BusinessContextCard } from "@/components/dashboard/business-context-card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Tableau de bord" };

const NO_DATA = "—";
const NO_DATA_HINT = "Aucune donnée pour le moment";

function EmptyChart({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <Badge variant="outline">En attente des données</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex h-52 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
          <span className="mb-3 flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
            <BarChart3 className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium">Votre graphique apparaîtra ici</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Il sera construit à partir des opérations réelles de votre entreprise, sans estimation inventée.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const context = await getActiveBusinessContext();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={"Vue d’ensemble de " + context.activeOrganization.name + "."}
        badge={<Badge variant="info">Espace de pilotage</Badge>}
        actions={
          <div className="hidden items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground sm:flex">
            <CalendarDays className="size-4" aria-hidden="true" />
            Période : à définir
          </div>
        }
      />

      <BusinessContextCard
        organization={context.activeOrganization}
        locations={context.locations}
        activeLocationId={context.activeLocation?.id ?? null}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Chiffre d'affaires" value={NO_DATA} hint={NO_DATA_HINT} icon={TrendingUp} />
        <StatCard title="Dépenses" value={NO_DATA} hint={NO_DATA_HINT} icon={TrendingDown} />
        <StatCard title="Trésorerie" value={NO_DATA} hint={NO_DATA_HINT} icon={Landmark} />
        <StatCard title="Alertes de stock" value={NO_DATA} hint={NO_DATA_HINT} icon={Boxes} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <EmptyChart
          title="Évolution de l'activité"
          description="Suivi de vos revenus et dépenses sur la période sélectionnée."
        />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Répartition financière</CardTitle>
            <CardDescription>Une lecture synthétique de vos flux financiers.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex min-h-52 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <span className="mb-3 flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <CircleDollarSign className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">Aucune répartition disponible</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Les données seront affichées après la configuration de votre entreprise.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <CardTitle className="text-base">Activité récente</CardTitle>
                <CardDescription>Les dernières opérations de votre entreprise.</CardDescription>
              </div>
              <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Clock3 className="mb-2 size-5 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucune activité enregistrée</p>
              <p className="mt-1 text-xs text-muted-foreground">Les opérations récentes apparaîtront ici.</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">À surveiller</CardTitle>
            <CardDescription>Les éléments qui nécessitent votre attention.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center">
              <Boxes className="mb-2 size-5 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Aucune alerte à afficher</p>
              <p className="mt-1 text-xs text-muted-foreground">Les alertes seront calculées à partir des stocks et échéances réels.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
        <ArrowUpRight className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Les informations de l’entreprise et des établissements proviennent de votre compte. Les indicateurs financiers, ventes et alertes de stock seront alimentés dès l’activation des modules correspondants. Aucune valeur n’est estimée.
        </p>
      </div>
    </div>
  );
}

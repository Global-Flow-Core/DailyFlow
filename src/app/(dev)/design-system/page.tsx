import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp } from "lucide-react";

export const metadata: Metadata = { title: "Design system", robots: { index: false } };

const SWATCHES = [
  ["background", "bg-background border"],
  ["card", "bg-card border"],
  ["muted", "bg-muted"],
  ["primary", "bg-primary"],
  ["secondary", "bg-secondary"],
  ["accent", "bg-accent"],
  ["sidebar", "bg-sidebar"],
  ["success", "bg-success"],
  ["warning", "bg-warning"],
  ["info", "bg-info"],
  ["destructive", "bg-destructive"],
  ["chart-1", "bg-chart-1"],
  ["chart-2", "bg-chart-2"],
  ["chart-3", "bg-chart-3"],
  ["chart-4", "bg-chart-4"],
  ["chart-5", "bg-chart-5"],
] as const;

/** Page de référence du design system : disponible uniquement hors production. */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-6 py-10">
      <PageHeader
        title="Design system DailyFlow"
        description="Référence visuelle interne (non disponible en production)."
        actions={<ThemeToggle />}
      />

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Couleurs</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SWATCHES.map(([name, cls]) => (
            <div key={name} className="space-y-2">
              <div className={`h-14 rounded-lg ${cls}`} />
              <p className="text-xs text-muted-foreground">{name}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Boutons</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <Plus /> Nouvelle vente
          </Button>
          <Button variant="secondary">Secondaire</Button>
          <Button variant="outline">Contour</Button>
          <Button variant="ghost">
            Fantôme <ArrowRight />
          </Button>
          <Button variant="destructive">Supprimer</Button>
          <Button disabled>Désactivé</Button>
          <Button size="sm">Petit</Button>
          <Button size="lg">Grand</Button>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Badges et couleurs fonctionnelles</h2>
        <div className="flex flex-wrap gap-2">
          <Badge>Par défaut</Badge>
          <Badge variant="secondary">Secondaire</Badge>
          <Badge variant="outline">Contour</Badge>
          <Badge variant="success">Payée</Badge>
          <Badge variant="warning">En attente</Badge>
          <Badge variant="info">Information</Badge>
          <Badge variant="destructive">Impayée</Badge>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Cartes et indicateurs</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard title="Indicateur" value="—" hint="Aucune donnée pour le moment" icon={TrendingUp} />
          <Card>
            <CardHeader>
              <CardTitle>Carte</CardTitle>
              <CardDescription>Description secondaire de la carte.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">Contenu de la carte.</CardContent>
          </Card>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Champs et chargement</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input placeholder="Nom du client" aria-label="Nom du client" />
          <Input placeholder="Champ en erreur" aria-label="Champ en erreur" aria-invalid="true" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-20 w-full" />
        </div>
      </section>
    </div>
  );
}

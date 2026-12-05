import type { Metadata } from "next";
import { Boxes, Landmark, TrendingDown, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Tableau de bord" };

const NO_DATA = "—";
const NO_DATA_HINT = "Aucune donnée pour le moment";

// Aucune valeur fictive : les indicateurs seront calculés sur les données réelles
// de l'organisation à la Phase 1E.
export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de votre activité."
        badge={<Badge variant="info">Phase 1 — Fondations</Badge>}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Chiffre d'affaires" value={NO_DATA} hint={NO_DATA_HINT} icon={TrendingUp} />
        <StatCard title="Dépenses" value={NO_DATA} hint={NO_DATA_HINT} icon={TrendingDown} />
        <StatCard title="Trésorerie" value={NO_DATA} hint={NO_DATA_HINT} icon={Landmark} />
        <StatCard title="Produits en alerte de stock" value={NO_DATA} hint={NO_DATA_HINT} icon={Boxes} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Votre espace est en cours de construction</CardTitle>
          <CardDescription>
            Ces indicateurs seront calculés à partir des données réelles de votre entreprise. Le
            chiffre d&apos;affaires, la trésorerie et le résultat restent des indicateurs distincts.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Prochaine étape : la structure multi-entreprises et l&apos;authentification (Phase 1B à 1D).
        </CardContent>
      </Card>
    </div>
  );
}

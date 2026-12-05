import { Check } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PHASE_LABELS, type ModuleDef } from "@/config/modules";

/** Page d'un module pas encore développé : aucune donnée, uniquement la feuille de route. */
export function ModulePlaceholder({ module: mod }: { module: ModuleDef }) {
  const Icon = mod.icon;
  const phase = PHASE_LABELS[mod.phase];
  return (
    <div className="space-y-6">
      <PageHeader
        title={mod.label}
        description={mod.description}
        badge={<Badge variant="info">{phase}</Badge>}
      />
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <CardTitle>Module en préparation</CardTitle>
              <CardDescription>
                Ce module sera développé en {phase}. Aucune donnée n&apos;est affichée ici pour le moment.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm font-medium">Fonctionnalités prévues</p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {mod.features.map((feature) => (
              <li key={feature} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {feature}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

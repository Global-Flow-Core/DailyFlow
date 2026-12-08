import { CheckCircle2, CircleDashed } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ModuleDef } from "@/config/modules";

export function ModuleCapabilities({ module }: { module: ModuleDef }) {
  return (
    <section aria-labelledby="module-capabilities-title" className="space-y-3">
      <div className="space-y-1">
        <h2 id="module-capabilities-title" className="text-base font-semibold tracking-tight">
          Ce que vous pourrez faire
        </h2>
        <p className="text-sm text-muted-foreground">
          Les fonctionnalités prévues pour ce module. Elles seront activées progressivement.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {module.features.map((feature, index) => (
          <Card key={feature} className="h-full">
            <CardHeader className="flex flex-row items-start gap-3 space-y-0 pb-2">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-sm font-medium leading-5">{feature}</CardTitle>
                <CardDescription className="text-xs">Fonctionnalité prévue</CardDescription>
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
        <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Cette liste décrit le périmètre prévu. Elle ne signifie pas que les fonctions sont déjà actives ou que des données sont enregistrées.
        </p>
      </div>
    </section>
  );
}

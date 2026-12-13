import { requireModuleReadPermission } from "@/lib/permissions";
import type { Metadata } from "next";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { SUBSCRIPTION_PLANS } from "@/lib/subscriptions/plans";
import { getOrganizationSubscription } from "@/lib/subscriptions/server";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

export const metadata: Metadata = { title: "Abonnements" };

export default async function Page() {
  await requireModuleReadPermission("subscription");
  const context = await getActiveBusinessContext();
  const { supabase, activeOrganization, user } = context;
  const role = await getUserOrganizationRole(supabase, activeOrganization.id, user.id);

  // Les abonnements et la facturation relèvent exclusivement du propriétaire légal du compte.
  if (role !== "owner") {
    return (
      <div className="space-y-6">
        <PageHeader title="Abonnements" description="La consultation et la gestion de la facturation sont réservées au propriétaire de l’entreprise." />
        <Card><CardContent className="p-6">
          <Badge variant="outline">Accès réservé au propriétaire</Badge>
          <p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas d’accéder aux informations d’abonnement ou de facturation. Contactez le propriétaire de l’entreprise.</p>
        </CardContent></Card>
      </div>
    );
  }

  const subscription = await getOrganizationSubscription(supabase, activeOrganization.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abonnements"
        description={`Formules mensuelles de ${activeOrganization.name} et fonctionnalités incluses.`}
        badge={<Badge variant="outline">Facturation mensuelle</Badge>}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Votre formule actuelle</CardTitle>
              <CardDescription>
                Les droits sont associés à l&apos;entreprise, et non au compte individuel.
              </CardDescription>
            </div>
            <Badge variant={subscription.isUsingFreeFallback ? "secondary" : "default"}>
              {subscription.isUsingFreeFallback ? "Formule Free appliquée" : subscription.plan.name}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">Abonnement</p>
            <p className="mt-1 text-xl font-semibold">{subscription.plan.name}</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">Tarif mensuel</p>
            <p className="mt-1 text-xl font-semibold">{subscription.plan.priceLabel}</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">Établissements inclus</p>
            <p className="mt-1 text-xl font-semibold">
              {subscription.plan.maxLocations === null
                ? "Selon le contrat"
                : `Jusqu'à ${subscription.plan.maxLocations}`}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = plan.code === subscription.plan.code;
          return (
            <Card key={plan.code} className={isCurrent ? "border-primary shadow-sm" : undefined}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{plan.name}</CardTitle>
                  {isCurrent ? <Badge>Votre formule</Badge> : null}
                </div>
                <CardDescription>{plan.range}</CardDescription>
                <p className="pt-2 text-2xl font-semibold">{plan.priceLabel}</p>
                <p className="text-xs text-muted-foreground">par mois</p>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-sm text-muted-foreground">{plan.description}</p>
                <ul className="space-y-2 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        Les changements de formule, les paiements et les quotas numériques de l&apos;IA ne sont pas encore activés.
        Les modifications de droits doivent être confirmées par le système de facturation côté serveur.
      </p>
    </div>
  );
}

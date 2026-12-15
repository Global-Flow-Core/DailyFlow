import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Activity } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModuleReadPermission } from "@/lib/permissions";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { formatMoney, SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/money";

export const metadata: Metadata = { title: "Historique de l'entreprise" };

const departureReasonLabels: Record<string, string> = {
  dismissal: "Licenciement", resignation: "Démission", contract_end: "Fin de contrat",
  mutual_agreement: "Rupture d'un commun accord", retirement: "Retraite", other: "Autre",
};

const visibilityLabels: Record<string, string> = {
  management: "Gestion des accès",
  finance: "Finances",
  sales: "Ventes",
  inventory: "Stocks et produits",
  hr: "Ressources humaines",
};

function readDetails(value: unknown): Record<string, string | number | null> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, string | number | null>;
}

function formatAmount(details: Record<string, string | number | null>) {
  const amount = Number(details.amount_minor);
  if (!Number.isFinite(amount)) return null;
  const currency = typeof details.currency === "string" &&
    SUPPORTED_CURRENCIES.includes(details.currency as CurrencyCode)
    ? details.currency as CurrencyCode
    : "XOF";
  return formatMoney(amount, currency);
}

type PageProps = { searchParams?: Promise<{ page?: string }> };

export default async function MembersActivityPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("members");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const role = await getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id);
  if (role !== "owner" && role !== "admin") {
    return <Card><CardContent className="p-6"><Badge variant="outline">Accès réservé</Badge><p className="mt-3 text-sm text-muted-foreground">L&apos;historique complet de l&apos;entreprise est réservé au propriétaire et aux administrateurs.</p></CardContent></Card>;
  }
  const requestedPage = Number(params.page ?? "1");
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const pageSize = 100;
  const { data, error, count } = await context.supabase
    .from("activity_events")
    .select("id, actor_id, event_type, entity_type, entity_id, summary, visibility, details, created_at, location_id", { count: "exact" })
    .eq("organization_id", context.activeOrganization.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (error) throw new Error("Impossible de charger l'historique de l'entreprise.");

  const events = data ?? [];
  const totalEvents = count ?? events.length;
  const totalPages = Math.max(1, Math.ceil(totalEvents / pageSize));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Historique de l'entreprise"
        description={"Journal des opérations importantes de " + context.activeOrganization.name + ". Les événements visibles respectent vos permissions."}
        actions={<Button asChild variant="outline"><Link href="/members"><ArrowLeft className="mr-2 size-4" />Retour aux membres</Link></Button>}
        badge={<Badge variant="outline">{totalEvents} événement(s)</Badge>}
      />
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2"><Activity className="size-5 text-primary" /><CardTitle className="text-base">Journal d&apos;activité</CardTitle></div>
          <CardDescription>Les événements sont enregistrés automatiquement. Ils ne peuvent pas être modifiés ou supprimés depuis l&apos;application.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {events.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <Activity className="mx-auto mb-2 size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Aucune activité visible</p>
              <p className="mt-1 text-xs text-muted-foreground">Les prochaines ventes, dépenses, opérations de stock et actions administratives apparaîtront ici selon vos autorisations.</p>
            </div>
          ) : events.map((event) => {
            const details = readDetails(event.details);
            const amount = formatAmount(details);
            const location = context.locations.find((item) => item.id === event.location_id);
            const eventDate = new Date(event.created_at);
            const eventDateLabel = new Intl.DateTimeFormat("fr-FR", {
              timeZone: context.activeOrganization.timezone,
              dateStyle: "medium",
              timeStyle: "short",
            }).format(eventDate);
            return (
              <article key={event.id} className="rounded-xl border bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:shadow-md">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold">{event.summary}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{visibilityLabels[event.visibility] ?? event.visibility}</Badge>
                      {location ? <Badge variant="outline">{location.name}</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Auteur : {event.actor_id ? "Membre de l'entreprise" : "Système"}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {typeof details.name === "string" ? <span>Élément : {details.name}</span> : null}
                      {typeof details.category === "string" ? <span>Catégorie : {details.category}</span> : null}
                      {typeof details.description === "string" ? <span>{details.description}</span> : null}
                      {typeof details.vendor === "string" ? <span>Fournisseur : {details.vendor}</span> : null}
                      {typeof details.number === "string" ? <span>Référence : {details.number}</span> : null}
                      {typeof details.movement_type === "string" ? <span>Mouvement : {details.movement_type}</span> : null}
                      {typeof details.payment_method === "string" ? <span>Paiement : {details.payment_method}</span> : null}
                      {typeof details.quantity_delta === "string" || typeof details.quantity_delta === "number" ? <span>Quantité : {details.quantity_delta}</span> : null}
                      {typeof details.status === "string" ? <span>Statut : {details.status}</span> : null}
                      {typeof details.departure_reason === "string" ? <span>Motif : {departureReasonLabels[details.departure_reason] ?? details.departure_reason}</span> : null}
                      {typeof details.departure_date === "string" ? <span>Date de départ : {details.departure_date}</span> : null}
                      {typeof details.old_role === "string" ? <span>Ancien grade : {details.old_role}</span> : null}
                      {typeof details.new_role === "string" ? <span>Nouveau grade : {details.new_role}</span> : null}
                      {typeof details.notes === "string" ? <span>Note : {details.notes}</span> : null}
                      {amount ? <span className="font-semibold text-foreground">{amount}</span> : null}
                    </div>
                  </div>
                  <time dateTime={event.created_at} className="shrink-0 text-xs text-muted-foreground">{eventDateLabel}</time>
                </div>
              </article>
            );
          })}
          <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">Page {page} sur {totalPages} · {pageSize} événements maximum par page.</p>
            <div className="flex items-center gap-2">
              {page > 1 ? <Button asChild size="sm" variant="outline"><Link href={`/members/activity?page=${page - 1}`}>Précédent</Link></Button> : null}
              {page < totalPages ? <Button asChild size="sm" variant="outline"><Link href={`/members/activity?page=${page + 1}`}>Suivant</Link></Button> : null}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Les données historiques des opérations originales restent également disponibles dans leurs modules respectifs.</p>
        </CardContent>
      </Card>
    </div>
  );
}

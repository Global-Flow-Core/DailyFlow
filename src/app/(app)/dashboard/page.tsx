import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CircleDollarSign,
  Clock3,
  MapPin,
  Users,
  Mail,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

export const metadata: Metadata = { title: "Tableau de bord" };

function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 py-6 text-center">
      <Icon className="mb-2 size-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">{description}</p>
    </div>
  );
}

export default async function DashboardPage() {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = role === "owner" || role === "admin";

  const [organizationResult, membersResult, invitationsResult] = await Promise.all([
    context.supabase
      .from("organizations")
      .select("name, legal_name, country_code, base_currency, timezone")
      .eq("id", context.activeOrganization.id)
      .maybeSingle(),
    context.supabase
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", context.activeOrganization.id)
      .eq("status", "active"),
    canManage
      ? context.supabase
          .from("invitations")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", context.activeOrganization.id)
          .eq("status", "pending")
      : Promise.resolve({ count: null, error: null }),
  ]);

  const organization = organizationResult.data;
  const memberCount =
    membersResult.error || membersResult.count === null
      ? "—"
      : new Intl.NumberFormat("fr-FR").format(membersResult.count);
  const invitationCount =
    !canManage || invitationsResult.error || invitationsResult.count === null
      ? "—"
      : new Intl.NumberFormat("fr-FR").format(invitationsResult.count);
  const currency = organization?.base_currency ?? "—";
  const country = organization?.country_code ?? "—";
  const timezone = organization?.timezone ?? "—";
  const organizationName = organization?.name ?? context.activeOrganization.name;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={"Bienvenue dans " + organizationName + "."}
        badge={<Badge variant="info">Données de configuration réelles</Badge>}
        actions={
          <Link
            href="/locations"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            <Building2 className="size-4" aria-hidden="true" />
            Gérer les établissements
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Établissements accessibles"
          value={new Intl.NumberFormat("fr-FR").format(context.locations.length)}
          hint="Selon vos autorisations"
          icon={MapPin}
        />
        <MetricCard
          label="Membres actifs"
          value={memberCount}
          hint="Dans cette entreprise"
          icon={Users}
        />
        <MetricCard
          label="Invitations en attente"
          value={invitationCount}
          hint={canManage ? "Invitations non acceptées" : "Visible par les propriétaires et administrateurs"}
          icon={Mail}
        />
        <MetricCard
          label="Devise principale"
          value={currency}
          hint="Devise de référence de l'entreprise"
          icon={CircleDollarSign}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <CardTitle className="text-base">Votre entreprise</CardTitle>
                <CardDescription>Informations enregistrées dans DailyFlow.</CardDescription>
              </div>
              <Badge variant="success">Configurée</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Nom de l&apos;entreprise</p>
              <p className="text-sm font-medium">{organizationName}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Raison sociale</p>
              <p className="text-sm font-medium">{organization?.legal_name || "Non renseignée"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Pays</p>
              <p className="text-sm font-medium">{country}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Fuseau horaire</p>
              <p className="text-sm font-medium">{timezone}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Établissement actif</CardTitle>
            <CardDescription>Le site sélectionné pour votre espace de travail.</CardDescription>
          </CardHeader>
          <CardContent>
            {context.activeLocation ? (
              <div className="flex items-start gap-3 rounded-lg border p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                  <MapPin className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{context.activeLocation.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Code : {context.activeLocation.code}
                    {context.activeLocation.is_primary ? " · Établissement principal" : ""}
                  </p>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={MapPin}
                title="Aucun établissement accessible"
                description="Ajoutez un établissement ou demandez au propriétaire de vous attribuer un accès."
              />
            )}
            <Link href="/locations" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              Voir les établissements <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
              <CardTitle className="text-base">Activité de l&apos;entreprise</CardTitle>
            </div>
            <CardDescription>Les opérations seront reliées au tableau de bord avec les modules métier.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={Clock3}
              title="Les opérations ne sont pas encore connectées"
              description="Les ventes, dépenses et mouvements de stock apparaîtront ici lorsque les modules Commerce et Finances seront activés."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Prochaines étapes</CardTitle>
            <CardDescription>Continuez la configuration de votre espace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/locations" className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-accent">
              <span className="min-w-0">
                <span className="block text-sm font-medium">Ajouter vos autres établissements</span>
                <span className="block text-xs text-muted-foreground">Agences, magasins, dépôts ou succursales</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
            <Link href="/settings" className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-accent">
              <span className="min-w-0">
                <span className="block text-sm font-medium">Vérifier les paramètres</span>
                <span className="block text-xs text-muted-foreground">Devise, fuseau horaire et informations générales</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <p className="rounded-lg border border-dashed bg-muted/20 p-4 text-xs leading-5 text-muted-foreground">
        DailyFlow affiche ici les informations réellement enregistrées. Les chiffres de ventes, de trésorerie et de stock ne seront montrés qu&apos;après l&apos;activation des modules correspondants ; aucune estimation n&apos;est inventée.
      </p>
    </div>
  );
}

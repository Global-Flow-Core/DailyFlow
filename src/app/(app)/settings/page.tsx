import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgePercent, Bell, Building2, Globe2, MessageSquareHeart, Palette, Save, ShieldCheck } from "lucide-react";

import { updateOrganizationSettings } from "@/app/actions/settings";
import { AccountContactSettings } from "@/components/settings/account-contact-settings";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

export const metadata: Metadata = { title: "Paramètres" };

type SettingsPageProps = {
  searchParams: Promise<{ updated?: string; error?: string }>;
};

const errors: Record<string, string> = {
  forbidden: "Seul le propriétaire peut modifier l’identité et les paramètres fondamentaux de l’entreprise.",
  invalid: "Vérifiez le nom, le pays et la devise sélectionnés.",
  timezone: "Le fuseau horaire indiqué n'est pas reconnu.",
  save: "Les paramètres n'ont pas pu être enregistrés. Vérifiez vos droits puis réessayez.",
};

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring";

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  await requireModuleReadPermission("settings");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams,
  ]);
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = role === "owner";
  const permissionCodes = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canOpenPermissions = permissionCodes.has("permissions.read");
  const canOpenNotifications = permissionCodes.has("notifications.read");
  const organization = context.activeOrganization;
  const { data: organizationProfile } = await context.supabase
    .from("organizations")
    .select("legal_name")
    .eq("id", organization.id)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Configurez les informations générales de votre entreprise."
        badge={<Badge variant="outline">{canManage ? "Gestion autorisée" : "Lecture seule"}</Badge>}
      />

      {params.updated === "1" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Les paramètres de l&apos;entreprise ont été enregistrés.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {errors[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <Card className="df-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Mon compte et mes coordonnées</CardTitle>
          </div>
          <CardDescription>
            Associez une adresse e-mail et un numéro de téléphone au même compte. Vous pourrez utiliser l&apos;un ou l&apos;autre pour vous connecter.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AccountContactSettings />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Identité de l&apos;entreprise</CardTitle>
          </div>
          <CardDescription>
            Ces informations servent de référence aux documents et aux opérations de l&apos;entreprise.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateOrganizationSettings} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <label htmlFor="name" className="text-sm font-medium">Nom commercial *</label>
              <input id="name" name="name" className={inputClass} defaultValue={organization.name} minLength={2} maxLength={160} required readOnly={!canManage} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <label htmlFor="legalName" className="text-sm font-medium">Raison sociale</label>
              <input id="legalName" name="legalName" className={inputClass} defaultValue={organizationProfile?.legal_name ?? ""} maxLength={180} placeholder="Nom légal (facultatif)" readOnly={!canManage} />
            </div>
            <div className="space-y-2">
              <label htmlFor="countryCode" className="text-sm font-medium">Code pays *</label>
              <input id="countryCode" name="countryCode" className={inputClass} defaultValue={organization.country_code} minLength={2} maxLength={2} required readOnly={!canManage} />
              <p className="text-xs text-muted-foreground">Exemple : CI pour la Côte d&apos;Ivoire.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="baseCurrency" className="text-sm font-medium">Devise principale *</label>
              <select id="baseCurrency" name="baseCurrency" className={inputClass} defaultValue={organization.base_currency} disabled={!canManage}>
                {["XOF", "XAF", "NGN", "GHS", "KES", "USD", "EUR"].map((currency) => (
                  <option key={currency} value={currency}>{currency}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <label htmlFor="timezone" className="text-sm font-medium">Fuseau horaire *</label>
              <input id="timezone" name="timezone" className={inputClass} defaultValue={organization.timezone} maxLength={80} required readOnly={!canManage} />
              <p className="text-xs text-muted-foreground">Exemple : Africa/Abidjan.</p>
            </div>
            {canManage ? (
              <div className="sm:col-span-2">
                <Button type="submit"><Save className="size-4" /> Enregistrer les paramètres</Button>
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe2 className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Établissement actif</CardTitle>
          </div>
          <CardDescription>
            Les opérations sont rattachées à l&apos;établissement sélectionné dans la barre supérieure.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Établissement</p>
            <p className="font-medium">{context.activeLocation?.name ?? "Aucun établissement actif"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Code</p>
            <p className="font-medium">{context.activeLocation?.code ?? "—"}</p>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Pour ajouter ou gérer plusieurs établissements, ouvrez la rubrique « Établissements ».
          </p>
        </CardContent>
      </Card>


        <Card className="df-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Accès et alertes</CardTitle>
            </div>
            <CardDescription>Retrouvez ici la gestion des accès de l’équipe et le centre de notifications, sans multiplier les onglets dans le menu principal.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {canOpenPermissions ? (
              <Link href="/permissions" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <ShieldCheck className="size-4" aria-hidden="true" /> Gérer les permissions <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            {canOpenNotifications ? (
              <Link href="/notifications" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Bell className="size-4" aria-hidden="true" /> Centre de notifications <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <Link href="/preferences" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Bell className="size-4" aria-hidden="true" /> Sonneries et alertes personnelles <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      <Card className="df-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Personnalisation de l&apos;interface</CardTitle>
          </div>
          <CardDescription>Choisissez vos couleurs, votre style, la densité et l&apos;apparence de votre menu. Ces choix ne modifient que votre compte.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/preferences" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Personnaliser mon DailyFlow <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>

      <Card className="df-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Votre avis sur DailyFlow</CardTitle>
          </div>
          <CardDescription>
            Partagez vos suggestions, signalez un problème et aidez l’équipe Global Flow Core IX à améliorer DailyFlow.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/settings/dailyflow-feedback"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Donner mon avis <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>

      <Card className="df-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <BadgePercent className="size-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-base">Promotions commerciales</CardTitle>
          </div>
          <CardDescription>
            Créez des offres, définissez les réductions et choisissez les établissements concernés.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/settings/promotions"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Gérer les promotions <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

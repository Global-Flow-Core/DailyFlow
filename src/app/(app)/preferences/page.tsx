import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LayoutDashboard, Palette, SlidersHorizontal } from "lucide-react";

import { saveInterfacePreferences } from "@/app/actions/interface-preferences";
import { NotificationSoundPreferences } from "@/components/notifications/notification-sound-preferences";
import type { MessageSound } from "@/lib/notification-sounds";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ACCENT_PALETTES, DEFAULT_INTERFACE_PREFERENCES, type InterfacePreferences } from "@/lib/interface-preferences";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";

export const metadata: Metadata = { title: "Personnaliser mon interface" };

type Props = { searchParams: Promise<{ saved?: string; error?: string; "sound-saved"?: string }> };

export default async function InterfacePreferencesPage({ searchParams }: Props) {
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const permissionCodes = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canCustomizeDashboard = permissionCodes.has("dashboard.read");
  const { data } = await context.supabase
    .from("user_interface_preferences")
    .select("color_mode, accent_color, interface_style, density, sidebar_style, message_sound_enabled, message_sound, message_sound_volume")
    .eq("user_id", context.user.id)
    .maybeSingle();
  const preferences = { ...DEFAULT_INTERFACE_PREFERENCES, ...(data ?? {}) } as InterfacePreferences;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personnaliser mon interface"
        description="Choisissez l'apparence de votre DailyFlow. Ces réglages sont personnels et ne changent pas l'écran de vos collègues."
        actions={<Link href="/settings" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><ArrowLeft className="size-4" /> Paramètres</Link>}
      />

      {params.saved === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Votre interface a été personnalisée.</p> : null}
      {params["sound-saved"] === "1" ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">Vos alertes sonores ont été enregistrées.</p> : null}
      {params.error?.startsWith("notification-") ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{params.error === "notification-invalid" ? "Les paramètres de sonnerie sont invalides." : "Impossible d’enregistrer les alertes. Vérifiez que la migration des préférences est appliquée."}</p> : null}
      {params.error && !params.error.startsWith("notification-") ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{params.error === "invalid" ? "Choix non valide. Sélectionnez une option proposée." : "Impossible d'enregistrer vos préférences. La configuration de la base peut être en attente."}</p> : null}

      {canCustomizeDashboard ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:shadow-md">
          <div className="flex items-center gap-3">
            <LayoutDashboard className="size-5 text-primary" />
            <div><p className="text-sm font-medium">Personnaliser mon tableau de bord</p><p className="text-xs text-muted-foreground">Déplacer les blocs, masquer des cartes et organiser les raccourcis.</p></div>
          </div>
          <Link href="/preferences/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Organiser mon tableau de bord</Link>
        </div>
      ) : null}

      <form action={saveInterfacePreferences} className="space-y-6">
        <Card>
          <CardHeader><div className="flex items-center gap-2"><Palette className="size-5 text-primary" /><CardTitle className="text-base">Couleurs et ambiance</CardTitle></div><CardDescription>Choisissez votre couleur principale et votre mode d&apos;affichage.</CardDescription></CardHeader>
          <CardContent className="grid gap-5 sm:grid-cols-2">
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm font-medium">Couleur principale</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(ACCENT_PALETTES).map(([key, palette]) => (
                  <label key={key} className="group flex min-h-16 cursor-pointer touch-manipulation items-center gap-3 rounded-xl border bg-gradient-to-br from-card to-muted/20 p-3 text-sm shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md has-[:checked]:border-primary has-[:checked]:bg-accent has-[:checked]:shadow-md has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
                    <input type="radio" name="accent_color" value={key} defaultChecked={preferences.accent_color === key} className="sr-only" />
                    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border" aria-hidden="true"><span className="grid size-full grid-cols-2 grid-rows-2">{[palette.primary, palette.primaryDark, palette.soft, palette.sidebar].map((color) => <span key={color} style={{ background: color }} />)}</span></span>
                    <span className="min-w-0"><span className="block font-medium">{palette.label}</span><span className="block text-[10px] text-muted-foreground">Palette harmonisée</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="grid gap-2 text-sm font-medium">Mode d&apos;affichage
              <select name="color_mode" defaultValue={preferences.color_mode} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary">
                <option value="system">Automatique (appareil)</option><option value="light">Clair</option><option value="dark">Sombre</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Style de l&apos;interface
              <select name="interface_style" defaultValue={preferences.interface_style} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary">
                <option value="classic">Classique — équilibré</option><option value="soft">Doux — arrondi</option><option value="minimal">Minimal — épuré</option>
              </select>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div className="flex items-center gap-2"><SlidersHorizontal className="size-5 text-primary" /><CardTitle className="text-base">Organisation de l&apos;écran</CardTitle></div><CardDescription>Adaptez l&apos;espace et la barre latérale à votre façon de travailler.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">Densité d&apos;affichage
              <select name="density" defaultValue={preferences.density} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary">
                <option value="comfortable">Confortable — plus d&apos;espace</option><option value="compact">Compact — plus d&apos;informations</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Couleur du menu latéral
              <select name="sidebar_style" defaultValue={preferences.sidebar_style} className="min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary">
                <option value="midnight">Bleu nuit / violet profond</option><option value="light">Clair</option><option value="accent">Assorti à ma couleur</option>
              </select>
            </label>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Les réglages sont liés à votre compte, pas à l&apos;entreprise ni à l&apos;établissement.</p>
          <Button type="submit">Enregistrer mon interface</Button>
        </div>
      </form>

      <NotificationSoundPreferences
        enabled={data?.message_sound_enabled ?? true}
        sound={(data?.message_sound ?? "chime") as MessageSound}
        volume={data?.message_sound_volume ?? 65}
      />
    </div>
  );
}

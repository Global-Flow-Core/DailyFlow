"use client";

import { useActionState, useState } from "react";
import { createEmployeeInvitation, type InvitationActionResult } from "@/app/actions/member-access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Choice = { id: string; name: string };
type RoleChoice = Choice & { code: string };

const messages: Record<string, string> = {
  invalid: "Vérifiez l'adresse e-mail, le rôle et les établissements sélectionnés.",
  forbidden: "Vous n'avez pas les droits nécessaires pour envoyer cette invitation.",
  save: "L'invitation n'a pas pu être créée. Vérifiez les accès et réessayez.",
};

export function InvitationForm({ roles, locations, canAssignAdmin }: { roles: RoleChoice[]; locations: Choice[]; canAssignAdmin: boolean }) {
  const [state, action, pending] = useActionState<InvitationActionResult | null, FormData>(createEmployeeInvitation, null);
  const [copied, setCopied] = useState(false);
  const shareUrl = state?.ok && typeof window !== "undefined"
    ? new URL(state.invitationUrl, window.location.origin).toString()
    : "";

  async function copyLink() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Inviter un membre</CardTitle>
        <CardDescription>Choisissez son rôle et les établissements auxquels il pourra accéder. Le lien est valable 7 jours et ne sera affiché qu&apos;une seule fois.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
            Adresse e-mail
            <input name="email" type="email" required maxLength={320} placeholder="membre@entreprise.com" className="h-10 rounded-md border border-input bg-card px-3 font-normal" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Rôle
            <select name="roleId" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 font-normal">
              <option value="" disabled>Choisir un rôle</option>
              {roles.filter((role) => role.code !== "owner" && (canAssignAdmin || role.code !== "admin")).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="text-sm font-medium">Établissements autorisés</legend>
            {locations.map((location) => (
              <label key={location.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="locationIds" value={location.id} className="size-4 accent-primary" />
                {location.name}
              </label>
            ))}
          </fieldset>
          {state && !state.ok ? <p role="alert" className="text-sm text-destructive sm:col-span-2">{messages[state.error]}</p> : null}
          <Button type="submit" disabled={pending || locations.length === 0} className="sm:col-span-2">
            {pending ? "Création de l'invitation…" : "Créer l'invitation"}
          </Button>
        </form>
        {state?.ok ? (
          <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
            <p className="text-sm font-medium">Invitation créée. Copiez le lien et transmettez-le au destinataire.</p>
            <div className="break-all rounded-md bg-background p-2 text-xs">{shareUrl}</div>
            <Button type="button" variant="outline" size="sm" onClick={copyLink}>{copied ? "Lien copié" : "Copier le lien"}</Button>
            <p className="text-xs text-muted-foreground">Le destinataire doit créer ou utiliser un compte avec exactement la même adresse e-mail que celle invitée.</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

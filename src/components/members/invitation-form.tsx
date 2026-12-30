"use client";

import { useActionState, useState } from "react";
import { createEmployeeInvitation, type InvitationActionResult } from "@/app/actions/member-access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Choice = { id: string; name: string };
type RoleChoice = Choice & { code: string };
type CustomGradeChoice = Choice & { code: string; is_active?: boolean };
type InviteMethod = "email" | "phone";

const messages: Record<string, string> = {
  invalid: "Vérifiez l'adresse e-mail ou le numéro de téléphone, le rôle et les établissements sélectionnés.",
  forbidden: "Vous n'avez pas les droits nécessaires pour envoyer cette invitation.",
  save: "L'invitation n'a pas pu être créée. Vérifiez les accès et réessayez.",
};

export function InvitationForm({ roles, locations, canAssignAdmin, customGrades = [] }: { roles: RoleChoice[]; locations: Choice[]; canAssignAdmin: boolean; customGrades?: CustomGradeChoice[] }) {
  const [state, action, pending] = useActionState<InvitationActionResult | null, FormData>(createEmployeeInvitation, null);
  const [copied, setCopied] = useState(false);
  const [method, setMethod] = useState<InviteMethod>("email");
  const [selectedRoleId, setSelectedRoleId] = useState("");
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
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="text-sm font-medium">Inviter avec</legend>
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
              <button type="button" onClick={() => setMethod("email")} aria-pressed={method === "email"} className={"rounded-md px-3 py-2 text-sm font-medium " + (method === "email" ? "bg-background shadow-sm" : "text-muted-foreground")}>E-mail</button>
              <button type="button" onClick={() => setMethod("phone")} aria-pressed={method === "phone"} className={"rounded-md px-3 py-2 text-sm font-medium " + (method === "phone" ? "bg-background shadow-sm" : "text-muted-foreground")}>Téléphone</button>
            </div>
          </fieldset>
          {method === "email" ? (
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Adresse e-mail
              <input name="email" type="email" required maxLength={320} placeholder="membre@entreprise.com" className="h-10 rounded-md border border-input bg-card px-3 font-normal" />
            </label>
          ) : (
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Numéro de téléphone
              <input name="phone" type="tel" required inputMode="tel" placeholder="+2250700000000" pattern="\+[1-9][0-9]{7,14}" className="h-10 rounded-md border border-input bg-card px-3 font-normal" />
              <span className="text-xs font-normal text-muted-foreground">Le membre devra créer ou utiliser un compte avec ce numéro vérifié. Format international.</span>
            </label>
          )}
          <label className="grid gap-1.5 text-sm font-medium">
            Rôle
            <select name="roleId" required value={selectedRoleId} onChange={(event) => setSelectedRoleId(event.target.value)} className="h-10 rounded-md border border-input bg-card px-3 font-normal">
              <option value="" disabled>Choisir un rôle</option>
              {roles.filter((role) => role.code !== "owner" && (canAssignAdmin || role.code !== "admin")).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          {canAssignAdmin && roles.find((role) => role.id === selectedRoleId)?.code === "employee" && customGrades.some((grade) => grade.is_active !== false) ? <label className="grid gap-1.5 text-sm font-medium">Grade personnalisé (facultatif)<select name="customRoleId" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 font-normal"><option value="">Grade standard</option>{customGrades.filter((grade) => grade.is_active !== false).map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}</select><span className="text-xs font-normal text-muted-foreground">Le grade sera attribué automatiquement lorsque l’employé acceptera l’invitation.</span></label> : null}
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
            <p className="text-sm font-medium">Invitation créée. Copiez le lien et transmettez-le au destinataire {state.method === "phone" ? "par SMS ou WhatsApp" : "par e-mail"}.</p>
            <div className="break-all rounded-md bg-background p-2 text-xs">{shareUrl}</div>
            <Button type="button" variant="outline" size="sm" onClick={copyLink}>{copied ? "Lien copié" : "Copier le lien"}</Button>
            <p className="text-xs text-muted-foreground">{state.method === "email" ? `Le destinataire ${state.destination} doit utiliser un compte avec exactement cette adresse e-mail.` : `Le destinataire ${state.destination} doit utiliser un compte avec exactement ce numéro vérifié. Il pourra ensuite ajouter une adresse e-mail depuis Paramètres.`}</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

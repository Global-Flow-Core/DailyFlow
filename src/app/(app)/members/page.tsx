import { requireModuleReadPermission } from "@/lib/permissions";
import type { Metadata } from "next";
import Link from "next/link";
import { Activity, LockKeyhole, MapPin, Users } from "lucide-react";

import { assignMemberCustomGrade, assignMemberLocation, promoteOrganizationMember, removeMemberLocationAssignment, revokeEmployeeInvitation, terminateOrganizationMember } from "@/app/actions/member-access";
import { InvitationForm } from "@/components/members/invitation-form";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Membres et accès" };

type PageProps = {
  searchParams?: Promise<{ success?: string; error?: string }>;
};

const memberStatusLabels: Record<string, string> = {
  active: "Actif",
  invited: "Invité",
  suspended: "Suspendu",
  terminated: "A quitté l'entreprise",
};

const departureReasonLabels: Record<string, string> = {
  dismissal: "Licenciement", resignation: "Démission", contract_end: "Fin de contrat",
  mutual_agreement: "Rupture d'un commun accord", retirement: "Retraite", other: "Autre",
};

const invitationStatusLabels: Record<string, string> = {
  pending: "En attente",
  accepted: "Acceptée",
  revoked: "Révoquée",
  expired: "Expirée",
};

const errors: Record<string, string> = {
  duplicate: "Cet établissement est déjà attribué à ce membre.",
  save: "L'opération n'a pas pu être enregistrée. Réessayez.",
  forbidden: "Votre rôle ne permet pas cette opération ou la ressource n'est pas accessible.",
  invalid: "Les informations transmises sont invalides.",
  "last-location": "Un membre actif doit conserver au moins un établissement attribué. Attribuez-lui d'abord un autre établissement."

};

function memberRoleLabel(roleId: string, rolesById: Map<string, { name: string; code: string }>) {
  return rolesById.get(roleId)?.name ?? "Rôle non identifié";
}

export default async function MembersPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("members");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = role === "owner" || role === "admin";

  if (!canManage) {
    return (
      <div className="space-y-6">
        <PageHeader title="Membres et accès" description="Consultez les membres de votre entreprise et leurs établissements." />
        <Card>
          <CardContent className="flex items-start gap-3 py-6">
            <LockKeyhole className="mt-0.5 size-5 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">Accès réservé</p>
              <p className="text-sm text-muted-foreground">Seuls le propriétaire et les administrateurs peuvent consulter les membres et les invitations.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const organizationId = context.activeOrganization.id;
  const [membersResult, rolesResult, assignmentsResult, invitationsResult, activityResult, customGradesResult] = await Promise.all([
    context.supabase
      .from("organization_members")
      .select("id, user_id, role_id, custom_role_id, status, joined_at, created_at, departure_reason, departure_date, departure_notes, departed_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    context.supabase.from("roles").select("id, name, code").order("name"),
    context.supabase
      .from("member_locations")
      .select("member_id, location_id")
      .eq("organization_id", organizationId),
    context.supabase
      .from("invitations")
      .select("id, email, phone, role_id, status, expires_at, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    context.supabase.from("activity_events")
      .select("id, actor_id, summary, visibility, details, created_at, location_id")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(8),
    context.supabase.from("organization_custom_roles").select("id,name,code,is_active").eq("organization_id", organizationId).eq("is_active", true).order("name"),
  ]);

  if (membersResult.error || rolesResult.error || assignmentsResult.error || invitationsResult.error || activityResult.error || customGradesResult.error) {
    throw new Error("Impossible de charger les membres et les accès de l'entreprise.");
  }

  const rolesById = new Map((rolesResult.data ?? []).map((item) => [item.id, item]));
  const locationsById = new Map(context.locations.map((item) => [item.id, item]));
  const locationsByMember = new Map<string, string[]>();
  const locationIdsByMember = new Map<string, Set<string>>();

  for (const assignment of assignmentsResult.data ?? []) {
    const currentIds = locationIdsByMember.get(assignment.member_id) ?? new Set<string>();
    currentIds.add(assignment.location_id);
    locationIdsByMember.set(assignment.member_id, currentIds);

    const location = locationsById.get(assignment.location_id);
    if (location) {
      const currentNames = locationsByMember.get(assignment.member_id) ?? [];
      currentNames.push(location.name);
      locationsByMember.set(assignment.member_id, currentNames);
    }
  }

  const members = membersResult.data ?? [];
  const invitations = invitationsResult.data ?? [];
  const activity = activityResult.data ?? [];
  const activeMembers = members.filter((item) => item.status === "active");
  const currentMembers = members.filter((item) => item.status !== "terminated");
  const departedMembers = members.filter((item) => item.status === "terminated");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membres et accès"
        description={"Suivez les accès à " + context.activeOrganization.name + " et les établissements attribués."}
        badge={<Badge variant="outline">{members.length} membre(s)</Badge>}
      />

      {params.success === "revoked" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">L&apos;invitation a été révoquée.</p>
      ) : null}
      {params.success === "terminated" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le départ a été enregistré. Les accès de ce membre à cette entreprise sont désormais désactivés.</p>
      ) : null}
      {params.success === "promoted" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le nouveau grade a été attribué. Les permissions de ce grade sont désormais appliquées.</p>
      ) : null}
      {params.success === "custom-grade" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Le grade de l’employé a été mis à jour.</p>
      ) : null}
      {params.success === "assignment" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          L&apos;établissement a été attribué au membre.
        </p>
      ) : null}
      {params.success === "location-removed" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          L&apos;accès du membre à cet établissement a été retiré.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errors[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Membres actifs</CardDescription>
            <CardTitle className="text-2xl">{activeMembers.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Membres suspendus</CardDescription>
            <CardTitle className="text-2xl">{members.filter((item) => item.status === "suspended").length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Départs enregistrés</CardDescription>
            <CardTitle className="text-2xl">{departedMembers.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Invitations en attente</CardDescription>
            <CardTitle className="text-2xl">{invitations.filter((item) => item.status === "pending").length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <InvitationForm roles={rolesResult.data ?? []} locations={context.locations} canAssignAdmin={role === "owner"} customGrades={customGradesResult.data ?? []} />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="size-5 text-primary" />
            <CardTitle className="text-base">Membres de l&apos;entreprise</CardTitle>
          </div>
          <CardDescription>Les identifiants sont partiellement masqués. Les données affichées proviennent de l&apos;organisation active.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {currentMembers.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun membre supplémentaire n&apos;est encore enregistré.</p>
          ) : currentMembers.map((member) => {
            const memberRole = rolesById.get(member.role_id);
            const assignedLocations = locationsByMember.get(member.id) ?? [];
            const assignedIds = locationIdsByMember.get(member.id) ?? new Set<string>();
            const availableLocations = context.locations.filter((location) => !assignedIds.has(location.id));
            return (
              <div key={member.id} className="rounded-lg border p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium">Membre · {member.user_id.slice(0, 8)}…</p>
                    <p className="text-xs text-muted-foreground">{memberRole?.name ?? "Rôle non identifié"} · {memberRole?.code ?? "—"}</p>
                    {member.custom_role_id ? <p className="text-xs font-medium text-primary">Grade personnalisé : {(customGradesResult.data ?? []).find((grade) => grade.id === member.custom_role_id)?.name ?? "Grade archivé"}</p> : null}
                    {member.status === "terminated" ? <p className="text-xs text-muted-foreground">Départ : {member.departure_date ? new Date(member.departure_date + "T00:00:00").toLocaleDateString("fr-FR") : "—"} · Motif : {departureReasonLabels[member.departure_reason ?? ""] ?? member.departure_reason ?? "—"}</p> : null}
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" />
                      <span>{assignedLocations.length ? assignedLocations.join(", ") : "Aucun établissement attribué"}</span>
                    </div>
                    {assignedIds.size > 1 ? (
                      <div className="flex flex-wrap gap-2">
                        {Array.from(assignedIds).map((assignedLocationId) => {
                          const assignedLocation = locationsById.get(assignedLocationId);
                          if (!assignedLocation) return null;
                          return (
                            <form key={assignedLocationId} action={removeMemberLocationAssignment}>
                              <input type="hidden" name="memberId" value={member.id} />
                              <input type="hidden" name="locationId" value={assignedLocationId} />
                              <Button type="submit" size="sm" variant="outline" className="h-7 px-2 text-xs">
                                Retirer l&apos;accès · {assignedLocation.name}
                              </Button>
                            </form>
                          );
                        })}
                      </div>
                    ) : assignedIds.size === 1 ? (
                      <p className="text-xs text-muted-foreground">Au moins un établissement doit rester attribué à un membre actif.</p>
                    ) : null}
                  </div>
                  <Badge variant={member.status === "active" ? "success" : member.status === "suspended" ? "destructive" : "secondary"}>
                    {memberStatusLabels[member.status] ?? member.status}
                  </Badge>
                </div>
                {member.status === "active" ? (
                  <div className="mt-3 space-y-3 border-t pt-3">
                    <details className="rounded-md border border-primary/20 p-3">
                      <summary className="cursor-pointer text-sm font-medium">Promouvoir / changer le grade</summary>
                      <p className="mt-2 text-xs text-muted-foreground">Le nouveau grade détermine les fonctionnalités accessibles. Les droits de chaque grade se règlent dans <Link href="/permissions" className="font-medium text-primary underline underline-offset-4">Rôles et permissions</Link>. Toute promotion est inscrite dans l&apos;historique de l&apos;entreprise.</p>
                      <form action={promoteOrganizationMember} className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input type="hidden" name="memberId" value={member.id} />
                        <label className="grid gap-1 text-xs font-medium">Nouveau grade
                          <select name="newRoleId" required defaultValue="" className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                            <option value="" disabled>Choisir un grade</option>
                            {(rolesResult.data ?? []).filter((candidate) => candidate.code !== "owner" && (role === "owner" || candidate.code !== "admin") && candidate.id !== member.role_id).map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
                            ))}
                          </select>
                        </label>
                        <label className="grid gap-1 text-xs font-medium">Note (facultatif)
                          <input name="notes" maxLength={1000} className="h-9 rounded-md border border-input bg-card px-3 text-sm" placeholder="Motif ou commentaire" />
                        </label>
                        <div className="sm:col-span-2"><Button type="submit" size="sm">Confirmer le nouveau grade</Button></div>
                      </form>
                      {role === "owner" && memberRole?.code === "employee" ? (
                        <form action={assignMemberCustomGrade} className="mt-3 grid gap-2 border-t pt-3 sm:grid-cols-[1fr_auto] sm:items-end">
                          <input type="hidden" name="memberId" value={member.id} />
                          <label className="grid gap-1 text-xs font-medium">Grade personnalisé
                            <select name="customRoleId" defaultValue={member.custom_role_id ?? ""} className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                              <option value="">Grade standard de l’employé</option>
                              {(customGradesResult.data ?? []).map((grade) => (
                                <option key={grade.id} value={grade.id}>{grade.name}</option>
                              ))}
                            </select>
                            <span className="text-xs font-normal text-muted-foreground">Choisissez un grade ou rétablissez les permissions standards.</span>
                          </label>
                          <Button type="submit" size="sm" variant="outline">Enregistrer le grade</Button>
                        </form>
                      ) : null}
                    </details>
                    {availableLocations.length > 0 ? (
                      <form action={assignMemberLocation} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <input type="hidden" name="memberId" value={member.id} />
                        <label className="grid flex-1 gap-1.5 text-xs font-medium">
                          Ajouter un établissement
                          <select name="locationId" required defaultValue="" className="h-9 rounded-md border border-input bg-card px-3 text-sm">
                            <option value="" disabled>Choisir un établissement</option>
                            {availableLocations.map((location) => (
                              <option key={location.id} value={location.id}>{location.name}</option>
                            ))}
                          </select>
                        </label>
                        <Button type="submit" size="sm" variant="outline">Attribuer</Button>
                      </form>
                    ) : (
                      <p className="text-xs text-muted-foreground">Tous les établissements accessibles sont déjà attribués.</p>
                    )}
                    <details className="rounded-md border border-destructive/20 p-3">
                      <summary className="cursor-pointer text-sm font-medium text-destructive">Enregistrer un départ / licenciement</summary>
                      <p className="mt-2 text-xs text-muted-foreground">Cette action désactive immédiatement les droits de ce membre dans cette entreprise. Son historique est conservé. Elle ne supprime pas son compte personnel ni ses accès à d&apos;autres entreprises.</p>
                      <form action={terminateOrganizationMember} className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input type="hidden" name="memberId" value={member.id} />
                        <label className="grid gap-1 text-xs font-medium">Motif du départ
                          <select name="reason" required defaultValue="" className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                            <option value="" disabled>Choisir un motif</option>
                            <option value="dismissal">Licenciement</option>
                            <option value="resignation">Démission</option>
                            <option value="contract_end">Fin de contrat</option>
                            <option value="mutual_agreement">Rupture d&apos;un commun accord</option>
                            <option value="retirement">Départ à la retraite</option>
                            <option value="other">Autre</option>
                          </select>
                        </label>
                        <label className="grid gap-1 text-xs font-medium">Date effective
                          <input type="date" name="departureDate" required max={new Date().toISOString().slice(0,10)} defaultValue={new Date().toISOString().slice(0,10)} className="h-9 rounded-md border border-input bg-card px-2 text-sm" />
                        </label>
                        <label className="grid gap-1 text-xs font-medium sm:col-span-2">Note (facultatif)
                          <textarea name="notes" maxLength={1000} rows={2} className="rounded-md border border-input bg-card p-2 text-sm" placeholder="Précision administrative..." />
                        </label>
                        <div className="sm:col-span-2"><Button type="submit" size="sm" variant="destructive">Confirmer le départ</Button></div>
                      </form>
                    </details>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Activity className="size-5 text-primary" /><CardTitle className="text-base">Activité récente de l&apos;entreprise</CardTitle></div>
            <Button asChild variant="outline" size="sm"><Link href="/members/activity">Voir tout l&apos;historique</Link></Button>
          </div>
          <CardDescription>Les opérations importantes visibles selon vos permissions : finances, ventes, stock, RH et gestion des accès.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {activity.length === 0 ? <p className="text-sm text-muted-foreground">Aucune activité enregistrée pour le moment.</p> : activity.map((event) => (
            <div key={event.id} className="flex flex-col gap-2 rounded-xl border bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-sm font-medium">{event.summary}</p><p className="text-xs text-muted-foreground">Acteur : {event.actor_id ? "Membre · " + event.actor_id.slice(0,8) + "…" : "Système"} · {event.visibility}</p></div>
              <time className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString("fr-FR")}</time>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Invitations</CardTitle>
          <CardDescription>Suivi des invitations déjà enregistrées. Les liens et empreintes de jetons ne sont jamais affichés.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune invitation enregistrée.</p>
          ) : invitations.map((invitation) => {
            const status = invitation.status;
            return (
              <div key={invitation.id} className="flex flex-col gap-3 rounded-xl border bg-gradient-to-br from-card to-muted/20 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="break-all text-sm font-medium">{invitation.email ?? invitation.phone ?? "Coordonnée non renseignée"}</p>
                  <p className="text-xs text-muted-foreground">{rolesById.get(invitation.role_id)?.name ?? "Rôle non identifié"}</p>
                  <p className="text-xs text-muted-foreground">Expire le {new Date(invitation.expires_at).toLocaleDateString("fr-FR")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={status === "accepted" ? "success" : status === "revoked" || status === "expired" ? "secondary" : "outline"}>
                    {invitationStatusLabels[status] ?? status}
                  </Badge>
                  {status === "pending" ? (
                    <form action={revokeEmployeeInvitation}>
                      <input type="hidden" name="invitationId" value={invitation.id} />
                      <Button type="submit" size="sm" variant="outline">Révoquer</Button>
                    </form>
                  ) : null}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Membres ayant quitté l&apos;entreprise</CardTitle><CardDescription>Les départs sont conservés pour assurer la traçabilité. Ces membres ne peuvent plus accéder aux données de cette organisation.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          {departedMembers.length === 0 ? <p className="text-sm text-muted-foreground">Aucun départ enregistré.</p> : departedMembers.map((member) => (
            <div key={member.id} className="flex flex-col gap-1 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-sm font-medium">Membre · {member.user_id.slice(0,8)}…</p><p className="text-xs text-muted-foreground">{memberRoleLabel(member.role_id, rolesById)} · {departureReasonLabels[member.departure_reason ?? ""] ?? member.departure_reason ?? "Départ"} · {member.departure_date ? new Date(member.departure_date + "T00:00:00").toLocaleDateString("fr-FR") : "Date non renseignée"}</p></div>
              <Badge variant="secondary">Accès désactivé</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

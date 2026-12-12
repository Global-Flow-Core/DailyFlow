import type { Metadata } from "next";
import { LockKeyhole, MapPin, Users } from "lucide-react";

import { assignMemberLocation, revokeEmployeeInvitation } from "@/app/actions/member-access";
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
};

const invitationStatusLabels: Record<string, string> = {
  pending: "En attente",
  accepted: "Acceptée",
  revoked: "Révoquée",
  expired: "Expirée",
};

const errors: Record<string, string> = {
  duplicate: "Cet établissement est déjà attribué à ce membre.",
  forbidden: "Votre rôle ne permet pas cette opération ou la ressource n'est pas accessible.",
  invalid: "Les informations transmises sont invalides.",
  save: "L'affectation n'a pas pu être enregistrée. Réessayez.",
};

export default async function MembersPage({ searchParams }: PageProps) {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = role === "owner" || role === "admin";
  const params = searchParams ? await searchParams : {};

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
  const [membersResult, rolesResult, assignmentsResult, invitationsResult] = await Promise.all([
    context.supabase
      .from("organization_members")
      .select("id, user_id, role_id, status, joined_at, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    context.supabase.from("roles").select("id, name, code").order("name"),
    context.supabase
      .from("member_locations")
      .select("member_id, location_id")
      .eq("organization_id", organizationId),
    context.supabase
      .from("invitations")
      .select("id, email, role_id, status, expires_at, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
  ]);

  if (membersResult.error || rolesResult.error || assignmentsResult.error || invitationsResult.error) {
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
      {params.success === "assignment" ? (
        <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          L'établissement a été attribué au membre.
        </p>
      ) : null}
      {params.error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errors[params.error] ?? "Une erreur est survenue."}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Membres actifs</CardDescription>
            <CardTitle className="text-2xl">{members.filter((item) => item.status === "active").length}</CardTitle>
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
            <CardDescription>Invitations en attente</CardDescription>
            <CardTitle className="text-2xl">{invitations.filter((item) => item.status === "pending" && new Date(item.expires_at).getTime() > Date.now()).length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <InvitationForm roles={rolesResult.data ?? []} locations={context.locations} canAssignAdmin={role === "owner"} />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="size-5 text-primary" />
            <CardTitle className="text-base">Membres de l'entreprise</CardTitle>
          </div>
          <CardDescription>Les identifiants sont partiellement masqués. Les données affichées proviennent de l'organisation active.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun membre supplémentaire n'est encore enregistré.</p>
          ) : members.map((member) => {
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
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" />
                      <span>{assignedLocations.length ? assignedLocations.join(", ") : "Aucun établissement attribué"}</span>
                    </div>
                  </div>
                  <Badge variant={member.status === "active" ? "success" : member.status === "suspended" ? "destructive" : "secondary"}>
                    {memberStatusLabels[member.status] ?? member.status}
                  </Badge>
                </div>
                {member.status === "active" ? (
                  <div className="mt-3 border-t pt-3">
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
                  </div>
                ) : null}
              </div>
            );
          })}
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
            const expired = invitation.status === "pending" && new Date(invitation.expires_at).getTime() <= Date.now();
            const status = expired ? "expired" : invitation.status;
            return (
              <div key={invitation.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="break-all text-sm font-medium">{invitation.email}</p>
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
      <p className="text-xs text-muted-foreground">
        Les affectations peuvent être ajoutées par les propriétaires et administrateurs. Leur retrait et la modification des rôles seront activés après ajout de contrôles serveur et de politiques dédiées.
      </p>
    </div>
  );
}

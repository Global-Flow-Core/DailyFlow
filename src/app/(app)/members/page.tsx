import type { Metadata } from "next";
import { LockKeyhole, MapPin, Users } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Membres et accès" };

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

export default async function MembersPage() {
  const context = await getActiveBusinessContext();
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

  for (const assignment of assignmentsResult.data ?? []) {
    const current = locationsByMember.get(assignment.member_id) ?? [];
    const location = locationsById.get(assignment.location_id);
    if (location) current.push(location.name);
    locationsByMember.set(assignment.member_id, current);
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
            return (
              <div key={member.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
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
                <Badge variant={status === "accepted" ? "success" : status === "revoked" || status === "expired" ? "secondary" : "outline"}>
                  {invitationStatusLabels[status] ?? status}
                </Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        Cette première version est en consultation. L'envoi, la révocation des invitations et la modification des affectations seront activés avec des contrôles serveur et une validation sécurisée des droits.
      </p>
    </div>
  );
}

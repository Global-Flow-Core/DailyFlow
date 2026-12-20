import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KeyRound, ShieldCheck, Users } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModuleReadPermission } from "@/lib/permissions";
import { getUserOrganizationRole } from "@/lib/organizations";
import { RolePermissionForm } from "@/components/permissions/role-permission-form";
import { MemberPermissionForm } from "@/components/permissions/member-permission-form";
import { CustomEmployeeGrades } from "@/components/permissions/custom-employee-grades";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Rôles et permissions" };

const roleDescriptions: Record<string, string> = {
  owner: "Propriétaire de l&apos;entreprise — contrôle complet.",
  admin: "Administration de l&apos;entreprise et de ses membres.",
  manager: "Gestion opérationnelle selon les droits attribués.",
  employee: "Accès opérationnel limité.",
  viewer: "Consultation des informations autorisées.",
};

export default async function PermissionsPage() {
  await requireModuleReadPermission("permissions");
  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const scopedSupabase = context.supabase as SupabaseClient;
  const currentRole = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  const canManage = currentRole === "owner";

  const [rolesResult, permissionsResult, membersResult, assignmentsResult, configsResult, customGradesResult, customGradePermissionsResult] = await Promise.all([
    context.supabase.from("roles").select("id,code,name,is_system").order("name"),
    context.supabase.from("permissions").select("id,code,name,description").order("code"),
    context.supabase.from("organization_members").select("id,user_id,role_id,custom_role_id,status,created_at").eq("organization_id", organizationId).order("created_at"),
    context.supabase.from("member_locations").select("member_id,location_id").eq("organization_id", organizationId),
    scopedSupabase.from("organization_role_permission_configs").select("role_id").eq("organization_id", organizationId),
    scopedSupabase.from("organization_custom_roles").select("id,name,code,description,is_active").eq("organization_id", organizationId).order("name"),
    scopedSupabase.from("organization_custom_role_permissions").select("custom_role_id,permission_id").eq("organization_id", organizationId),
  ]);

  if (rolesResult.error || permissionsResult.error || membersResult.error || assignmentsResult.error || configsResult.error || customGradesResult.error || customGradePermissionsResult.error) {
    throw new Error("Impossible de charger les rôles et permissions de l&apos;entreprise.");
  }

  const roles = rolesResult.data ?? [];
  const permissionCatalog = permissionsResult.data ?? [];
  const members = membersResult.data ?? [];
  const customGrades = customGradesResult.data ?? [];
  const employeeRoleIds = new Set(roles.filter((role) => role.code === "employee").map((role) => role.id));
  const activeEmployees = members.filter((member) => member.status === "active" && employeeRoleIds.has(member.role_id));
  const assignments = assignmentsResult.data ?? [];
  const memberIds = members.filter((member) => member.status === "active").map((member) => member.id);
  const memberOverridesResult = memberIds.length
    ? await scopedSupabase
        .from("organization_member_permission_overrides")
        .select("member_id,permission_id,effect")
        .eq("organization_id", organizationId)
        .in("member_id", memberIds)
    : { data: [], error: null };
  if (memberOverridesResult.error) {
    throw new Error("Impossible de charger les autorisations individuelles.");
  }
  const roleIds = roles.map((role) => role.id);
  const rolePermissionsResult = roleIds.length
    ? await context.supabase.from("role_permissions").select("role_id,permission_id").in("role_id", roleIds)
    : { data: [], error: null };
  if (rolePermissionsResult.error) {
    throw new Error("Impossible de charger les droits des rôles.");
  }

  const customizedRoleIds = (configsResult.data ?? []).map((item) => item.role_id);
  const overridesResult = customizedRoleIds.length
    ? await scopedSupabase
        .from("organization_role_permissions")
        .select("role_id,permission_id")
        .eq("organization_id", organizationId)
        .in("role_id", customizedRoleIds)
    : { data: [], error: null };
  if (overridesResult.error) {
    throw new Error("Impossible de charger les permissions personnalisées.");
  }

  const permissionNames = new Map(permissionCatalog.map((item) => [item.id, item.name]));
  const rolePermissions = rolePermissionsResult.data ?? [];
  const membersByRole = new Map<string, number>();
  for (const member of members) membersByRole.set(member.role_id, (membersByRole.get(member.role_id) ?? 0) + 1);
  const locationNames = new Map(context.locations.map((location) => [location.id, location.name]));
  const locationsByMember = new Map<string, string[]>();
  for (const assignment of assignments) {
    const name = locationNames.get(assignment.location_id);
    if (!name) continue;
    const current = locationsByMember.get(assignment.member_id) ?? [];
    current.push(name);
    locationsByMember.set(assignment.member_id, current);
  }

  if (!canManage) {
    return (
      <div className="space-y-6">
        <PageHeader title="Rôles et permissions" description="Consultez les droits associés à votre rôle dans cette entreprise." />
        <Card><CardContent className="p-6">
          <Badge variant="outline">Accès en lecture seule</Badge>
          <p className="mt-3 text-sm text-muted-foreground">Votre rôle ne permet pas de gérer les membres et leurs accès. Contactez un administrateur de l&apos;entreprise.</p>
        </CardContent></Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rôles et permissions"
        description={`Gérez les accès de l&apos;entreprise : ${context.activeOrganization.name}. Les données affichées proviennent de votre espace sécurisé.`}
        badge={<Badge variant="info">Accès entreprise</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex items-center gap-4 p-5">
          <span className="rounded-lg bg-primary/10 p-3 text-primary"><ShieldCheck className="size-5" /></span>
          <div><p className="text-sm text-muted-foreground">Rôles disponibles</p><p className="text-2xl font-semibold tabular-nums">{roles.length}</p></div>
        </CardContent></Card>
        <Card><CardContent className="flex items-center gap-4 p-5">
          <span className="rounded-lg bg-primary/10 p-3 text-primary"><Users className="size-5" /></span>
          <div><p className="text-sm text-muted-foreground">Membres de l&apos;entreprise</p><p className="text-2xl font-semibold tabular-nums">{members.length}</p></div>
        </CardContent></Card>
        <Card><CardContent className="flex items-center gap-4 p-5">
          <span className="rounded-lg bg-primary/10 p-3 text-primary"><KeyRound className="size-5" /></span>
          <div><p className="text-sm text-muted-foreground">Droits du catalogue</p><p className="text-2xl font-semibold tabular-nums">{permissionCatalog.length}</p></div>
        </CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Rôles existants</CardTitle>
          <CardDescription>Les rôles standards définissent les droits de base des membres.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => {
            const isCustomized = customizedRoleIds.includes(role.id);
            const granted = isCustomized
              ? (overridesResult.data ?? []).filter((item) => item.role_id === role.id)
              : rolePermissions.filter((item) => item.role_id === role.id);
            return (
              <div key={role.id} className="rounded-xl border p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{role.name}</p>
                  <Badge variant={role.code === "owner" ? "default" : "secondary"}>{membersByRole.get(role.id) ?? 0} membre(s)</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{roleDescriptions[role.code] ?? "Rôle de l&apos;entreprise."}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {granted.map((item) => (
                    <Badge key={item.permission_id} variant="outline">{permissionNames.get(item.permission_id) ?? "Droit"}</Badge>
                  ))}
                  {granted.length === 0 ? <span className="text-xs text-muted-foreground">Aucun droit attribué</span> : null}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{role.is_system ? "Rôle système" : "Rôle personnalisé"}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Membres et établissements autorisés</CardTitle>
          <CardDescription>Les affectations visibles sont limitées aux établissements auxquels vous avez accès.</CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun membre supplémentaire dans cette entreprise.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground"><tr>
                  <th className="px-4 py-3 font-medium">Membre</th><th className="px-4 py-3 font-medium">Rôle</th><th className="px-4 py-3 font-medium">Établissements</th><th className="px-4 py-3 font-medium">Statut</th>
                </tr></thead>
                <tbody className="divide-y">
                  {members.map((member) => {
                    const role = roles.find((item) => item.id === member.role_id);
                    return <tr key={member.id}>
                      <td className="px-4 py-3"><p className="font-medium">{member.user_id === context.user.id ? "Vous" : "Membre"}</p><p className="text-xs text-muted-foreground">{member.user_id.slice(0, 8)}…</p></td>
                      <td className="px-4 py-3">{role?.name ?? "Rôle inconnu"}</td>
                      <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{(locationsByMember.get(member.id) ?? []).map((name) => <Badge key={name} variant="outline">{name}</Badge>)}{!locationsByMember.has(member.id) ? <span className="text-xs text-muted-foreground">Affectation non renseignée</span> : null}</div></td>
                      <td className="px-4 py-3"><Badge variant={member.status === "active" ? "success" : "secondary"}>{member.status === "active" ? "Actif" : member.status === "invited" ? "Invité" : "Suspendu"}</Badge></td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <CustomEmployeeGrades grades={customGrades} permissions={permissionCatalog} gradePermissions={Object.fromEntries(customGrades.map((grade) => [grade.id, (customGradePermissionsResult.data ?? []).filter((item) => item.custom_role_id === grade.id).map((item) => item.permission_id)]))} employees={activeEmployees.map((member) => ({ id: member.id, user_id: member.user_id, custom_role_id: member.custom_role_id }))} />

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Autorisations individuelles</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajoutez ou retirez une permission à une personne sans changer les droits des autres membres de son grade.
          </p>
        </div>
        {members.filter((member) => member.status === "active" && member.user_id !== context.user.id).map((member) => {
          const role = roles.find((item) => item.id === member.role_id);
          const memberOverrides = (memberOverridesResult.data ?? [])
            .filter((item) => item.member_id === member.id)
            .map((item) => ({ permission_id: item.permission_id, effect: item.effect as "grant" | "deny" }));
          return (
            <MemberPermissionForm
              key={member.id}
              memberId={member.id}
              memberLabel={member.user_id === context.user.id ? "Vous (propriétaire)" : `Membre · ${member.user_id.slice(0, 8)}…`}
              roleLabel={role?.name ?? "Rôle inconnu"}
              permissions={permissionCatalog}
              overrides={memberOverrides}
            />
          );
        })}
        {members.filter((member) => member.status === "active" && member.user_id !== context.user.id).length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun autre membre actif à personnaliser.</p>
        ) : null}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Personnaliser les droits par grade</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Chaque configuration est isolée à cette entreprise. Le rôle propriétaire reste protégé et ne peut pas être modifié.
          </p>
        </div>
        {roles.filter((role) => role.code !== "owner").map((role) => {
          const isCustomized = customizedRoleIds.includes(role.id);
          const selectedPermissionIds = isCustomized
            ? (overridesResult.data ?? []).filter((item) => item.role_id === role.id).map((item) => item.permission_id)
            : rolePermissions.filter((item) => item.role_id === role.id).map((item) => item.permission_id);
          return (
            <RolePermissionForm
              key={role.id}
              roleId={role.id}
              roleName={role.name}
              roleCode={role.code}
              permissions={permissionCatalog}
              selectedPermissionIds={selectedPermissionIds}
              isCustomized={isCustomized}
            />
          );
        })}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Catalogue des permissions</CardTitle>
          <CardDescription>Liste des autorisations disponibles dans DailyFlow.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {permissionCatalog.filter((permission) => permission.code !== "finance.read").map((permission) => (
            <div key={permission.id} className="rounded-lg border p-3">
              <p className="text-sm font-medium">{permission.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{permission.description ?? permission.code}</p>
              <p className="mt-2 font-mono text-[11px] text-muted-foreground">{permission.code}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Les droits personnalisés sont propres à cette entreprise. Les profils non personnalisés conservent les valeurs standards. Le propriétaire ne peut pas modifier son propre rôle.</p>
    </div>
  );
}

import type { Metadata } from "next";
import { ShieldCheck, Shield, LockKeyhole } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Permissions" };

export default async function PermissionsPage() {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id);
  const canManage = role === "owner" || role === "admin";

  if (!canManage) {
    return (
      <div className="space-y-6">
        <PageHeader title="Rôles et permissions" description="Consultez la structure des accès de votre entreprise." />
        <Card>
          <CardContent className="flex items-start gap-3 py-6">
            <LockKeyhole className="mt-0.5 size-5 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">Accès réservé</p>
              <p className="text-sm text-muted-foreground">Seuls le propriétaire et les administrateurs peuvent consulter cette page.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const [rolesResult, permissionsResult, rolePermissionsResult] = await Promise.all([
    context.supabase.from("roles").select("id, code, name, description, is_system").order("name"),
    context.supabase.from("permissions").select("id, code, name, description").order("code"),
    context.supabase.from("role_permissions").select("role_id, permission_id"),
  ]);

  if (rolesResult.error || permissionsResult.error || rolePermissionsResult.error) {
    throw new Error("Impossible de charger les rôles et les permissions.");
  }

  const permissionsById = new Map((permissionsResult.data ?? []).map((permission) => [permission.id, permission]));
  const permissionIdsByRole = new Map<string, string[]>();
  for (const assignment of rolePermissionsResult.data ?? []) {
    const current = permissionIdsByRole.get(assignment.role_id) ?? [];
    current.push(assignment.permission_id);
    permissionIdsByRole.set(assignment.role_id, current);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rôles et permissions"
        description="Visualisez les droits associés aux rôles de votre entreprise."
        badge={<Badge variant="outline">{rolesResult.data?.length ?? 0} rôles</Badge>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(rolesResult.data ?? []).map((item) => {
          const assignedIds = permissionIdsByRole.get(item.id) ?? [];
          const assignedPermissions = assignedIds
            .map((id) => permissionsById.get(id))
            .filter((permission): permission is NonNullable<typeof permission> => Boolean(permission))
            .sort((a, b) => a.code.localeCompare(b.code));

          return (
            <Card key={item.id} className="h-full">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.code === "owner" ? <ShieldCheck className="size-5 text-primary" /> : <Shield className="size-5 text-muted-foreground" />}
                    <CardTitle className="text-base">{item.name}</CardTitle>
                  </div>
                  {item.is_system ? <Badge variant="secondary">Système</Badge> : null}
                </div>
                <CardDescription>{item.description || "Aucune description."}</CardDescription>
                <p className="text-xs text-muted-foreground">{assignedPermissions.length} permission(s) attribuée(s)</p>
              </CardHeader>
              <CardContent>
                {assignedPermissions.length > 0 ? (
                  <ul className="space-y-3">
                    {assignedPermissions.map((permission) => (
                      <li key={permission.id} className="space-y-0.5">
                        <p className="text-sm font-medium">{permission.name}</p>
                        <p className="text-xs text-muted-foreground">{permission.code}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Aucune permission attribuée.</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Cette page est en consultation uniquement. La modification des rôles sera activée après la mise en place de permissions personnalisées isolées par entreprise et de contrôles serveur dédiés.
      </p>
    </div>
  );
}

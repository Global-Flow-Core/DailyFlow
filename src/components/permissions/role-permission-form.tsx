import { saveOrganizationRolePermissions } from "@/app/actions/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PermissionOption = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

type RolePermissionFormProps = {
  roleId: string;
  roleName: string;
  permissions: PermissionOption[];
  selectedPermissionIds: string[];
  isCustomized: boolean;
};

export function RolePermissionForm({
  roleId,
  roleName,
  permissions,
  selectedPermissionIds,
  isCustomized,
}: RolePermissionFormProps) {
  const selected = new Set(selectedPermissionIds);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{roleName}</CardTitle>
        <CardDescription>
          {isCustomized
            ? "Droits personnalisés pour cette entreprise."
            : "Profil standard actuellement hérité. Enregistrer créera une configuration propre à cette entreprise."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={saveOrganizationRolePermissions} className="space-y-4">
          <input type="hidden" name="roleId" value={roleId} />
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {permissions.map((permission) => (
              <label key={permission.id} className="flex items-start gap-2 rounded-lg border p-3 text-sm">
                <input
                  type="checkbox"
                  name="permissionIds"
                  value={permission.id}
                  defaultChecked={selected.has(permission.id)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block font-medium">{permission.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {permission.description ?? permission.code}
                  </span>
                  <span className="mt-1 block break-all font-mono text-[10px] text-muted-foreground">
                    {permission.code}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-xs text-muted-foreground">
              Les changements s&apos;appliquent aux membres de ce rôle dans cette entreprise uniquement.
            </p>
            <Button type="submit" size="sm">Enregistrer les droits</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

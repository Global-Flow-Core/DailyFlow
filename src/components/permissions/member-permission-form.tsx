"use client";

import { useMemo, useState } from "react";

import { saveOrganizationMemberPermissionOverrides } from "@/app/actions/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PermissionOption = { id: string; code: string; name: string; description: string | null };
type Override = { permission_id: string; effect: "grant" | "deny" };
type Props = {
  memberId: string;
  memberLabel: string;
  roleLabel: string;
  permissions: PermissionOption[];
  overrides: Override[];
};

const PROTECTED = new Set([
  "permissions.manage", "members.manage", "organization.manage", "locations.manage", "subscription.read", "subscription.manage",
]);

export function MemberPermissionForm({ memberId, memberLabel, roleLabel, permissions, overrides }: Props) {
  const initial = useMemo(() => new Map(overrides.map((item) => [item.permission_id, item.effect])), [overrides]);
  const [values, setValues] = useState<Record<string, "inherit" | "grant" | "deny">>(() =>
    Object.fromEntries(permissions.map((permission) => [
      permission.id,
      initial.get(permission.id) ?? "inherit",
    ])),
  );
  const [query, setQuery] = useState("");
  const filtered = permissions.filter((permission) => {
    const text = [permission.name, permission.code, permission.description ?? ""].join(" ").toLocaleLowerCase("fr");
    return text.includes(query.trim().toLocaleLowerCase("fr"));
  });
  const granted = Object.values(values).filter((value) => value === "grant").length;
  const denied = Object.values(values).filter((value) => value === "deny").length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{memberLabel}</CardTitle>
        <CardDescription>Grade : {roleLabel}. Les droits du grade restent la base ; les choix ci-dessous ne concernent que cette personne.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={saveOrganizationMemberPermissionOverrides} className="space-y-4">
          <input type="hidden" name="memberId" value={memberId} />
          {Object.entries(values).filter(([, effect]) => effect === "grant").map(([id]) =>
            <input key={id} type="hidden" name="grantPermissionIds" value={id} />
          )}
          {Object.entries(values).filter(([, effect]) => effect === "deny").map(([id]) =>
            <input key={id} type="hidden" name="denyPermissionIds" value={id} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher une permission…"
              aria-label="Rechercher une permission"
              className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
            />
            <p className="text-xs text-muted-foreground">{granted} autorisation(s) ajoutée(s) · {denied} retirée(s)</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {filtered.map((permission) => {
              const protectedPermission = PROTECTED.has(permission.code);
              return (
                <label key={permission.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{permission.name}</span>
                    <span className="block break-all text-[11px] text-muted-foreground">{permission.code}</span>
                    {protectedPermission ? <span className="block text-[10px] text-muted-foreground">Réservé au propriétaire</span> : null}
                  </span>
                  <select
                    aria-label={permission.name}
                    value={values[permission.id] ?? "inherit"}
                    disabled={protectedPermission}
                    onChange={(event) => setValues((current) => ({
                      ...current,
                      [permission.id]: event.target.value as "inherit" | "grant" | "deny",
                    }))}
                    className="h-9 shrink-0 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="inherit">Grade</option>
                    <option value="grant">Autoriser</option>
                    <option value="deny">Interdire</option>
                  </select>
                </label>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="max-w-xl text-xs text-muted-foreground">« Grade » rétablit le droit hérité. Les permissions d’administration fondamentales restent réservées au propriétaire.</p>
            <Button type="submit" size="sm">Enregistrer pour ce membre</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

"use client";

import { useTransition } from "react";
import { Building2 } from "lucide-react";

import { selectActiveOrganization } from "@/app/actions/organization";
import type { OrganizationSummary } from "@/lib/organizations";

export function OrganizationSwitcher({
  organizations,
  activeOrganizationId,
}: {
  organizations: OrganizationSummary[];
  activeOrganizationId: string;
}) {
  const [pending, startTransition] = useTransition();

  if (organizations.length < 2) {
    return (
      <div className="hidden max-w-48 items-center gap-2 truncate text-sm font-medium md:flex">
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{organizations[0]?.name}</span>
      </div>
    );
  }

  return (
    <form action={selectActiveOrganization} className="hidden min-w-0 items-center gap-2 md:flex">
      <Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <select
        aria-label="Entreprise active"
        name="organizationId"
        value={activeOrganizationId}
        disabled={pending}
        onChange={(event) => {
          const formData = new FormData();
          formData.set("organizationId", event.currentTarget.value);
          startTransition(() => selectActiveOrganization(formData));
        }}
        className="h-9 max-w-48 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {organizations.map((organization) => (
          <option key={organization.id} value={organization.id}>
            {organization.name}
          </option>
        ))}
      </select>
    </form>
  );
}

"use client";

import { useTransition } from "react";
import { MapPin } from "lucide-react";

import { selectActiveLocation } from "@/app/actions/location";
import type { LocationSummary } from "@/lib/organizations";

export function LocationSwitcher({
  locations,
  activeLocationId,
  compact = false,
}: {
  locations: LocationSummary[];
  activeLocationId?: string;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  if (locations.length === 0) {
    return null;
  }

  if (locations.length < 2) {
    return (
      <div
        className={
          compact
            ? "flex min-w-0 flex-1 items-center gap-1 truncate text-xs text-muted-foreground md:hidden"
            : "hidden max-w-44 items-center gap-2 truncate text-sm text-muted-foreground lg:flex"
        }
      >
        <MapPin className="size-4 shrink-0" />
        <span className="truncate">{locations[0]?.name}</span>
      </div>
    );
  }

  return (
    <form
      action={selectActiveLocation}
      className={
        compact
          ? "flex min-w-0 flex-1 items-center gap-1 md:hidden"
          : "hidden min-w-0 items-center gap-2 lg:flex"
      }
    >
      <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <select
        aria-label="Établissement actif"
        name="locationId"
        value={activeLocationId ?? locations[0].id}
        disabled={pending}
        onChange={(event) => {
          const formData = new FormData();
          formData.set("locationId", event.currentTarget.value);
          startTransition(() => selectActiveLocation(formData));
        }}
        className={
          compact
            ? "h-8 min-w-0 w-full rounded-md border border-input bg-card px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            : "h-9 max-w-44 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        }
      >
        {locations.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}{location.is_primary ? " · Principal" : ""}
          </option>
        ))}
      </select>
    </form>
  );
}

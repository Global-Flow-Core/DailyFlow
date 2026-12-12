import { updateLocation } from "@/app/actions/location";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LocationSummary } from "@/lib/organizations";

export function LocationEditForm({ location }: { location: LocationSummary & {
  address_line?: string | null;
  city?: string | null;
} }) {
  return (
    <details className="rounded-lg border px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Modifier cet établissement</summary>
      <form action={updateLocation} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="locationId" value={location.id} />
        <div className="space-y-2 sm:col-span-2">
          <label htmlFor={`location-name-${location.id}`} className="text-sm font-medium">Nom *</label>
          <Input id={`location-name-${location.id}`} name="name" defaultValue={location.name} minLength={2} maxLength={160} required />
        </div>
        <div className="space-y-2">
          <label htmlFor={`location-code-${location.id}`} className="text-sm font-medium">Code unique *</label>
          <Input id={`location-code-${location.id}`} name="code" defaultValue={location.code} pattern="[A-Za-z0-9_-]{2,32}" maxLength={32} required />
        </div>
        <div className="space-y-2">
          <label htmlFor={`location-city-${location.id}`} className="text-sm font-medium">Ville</label>
          <Input id={`location-city-${location.id}`} name="city" defaultValue={location.city ?? ""} maxLength={120} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <label htmlFor={`location-address-${location.id}`} className="text-sm font-medium">Adresse</label>
          <Input id={`location-address-${location.id}`} name="addressLine" defaultValue={location.address_line ?? ""} maxLength={240} />
        </div>
        <div className="sm:col-span-2"><Button type="submit">Enregistrer les modifications</Button></div>
      </form>
    </details>
  );
}

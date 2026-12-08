import { createLocation } from "@/app/actions/location";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LocationCreateForm() {
  return (
    <form action={createLocation} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <label htmlFor="name" className="text-sm font-medium">Nom de l&apos;établissement *</label>
        <Input id="name" name="name" placeholder="Ex. : Agence Cocody" minLength={2} maxLength={160} required />
      </div>
      <div className="space-y-2">
        <label htmlFor="code" className="text-sm font-medium">Code unique *</label>
        <Input id="code" name="code" placeholder="Ex. : COCODY" pattern="[A-Za-z0-9_-]{2,32}" maxLength={32} required />
      </div>
      <div className="space-y-2">
        <label htmlFor="city" className="text-sm font-medium">Ville</label>
        <Input id="city" name="city" placeholder="Ex. : Abidjan" maxLength={120} />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <label htmlFor="addressLine" className="text-sm font-medium">Adresse</label>
        <Input id="addressLine" name="addressLine" placeholder="Rue, quartier, repère…" maxLength={240} />
      </div>
      <div className="sm:col-span-2"><Button type="submit">Ajouter l&apos;établissement</Button></div>
    </form>
  );
}

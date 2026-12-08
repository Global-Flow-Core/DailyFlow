"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, LoaderCircle, MapPin } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

const countries = [
  { code: "CI", name: "Côte d'Ivoire", currency: "XOF", timezone: "Africa/Abidjan" },
  { code: "SN", name: "Sénégal", currency: "XOF", timezone: "Africa/Dakar" },
  { code: "CM", name: "Cameroun", currency: "XAF", timezone: "Africa/Douala" },
  { code: "GH", name: "Ghana", currency: "GHS", timezone: "Africa/Accra" },
  { code: "NG", name: "Nigeria", currency: "NGN", timezone: "Africa/Lagos" },
  { code: "KE", name: "Kenya", currency: "KES", timezone: "Africa/Nairobi" },
  { code: "FR", name: "France", currency: "EUR", timezone: "Europe/Paris" },
  { code: "US", name: "États-Unis", currency: "USD", timezone: "America/New_York" },
];

const currencies = ["XOF", "XAF", "NGN", "GHS", "KES", "USD", "EUR"];

export function OrganizationOnboardingForm() {
  const router = useRouter();
  const [countryCode, setCountryCode] = useState("CI");
  const [currency, setCurrency] = useState("XOF");
  const [timezone, setTimezone] = useState("Africa/Abidjan");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const form = new FormData(event.currentTarget);
    try {
      const supabase = createClient();
      const { error: createError } = await supabase.rpc(
        "create_organization_with_location",
        {
          p_organization_name: String(form.get("organizationName") ?? "").trim(),
          p_legal_name: String(form.get("legalName") ?? "").trim() || null,
          p_country_code: countryCode,
          p_base_currency: currency,
          p_timezone: timezone,
          p_location_name: String(form.get("locationName") ?? "").trim(),
          p_location_code: String(form.get("locationCode") ?? "").trim().toUpperCase(),
          p_address_line: String(form.get("addressLine") ?? "").trim() || null,
          p_city: String(form.get("city") ?? "").trim() || null,
        },
      );

      if (createError) {
        setError(
          createError.message.includes("Could not find the function")
            ? "Le service de création n'est pas encore activé. Réessayez un peu plus tard."
            : "La création n'a pas abouti. Vérifiez les informations puis réessayez.",
        );
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("La connexion au service est indisponible. Réessayez dans un instant.");
    } finally {
      setPending(false);
    }
  }

  function changeCountry(nextCode: string) {
    const country = countries.find((item) => item.code === nextCode);
    if (!country) return;
    setCountryCode(country.code);
    setCurrency(country.currency);
    setTimezone(country.timezone);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="size-5 text-primary" />
          <h2 className="font-semibold">Votre entreprise</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="organizationName" className="text-sm font-medium">Nom de l&apos;entreprise *</label>
            <Input id="organizationName" name="organizationName" placeholder="Ex. : Groupe Horizon" minLength={2} maxLength={160} required />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="legalName" className="text-sm font-medium">Raison sociale (facultatif)</label>
            <Input id="legalName" name="legalName" placeholder="Nom légal enregistré" maxLength={160} />
          </div>
          <div className="space-y-2">
            <label htmlFor="countryCode" className="text-sm font-medium">Pays *</label>
            <select id="countryCode" value={countryCode} onChange={(event) => changeCountry(event.target.value)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="currency" className="text-sm font-medium">Devise principale *</label>
            <select id="currency" value={currency} onChange={(event) => setCurrency(event.target.value)} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {currencies.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="timezone" className="text-sm font-medium">Fuseau horaire *</label>
            <Input id="timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)} required />
          </div>
        </div>
      </section>

      <div className="border-t" />

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="size-5 text-primary" />
          <h2 className="font-semibold">Premier établissement</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Il peut s&apos;agir de votre siège, magasin, agence ou point de vente. Vous pourrez en ajouter d&apos;autres ensuite.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="locationName" className="text-sm font-medium">Nom de l&apos;établissement *</label>
            <Input id="locationName" name="locationName" defaultValue="Siège principal" minLength={2} maxLength={160} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="locationCode" className="text-sm font-medium">Code *</label>
            <Input id="locationCode" name="locationCode" defaultValue="HQ" pattern="[A-Za-z0-9_-]{2,32}" maxLength={32} required />
          </div>
          <div className="space-y-2">
            <label htmlFor="city" className="text-sm font-medium">Ville</label>
            <Input id="city" name="city" placeholder="Ex. : Abidjan" maxLength={120} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="addressLine" className="text-sm font-medium">Adresse (facultatif)</label>
            <Input id="addressLine" name="addressLine" placeholder="Rue, quartier, repère…" maxLength={240} />
          </div>
        </div>
      </section>

      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
        {pending ? "Création en cours…" : "Créer mon espace DailyFlow"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Vos informations seront isolées dans l&apos;espace sécurisé de votre entreprise.
      </p>
    </form>
  );
}

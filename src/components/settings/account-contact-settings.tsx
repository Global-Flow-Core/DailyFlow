"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, LoaderCircle, Mail, Phone, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type ContactKind = "email" | "phone";

export function AccountContactSettings() {
  const [email, setEmail] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [pendingKind, setPendingKind] = useState<ContactKind | null>(null);
  const [codeKind, setCodeKind] = useState<ContactKind | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!active) return;
      if (authError || !data.user) {
        setError("Impossible de charger les coordonnées du compte. Reconnectez-vous.");
        return;
      }
      setEmail(data.user.email ?? null);
      setPhone(data.user.phone ?? null);
      setEmailVerified(Boolean(data.user.email_confirmed_at));
      setPhoneVerified(Boolean(data.user.phone_confirmed_at));
    });
    return () => { active = false; };
  }, []);

  async function requestChange(kind: ContactKind, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      if (kind === "email") {
        const nextEmail = emailInput.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          setError("Saisissez une adresse e-mail valide.");
          return;
        }
        const { error: updateError } = await supabase.auth.updateUser({ email: nextEmail });
        if (updateError) throw updateError;
        setPendingKind("email");
        setCodeKind("email");
        setCode("");
        setNotice("Un code ou un lien de confirmation vient d'être envoyé à cette adresse. Votre adresse actuelle reste active jusqu'à validation.");
      } else {
        const nextPhone = phoneInput.trim();
        if (!/^\+[1-9]\d{7,14}$/.test(nextPhone)) {
          setError("Saisissez le numéro au format international, par exemple +2250700000000.");
          return;
        }
        const { error: updateError } = await supabase.auth.updateUser({ phone: nextPhone });
        if (updateError) throw updateError;
        setPendingKind("phone");
        setCodeKind("phone");
        setCode("");
        setNotice("Un code de vérification a été envoyé par SMS. Le numéro ne sera associé au compte qu'après validation.");
      }
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message.toLowerCase() : "";
      if (detail.includes("already") || detail.includes("registered") || detail.includes("exists")) {
        setError("Cette coordonnée est déjà associée à un autre compte. Connectez-vous à ce compte ou contactez l'assistance pour éviter de créer un doublon.");
      } else if (detail.includes("sms") || detail.includes("phone provider") || detail.includes("not enabled")) {
        setError("La vérification par SMS n'est pas encore configurée sur DailyFlow. Votre numéro actuel n'a pas été modifié.");
      } else {
        setError("La demande n'a pas abouti. Vérifiez les informations puis réessayez.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function verifyChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingKind) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Saisissez le code à 6 chiffres.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { error: verifyError } = pendingKind === "email"
        ? await supabase.auth.verifyOtp({ email: emailInput.trim().toLowerCase(), token: code.trim(), type: "email_change" })
        : await supabase.auth.verifyOtp({ phone: phoneInput.trim(), token: code.trim(), type: "phone_change" });
      if (verifyError) throw verifyError;
      const { data } = await supabase.auth.getUser();
      setEmail(data.user?.email ?? null);
      setPhone(data.user?.phone ?? null);
      setEmailVerified(Boolean(data.user?.email_confirmed_at));
      setPhoneVerified(Boolean(data.user?.phone_confirmed_at));
      setPendingKind(null);
      setCodeKind(null);
      setCode("");
      setNotice(pendingKind === "email" ? "Adresse e-mail associée et vérifiée avec succès." : "Numéro de téléphone associé et vérifié avec succès.");
    } catch {
      setError("Code incorrect ou expiré. Demandez une nouvelle vérification.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><Mail className="size-4 text-primary" /> Adresse e-mail</div>
          <p className="mt-2 break-all text-sm">{email ?? "Aucune adresse associée"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{email ? emailVerified ? "Adresse vérifiée" : "Adresse non confirmée" : "Vous pourrez en ajouter une plus tard."}</p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><Phone className="size-4 text-primary" /> Téléphone</div>
          <p className="mt-2 text-sm">{phone ?? "Aucun numéro associé"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{phone ? phoneVerified ? "Numéro vérifié" : "Numéro non confirmé" : "Vous pourrez en ajouter un plus tard."}</p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <form onSubmit={(event) => requestChange("email", event)} className="space-y-3">
          <label htmlFor="account-email" className="block text-sm font-medium">Associer une adresse e-mail</label>
          <Input id="account-email" type="email" autoComplete="email" placeholder="vous@exemple.com" value={emailInput} onChange={(event) => setEmailInput(event.target.value)} required />
          <Button type="submit" variant="outline" disabled={busy || !emailInput.trim()}>Vérifier l&apos;e-mail</Button>
        </form>
        <form onSubmit={(event) => requestChange("phone", event)} className="space-y-3">
          <label htmlFor="account-phone" className="block text-sm font-medium">Associer un numéro</label>
          <Input id="account-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+2250700000000" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} required />
          <p className="text-xs text-muted-foreground">Format international avec indicatif du pays.</p>
          <Button type="submit" variant="outline" disabled={busy || !phoneInput.trim()}>Vérifier le numéro</Button>
        </form>
      </div>

      {codeKind ? (
        <form onSubmit={verifyChange} className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
          <label htmlFor="contact-code" className="block text-sm font-medium">Code de confirmation {codeKind === "email" ? "reçu par e-mail" : "reçu par SMS"}</label>
          <Input id="contact-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} placeholder="123456" value={code} onChange={(event) => setCode(event.target.value)} required />
          <Button type="submit" disabled={busy || code.trim().length !== 6}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} Confirmer l&apos;association</Button>
        </form>
      ) : null}

      {error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm leading-6"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />{notice}</p> : null}
      <p className="text-xs leading-5 text-muted-foreground">L&apos;e-mail et le téléphone sont deux moyens d&apos;accéder au même compte. Une coordonnée ne peut pas être rattachée à deux comptes différents. La validation est obligatoire avant toute association.</p>
    </section>
  );
}

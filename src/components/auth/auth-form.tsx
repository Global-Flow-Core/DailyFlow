"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft, LoaderCircle, LockKeyhole, Mail, Phone } from "lucide-react";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";
type IdentifierMethod = "email" | "phone";

const content: Record<AuthMode, { title: string; description: string; submit: string }> = {
  login: {
    title: "Bon retour parmi nous",
    description: "Connectez-vous pour retrouver l&apos;espace de votre entreprise.",
    submit: "Se connecter",
  },
  signup: {
    title: "Créez votre compte",
    description: "Commencez à organiser votre activité avec DailyFlow.",
    submit: "Créer mon compte",
  },
  "forgot-password": {
    title: "Mot de passe oublié ?",
    description: "Nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    submit: "Envoyer le lien",
  },
  "reset-password": {
    title: "Choisissez un nouveau mot de passe",
    description: "Utilisez un mot de passe solide que vous n'utilisez pas ailleurs.",
    submit: "Mettre à jour le mot de passe",
  },
};

function readableError(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("invalid login credentials")) return "Adresse e-mail, numéro ou mot de passe incorrect.";
  if (normalized.includes("email not confirmed")) return "Confirmez votre adresse e-mail avant de vous connecter.";
  if (normalized.includes("user already registered")) return "Un compte existe déjà avec cette adresse ou ce numéro.";
  if (normalized.includes("phone") && (normalized.includes("disabled") || normalized.includes("not enabled"))) {
    return "La connexion par téléphone n&apos;est pas encore activée sur DailyFlow.";
  }
  if (normalized.includes("sms") || normalized.includes("phone provider")) {
    return "L'envoi des SMS n&apos;est pas encore configuré. Réessayez plus tard ou utilisez votre e-mail.";
  }
  if (normalized.includes("token") || normalized.includes("otp")) return "Le code est incorrect ou expiré. Demandez un nouveau code.";
  if (normalized.includes("password")) return "Le mot de passe ne respecte pas les conditions demandées.";
  return "Une erreur est survenue. Réessayez dans un instant.";
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [accountType, setAccountType] = useState<"employer" | "employee">("employer");
  const [identifierMethod, setIdentifierMethod] = useState<IdentifierMethod>("email");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const copy = content[mode];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("confirmation") ?? "");
    const fullName = String(formData.get("fullName") ?? "").trim();
    const phoneValue = phone.trim();
    const otp = String(formData.get("otp") ?? "").trim();

    try {
      const supabase = createClient();

      if ((mode === "login" || mode === "signup") && identifierMethod === "phone") {
        if (!/^\+[1-9]\d{7,14}$/.test(phoneValue)) {
          setError("Saisissez le numéro au format international, par exemple +2250700000000.");
          return;
        }

        if (otpSent) {
          if (!/^\d{6}$/.test(otp)) {
            setError("Saisissez le code de vérification à 6 chiffres.");
            return;
          }
          const { error: verifyError } = await supabase.auth.verifyOtp({
            phone: phoneValue,
            token: otp,
            type: "sms",
          });
          if (verifyError) throw verifyError;
          router.replace(mode === "signup" && accountType === "employee" ? "/onboarding" : "/dashboard");
          router.refresh();
          return;
        }

        const { error: otpError } = await supabase.auth.signInWithOtp({
          phone: phoneValue,
          options: {
            shouldCreateUser: mode === "signup",
            ...(mode === "signup" ? { data: { full_name: fullName, account_type: accountType } } : {}),
          },
        });
        if (otpError) throw otpError;
        setOtpSent(true);
        setMessage(`Un code de vérification a été envoyé au ${phoneValue}. Il est nécessaire pour confirmer votre numéro.`);
        return;
      }

      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      if (mode === "signup") {
        if (password.length < 8) {
          setError("Le mot de passe doit contenir au moins 8 caractères.");
          return;
        }
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, account_type: accountType },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          },
        });
        if (authError) throw authError;
        if (data.session) {
          router.replace(accountType === "employee" ? "/onboarding" : "/dashboard");
          router.refresh();
          return;
        }
        setMessage(
          accountType === "employer"
            ? "Votre compte employeur est créé. Consultez votre boîte e-mail pour confirmer votre adresse, puis configurez votre entreprise."
            : "Votre compte employé est créé. Confirmez votre adresse e-mail. Pour rejoindre votre entreprise, vous devrez être invité par votre employeur.",
        );
        return;
      }

      if (mode === "forgot-password") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (authError) throw authError;
        setMessage("Si cette adresse correspond à un compte, un lien de réinitialisation vous sera envoyé.");
        return;
      }

      if (password.length < 8) {
        setError("Le mot de passe doit contenir au moins 8 caractères.");
        return;
      }
      if (password !== confirmation) {
        setError("Les deux mots de passe ne correspondent pas.");
        return;
      }
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) throw authError;
      router.replace("/login?password-updated=1");
      router.refresh();
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "";
      setError(detail.includes("pas encore configurée") ? detail : readableError(detail));
    } finally {
      setPending(false);
    }
  }

  const canChooseMethod = mode === "login" || mode === "signup";
  const usePhone = canChooseMethod && identifierMethod === "phone";

  return (
    <section className="mx-auto w-full max-w-md space-y-8 rounded-2xl border border-border/70 bg-card/95 p-6 shadow-xl shadow-primary/5 backdrop-blur-sm sm:p-8">
      <div className="flex justify-center"><Brand /></div>

      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{copy.title}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{copy.description}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "signup" && !otpSent ? (
          <>
            <div className="space-y-2">
              <label htmlFor="fullName" className="text-sm font-medium">Nom complet</label>
              <Input id="fullName" name="fullName" autoComplete="name" placeholder="Votre nom" required maxLength={120} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Type de compte</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className={"cursor-pointer rounded-xl border p-3 text-sm transition-colors " + (accountType === "employer" ? "border-primary bg-primary/5" : "border-border")}>
                  <input type="radio" name="accountType" value="employer" checked={accountType === "employer"} onChange={() => setAccountType("employer")} className="sr-only" />
                  <span className="block font-semibold">Employeur</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Créer et gérer une entreprise</span>
                </label>
                <label className={"cursor-pointer rounded-xl border p-3 text-sm transition-colors " + (accountType === "employee" ? "border-primary bg-primary/5" : "border-border")}>
                  <input type="radio" name="accountType" value="employee" checked={accountType === "employee"} onChange={() => setAccountType("employee")} className="sr-only" />
                  <span className="block font-semibold">Employé</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Rejoindre une entreprise</span>
                </label>
              </div>
              {accountType === "employee" ? <p className="text-xs leading-5 text-muted-foreground">Votre employeur devra vous envoyer une invitation. Un compte employé ne peut pas créer l&apos;espace de l&apos;entreprise.</p> : null}
            </fieldset>
          </>
        ) : null}

        {canChooseMethod ? (
          <div className="grid grid-cols-2 rounded-xl bg-muted p-1">
            <button type="button" onClick={() => { setIdentifierMethod("email"); setOtpSent(false); setError(""); setMessage(""); }} aria-pressed={identifierMethod === "email"} className={"flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition " + (identifierMethod === "email" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
              <Mail className="size-4" aria-hidden="true" /> E-mail
            </button>
            <button type="button" onClick={() => { setIdentifierMethod("phone"); setOtpSent(false); setError(""); setMessage(""); }} aria-pressed={identifierMethod === "phone"} className={"flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition " + (identifierMethod === "phone" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>
              <Phone className="size-4" aria-hidden="true" /> Téléphone
            </button>
          </div>
        ) : null}

        {usePhone ? (
          <>
            <div className="space-y-2">
              <label htmlFor="phone" className="text-sm font-medium">Numéro de téléphone</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="+2250700000000" className="pl-9" value={phone} onChange={(event) => setPhone(event.target.value)} required disabled={otpSent} />
              </div>
              <p className="text-xs text-muted-foreground">Utilisez le format international avec le préfixe du pays, par exemple +225 pour la Côte d&apos;Ivoire.</p>
            </div>
            {otpSent ? (
              <div className="space-y-2">
                <label htmlFor="otp" className="text-sm font-medium">Code reçu par SMS</label>
                <Input id="otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} placeholder="123456" required />
                <button type="button" onClick={() => { setOtpSent(false); setMessage(""); setError(""); }} className="text-sm font-medium text-primary hover:underline">Modifier le numéro</button>
              </div>
            ) : null}
            <p className="text-xs leading-5 text-muted-foreground">La connexion par téléphone nécessite l&apos;activation du fournisseur SMS dans Supabase. Aucun e-mail n&apos;est demandé pour cette méthode.</p>
          </>
        ) : mode !== "reset-password" ? (
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">Adresse e-mail</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="email" name="email" type="email" autoComplete="email" placeholder="vous@entreprise.com" className="pl-9" required />
            </div>
          </div>
        ) : null}

        {(!usePhone && mode !== "forgot-password") || (mode === "signup" && identifierMethod === "email") ? (
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">{mode === "reset-password" ? "Nouveau mot de passe" : "Mot de passe"}</label>
            <div className="relative">
              <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} placeholder="8 caractères minimum" className="pl-9" required />
            </div>
          </div>
        ) : null}

        {mode === "reset-password" ? (
          <div className="space-y-2">
            <label htmlFor="confirmation" className="text-sm font-medium">Confirmer le nouveau mot de passe</label>
            <Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} placeholder="Répétez le mot de passe" required />
          </div>
        ) : null}

        {mode === "login" && !usePhone ? (
          <div className="flex justify-end">
            <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">Mot de passe oublié ?</Link>
          </div>
        ) : null}

        {error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        {message ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-3 text-sm leading-6">{message}</p> : null}

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {pending ? "Veuillez patienter…" : usePhone && otpSent ? "Vérifier le code" : usePhone ? "Recevoir un code SMS" : copy.submit}
        </Button>
      </form>

      <div className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>Vous n&apos;avez pas de compte ? <Link href="/signup" className="font-medium text-primary hover:underline">Créer un compte</Link></>
        ) : mode === "signup" ? (
          <>Vous avez déjà un compte ? <Link href="/login" className="font-medium text-primary hover:underline">Se connecter</Link></>
        ) : (
          <Link href="/login" className="inline-flex items-center gap-2 font-medium text-primary hover:underline"><ArrowLeft className="size-4" /> Retour à la connexion</Link>
        )}
      </div>
    </section>
  );
}

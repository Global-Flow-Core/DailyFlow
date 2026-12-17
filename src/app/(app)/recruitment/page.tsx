import type { Metadata } from "next";
import { BriefcaseBusiness, Users } from "lucide-react";

import { createRecruitmentApplication, createRecruitmentJob, updateRecruitmentApplicationStage, updateRecruitmentJobStatus } from "@/app/actions/recruitment-contracts";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Recrutement" };

type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };
const jobStatus: Record<string, string> = { draft: "Brouillon", open: "Ouvert", closed: "Clôturé" };
const stageLabels: Record<string, string> = { applied: "Reçue", screening: "Présélection", interview: "Entretien", offer: "Offre", hired: "Recruté", rejected: "Refusé" };
const contractLabels: Record<string, string> = { permanent: "CDI", fixed_term: "CDD", temporary: "Temporaire", intern: "Stage", contractor: "Prestataire" };

export default async function RecruitmentPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("recruitment");
  const context = await getActiveBusinessContext();
  const params = searchParams ? await searchParams : {};
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManage = permissions.has("recruitment.manage");
  const canViewSharedCareerProfiles = permissions.has("career.employer.read");

  const [jobsResult, applicationsResult, sharedProfilesResult] = await Promise.all([
    context.supabase.from("recruitment_jobs")
      .select("id,location_id,title,department,employment_type,description,status,closing_date,created_at")
      .eq("organization_id", context.activeOrganization.id).order("created_at", { ascending: false }).limit(100),
    context.supabase.from("recruitment_applications")
      .select("id,job_id,location_id,candidate_name,candidate_email,candidate_phone,stage,notes,created_at")
      .eq("organization_id", context.activeOrganization.id).order("created_at", { ascending: false }).limit(200),
    canViewSharedCareerProfiles
      ? context.supabase.from("employee_career_history")
          .select("id,employee_user_id,employee_display_name,organization_id,organization_name,location_name,job_title,department,employment_type,start_date,end_date,summary")
          .neq("organization_id", context.activeOrganization.id)
          .order("start_date", { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (jobsResult.error || applicationsResult.error || sharedProfilesResult.error) throw new Error("Impossible de charger les recrutements.");

  const jobs = jobsResult.data ?? [];
  const applications = applicationsResult.data ?? [];
  const sharedProfiles = sharedProfilesResult.data ?? [];
  const locationById = new Map(context.locations.map((location) => [location.id, location]));

  return (
    <div className="space-y-6">
      <PageHeader title="Recrutement" description="Publiez des postes internes et suivez les candidatures de la réception à l&apos;embauche." badge={<Badge variant="info">Phase 4 — RH</Badge>} />
      {params.success ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Opération enregistrée avec succès.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{params.error === "forbidden" ? "Votre rôle ne permet pas cette opération." : "Impossible d'enregistrer cette opération. Vérifiez les champs et les droits."}</p> : null}

      {canManage ? <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><BriefcaseBusiness className="size-5" /> Créer une offre de poste</CardTitle><CardDescription>Les offres restent internes à votre entreprise et à l&apos;établissement sélectionné.</CardDescription></CardHeader>
        <CardContent>
          <form action={createRecruitmentJob} className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">Établissement
              <select name="location_id" required defaultValue={context.activeLocation?.id ?? context.locations[0]?.id ?? ""} className="h-10 rounded-md border border-input bg-card px-3 text-sm">{context.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Intitulé du poste<Input name="title" required maxLength={160} placeholder="Ex. Responsable commercial" /></label>
            <label className="grid gap-1.5 text-sm font-medium">Département<Input name="department" maxLength={120} /></label>
            <label className="grid gap-1.5 text-sm font-medium">Type de contrat
              <select name="employment_type" defaultValue="permanent" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="permanent">CDI</option><option value="fixed_term">CDD</option><option value="temporary">Temporaire</option><option value="intern">Stage</option><option value="contractor">Prestataire</option></select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Date limite (facultative)<Input name="closing_date" type="date" /></label>
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Description et compétences attendues<textarea name="description" required maxLength={5000} rows={4} className="rounded-md border border-input bg-card p-3 text-sm" /></label>
            <div className="sm:col-span-2"><Button type="submit">Créer l&apos;offre</Button></div>
          </form>
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle>Offres de recrutement</CardTitle><CardDescription>{jobs.length} offre(s) dans les établissements accessibles.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {jobs.length === 0 ? <p className="text-sm text-muted-foreground">Aucune offre de poste enregistrée.</p> : jobs.map((job) => {
            const location = locationById.get(job.location_id);
            const jobApplications = applications.filter((application) => application.job_id === job.id);
            return <div key={job.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{job.title}</p><p className="text-sm text-muted-foreground">{location?.name ?? "Établissement"} · {job.department ?? "Sans département"} · {contractLabels[job.employment_type] ?? job.employment_type}</p></div><Badge variant={job.status === "open" ? "success" : "outline"}>{jobStatus[job.status] ?? job.status}</Badge></div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{job.description}</p>
              {job.closing_date ? <p className="mt-2 text-xs text-muted-foreground">Clôture prévue : {job.closing_date}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">{jobApplications.length} candidature(s)</p>
              {canManage ? <form action={updateRecruitmentJobStatus} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="job_id" value={job.id} /><label className="grid gap-1 text-xs font-medium">Statut<select name="status" defaultValue={job.status} className="h-9 rounded-md border border-input bg-card px-2 text-sm"><option value="draft">Brouillon</option><option value="open">Ouvrir</option><option value="closed">Clôturer</option></select></label><Button type="submit" size="sm" variant="outline">Mettre à jour</Button></form> : null}
              {canManage && job.status === "open" ? <details className="mt-3 rounded-lg bg-muted/40 p-3"><summary className="cursor-pointer text-sm font-medium">Ajouter une candidature</summary><form action={createRecruitmentApplication} className="mt-3 grid gap-2 sm:grid-cols-2"><input type="hidden" name="job_id" value={job.id} /><label className="grid gap-1 text-xs font-medium">Nom du candidat<Input name="candidate_name" required maxLength={160} /></label><label className="grid gap-1 text-xs font-medium">Adresse e-mail<Input name="candidate_email" type="email" required maxLength={254} /></label><label className="grid gap-1 text-xs font-medium">Téléphone<Input name="candidate_phone" maxLength={40} /></label><label className="grid gap-1 text-xs font-medium sm:col-span-2">Notes initiales<textarea name="notes" maxLength={3000} rows={2} className="rounded-md border border-input bg-card p-3 text-sm" /></label><div className="sm:col-span-2"><Button type="submit" size="sm">Enregistrer le candidat</Button></div></form></details> : null}
            </div>;
          })}
        </CardContent>
      </Card>

      {canViewSharedCareerProfiles ? <Card>
        <CardHeader><CardTitle>Profils professionnels partagés</CardTitle><CardDescription>Ces candidats ont volontairement autorisé votre entreprise à consulter leur parcours. Seuls les profils dont le partage est actif et non expiré apparaissent ici.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {sharedProfiles.length === 0 ? <p className="text-sm text-muted-foreground">Aucun profil professionnel partagé avec votre entreprise pour le moment.</p> : sharedProfiles.map((profile) => <div key={profile.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{profile.employee_display_name}</p><p className="text-sm text-muted-foreground">{profile.job_title} · {profile.organization_name} · {profile.location_name}</p></div><Badge variant="outline">{contractLabels[profile.employment_type] ?? profile.employment_type}</Badge></div>
            <p className="mt-2 text-xs text-muted-foreground">{profile.start_date} → {profile.end_date ?? "En cours"}{profile.department ? " · " + profile.department : ""}</p>
            {profile.summary ? <p className="mt-2 whitespace-pre-wrap text-sm">{profile.summary}</p> : null}
          </div>)}
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Users className="size-5" /> Candidatures</CardTitle><CardDescription>Suivi du parcours de chaque candidat.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {applications.length === 0 ? <p className="text-sm text-muted-foreground">Aucune candidature reçue.</p> : applications.map((application) => {
            const job = jobs.find((item) => item.id === application.job_id);
            return <div key={application.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-medium">{application.candidate_name}</p><p className="text-xs text-muted-foreground">{application.candidate_email}{application.candidate_phone ? " · " + application.candidate_phone : ""}</p><p className="mt-1 text-xs text-muted-foreground">{job?.title ?? "Poste archivé"}</p></div><Badge variant={application.stage === "hired" ? "success" : application.stage === "rejected" ? "destructive" : "outline"}>{stageLabels[application.stage] ?? application.stage}</Badge></div>
              {application.notes ? <p className="mt-2 whitespace-pre-wrap text-sm">{application.notes}</p> : null}
              {canManage ? <form action={updateRecruitmentApplicationStage} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="application_id" value={application.id} /><label className="grid gap-1 text-xs font-medium">Étape<select name="stage" defaultValue={application.stage} className="h-9 rounded-md border border-input bg-card px-2 text-sm"><option value="applied">Reçue</option><option value="screening">Présélection</option><option value="interview">Entretien</option><option value="offer">Offre</option><option value="hired">Recruté</option><option value="rejected">Refusé</option></select></label><Button type="submit" size="sm" variant="outline">Enregistrer l&apos;étape</Button></form> : null}
            </div>;
          })}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Les coordonnées des candidats sont réservées aux responsables RH autorisés et ne sont jamais visibles dans les comptes employés.</p>
    </div>
  );
}

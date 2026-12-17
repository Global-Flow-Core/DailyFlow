import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, ClipboardList, Clock3, Star, Users } from "lucide-react";

import { createEmployeePerformanceReview, linkEmployeeAccount, reviewEmployeeLeave } from "@/app/actions/hr-operations";
import { createCareerHistory } from "@/app/actions/career";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Gestion RH" };

const leaveTypes: Record<string, string> = {
  annual: "Congé annuel", sick: "Congé maladie", unpaid: "Congé sans solde",
  parental: "Congé parental", exceptional: "Congé exceptionnel", other: "Autre",
};

export default async function HrManagementPage() {
  await requireModuleReadPermission("hr");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const canManageHr = permissions.has("hr.manage");
  const canReviewLeaves = permissions.has("leaves.manage");
  const canCreateReviews = permissions.has("reviews.manage");
  const canManageCareer = permissions.has("career.manage");
  const canViewSharedCareer = canManageCareer || permissions.has("career.employer.read");

  const [employeesResult, leavesResult, attendanceResult, assignmentsResult, membersResult] = await Promise.all([
    context.supabase.from("employees")
      .select("id,employee_number,first_name,last_name,status,user_id")
      .eq("organization_id", context.activeOrganization.id).order("last_name").limit(200),
    context.supabase.from("employee_leave_requests")
      .select("id,employee_id,location_id,leave_type,start_date,end_date,reason,status,created_at")
      .eq("organization_id", context.activeOrganization.id).eq("status", "pending")
      .order("created_at", { ascending: true }).limit(100),
    context.supabase.from("employee_attendance")
      .select("id,employee_id,location_id,work_date,check_in_at,check_out_at,status")
      .eq("organization_id", context.activeOrganization.id)
      .order("work_date", { ascending: false }).limit(100),
    context.supabase.from("employee_locations")
      .select("employee_id,location_id,is_primary")
      .eq("organization_id", context.activeOrganization.id),
    context.supabase.from("organization_members")
      .select("user_id,role_id,status")
      .eq("organization_id", context.activeOrganization.id).eq("status", "active"),
  ]);

  if (employeesResult.error || leavesResult.error || attendanceResult.error || assignmentsResult.error || membersResult.error) {
    throw new Error("Impossible de charger le suivi RH.");
  }

  const sharedCareerResult = canViewSharedCareer
    ? await context.supabase.from("employee_career_history")
      .select("id,employee_user_id,employee_display_name,organization_name,location_name,job_title,department,employment_type,start_date,end_date,summary")
      .order("start_date", { ascending: false }).limit(200)
    : null;
  if (sharedCareerResult?.error) throw new Error("Impossible de charger les parcours professionnels partagés.");

  const employees = employeesResult.data ?? [];
  const sharedCareerEntries = sharedCareerResult?.data ?? [];
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const locationById = new Map(context.locations.map((location) => [location.id, location]));
  const assignmentsByEmployee = new Map<string, { id: string; name: string; primary: boolean }[]>();
  for (const assignment of assignmentsResult.data ?? []) {
    const location = locationById.get(assignment.location_id);
    if (!location) continue;
    const list = assignmentsByEmployee.get(assignment.employee_id) ?? [];
    list.push({ id: location.id, name: location.name, primary: assignment.is_primary });
    assignmentsByEmployee.set(assignment.employee_id, list);
  }
  const unlinkedEmployees = employees.filter((employee) => !employee.user_id && employee.status !== "terminated");
  const availableMembers = membersResult.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Gestion RH" description="Suivez les présences, traitez les demandes de congés et évaluez les collaborateurs." badge={<Badge variant="info">Phase 4 — Ressources humaines</Badge>} />
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/employees"><Users className="mr-2 size-4" /> Annuaire des employés</Link></Button><Button asChild variant="outline"><Link href="/myhr"><ClipboardList className="mr-2 size-4" /> Mon espace RH</Link></Button><Button asChild variant="outline"><Link href="/career">Carrière / Talent</Link></Button><Button asChild variant="outline"><Link href="/recruitment">Recrutement</Link></Button><Button asChild variant="outline"><Link href="/contracts">Contrats</Link></Button></div>

      {canManageHr ? <Card>
        <CardHeader><CardTitle>Associer les comptes DailyFlow</CardTitle><CardDescription>Reliez chaque fiche RH au compte membre correspondant pour activer son espace personnel.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {unlinkedEmployees.length === 0 ? <p className="text-sm text-muted-foreground">Toutes les fiches actives sont associées à un compte, ou aucune fiche n&apos;est à relier.</p> :
            unlinkedEmployees.map((employee) => <form key={employee.id} action={linkEmployeeAccount} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <input type="hidden" name="employee_id" value={employee.id} />
              <div><p className="text-sm font-medium">{employee.first_name} {employee.last_name}</p><p className="text-xs text-muted-foreground">{employee.employee_number}</p></div>
              <label className="grid gap-1 text-xs font-medium">Compte membre
                <select name="user_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="" disabled>Choisir un compte actif</option>
                  {availableMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.user_id.slice(0, 8)}…</option>)}
                </select>
              </label>
              <Button type="submit" size="sm">Associer</Button>
            </form>)}
          <p className="text-xs text-muted-foreground">Un compte ne peut être associé qu&apos;à une seule fiche employé dans cette entreprise. Le lien n&apos;accorde pas de droits financiers ni de droits de gestion.</p>
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarCheck className="size-5" /> Demandes de congés en attente</CardTitle><CardDescription>{(leavesResult.data ?? []).length} demande(s) à traiter.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {(leavesResult.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande en attente.</p> :
            (leavesResult.data ?? []).map((leave) => {
              const employee = employeeById.get(leave.employee_id);
              const location = locationById.get(leave.location_id);
              return <div key={leave.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{employee ? employee.first_name + " " + employee.last_name : "Employé"}</p><p className="text-xs text-muted-foreground">{leaveTypes[leave.leave_type] ?? leave.leave_type} · {location?.name ?? "Établissement"}</p></div><Badge variant="outline">En attente</Badge></div>
                <p className="mt-2 text-sm">{leave.start_date} → {leave.end_date}</p>{leave.reason ? <p className="mt-1 text-sm text-muted-foreground">{leave.reason}</p> : null}
                {canReviewLeaves ? <form action={reviewEmployeeLeave} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                  <input type="hidden" name="request_id" value={leave.id} />
                  <label className="grid gap-1 text-xs font-medium">Note de décision (facultatif)<Input name="review_note" maxLength={1000} /></label>
                  <button name="decision" value="approved" type="submit" className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">Approuver</button>
                  <button name="decision" value="rejected" type="submit" className="inline-flex h-9 items-center justify-center rounded-md border border-destructive/40 px-3 text-sm font-medium text-destructive">Refuser</button>
                </form> : <p className="mt-3 text-xs text-muted-foreground">Vous pouvez consulter cette demande, mais pas la traiter.</p>}
              </div>;
            })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="size-5" /> Présences récentes</CardTitle><CardDescription>Pointages des établissements auxquels vous avez accès.</CardDescription></CardHeader>
        <CardContent>
          {(attendanceResult.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucun pointage enregistré.</p> :
            <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="px-3 py-2">Employé</th><th className="px-3 py-2">Établissement</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Arrivée</th><th className="px-3 py-2">Départ</th></tr></thead><tbody className="divide-y">{(attendanceResult.data ?? []).map((item) => { const employee=employeeById.get(item.employee_id); const location=locationById.get(item.location_id); return <tr key={item.id}><td className="px-3 py-2">{employee ? employee.first_name+" "+employee.last_name : "Employé"}</td><td className="px-3 py-2">{location?.name ?? "—"}</td><td className="px-3 py-2">{item.work_date}</td><td className="px-3 py-2">{item.check_in_at ? new Date(item.check_in_at).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "—"}</td><td className="px-3 py-2">{item.check_out_at ? new Date(item.check_out_at).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "En cours"}</td></tr>; })}</tbody></table></div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Star className="size-5" /> Évaluations professionnelles</CardTitle><CardDescription>Consignez les points forts et les axes de progression de chaque collaborateur.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {canCreateReviews ? employees.filter((employee) => employee.status !== "terminated").map((employee) => {
            const locations = assignmentsByEmployee.get(employee.id) ?? [];
            return <details key={employee.id} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{employee.first_name} {employee.last_name} · {employee.employee_number}</summary>
              <form action={createEmployeePerformanceReview} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="employee_id" value={employee.id} />
                <label className="grid gap-1 text-xs font-medium">Établissement
                  <select name="location_id" required defaultValue={locations.find((location) => location.primary)?.id ?? locations[0]?.id ?? ""} className="h-10 rounded-md border border-input bg-card px-3 text-sm">{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>
                </label>
                <label className="grid gap-1 text-xs font-medium">Note globale
                  <select name="overall_rating" defaultValue="3" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="1">1 — Insuffisant</option><option value="2">2 — À améliorer</option><option value="3">3 — Satisfaisant</option><option value="4">4 — Très bien</option><option value="5">5 — Excellent</option></select>
                </label>
                <label className="grid gap-1 text-xs font-medium">Début de période<Input name="period_start" type="date" required /></label>
                <label className="grid gap-1 text-xs font-medium">Fin de période<Input name="period_end" type="date" required /></label>
                <label className="grid gap-1 text-xs font-medium sm:col-span-2">Points forts<textarea name="strengths" required maxLength={3000} rows={3} className="rounded-md border border-input bg-card p-3 text-sm" /></label>
                <label className="grid gap-1 text-xs font-medium sm:col-span-2">Axes d&apos;amélioration<textarea name="improvement_areas" required maxLength={3000} rows={3} className="rounded-md border border-input bg-card p-3 text-sm" /></label>
                <label className="grid gap-1 text-xs font-medium sm:col-span-2">Commentaire du responsable<textarea name="manager_comments" maxLength={3000} rows={2} className="rounded-md border border-input bg-card p-3 text-sm" /></label>
                <div className="sm:col-span-2"><Button type="submit">Enregistrer l&apos;évaluation</Button></div>
              </form>
            </details>;
          }) : <p className="text-sm text-muted-foreground">Votre rôle ne permet pas de créer des évaluations.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Historique professionnel vérifié</CardTitle><CardDescription>Ajoutez une expérience au dossier d&apos;un employé. Elle ne sera partagée avec un futur employeur qu&apos;après son autorisation.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {canManageCareer ? employees.filter((employee) => employee.user_id).map((employee) => {
            const locations = assignmentsByEmployee.get(employee.id) ?? [];
            return <details key={employee.id} className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{employee.first_name} {employee.last_name} · {employee.employee_number}</summary>
              <form action={createCareerHistory} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="employee_id" value={employee.id} />
                <label className="grid gap-1 text-xs font-medium">Établissement
                  <select name="location_id" required defaultValue={locations.find((location) => location.primary)?.id ?? locations[0]?.id ?? ""} className="h-10 rounded-md border border-input bg-card px-3 text-sm">{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>
                </label>
                <label className="grid gap-1 text-xs font-medium">Intitulé du poste<Input name="job_title" required maxLength={160} /></label>
                <label className="grid gap-1 text-xs font-medium">Département<Input name="department" maxLength={120} /></label>
                <label className="grid gap-1 text-xs font-medium">Type de contrat
                  <select name="employment_type" defaultValue="permanent" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="permanent">CDI</option><option value="fixed_term">CDD</option><option value="temporary">Temporaire</option><option value="intern">Stagiaire</option><option value="contractor">Prestataire</option></select>
                </label>
                <label className="grid gap-1 text-xs font-medium">Date de début<Input name="start_date" type="date" required /></label>
                <label className="grid gap-1 text-xs font-medium">Date de fin (facultative)<Input name="end_date" type="date" /></label>
                <label className="grid gap-1 text-xs font-medium sm:col-span-2">Résumé de l&apos;expérience<textarea name="summary" maxLength={2000} rows={3} className="rounded-md border border-input bg-card p-3 text-sm" /></label>
                <div className="sm:col-span-2"><Button type="submit">Enregistrer l&apos;expérience</Button></div>
              </form>
            </details>;
          }) : <p className="text-sm text-muted-foreground">Votre rôle ne permet pas d&apos;ajouter des expériences professionnelles.</p>}
          {canManageCareer && unlinkedEmployees.length > 0 ? <p className="text-xs text-muted-foreground">Reliez d&apos;abord les comptes DailyFlow des employés avant d&apos;ajouter leur parcours professionnel.</p> : null}
        </CardContent>
      </Card>
      {canViewSharedCareer ? <Card>
        <CardHeader><CardTitle>Parcours professionnels accessibles</CardTitle><CardDescription>Consultez les expériences de vos collaborateurs et les profils externes qui ont explicitement autorisé leur partage avec votre entreprise. Les accès expirés ou révoqués sont automatiquement exclus par les règles de sécurité.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {sharedCareerEntries.length === 0 ? <p className="text-sm text-muted-foreground">Aucun parcours partagé ou accessible pour le moment.</p> : sharedCareerEntries.map((entry) => <div key={entry.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{entry.employee_display_name}</p><p className="text-sm text-muted-foreground">{entry.job_title} · {entry.organization_name} · {entry.location_name}</p></div><Badge variant="outline">{entry.employment_type === "permanent" ? "CDI" : entry.employment_type === "fixed_term" ? "CDD" : entry.employment_type === "intern" ? "Stagiaire" : entry.employment_type === "contractor" ? "Prestataire" : "Temporaire"}</Badge></div>
            <p className="mt-2 text-xs text-muted-foreground">{entry.start_date} → {entry.end_date ?? "En cours"}{entry.department ? " · " + entry.department : ""}</p>
            {entry.summary ? <p className="mt-2 whitespace-pre-wrap text-sm">{entry.summary}</p> : null}
          </div>)}
        </CardContent>
      </Card> : null}
      <p className="text-xs text-muted-foreground">Les données RH sont séparées des données financières. Les employés ne voient que leur propre profil, leurs pointages, leurs demandes et leurs évaluations.</p>
    </div>
  );
}

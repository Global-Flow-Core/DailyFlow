import type { Metadata } from "next";
import { CalendarDays, Clock3, Star } from "lucide-react";

import { clockEmployeeAttendance, requestEmployeeLeave } from "@/app/actions/hr-operations";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { requireModuleReadPermission } from "@/lib/permissions";

export const metadata: Metadata = { title: "Mon espace RH" };

type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

const leaveLabels: Record<string, string> = {
  annual: "Congé annuel", sick: "Congé maladie", unpaid: "Congé sans solde",
  parental: "Congé parental", exceptional: "Congé exceptionnel", other: "Autre",
};

const leaveStatus: Record<string, string> = {
  pending: "En attente", approved: "Approuvé", rejected: "Refusé", cancelled: "Annulé",
};

export default async function MyHrPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("myhr");
  const context = await getActiveBusinessContext();
  const params = searchParams ? await searchParams : {};
  const { data: employee, error: employeeError } = await context.supabase
    .from("employees")
    .select("id,employee_number,first_name,last_name,job_title,department,status,hired_on")
    .eq("organization_id", context.activeOrganization.id)
    .eq("user_id", context.user.id)
    .maybeSingle();

  if (employeeError) throw new Error("Impossible de charger votre profil RH.");

  if (!employee) {
    return (
      <div className="space-y-5">
        <PageHeader title="Mon espace RH" description="Vos présences, demandes de congés et évaluations professionnelles." />
        <Card><CardContent className="p-6">
          <Badge variant="outline">Profil non associé</Badge>
          <p className="mt-3 text-sm text-muted-foreground">Votre compte DailyFlow n&apos;est pas encore associé à une fiche employé. Demandez à votre responsable de relier votre compte depuis l&apos;annuaire RH.</p>
        </CardContent></Card>
      </div>
    );
  }

  const { data: attendance, error: attendanceError } = await context.supabase
    .from("employee_attendance")
    .select("id,location_id,work_date,check_in_at,check_out_at,status")
    .eq("organization_id", context.activeOrganization.id).eq("employee_id", employee.id)
    .order("work_date", { ascending: false }).limit(30);
  const { data: leaves, error: leavesError } = await context.supabase
    .from("employee_leave_requests")
    .select("id,leave_type,start_date,end_date,reason,status,review_note,created_at")
    .eq("organization_id", context.activeOrganization.id).eq("employee_id", employee.id)
    .order("created_at", { ascending: false }).limit(20);
  const { data: reviews, error: reviewsError } = await context.supabase
    .from("employee_reviews")
    .select("id,period_start,period_end,overall_rating,strengths,improvement_areas,manager_comments,created_at")
    .eq("organization_id", context.activeOrganization.id).eq("employee_id", employee.id)
    .order("period_end", { ascending: false }).limit(10);

  if (attendanceError || leavesError || reviewsError) throw new Error("Impossible de charger votre espace RH.");

  const locations = context.locations;
  const activeLocation = locations.find((location) => location.id === context.activeLocation?.id) ?? locations[0];
  const today = activeLocation
    ? new Intl.DateTimeFormat("en-CA", { timeZone: activeLocation.timezone || "Africa/Abidjan" }).format(new Date())
    : "";
  const todayAttendance = (attendance ?? []).find((item) => item.work_date === today && item.location_id === activeLocation?.id);

  return (
    <div className="space-y-6">
      <PageHeader title="Mon espace RH" description="Gérez votre journée de travail et suivez vos demandes professionnelles." badge={<Badge variant="info">Espace personnel</Badge>} />
      {params.success === "attendance" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Votre pointage a été enregistré.</p> : null}
      {params.success === "leave" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Votre demande de congé a été envoyée.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        {params.error === "forbidden" ? "Votre profil ou votre établissement n&apos;est pas autorisé pour cette opération." :
          params.error === "leave_overlap" ? "Une demande en attente ou approuvée existe déjà sur cette période." :
          params.error === "attendance_exists" ? "Votre pointage d'arrivée est déjà enregistré." :
          "L'opération n'a pas pu être effectuée. Vérifiez les informations et réessayez."}
      </p> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="size-5" /> Mon profil professionnel</CardTitle>
          <CardDescription>Informations rattachées à votre compte employé.</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs text-muted-foreground">Nom</p><p className="font-medium">{employee.first_name} {employee.last_name}</p></div>
          <div><p className="text-xs text-muted-foreground">Matricule</p><p className="font-medium">{employee.employee_number}</p></div>
          <div><p className="text-xs text-muted-foreground">Poste</p><p className="font-medium">{employee.job_title || "Non renseigné"}</p></div>
          <div><p className="text-xs text-muted-foreground">Département</p><p className="font-medium">{employee.department || "Non renseigné"}</p></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="size-5" /> Pointage du jour</CardTitle>
          <CardDescription>{activeLocation ? "Établissement : " + activeLocation.name + " · " + today : "Aucun établissement accessible."}</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {!activeLocation ? <p className="text-sm text-muted-foreground">Aucun établissement n&apos;est associé à votre session.</p> :
            todayAttendance?.check_out_at ? <Badge variant="success">Journée clôturée</Badge> :
            todayAttendance?.check_in_at ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">Arrivée enregistrée à {new Date(todayAttendance.check_in_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: activeLocation.timezone || "Africa/Abidjan" })}.</p>
                <form action={clockEmployeeAttendance}><input type="hidden" name="employee_id" value={employee.id} /><input type="hidden" name="location_id" value={activeLocation.id} /><input type="hidden" name="action" value="check_out" /><Button type="submit" variant="outline">Enregistrer mon départ</Button></form>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Aucun pointage enregistré pour aujourd&apos;hui.</p>
                <form action={clockEmployeeAttendance}><input type="hidden" name="employee_id" value={employee.id} /><input type="hidden" name="location_id" value={activeLocation.id} /><input type="hidden" name="action" value="check_in" /><Button type="submit">Enregistrer mon arrivée</Button></form>
              </div>
            )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Demander un congé</CardTitle><CardDescription>Votre responsable devra approuver ou refuser la demande.</CardDescription></CardHeader>
        <CardContent>
          {!activeLocation ? <p className="text-sm text-muted-foreground">Aucun établissement disponible pour cette demande.</p> :
            <form action={requestEmployeeLeave} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="employee_id" value={employee.id} /><input type="hidden" name="location_id" value={activeLocation.id} />
              <label className="grid gap-1.5 text-sm font-medium">Type de congé
                <select name="leave_type" defaultValue="annual" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="annual">Congé annuel</option><option value="sick">Congé maladie</option><option value="unpaid">Congé sans solde</option><option value="parental">Congé parental</option><option value="exceptional">Congé exceptionnel</option><option value="other">Autre</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">Début<Input name="start_date" type="date" required /></label>
              <label className="grid gap-1.5 text-sm font-medium">Fin<Input name="end_date" type="date" required /></label>
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Motif / précision<textarea name="reason" maxLength={1000} rows={3} className="rounded-md border border-input bg-card p-3 text-sm" placeholder="Précisions facultatives" /></label>
              <div className="sm:col-span-2"><Button type="submit">Envoyer la demande</Button></div>
            </form>}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Mes présences récentes</CardTitle></CardHeader><CardContent className="space-y-2">
          {(attendance ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucun pointage enregistré.</p> : (attendance ?? []).map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><p className="font-medium">{item.work_date}</p><p className="text-xs text-muted-foreground">{item.check_in_at ? new Date(item.check_in_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—"} → {item.check_out_at ? new Date(item.check_out_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "En cours"}</p></div><Badge variant="outline">{item.status === "present" ? "Présent" : item.status}</Badge></div>)}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Mes demandes de congés</CardTitle></CardHeader><CardContent className="space-y-2">
          {(leaves ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucune demande enregistrée.</p> : (leaves ?? []).map((item) => <div key={item.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{leaveLabels[item.leave_type] ?? item.leave_type}</p><Badge variant={item.status === "approved" ? "success" : item.status === "rejected" ? "destructive" : "outline"}>{leaveStatus[item.status] ?? item.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{item.start_date} → {item.end_date}</p>{item.review_note ? <p className="mt-2 text-xs">{item.review_note}</p> : null}</div>)}
        </CardContent></Card>
      </div>

      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Star className="size-5" /> Mes évaluations professionnelles</CardTitle><CardDescription>Seules vos propres évaluations sont visibles dans cet espace.</CardDescription></CardHeader><CardContent className="space-y-3">
        {(reviews ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Aucune évaluation publiée.</p> : (reviews ?? []).map((review) => <div key={review.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{review.period_start} → {review.period_end}</p><Badge variant="secondary">{review.overall_rating}/5</Badge></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><p className="text-xs font-semibold text-muted-foreground">Points forts</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.strengths}</p></div><div><p className="text-xs font-semibold text-muted-foreground">Axes d&apos;amélioration</p><p className="mt-1 whitespace-pre-wrap text-sm">{review.improvement_areas}</p></div></div>{review.manager_comments ? <p className="mt-3 text-sm">{review.manager_comments}</p> : null}</div>)}
      </CardContent></Card>
    </div>
  );
}

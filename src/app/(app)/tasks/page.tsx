import type { Metadata } from "next";
import { CalendarClock, CheckCircle2, ClipboardList, Flag, UserRound } from "lucide-react";

import { createTask, updateAssignedTask } from "@/app/actions/tasks";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Tâches" };

type PageProps = { searchParams?: Promise<{ success?: string; error?: string; page?: string; days?: string }> };

const statusLabels: Record<string, string> = {
  todo: "À faire",
  in_progress: "En cours",
  blocked: "Bloquée",
  completed: "Terminée",
  cancelled: "Annulée",
};
const priorityLabels: Record<string, string> = {
  low: "Basse",
  normal: "Normale",
  high: "Élevée",
  urgent: "Urgente",
};
const priorityVariants: Record<string, "secondary" | "outline" | "warning" | "destructive"> = {
  low: "secondary",
  normal: "outline",
  high: "warning",
  urgent: "destructive",
};
const errors: Record<string, string> = {
  "no-location": "Sélectionnez un établissement avant de créer ou consulter les tâches.",
  forbidden: "Votre rôle ne permet pas cette opération.",
  invalid: "Vérifiez les informations saisies.",
  member: "Le responsable sélectionné n'est plus membre actif de l'entreprise.",
  location: "Le responsable sélectionné n'a pas accès à cet établissement.",
  save: "La tâche n'a pas pu être créée. Réessayez.",
  update: "La progression n'a pas pu être enregistrée.",
};

function dateLabel(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export default async function TasksPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("tasks");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );
  const canManage = permissions.has("tasks.manage");
  const canUpdateAssigned = permissions.has("tasks.update_assigned");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const pageSize = 50;
  const allowedPeriods = [7, 14, 30, 90] as const;
  const requestedDays = Number.parseInt(params.days ?? "14", 10);
  const analyticsDays = allowedPeriods.includes(requestedDays as (typeof allowedPeriods)[number])
    ? requestedDays : 14;

  if (!context.activeLocation) {
    return (
      <div className="space-y-6">
        <PageHeader title="Tâches" description="Organisez le travail et suivez les missions de chaque établissement." />
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
          Aucun établissement sélectionné. Choisissez un établissement pour afficher ses tâches.
        </CardContent></Card>
      </div>
    );
  }

  const [tasksResult, assigneesResult, analyticsResult, summaryResult, periodComparisonResult] = await Promise.all([
    context.supabase.from("tasks")
      .select("id,title,description,status,priority,progress,due_at,assigned_to,created_at,completed_at", { count: "exact" })
      .eq("organization_id", context.activeOrganization.id)
      .eq("location_id", context.activeLocation.id)
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .range((requestedPage - 1) * pageSize, requestedPage * pageSize - 1),
    canManage
      ? context.supabase.rpc("list_task_assignees", { p_organization_id: context.activeOrganization.id })
      : Promise.resolve({ data: [], error: null }),
    context.supabase.rpc("get_task_analytics", {
      p_organization_id: context.activeOrganization.id,
      p_days: analyticsDays,
      p_timezone: context.activeOrganization.timezone || "Africa/Abidjan",
    }),
    context.supabase.rpc("get_task_operational_summary", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: context.activeLocation.id,
      p_timezone: context.activeOrganization.timezone || "Africa/Abidjan",
    }),
    context.supabase.rpc("get_task_analytics_period_comparison", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: context.activeLocation.id,
      p_days: analyticsDays,
      p_timezone: context.activeOrganization.timezone || "Africa/Abidjan",
    }),
  ]);
  if (tasksResult.error || assigneesResult.error || analyticsResult.error || summaryResult.error || periodComparisonResult.error) {
    throw new Error("Impossible de charger les tâches de cet établissement.");
  }

  const tasks = tasksResult.data ?? [];
  const taskTotal = tasksResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(taskTotal / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const assignees = assigneesResult.data ?? [];
  type TaskOperationalSummary = {
    total_count: number;
    active_count: number;
    completed_count: number;
    overdue_count: number;
    urgent_count: number;
    progress_average: number;
    assignees: { user_id: string; email: string; role_name: string; count: number; active_count: number; completed_count: number; overdue_count: number; total_count: number; completion_rate: number }[];
  };
  const summary = (summaryResult.data ?? {
    total_count: 0, active_count: 0, completed_count: 0, overdue_count: 0,
    urgent_count: 0, progress_average: 0, assignees: [],
  }) as TaskOperationalSummary;
  type PeriodComparison = { days: number; current: { created: number; completed: number }; previous: { created: number; completed: number }; change: { created_percent: number | null; completed_percent: number | null } };
  const periodComparison = (periodComparisonResult.data ?? {
    days: analyticsDays, current: { created: 0, completed: 0 },
    previous: { created: 0, completed: 0 }, change: { created_percent: null, completed_percent: null },
  }) as PeriodComparison;
  const formatChange = (value: number | null) => value === null ? "Pas de référence" : (value > 0 ? "+" : "") + value.toLocaleString("fr-FR") + "%";
  const timeZone = context.activeOrganization.timezone || "Africa/Abidjan";
  const completionRate = summary.total_count
    ? Math.round((summary.completed_count / summary.total_count) * 100)
    : 0;
  type TaskAnalyticsRow = { activity_date: string; location_id: string; location_name: string; created_count: number; completed_count: number; overdue_count: number };
  type LocationComparison = { location_id: string; location_name: string; created: number; completed: number; overdue: number };
  const analyticsRows = (analyticsResult.data ?? []) as TaskAnalyticsRow[];
  const locationActivity = analyticsRows.filter((item: { location_id: string }) => item.location_id === context.activeLocation?.id);
  const dailyActivity = locationActivity.map((item: { activity_date: string; created_count: number; completed_count: number; overdue_count: number }) => ({
    day: item.activity_date,
    label: new Intl.DateTimeFormat("fr-FR", { timeZone, day: "2-digit", month: "short" }).format(new Date(item.activity_date + "T12:00:00")),
    created: Number(item.created_count),
    completed: Number(item.completed_count),
    overdue: Number(item.overdue_count),
  }));
  const activityMaximum = Math.max(...dailyActivity.flatMap((item: { created: number; completed: number; overdue: number }) => [item.created, item.completed, item.overdue]), 1);
  const locationComparisons: LocationComparison[] = canManage
    ? Array.from(analyticsRows.reduce((map: Map<string, LocationComparison>, item) => {
        const current = map.get(item.location_id) ?? { location_id: item.location_id, location_name: item.location_name, created: 0, completed: 0, overdue: 0 };
        current.created += Number(item.created_count);
        current.completed += Number(item.completed_count);
        current.overdue += Number(item.overdue_count);
        map.set(item.location_id, current);
        return map;
      }, new Map<string, LocationComparison>()).values())
    : [];
  const assigneeLoads = canManage ? summary.assignees : [];
  const maxAssigneeTasks = Math.max(...assigneeLoads.map((member) => member.active_count + member.completed_count), 1);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tâches"
        description={`Suivi du travail — ${context.activeLocation.name}`}
        badge={<Badge variant="outline">{summary.total_count} tâche(s)</Badge>}
      />

      {params.success === "created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La tâche a été créée et attribuée.</p> : null}
      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La progression de la tâche a été mise à jour.</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-sm text-muted-foreground">À traiter</p><p className="text-2xl font-semibold tabular-nums">{summary.active_count}</p></div><ClipboardList className="size-5 text-primary" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-sm text-muted-foreground">Terminées</p><p className="text-2xl font-semibold tabular-nums">{summary.completed_count}</p></div><CheckCircle2 className="size-5 text-primary" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-sm text-muted-foreground">En retard</p><p className="text-2xl font-semibold tabular-nums">{summary.overdue_count}</p></div><CalendarClock className="size-5 text-destructive" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-sm text-muted-foreground">Urgentes</p><p className="text-2xl font-semibold tabular-nums">{summary.urgent_count}</p></div><Flag className="size-5 text-destructive" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-sm text-muted-foreground">Progression moyenne</p><p className="text-2xl font-semibold tabular-nums">{summary.progress_average}%</p></div><CheckCircle2 className="size-5 text-primary" /></CardContent></Card>
      </div>
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Avancement des tâches</CardTitle><CardDescription>{completionRate}% des tâches sont terminées sur cet établissement.</CardDescription></CardHeader>
        <CardContent className="space-y-2"><div className="h-3 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: completionRate + "%" }} /></div><div className="flex justify-between text-xs text-muted-foreground"><span>{summary.completed_count} terminée(s)</span><span>{summary.total_count} au total</span></div></CardContent>
      </Card>
      {(summary.overdue_count > 0 || summary.urgent_count > 0 || (periodComparison.change.completed_percent !== null && periodComparison.change.completed_percent <= -20)) ? (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Flag className="size-4 text-amber-600" />Points de vigilance</CardTitle>
            <CardDescription>Indicateurs opérationnels à examiner pour cet établissement.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {summary.overdue_count > 0 ? <p className="rounded-md bg-destructive/5 p-3">{summary.overdue_count} tâche(s) sont actuellement en retard. Vérifiez les échéances et réattribuez les tâches si nécessaire.</p> : null}
            {summary.urgent_count > 0 ? <p className="rounded-md bg-amber-500/10 p-3">{summary.urgent_count} tâche(s) sont marquées urgentes. Priorisez leur traitement.</p> : null}
            {periodComparison.change.completed_percent !== null && periodComparison.change.completed_percent <= -20 ? <p className="rounded-md bg-amber-500/10 p-3">Le nombre de tâches terminées a diminué de {Math.abs(periodComparison.change.completed_percent)}% par rapport à la période précédente. Vérifiez la charge et les éventuels blocages.</p> : null}
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Évolution par rapport à la période précédente</CardTitle>
          <CardDescription>Comparaison des {analyticsDays} derniers jours avec les {analyticsDays} jours précédents, sur cet établissement.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">Tâches créées</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{periodComparison.current.created}</p>
            <p className="mt-1 text-xs text-muted-foreground">Période précédente : {periodComparison.previous.created}</p>
            <Badge variant={periodComparison.change.created_percent === null ? "outline" : periodComparison.change.created_percent >= 0 ? "success" : "destructive"}>{formatChange(periodComparison.change.created_percent)}</Badge>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-sm text-muted-foreground">Tâches terminées</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{periodComparison.current.completed}</p>
            <p className="mt-1 text-xs text-muted-foreground">Période précédente : {periodComparison.previous.completed}</p>
            <Badge variant={periodComparison.change.completed_percent === null ? "outline" : periodComparison.change.completed_percent >= 0 ? "success" : "destructive"}>{formatChange(periodComparison.change.completed_percent)}</Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Activité des {analyticsDays} derniers jours</CardTitle>
          <CardDescription>Historique agrégé sur {analyticsDays} jours par la base de données, sans limite de pagination. Données de cet établissement.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Période d’analyse</p>
            <nav aria-label="Période du graphique" className="flex flex-wrap gap-1">
              {allowedPeriods.map((days) => (
                <a key={days} href={"/tasks?days=" + days} aria-current={analyticsDays === days ? "page" : undefined} className={analyticsDays === days ? "rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground" : "rounded-md border px-3 py-1.5 text-xs hover:bg-accent"}>{days} j</a>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Créées</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" />Terminées</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-destructive" />En retard</span>
          </div>
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[720px] grid-cols-14 gap-x-2 gap-y-4">
              {dailyActivity.map((item) => (
              <div key={item.day} className="flex min-w-0 flex-col items-center gap-1.5">
                <div className="flex h-24 w-full items-end justify-center gap-0.5 rounded-md bg-secondary/50 px-1">
                  <div title={item.created + " créée(s)"} className="w-1/3 rounded-t-sm bg-primary" style={{ height: (item.created / activityMaximum * 100) + "%", minHeight: item.created ? "3px" : "0" }} />
                  <div title={item.completed + " terminée(s)"} className="w-1/3 rounded-t-sm bg-emerald-500" style={{ height: (item.completed / activityMaximum * 100) + "%", minHeight: item.completed ? "3px" : "0" }} />
                  <div title={item.overdue + " en retard"} className="w-1/3 rounded-t-sm bg-destructive" style={{ height: (item.overdue / activityMaximum * 100) + "%", minHeight: item.overdue ? "3px" : "0" }} />
                </div>
                <span className="text-[10px] text-muted-foreground">{item.label}</span>
              </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Les retards sont reconstitués à la fin de chaque journée à partir des échéances et dates de clôture enregistrées.</p>
        </CardContent>
      </Card>
      {canManage && locationComparisons.length > 1 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Comparaison des établissements</CardTitle><CardDescription>Activité cumulée sur {analyticsDays} jours pour les établissements auxquels vous avez accès.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {locationComparisons.map((item) => (
              <div key={item.location_id} className="rounded-lg border p-3">
                <p className="mb-2 font-medium">{item.location_name}</p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-lg font-semibold tabular-nums">{item.created}</p><p className="text-xs text-muted-foreground">Créées</p></div>
                  <div><p className="text-lg font-semibold tabular-nums">{item.completed}</p><p className="text-xs text-muted-foreground">Terminées</p></div>
                  <div><p className="text-lg font-semibold tabular-nums">{item.overdue}</p><p className="text-xs text-muted-foreground">En retard</p></div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {canManage && assigneeLoads.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Performance de l’équipe</CardTitle><CardDescription>Charge active, tâches terminées, retards et taux de réalisation par membre. Réservé aux responsables autorisés.</CardDescription></CardHeader>
          <CardContent className="space-y-5">
            {assigneeLoads.map((member: { user_id: string; email: string; role_name: string; count: number; active_count: number; completed_count: number; overdue_count: number; total_count: number; completion_rate: number }) => (
              <div key={member.user_id} className="space-y-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="truncate text-sm font-semibold">{member.email}</p><p className="text-xs text-muted-foreground">{member.role_name}</p></div>
                  <Badge variant={member.overdue_count > 0 ? "destructive" : "outline"}>{member.overdue_count} retard(s)</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md bg-secondary/50 p-2"><p className="text-lg font-semibold tabular-nums">{member.active_count}</p><p className="text-[11px] text-muted-foreground">En cours</p></div>
                  <div className="rounded-md bg-secondary/50 p-2"><p className="text-lg font-semibold tabular-nums">{member.completed_count}</p><p className="text-[11px] text-muted-foreground">Terminées</p></div>
                  <div className="rounded-md bg-secondary/50 p-2"><p className="text-lg font-semibold tabular-nums">{member.completion_rate}%</p><p className="text-[11px] text-muted-foreground">Réalisation</p></div>
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Répartition des tâches attribuées</span>
                    <span>{member.total_count} au total</span>
                  </div>
                  <div className="flex h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label={member.completed_count + " tâches terminées et " + member.active_count + " tâches actives"}>
                    <div className="h-full bg-emerald-500" style={{ width: ((member.completed_count / maxAssigneeTasks) * 100) + "%" }} />
                    <div className="h-full bg-primary" style={{ width: ((member.active_count / maxAssigneeTasks) * 100) + "%" }} />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" />Terminées : {member.completed_count}</span>
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />Actives : {member.active_count}</span>
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-destructive" />En retard : {member.overdue_count}</span>
                  </div>
                </div>
                <div className="space-y-1"><div className="flex justify-between text-xs text-muted-foreground"><span>Taux de réalisation</span><span>{member.completion_rate}%</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-emerald-500" style={{ width: member.completion_rate + "%" }} /></div></div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Créer et attribuer une tâche</CardTitle>
            <CardDescription>Seuls les membres actifs ayant accès à cet établissement peuvent être sélectionnés.</CardDescription>
          </CardHeader>
          <CardContent>
            {assignees.length === 0 ? <p className="text-sm text-muted-foreground">Aucun membre actif à qui attribuer une tâche.</p> : (
              <form action={createTask} className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Titre
                  <Input name="title" required minLength={2} maxLength={140} placeholder="Ex. Réceptionner la livraison" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Description
                  <textarea name="description" maxLength={2000} rows={3} className="rounded-lg border border-input bg-background px-3 py-2 text-sm" placeholder="Précisez le travail attendu…" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">Responsable
                  <select name="assigned_to" required defaultValue="" className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="" disabled>Choisir un membre</option>
                    {assignees.map((member: { user_id: string; email: string; role_name: string }) => (
                      <option key={member.user_id} value={member.user_id}>{member.email} — {member.role_name}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">Priorité
                  <select name="priority" defaultValue="normal" className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
                    <option value="low">Basse</option><option value="normal">Normale</option><option value="high">Élevée</option><option value="urgent">Urgente</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">Échéance
                  <Input name="due_at" type="datetime-local" />
                </label>
                <div className="flex items-end"><Button type="submit">Créer la tâche</Button></div>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Liste des tâches</h2><span className="text-xs text-muted-foreground">{taskTotal} tâche(s) — page {currentPage} sur {totalPages}</span></div>
        {tasks.length === 0 ? (
          <Card><CardContent className="flex flex-col items-center gap-2 p-8 text-center"><ClipboardList className="size-8 text-muted-foreground" /><p className="font-medium">Aucune tâche pour le moment</p><p className="text-sm text-muted-foreground">Les tâches qui vous sont attribuées apparaîtront ici.</p></CardContent></Card>
        ) : tasks.map((task) => (
          <Card key={task.id}>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1"><h3 className="font-semibold">{task.title}</h3>{task.description ? <p className="text-sm text-muted-foreground">{task.description}</p> : null}</div>
                <div className="flex flex-wrap gap-2"><Badge variant={priorityVariants[task.priority] ?? "outline"}>{priorityLabels[task.priority] ?? task.priority}</Badge><Badge variant={task.status === "completed" ? "success" : "outline"}>{statusLabels[task.status] ?? task.status}</Badge></div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{task.assigned_to === context.user.id ? "Attribuée à vous" : "Attribuée à un membre"}</span>
                {task.due_at ? <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" />Échéance : {dateLabel(task.due_at, timeZone)}</span> : null}
              </div>
              <div className="space-y-1.5"><div className="flex justify-between text-xs text-muted-foreground"><span>Progression</span><span className="tabular-nums">{task.progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${task.progress}%` }} /></div></div>
              {canUpdateAssigned && task.assigned_to === context.user.id && !["completed", "cancelled"].includes(task.status) ? (
                <form action={updateAssignedTask} className="flex flex-wrap items-end gap-2 border-t pt-3">
                  <input type="hidden" name="task_id" value={task.id} />
                  <label className="grid gap-1 text-xs font-medium">Statut
                    <select name="status" defaultValue={task.status} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
                      <option value="todo">À faire</option><option value="in_progress">En cours</option><option value="blocked">Bloquée</option><option value="completed">Terminée</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium">Progression (%)
                    <Input name="progress" type="number" min={0} max={100} step={1} defaultValue={task.progress} className="h-9 w-28" />
                  </label>
                  <Button type="submit" size="sm" variant="outline">Enregistrer</Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        ))}
        {totalPages > 1 ? (
          <nav aria-label="Pagination des tâches" className="flex items-center justify-between gap-3 border-t pt-4">
            {currentPage > 1 ? <a href={"/tasks?page=" + (currentPage - 1)} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">Page précédente</a> : <span />}
            <span className="text-xs text-muted-foreground">Page {currentPage} / {totalPages}</span>
            {currentPage < totalPages ? <a href={"/tasks?page=" + (currentPage + 1)} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">Page suivante</a> : <span />}
          </nav>
        ) : null}
      </section>
    </div>
  );
}

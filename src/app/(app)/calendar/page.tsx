import Link from "next/link";
import type { Metadata } from "next";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Users } from "lucide-react";

import { cancelCalendarEvent, createCalendarEvent } from "@/app/actions/calendar";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Calendrier" };

type PageProps = {
  searchParams: Promise<{ month?: string; view?: string; member?: string; success?: string; error?: string }>;
};

const eventTypes: Record<string, string> = {
  meeting: "Réunion",
  appointment: "Rendez-vous",
  task: "Tâche",
  deadline: "Échéance",
  training: "Formation",
  conference: "Conférence",
  workday: "Journée de travail",
  other: "Autre",
};

const inputClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

function validMonth(value: string | undefined, fallback: string) {
  return value && /^\d{4}-\d{2}$/.test(value) ? value : fallback;
}

function shiftMonth(value: string, amount: number) {
  const [year, month] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

function localDate(value: string, timezone: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(new Date(value));
}

function localTime(value: string, timezone: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(value));
}

export default async function CalendarPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("calendar");
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canManage = permissions.has("calendar.manage");
  const timezone = context.activeOrganization.timezone || "Africa/Abidjan";
  const today = new Intl.DateTimeFormat("fr-CA", { timeZone: timezone }).format(new Date());
  const month = validMonth(params.month, today.slice(0, 7));
  const view = ["company", "personal", "team"].includes(params.view ?? "") ? params.view! : "company";
  const selectedMember = params.member && /^[0-9a-f-]{36}$/i.test(params.member) ? params.member : "";
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  const monthStart = start.toISOString();
  const monthEnd = end.toISOString();

  let eventsQuery = context.supabase
    .from("calendar_events")
    .select("id,title,description,event_type,visibility,assigned_user_id,created_by,starts_at,ends_at,reminder_minutes,status,location_id")
    .eq("organization_id", context.activeOrganization.id)
    .gte("starts_at", monthStart)
    .lt("starts_at", monthEnd)
    .order("starts_at", { ascending: true });

  if (view === "company") eventsQuery = eventsQuery.eq("visibility", "company");
  if (view === "personal") {
    eventsQuery = eventsQuery.or("created_by.eq." + context.user.id + ",assigned_user_id.eq." + context.user.id);
  }
  if (view === "team" && !canManage) eventsQuery = eventsQuery.eq("visibility", "company");
  if (view === "team" && canManage && selectedMember) {
    eventsQuery = eventsQuery.or("visibility.eq.company,assigned_user_id.eq." + selectedMember);
  }

  const [eventsResult, membersResult] = await Promise.all([
    eventsQuery,
    canManage
      ? context.supabase.from("organization_members")
          .select("user_id")
          .eq("organization_id", context.activeOrganization.id)
          .eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (eventsResult.error) throw new Error("Impossible de charger le calendrier.");
  const events = eventsResult.data ?? [];
  const members = membersResult.data ?? [];
  const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(start);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekdayOffset = (start.getUTCDay() + 6) % 7;
  const weekdayLabels = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const eventsByDay = new Map<string, typeof events>();
  for (const event of events) {
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(event.starts_at));
    const dayEvents = eventsByDay.get(key) ?? [];
    dayEvents.push(event);
    eventsByDay.set(key, dayEvents);
  }
  const successMessage = params.success === "created"
    ? "L’événement a été ajouté au calendrier."
    : params.success === "cancelled" ? "L’événement a été annulé." : null;
  const errorMessage = params.error === "forbidden"
    ? "Votre rôle ne permet pas cette opération."
    : params.error === "invalid" ? "Vérifiez les informations et les dates saisies."
      : params.error ? "L’événement n’a pas pu être enregistré." : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendrier"
        description="Organisez les événements de l’entreprise et votre agenda personnel au même endroit."
        badge={<Badge variant="outline">{timezone}</Badge>}
      />

      {successMessage ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">{successMessage}</p> : null}
      {errorMessage ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{errorMessage}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild size="sm" variant={view === "company" ? "default" : "outline"}>
          <Link href={"/calendar?month=" + month + "&view=company"}>Entreprise</Link>
        </Button>
        <Button asChild size="sm" variant={view === "personal" ? "default" : "outline"}>
          <Link href={"/calendar?month=" + month + "&view=personal"}>Mon calendrier</Link>
        </Button>
        {canManage ? (
          <Button asChild size="sm" variant={view === "team" ? "default" : "outline"}>
            <Link href={"/calendar?month=" + month + "&view=team"}><Users className="mr-2 size-4" />Équipe</Link>
          </Button>
        ) : null}
      </div>

      {view === "team" && canManage ? (
        <form method="get" className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
          <input type="hidden" name="month" value={month} />
          <input type="hidden" name="view" value="team" />
          <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">
            Afficher l’agenda de
            <select name="member" defaultValue={selectedMember} className={inputClass}>
              <option value="">Tous les membres</option>
              {members.map((member) => <option key={member.user_id} value={member.user_id}>Membre · {member.user_id.slice(0, 8)}</option>)}
            </select>
          </label>
          <Button type="submit" size="sm" variant="outline">Afficher</Button>
        </form>
      ) : null}

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-5 text-primary" />
            <div>
              <CardTitle className="text-base capitalize">{monthLabel}</CardTitle>
              <CardDescription>{events.length} événement{events.length > 1 ? "s" : ""} sur ce mois</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild size="icon" variant="outline">
              <Link href={"/calendar?month=" + shiftMonth(month, -1) + "&view=" + view} aria-label="Mois précédent"><ChevronLeft className="size-4" /></Link>
            </Button>
            <Button asChild size="sm" variant="outline"><Link href={"/calendar?month=" + today.slice(0, 7) + "&view=" + view}>Aujourd’hui</Link></Button>
            <Button asChild size="icon" variant="outline">
              <Link href={"/calendar?month=" + shiftMonth(month, 1) + "&view=" + view} aria-label="Mois suivant"><ChevronRight className="size-4" /></Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-muted-foreground sm:text-xs">
            {weekdayLabels.map((day) => <div key={day} className="py-1">{day}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekdayOffset }, (_, index) => (
              <div key={"empty-" + index} className="min-h-16 rounded-lg border border-transparent sm:min-h-24" />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const dayKey = month + "-" + String(day).padStart(2, "0");
              const dayEvents = eventsByDay.get(dayKey) ?? [];
              return (
                <div key={dayKey} className={`min-h-16 min-w-0 rounded-lg border p-1 sm:min-h-24 sm:p-2 ${dayKey === today ? "border-primary bg-primary/5" : "bg-card"}`}>
                  <span className={`text-[11px] font-semibold sm:text-xs ${dayKey === today ? "text-primary" : "text-muted-foreground"}`}>{day}</span>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 2).map((event) => (
                      <div key={event.id} title={event.title} className="truncate rounded bg-primary/10 px-1 py-0.5 text-[9px] font-medium text-primary sm:text-[10px]">
                        {localTime(event.starts_at, timezone)} {event.title}
                      </div>
                    ))}
                    {dayEvents.length > 2 ? <p className="text-[9px] text-muted-foreground">+{dayEvents.length - 2} autres</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t pt-4">
            <p className="mb-3 text-sm font-semibold">Liste des événements</p>
          {events.length === 0 ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center">
              <CalendarDays className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="font-medium">Aucun événement ce mois-ci</p>
              <p className="mt-1 text-sm text-muted-foreground">Ajoutez une réunion, une tâche ou un rappel pour commencer.</p>
            </div>
          ) : events.map((event) => (
            <div key={event.id} className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{event.title}</p>
                  <Badge variant={event.visibility === "company" ? "info" : "secondary"}>
                    {event.visibility === "company" ? "Entreprise" : event.visibility === "assigned" ? "Attribué" : "Personnel"}
                  </Badge>
                  <Badge variant="outline">{eventTypes[event.event_type] ?? "Autre"}</Badge>
                  {event.status === "cancelled" ? <Badge variant="destructive">Annulé</Badge> : null}
                </div>
                <p className="text-sm text-muted-foreground">{localDate(event.starts_at, timezone)} · {localTime(event.starts_at, timezone)} – {localTime(event.ends_at, timezone)}</p>
                {event.description ? <p className="text-sm text-muted-foreground">{event.description}</p> : null}
                <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3.5" />Rappel : {event.reminder_minutes === 0 ? "Désactivé" : event.reminder_minutes === 1440 ? "24 heures avant" : event.reminder_minutes + " min avant"}</p>
              </div>
              {event.status === "scheduled" && (canManage || (event.visibility === "personal" && event.created_by === context.user.id)) ? (
                <form action={cancelCalendarEvent}>
                  <input type="hidden" name="eventId" value={event.id} />
                  <Button type="submit" size="sm" variant="outline">Annuler</Button>
                </form>
              ) : null}
            </div>
          ))}
          </div>
        </CardContent>
      </Card>

      <Card id="add-event">
        <CardHeader>
          <div className="flex items-center gap-2"><Plus className="size-5 text-primary" /><CardTitle className="text-base">Nouvelle note ou planification</CardTitle></div>
          <CardDescription>
            {canManage ? "Choisissez s’il concerne toute l’entreprise, un membre ou votre agenda personnel." : "Cet événement sera ajouté uniquement à votre calendrier individuel."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createCalendarEvent} className="grid gap-4 sm:grid-cols-2">
            <label id="planning-title" className="grid gap-1.5 text-sm font-medium sm:col-span-2">Titre de la note ou du planning *
              <input name="title" required minLength={2} maxLength={160} className={inputClass} placeholder="Ex. Réunion commerciale" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Type
              <select name="eventType" className={inputClass} defaultValue="meeting">
                {Object.entries(eventTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {canManage ? (
              <label className="grid gap-1.5 text-sm font-medium">Calendrier
                <select name="scope" className={inputClass} defaultValue={view === "personal" ? "personal" : "company"}>
                  <option value="company">Toute l’entreprise</option>
                  <option value="assigned">Un membre précis</option>
                  <option value="personal">Mon calendrier personnel</option>
                </select>
              </label>
            ) : <input type="hidden" name="scope" value="personal" />}
            {canManage ? (
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Membre concerné (pour un événement attribué)
                <select name="assignedUserId" className={inputClass} defaultValue="">
                  <option value="">Choisir un membre si nécessaire</option>
                  {members.map((member) => <option key={member.user_id} value={member.user_id}>Membre · {member.user_id.slice(0, 8)}</option>)}
                </select>
              </label>
            ) : null}
            <label className="grid gap-1.5 text-sm font-medium">Début *
              <input type="datetime-local" name="startsAt" required className={inputClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Fin *
              <input type="datetime-local" name="endsAt" required className={inputClass} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Rappel
              <select name="reminderMinutes" className={inputClass} defaultValue="15">
                <option value="0">Aucun</option>
                <option value="10">10 minutes avant</option>
                <option value="15">15 minutes avant</option>
                <option value="30">30 minutes avant</option>
                <option value="60">1 heure avant</option>
                <option value="1440">1 jour avant</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Établissement
              <select name="locationId" className={inputClass} defaultValue="">
                <option value="">Tous / non précisé</option>
                {context.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <label id="note-description" className="grid gap-1.5 text-sm font-medium sm:col-span-2">Note / détails / consignes
              <textarea name="description" maxLength={2000} rows={3} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" placeholder="Informations complémentaires..." />
            </label>
            <div className="sm:col-span-2"><Button type="submit"><Plus className="mr-2 size-4" />Enregistrer dans le calendrier</Button></div>
          </form>
        </CardContent>
      </Card>

      <details className="fixed bottom-5 right-5 z-40">
        <summary aria-label="Ajouter une note ou un planning" className="flex size-12 cursor-pointer list-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 [&::-webkit-details-marker]:hidden">
          <Plus className="size-6" />
        </summary>
        <div className="absolute bottom-14 right-0 w-56 rounded-xl border bg-card p-2 shadow-xl">
          <a href="#note-description" className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">Ajouter une note</a>
          <a href="#planning-title" className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-muted">Créer un planning</a>
        </div>
      </details>
    </div>
  );
}

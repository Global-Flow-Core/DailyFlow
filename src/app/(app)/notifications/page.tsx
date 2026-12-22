import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, Bell, CheckCheck, MessageSquare, Vote } from "lucide-react";

import { markAllCommunicationNotificationsRead, markCommunicationNotificationRead } from "@/app/actions/connect";
import { markCalendarNotificationRead } from "@/app/actions/calendar";
import { markGoalNotificationRead } from "@/app/actions/goals";
import { markTaskNotificationRead } from "@/app/actions/tasks";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModuleReadPermission, getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Notifications" };

type PageProps = {
  searchParams: Promise<{ view?: string; priority?: string; category?: string; success?: string }>;
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function notificationPresentation(type: string) {
  if (type === "announcement") {
    return {
      title: "Annonce officielle",
      description: "Une information importante a été publiée dans votre espace.",
      priority: "Important",
      icon: AlertTriangle,
      variant: "warning" as const,
    };
  }
  if (type === "new_poll") {
    return {
      title: "Nouveau sondage",
      description: "Votre équipe attend peut-être votre participation.",
      priority: "À consulter",
      icon: Vote,
      variant: "info" as const,
    };
  }
  return {
    title: "Nouveau message",
    description: "Un membre a envoyé un message dans un espace auquel vous participez.",
    priority: "Normal",
    icon: MessageSquare,
    variant: "secondary" as const,
  };
}

export default async function NotificationsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("notifications");
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  const canReadConnect = permissions.has("connect.read");
  const canReadCalendar = permissions.has("calendar.read");
  const canReadGoals = permissions.has("goals.read");
  const canReadTasks = permissions.has("tasks.read");
  const [calendarResult, notificationsResult, unreadCountResult, goalNotificationsResult] = await Promise.all([
    canReadCalendar
      ? context.supabase.from("calendar_notifications")
          .select("id,event_id,title,starts_at,created_at,read_at")
          .eq("organization_id", context.activeOrganization.id)
          .eq("recipient_id", context.user.id)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    canReadConnect
      ? context.supabase.from("communication_notifications")
          .select("id,notification_type,created_at,read_at,space_id")
          .eq("organization_id", context.activeOrganization.id)
          .eq("recipient_id", context.user.id)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
    canReadConnect
      ? context.supabase.from("communication_notifications")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", context.activeOrganization.id)
          .eq("recipient_id", context.user.id)
          .is("read_at", null)
      : Promise.resolve({ count: 0, error: null }),
    canReadGoals
      ? context.supabase.from("goal_notifications")
          .select("id,title,message,notification_type,created_at,read_at,goal_id")
          .eq("organization_id", context.activeOrganization.id)
          .eq("recipient_id", context.user.id)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const taskNotificationsResult = canReadTasks
    ? await context.supabase.from("task_notifications").select("id,title,message,notification_type,created_at,read_at,task_id").eq("organization_id", context.activeOrganization.id).eq("recipient_id", context.user.id).order("created_at", { ascending: false }).limit(50)
    : { data: [], error: null };
  const taskNotifications = taskNotificationsResult.data ?? [];
  const calendarNotifications = calendarResult.data ?? [];
  const goalNotifications = goalNotificationsResult.data ?? [];
  const unreadGoalNotifications = goalNotifications.filter((item) => !item.read_at).length;
  const unreadTaskNotifications = taskNotifications.filter((item) => !item.read_at).length;
  const unreadCalendarCount = calendarNotifications.filter((item) => !item.read_at).length;
  const view = params.view === "unread" ? "unread" : "all";
  const visibleCalendarNotifications = view === "unread" ? calendarNotifications.filter((item) => !item.read_at) : calendarNotifications;
  const visibleGoalNotifications = view === "unread" ? goalNotifications.filter((item) => !item.read_at) : goalNotifications;
  const visibleTaskNotifications = view === "unread" ? taskNotifications.filter((item) => !item.read_at) : taskNotifications;
  const priority = ["important", "polls", "messages"].includes(params.priority ?? "")
    ? params.priority!
    : "all";
  const requestedCategory = ["calendar", "goals", "connect", "tasks"].includes(params.category ?? "")
    ? params.category!
    : "all";
  const category = requestedCategory === "calendar" && !canReadCalendar
    || requestedCategory === "goals" && !canReadGoals
    || requestedCategory === "connect" && !canReadConnect
    || requestedCategory === "tasks" && !canReadTasks
    ? "all"
    : requestedCategory;

  const notificationsUnavailable = Boolean(notificationsResult.error || unreadCountResult.error);
  const allNotifications = notificationsResult.error ? [] : notificationsResult.data ?? [];
  const unreadCount = unreadCountResult.error
    ? allNotifications.filter((notification) => !notification.read_at).length
    : unreadCountResult.count ?? 0;
  const unreadNotifications = allNotifications.filter((notification) => !notification.read_at);
  const priorityCounts = {
    important: unreadNotifications.filter((notification) => notification.notification_type === "announcement").length,
    polls: unreadNotifications.filter((notification) => notification.notification_type === "new_poll").length,
    messages: unreadNotifications.filter((notification) => notification.notification_type === "new_message").length,
  };
  const visibleNotifications = view === "unread" ? unreadNotifications : allNotifications;
  const notifications = priority === "important"
    ? visibleNotifications.filter((notification) => notification.notification_type === "announcement")
    : priority === "polls"
      ? visibleNotifications.filter((notification) => notification.notification_type === "new_poll")
      : priority === "messages"
        ? visibleNotifications.filter((notification) => notification.notification_type === "new_message")
        : visibleNotifications;

  const spaceIds = [...new Set(notifications.map((notification) => notification.space_id))];
  const spacesResult = spaceIds.length
    ? await context.supabase.from("communication_spaces")
        .select("id,title,space_type")
        .eq("organization_id", context.activeOrganization.id)
        .in("id", spaceIds)
    : { data: [], error: null };

  const spacesUnavailable = Boolean(spacesResult.error);
  const spaceLabels = new Map((spacesResult.data ?? []).map((space) => [
    space.id,
    space.space_type === "direct" ? "Conversation privée" : space.title,
  ]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centre de notifications"
        description="Retrouvez les alertes, rappels, annonces et messages importants de votre entreprise."
        badge={<Badge variant="info">Historique</Badge>}
      />

      {params.success === "all-read" ? (
        <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          Toutes les notifications ont été marquées comme lues.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/notifications?category=all&view=all" className={`rounded-xl border p-3 transition-colors hover:bg-muted/40 ${category === "all" ? "border-primary/40 bg-primary/[0.05]" : "bg-card"}`}>
          <span className="block text-xs text-muted-foreground">Toutes les catégories</span><span className="mt-1 block text-2xl font-semibold tabular-nums">{unreadCount + unreadCalendarCount + unreadGoalNotifications + unreadTaskNotifications}</span><span className="text-xs text-muted-foreground">non lues</span>
        </Link>
        {canReadCalendar ? <Link href="/notifications?category=calendar&view=all" className={`rounded-xl border p-3 transition-colors hover:bg-muted/40 ${category === "calendar" ? "border-primary/40 bg-primary/[0.05]" : "bg-card"}`}><span className="block text-xs text-muted-foreground">Calendrier</span><span className="mt-1 block text-2xl font-semibold tabular-nums">{unreadCalendarCount}</span><span className="text-xs text-muted-foreground">rappels non lus</span></Link> : null}
        {canReadGoals ? <Link href="/notifications?category=goals&view=all" className={`rounded-xl border p-3 transition-colors hover:bg-muted/40 ${category === "goals" ? "border-primary/40 bg-primary/[0.05]" : "bg-card"}`}><span className="block text-xs text-muted-foreground">Objectifs</span><span className="mt-1 block text-2xl font-semibold tabular-nums">{unreadGoalNotifications}</span><span className="text-xs text-muted-foreground">alertes non lues</span></Link> : null}
        {canReadTasks ? <Link href="/notifications?category=tasks&view=all" className="rounded-xl border p-3 transition-colors hover:bg-muted/40"><span className="block text-xs text-muted-foreground">Tâches</span><span className="mt-1 block text-2xl font-semibold tabular-nums">{unreadTaskNotifications}</span><span className="text-xs text-muted-foreground">alertes non lues</span></Link> : null}
        {canReadConnect ? <Link href="/notifications?category=connect&view=all" className={`rounded-xl border p-3 transition-colors hover:bg-muted/40 ${category === "connect" ? "border-primary/40 bg-primary/[0.05]" : "bg-card"}`}><span className="block text-xs text-muted-foreground">Messages et annonces</span><span className="mt-1 block text-2xl font-semibold tabular-nums">{unreadCount}</span><span className="text-xs text-muted-foreground">notifications non lues</span></Link> : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild size="sm" variant={view === "all" ? "default" : "outline"}><Link href={`/notifications?category=${category}&view=all`}>Toutes</Link></Button>
        <Button asChild size="sm" variant={view === "unread" ? "default" : "outline"}><Link href={`/notifications?category=${category}&view=unread`}>Non lues</Link></Button>
        {category === "connect" || category === "all" ? <>
          <Button asChild size="sm" variant={priority === "important" ? "default" : "outline"}><Link href={`/notifications?category=${category}&view=${view}&priority=important`}>Importantes</Link></Button>
          <Button asChild size="sm" variant={priority === "polls" ? "default" : "outline"}><Link href={`/notifications?category=${category}&view=${view}&priority=polls`}>Sondages</Link></Button>
          <Button asChild size="sm" variant={priority === "messages" ? "default" : "outline"}><Link href={`/notifications?category=${category}&view=${view}&priority=messages`}>Messages</Link></Button>
        </> : null}
      </div>

      {(category === "all" || category === "calendar") && canReadCalendar ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rappels du calendrier</CardTitle>
            <CardDescription>{unreadCalendarCount} rappel{unreadCalendarCount > 1 ? "s" : ""} non lu{unreadCalendarCount > 1 ? "s" : ""} · Les rappels apparaissent ici à l’approche de vos événements.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {visibleCalendarNotifications.length ? visibleCalendarNotifications.map((notification) => (
              <div key={notification.id} className={`flex flex-col gap-3 rounded-xl border p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:justify-between ${notification.read_at ? "bg-gradient-to-br from-card to-muted/20" : "border-primary/30 bg-gradient-to-br from-primary/[0.06] to-card"}`}>
                <Link href="/calendar?view=personal" className="min-w-0 flex-1 hover:underline">
                  <span className="flex flex-wrap items-center gap-2 font-medium">{notification.title}{!notification.read_at ? <Badge variant="info">Nouveau</Badge> : null}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">Début : {dateLabel(notification.starts_at)}</span>
                </Link>
                {!notification.read_at ? (
                  <form action={markCalendarNotificationRead}>
                    <input type="hidden" name="notificationId" value={notification.id} />
                    <Button type="submit" size="sm" variant="outline">Marquer comme lu</Button>
                  </form>
                ) : <Badge variant="secondary">Lu</Badge>}
              </div>
            )) : <p className="py-5 text-center text-sm text-muted-foreground">Aucun rappel pour le moment.</p>}
          </CardContent>
        </Card>
      ) : null}

      {(category === "all" || category === "tasks") && canReadTasks ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rappels des tâches</CardTitle>
            <CardDescription>{unreadTaskNotifications} alerte(s) non lue(s) concernant les tâches qui vous sont attribuées.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {visibleTaskNotifications.length ? visibleTaskNotifications.map((notification) => (
              <div key={notification.id} className={notification.read_at ? "flex flex-col gap-3 rounded-xl border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between" : "flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"}>
                <Link href="/tasks" className="min-w-0 flex-1 hover:underline">
                  <span className="flex flex-wrap items-center gap-2 font-medium">{notification.title}{!notification.read_at ? <Badge variant="info">Nouveau</Badge> : null}<Badge variant={notification.notification_type === "task_overdue" ? "destructive" : "warning"}>{notification.notification_type === "task_overdue" ? "En retard" : "Échéance proche"}</Badge></span>
                  <span className="mt-1 block text-sm text-muted-foreground">{notification.message}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{dateLabel(notification.created_at)}</span>
                </Link>
                {!notification.read_at ? <form action={markTaskNotificationRead}><input type="hidden" name="notification_id" value={notification.id} /><Button type="submit" size="sm" variant="outline">Marquer comme lu</Button></form> : <Badge variant="secondary">Lu</Badge>}
              </div>
            )) : <p className="py-4 text-center text-sm text-muted-foreground">Aucune alerte de tâche pour le moment.</p>}
          </CardContent>
        </Card>
      ) : null}
      {(category === "all" || category === "goals") && canReadGoals ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Objectifs qui vous sont attribués</CardTitle>
            <CardDescription>{unreadGoalNotifications} notification(s) non lue(s) liée(s) à vos objectifs.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {visibleGoalNotifications.length ? visibleGoalNotifications.map((notification) => (
              <div key={notification.id} className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${notification.read_at ? "bg-muted/20" : "border-primary/30 bg-primary/[0.04]"}`}>
                <Link href="/goals" className="min-w-0 flex-1 hover:underline">
                  <span className="flex flex-wrap items-center gap-2 font-medium">{notification.title}{!notification.read_at ? <Badge variant="info">Nouveau</Badge> : null}<Badge variant={notification.notification_type === "goal_overdue" || notification.notification_type === "goal_limit_exceeded" || (notification.notification_type === "goal_team_risk" && notification.title.includes("retard")) ? "destructive" : notification.notification_type === "goal_completed" || notification.notification_type === "goal_reward" ? "success" : notification.notification_type === "goal_team_risk" ? "warning" : "secondary"}>{notification.notification_type === "goal_assigned" ? "Attribution" : notification.notification_type === "goal_due_soon" ? "Échéance proche" : notification.notification_type === "goal_overdue" ? "En retard" : notification.notification_type === "goal_limit_exceeded" ? "Plafond dépassé" : notification.notification_type === "goal_team_risk" ? "Vigilance équipe" : notification.notification_type === "goal_reward" ? "Récompense" : "Objectif atteint"}</Badge></span>
                  <span className="mt-1 block text-sm text-muted-foreground">{notification.message}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{dateLabel(notification.created_at)}</span>
                </Link>
                {!notification.read_at ? (
                  <form action={markGoalNotificationRead}>
                    <input type="hidden" name="notification_id" value={notification.id} />
                    <Button type="submit" size="sm" variant="outline">Marquer comme lu</Button>
                  </form>
                ) : <Badge variant="secondary">Lu</Badge>}
              </div>
            )) : <p className="py-4 text-center text-sm text-muted-foreground">Aucune notification liée aux objectifs.</p>}
          </CardContent>
        </Card>
      ) : null}

      {(category === "all" || category === "connect") && !canReadConnect ? (canReadCalendar || canReadGoals ? null : (
        <Card>
          <CardContent className="py-10 text-center">
            <Bell className="mx-auto mb-3 size-8 text-muted-foreground" />
            <p className="font-medium">Aucune notification disponible</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Votre rôle ne dispose pas de l’accès aux notifications Connect.
            </p>
          </CardContent>
        </Card>
      )) : (category === "all" || category === "connect") && canReadConnect ? (
        <>
          {notificationsUnavailable || spacesUnavailable ? (
            <p role="status" className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
              Le centre de notifications est préparé, mais les tables Connect ne sont pas encore disponibles sur cette base. Il sera activé après validation et application des migrations.
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <Link href="/notifications?priority=important&view=unread" className="rounded-xl border border-warning/40 bg-gradient-to-br from-warning/10 to-card p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <span className="block text-xs font-medium text-muted-foreground">Annonces importantes</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{priorityCounts.important}</span>
              <span className="text-xs text-muted-foreground">non lue{priorityCounts.important > 1 ? "s" : ""}</span>
            </Link>
            <Link href="/notifications?priority=polls&view=unread" className="rounded-xl border border-primary/30 bg-primary/5 p-3 transition-colors hover:bg-primary/10">
              <span className="block text-xs font-medium text-muted-foreground">Sondages à consulter</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{priorityCounts.polls}</span>
              <span className="text-xs text-muted-foreground">non lu{priorityCounts.polls > 1 ? "s" : ""}</span>
            </Link>
            <Link href="/notifications?priority=messages&view=unread" className="rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span className="block text-xs font-medium text-muted-foreground">Messages ordinaires</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{priorityCounts.messages}</span>
              <span className="text-xs text-muted-foreground">non lu{priorityCounts.messages > 1 ? "s" : ""}</span>
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm" variant={view === "all" ? "default" : "outline"}>
                <Link href="/notifications?view=all">Toutes</Link>
              </Button>
              <Button asChild size="sm" variant={view === "unread" ? "default" : "outline"}>
                <Link href="/notifications?view=unread">
                  Non lues{unreadCount ? ` · ${unreadCount}` : ""}
                </Link>
              </Button>
              <Button asChild size="sm" variant={priority === "important" ? "default" : "outline"}>
                <Link href={`/notifications?view=${view}&priority=important`}>Importantes</Link>
              </Button>
              <Button asChild size="sm" variant={priority === "polls" ? "default" : "outline"}>
                <Link href={`/notifications?view=${view}&priority=polls`}>Sondages</Link>
              </Button>
              <Button asChild size="sm" variant={priority === "messages" ? "default" : "outline"}>
                <Link href={`/notifications?view=${view}&priority=messages`}>Messages</Link>
              </Button>
            </div>
            {unreadCount > 0 ? (
              <form action={markAllCommunicationNotificationsRead}>
                <Button type="submit" size="sm" variant="outline">
                  <CheckCheck className="mr-2 size-4" />
                  Tout marquer comme lu
                </Button>
              </form>
            ) : null}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {priority === "important" ? "Annonces importantes" : priority === "polls" ? "Sondages à consulter" : priority === "messages" ? "Messages ordinaires" : view === "unread" ? "Notifications non lues" : "Historique des notifications"}
              </CardTitle>
              <CardDescription>
                {unreadCount} non lue{unreadCount > 1 ? "s" : ""} · Les annonces officielles sont prioritaires, les sondages sont à consulter et les messages restent ordinaires.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {notifications.map((notification) => {
                const presentation = notificationPresentation(notification.notification_type);
                const Icon = presentation.icon;
                const spaceLabel = spaceLabels.get(notification.space_id) ?? "Espace Connect";
                return (
                  <div
                    key={notification.id}
                    className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${notification.read_at ? "bg-muted/20" : "border-primary/30 bg-primary/[0.03]"}`}
                  >
                    <Link href={`/connect?space=${notification.space_id}`} className="flex min-w-0 flex-1 items-start gap-3 hover:underline">
                      <span className="mt-0.5 rounded-lg bg-muted p-2">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2 font-medium">
                          {presentation.title}
                          {!notification.read_at ? <Badge variant="info">Nouveau</Badge> : null}
                          <Badge variant={presentation.variant}>{presentation.priority}</Badge>
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">{presentation.description}</span>
                        <span className="mt-1 block truncate text-xs text-muted-foreground">{spaceLabel} · {dateLabel(notification.created_at)}</span>
                      </span>
                    </Link>
                    {!notification.read_at ? (
                      <form action={markCommunicationNotificationRead} className="sm:shrink-0">
                        <input type="hidden" name="notificationId" value={notification.id} />
                        <Button type="submit" size="sm" variant="outline">Marquer comme lu</Button>
                      </form>
                    ) : (
                      <Badge variant="secondary">Lu</Badge>
                    )}
                  </div>
                );
              })}
              {!notifications.length ? (
                <div className="py-12 text-center">
                  <Bell className="mx-auto mb-3 size-8 text-muted-foreground" />
                  <p className="font-medium">{priority !== "all" ? "Aucune alerte dans cette catégorie" : view === "unread" ? "Vous êtes à jour" : "Aucune notification pour le moment"}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {priority !== "all" ? "Cette catégorie ne contient aucune notification pour le filtre sélectionné." : view === "unread" ? "Vous n’avez aucune notification non lue." : "Les annonces, messages et sondages apparaîtront ici."}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            L’historique affiche les 100 notifications les plus récentes de l’entreprise active.
          </p>
        </>
      ) : null}
    </div>
  );
}

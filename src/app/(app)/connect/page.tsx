import type { Metadata } from "next";
import Link from "next/link";
import { Bell, LockKeyhole, MessageSquare, Megaphone, Plus, Send, Vote, UserRound } from "lucide-react";

import {
  createCommunicationPoll,
  createCommunicationSpace,
  sendCommunicationMessage,
  voteCommunicationPoll,
  moderateCommunicationMessageReport,
  reportCommunicationMessage,
  startDirectCommunication,
} from "@/app/actions/connect";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { ConversationReadTracker } from "@/components/connect/conversation-read-tracker";

export const metadata: Metadata = { title: "DailyFlow Connect" };

type PageProps = { searchParams: Promise<{ space?: string; success?: string; error?: string }> };

const messages = new Map<string, string>([
  ["space-created", "L’espace de communication a été créé."],
  ["message-sent", "Votre message a été envoyé."],
  ["poll-created", "Le sondage a été publié."],
  ["voted", "Votre vote a été enregistré."],
  ["report-sent", "Le signalement a été transmis aux responsables."],
  ["moderation-saved", "La décision de modération a été enregistrée."],
]);
const errors = new Map<string, string>([
  ["invalid", "Vérifiez les informations saisies."],
  ["forbidden", "Vous n’avez pas l’autorisation d’effectuer cette action."],
  ["save", "L’opération n’a pas pu être enregistrée. Réessayez."],
  ["already-voted", "Vous avez déjà participé à ce sondage."],
]);

function isPollClosed(closesAt: string | null) {
  return closesAt ? new Date(closesAt).getTime() <= Date.now() : false;
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export default async function ConnectPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("connect");
  const [context, params] = await Promise.all([getActiveBusinessContext(), searchParams]);
  const organizationId = context.activeOrganization.id;
  const permissions = await getUserPermissionCodes(context.supabase, organizationId, context.user.id);
  const canCreateSpace = permissions.has("members.manage");

  const [spacesResult, notificationsResult, membersResult, directRecipientsResult] = await Promise.all([
    context.supabase.from("communication_spaces")
      .select("id,title,description,space_type,location_id,created_at")
      .eq("organization_id", organizationId).is("archived_at", null)
      .order("created_at", { ascending: false }).limit(100),
    context.supabase.from("communication_notifications")
      .select("id,notification_type,created_at,read_at,space_id")
      .eq("recipient_id", context.user.id).is("read_at", null)
      .order("created_at", { ascending: false }).limit(10),
    canCreateSpace
      ? context.supabase.from("organization_members").select("user_id")
          .eq("organization_id", organizationId).eq("status", "active").limit(100)
      : Promise.resolve({ data: [], error: null }),
    context.supabase.rpc("list_communication_direct_recipients", { p_organization_id: organizationId }),
  ]);
  if (spacesResult.error) throw new Error("Impossible de charger les espaces Connect.");
  if (notificationsResult.error) throw new Error("Impossible de charger les notifications Connect.");
  if (membersResult.error) throw new Error("Impossible de charger les membres de l’entreprise.");
  if (directRecipientsResult.error) throw new Error("Impossible de charger les destinataires des conversations privées.");

  const spaces = spacesResult.data ?? [];
  const selectedSpaceId = spaces.some((space) => space.id === params.space) ? params.space! : spaces[0]?.id;
  const selectedSpace = spaces.find((space) => space.id === selectedSpaceId);
  const isDirectSpace = selectedSpace?.space_type === "direct";
  const directSpaceIds = spaces.filter((space) => space.space_type === "direct").map((space) => space.id);
  const [directMembershipsResult, messagesResult, pollsResult, reportsResult] = await Promise.all([
    directSpaceIds.length
      ? context.supabase.from("communication_space_members")
          .select("space_id,user_id").in("space_id", directSpaceIds).is("left_at", null)
      : Promise.resolve({ data: [], error: null }),
    selectedSpaceId
      ? context.supabase.from("communication_messages")
          .select("id,sender_id,body,created_at")
          .eq("organization_id", organizationId).eq("space_id", selectedSpaceId)
          .is("deleted_at", null).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
    selectedSpaceId && !isDirectSpace
      ? context.supabase.from("communication_polls")
          .select("id,question,closes_at,results_visibility,created_at,communication_poll_options(id,label,sort_order)")
          .eq("organization_id", organizationId).eq("space_id", selectedSpaceId)
          .order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [], error: null }),
    canCreateSpace
      ? context.supabase.from("communication_message_reports")
          .select("id,reported_message_body,reason,details,created_at")
          .eq("organization_id", organizationId).eq("status", "open")
          .order("created_at", { ascending: true }).limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (directMembershipsResult.error) throw new Error("Impossible de charger les participants des conversations privées.");
  if (reportsResult.error) throw new Error("Impossible de charger les signalements.");
  if (messagesResult.error) throw new Error("Impossible de charger les messages de cet espace.");
  if (pollsResult.error) throw new Error("Impossible de charger les sondages de cet espace.");
  const conversationMessages = [...(messagesResult.data ?? [])].reverse();
  const ownMessageIds = conversationMessages.filter((message) => message.sender_id === context.user.id).map((message) => message.id);
  const polls = pollsResult.data ?? [];
  const pollIds = polls.map((poll) => poll.id);
  const [receiptsResult, votesResult] = await Promise.all([
    ownMessageIds.length
      ? context.supabase.from("communication_message_receipts").select("message_id")
          .eq("organization_id", organizationId).eq("user_id", context.user.id).in("message_id", ownMessageIds)
      : Promise.resolve({ data: [], error: null }),
    pollIds.length
      ? context.supabase.from("communication_poll_votes")
          .select("poll_id").eq("user_id", context.user.id).in("poll_id", pollIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (receiptsResult.error) throw new Error("Impossible de charger les accusés de lecture.");
  if (votesResult.error) throw new Error("Impossible de vérifier vos participations aux sondages.");
  const readMessageIds = new Set((receiptsResult.data ?? []).map((receipt) => receipt.message_id));
  const votedPollIds = new Set((votesResult.data ?? []).map((vote) => vote.poll_id));
  const visiblePolls = polls.filter((poll) =>
    votedPollIds.has(poll.id) || isPollClosed(poll.closes_at) || poll.results_visibility === "always",
  );
  const pollResultsResolved = await Promise.all(visiblePolls.map(async (poll) => {
    const { data, error } = await context.supabase.rpc("get_communication_poll_results", { p_poll_id: poll.id });
    if (error) return { pollId: poll.id, available: false, results: [] as { option_id: string; option_label: string; vote_count: number }[] };
    return { pollId: poll.id, available: true, results: (data ?? []) as { option_id: string; option_label: string; vote_count: number }[] };
  }));
  const resultsByPoll = new Map(pollResultsResolved.map((item) => [item.pollId, item]));

  const memberLabels = new Map<string, string>([
    ...(membersResult.data ?? []).map((member) => [member.user_id, `Membre · ${member.user_id.slice(0, 8)}…`] as [string, string]),
    ...((directRecipientsResult.data ?? []) as { user_id: string; role_label: string }[]).map((member) => [
      member.user_id, `${member.role_label} · ${member.user_id.slice(0, 8)}…`,
    ] as [string, string]),
  ]);
  const directPeerBySpace = new Map<string, string>();
  for (const participant of directMembershipsResult.data ?? []) {
    if (participant.user_id !== context.user.id) directPeerBySpace.set(participant.space_id, memberLabels.get(participant.user_id) ?? `Membre · ${participant.user_id.slice(0, 8)}…`);
  }
  const locationNames = new Map(context.locations.map((location) => [location.id, location.name]));
  const selectedSpaceLabel = selectedSpace?.location_id
    ? locationNames.get(selectedSpace.location_id) ?? "Établissement"
    : "Toute l’entreprise";

  return (
    <div className="space-y-6">
      <PageHeader title="DailyFlow Connect"
        description="Les informations et les échanges de votre équipe, au même endroit."
        badge={<Badge variant="info">Communication interne</Badge>} />

      {params.success && messages.get(params.success) ? <p role="status" className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm">{messages.get(params.success)}</p> : null}
      {params.error && errors.get(params.error) ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{errors.get(params.error)}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">Mes espaces</CardTitle><CardDescription>Uniquement les espaces auxquels vous avez accès.</CardDescription></CardHeader>
            <CardContent className="max-h-64 space-y-2 overflow-y-auto overscroll-contain lg:max-h-[calc(100vh-14rem)]">
              {spaces.map((space) => <Link key={space.id} href={`/connect?space=${space.id}`}
                className={`flex items-start gap-2 rounded-lg border px-3 py-3 text-sm transition hover:bg-muted/60 ${space.id === selectedSpaceId ? "border-primary bg-primary/5" : "border-border"}`}>
                {space.space_type === "announcement" ? <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" /> : space.space_type === "direct" ? <UserRound className="mt-0.5 size-4 shrink-0 text-primary" /> : <MessageSquare className="mt-0.5 size-4 shrink-0 text-primary" />}
                <span className="min-w-0"><span className="block truncate font-medium">{space.space_type === "direct" ? directPeerBySpace.get(space.id) ?? "Conversation privée" : space.title}</span><span className="block text-xs text-muted-foreground">{space.space_type === "direct" ? "Conversation individuelle" : space.location_id ? locationNames.get(space.location_id) ?? "Établissement" : "Entreprise"}</span></span>
              </Link>)}
              {!spaces.length ? <p className="py-4 text-sm text-muted-foreground">Aucun espace ne vous est encore attribué.</p> : null}
            </CardContent>
          </Card>

          <details className="group rounded-xl border border-border bg-card p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm font-medium transition hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2"><Plus className="size-5 rounded-full bg-primary p-0.5 text-primary-foreground" /> Nouvelle discussion</span>
              <span className="text-xs text-muted-foreground group-open:hidden">Créer ou ajouter</span>
              <span className="hidden text-xs text-muted-foreground group-open:inline">Fermer</span>
            </summary>
            <div className="mt-3 space-y-4 border-t pt-3">
              <section className="space-y-2">
                <div><h3 className="text-sm font-semibold">Créer un groupe</h3><p className="text-xs text-muted-foreground">Ouvrir un espace commun et choisir les membres.</p></div>
                {canCreateSpace ? <form action={createCommunicationSpace} className="space-y-3">
                  <Input name="title" minLength={2} maxLength={120} placeholder="Nom du groupe" required />
                  <textarea name="description" maxLength={500} rows={2} placeholder="Description (facultative)" className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" />
                  <input type="hidden" name="spaceType" value="group" />
                  <select name="locationId" defaultValue="" className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"><option value="">Toute l’entreprise</option>{context.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select>
                  <fieldset className="space-y-2"><legend className="text-xs font-medium text-muted-foreground">Membres à ajouter</legend><div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-2">
                    {(membersResult.data ?? []).map((member) => <label key={member.user_id} className="flex items-center gap-2 text-xs"><input type="checkbox" name="memberIds" value={member.user_id} defaultChecked={member.user_id === context.user.id} className="accent-primary" />{memberLabels.get(member.user_id)}</label>)}
                  </div></fieldset>
                  <Button type="submit" className="w-full">Créer le groupe</Button>
                </form> : <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">La création de groupes est réservée aux membres autorisés.</p>}
              </section>
              <section className="space-y-2 border-t pt-3">
                <div><h3 className="text-sm font-semibold">Discussion individuelle</h3><p className="text-xs text-muted-foreground">Démarrer un échange privé avec un membre actif.</p></div>
                <form action={startDirectCommunication} className="space-y-2">
                  <select name="recipientId" defaultValue="" required className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm">
                    <option value="" disabled>Choisir un membre</option>
                    {((directRecipientsResult.data ?? []) as { user_id: string; role_label: string }[]).map((member) => (
                      <option key={member.user_id} value={member.user_id}>{member.role_label} · {member.user_id.slice(0, 8)}…</option>
                    ))}
                  </select>
                  <Button type="submit" className="w-full" variant="outline" disabled={!directRecipientsResult.data?.length}>Démarrer la discussion</Button>
                </form>
              </section>
            </div>
          </details>
        </aside>

        <div className="min-w-0 space-y-4">
          {selectedSpace ? <>
            <ConversationReadTracker spaceId={selectedSpace.id} />
            <Card><CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><h2 className="truncate font-semibold">{selectedSpace.title}</h2><p className="text-xs text-muted-foreground">{selectedSpace.space_type === "direct" ? `Conversation privée avec ${directPeerBySpace.get(selectedSpace.id) ?? "un membre"}` : `${selectedSpaceLabel} · ${selectedSpace.space_type === "announcement" ? "Annonces" : "Discussion d’équipe"}`}</p></div>
              <Badge variant="outline"><LockKeyhole className="mr-1 size-3" /> Privé</Badge>
            </CardContent></Card>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Messages et annonces</CardTitle><CardDescription>Les messages sont visibles uniquement par les membres de cet espace. L’ouverture de la conversation confirme automatiquement leur lecture.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <div className="max-h-[min(58vh,440px)] space-y-3 overflow-y-auto overscroll-contain rounded-lg bg-muted/20 p-3 [scrollbar-gutter:stable]">
                  {conversationMessages.map((message) => {
                    const mine = message.sender_id === context.user.id;
                    return <div key={message.id} className={`max-w-[90%] rounded-2xl border p-3 text-sm shadow-sm transition-shadow duration-200 hover:shadow-md ${mine ? "ml-auto border-primary/20 bg-gradient-to-br from-primary/10 to-card" : "border-border bg-gradient-to-br from-card to-muted/20"}`}>
                      <p className="mb-1 text-[11px] text-muted-foreground">{mine ? "Vous" : memberLabels.get(message.sender_id) ?? `Membre · ${message.sender_id.slice(0, 8)}…`} · {dateLabel(message.created_at)}</p>
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                      {mine ? <p className="mt-1 text-right text-[10px] text-muted-foreground">{readMessageIds.has(message.id) ? "Lu" : "Envoyé"}</p> : (
                        <details className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                          <summary className="cursor-pointer">Signaler ce message</summary>
                          <form action={reportCommunicationMessage} className="mt-2 space-y-2">
                            <input type="hidden" name="messageId" value={message.id} />
                            <input type="hidden" name="spaceId" value={selectedSpace.id} />
                            <select name="reason" defaultValue="other" className="h-9 w-full rounded-md border border-input bg-card px-2 text-xs">
                              <option value="inappropriate">Contenu inapproprié</option>
                              <option value="harassment">Harcèlement</option>
                              <option value="spam">Spam</option>
                              <option value="confidential_data">Information confidentielle</option>
                              <option value="other">Autre motif</option>
                            </select>
                            <Input name="details" maxLength={1000} placeholder="Précisions (facultatives)" />
                            <Button type="submit" size="sm" variant="outline">Envoyer le signalement</Button>
                          </form>
                        </details>
                      )}
                    </div>;
                  })}
                  {!conversationMessages.length ? <p className="py-8 text-center text-sm text-muted-foreground">Pas encore de message. Lancez la conversation.</p> : null}
                </div>
                <form action={sendCommunicationMessage} className="sticky bottom-0 z-10 -mx-1 flex gap-2 border-t bg-card/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur"><input type="hidden" name="spaceId" value={selectedSpace.id} /><Input name="body" minLength={1} maxLength={5000} placeholder="Écrire un message…" required /><Button type="submit" aria-label="Envoyer le message"><Send className="size-4" /></Button></form>
              </CardContent>
            </Card>

            {selectedSpace.space_type !== "direct" ? <Card>
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Vote className="size-4" /> Sondages de l’équipe</CardTitle><CardDescription>Un vote par personne. Les résultats sont agrégés et ne révèlent pas les choix individuels.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {polls.map((poll) => {
                  const options = [...(poll.communication_poll_options ?? [])].sort((a, b) => a.sort_order - b.sort_order);
                  const alreadyVoted = votedPollIds.has(poll.id);
                  const closed = isPollClosed(poll.closes_at);
                  const result = resultsByPoll.get(poll.id);
                  return <div key={poll.id} className="rounded-xl border p-3">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{poll.question}</p><Badge variant={closed ? "secondary" : "outline"}>{closed ? "Clôturé" : "Ouvert"}</Badge></div>
                    {!alreadyVoted && !closed ? <form action={voteCommunicationPoll} className="space-y-2"><input type="hidden" name="pollId" value={poll.id} /><input type="hidden" name="spaceId" value={selectedSpace.id} />{options.map((option) => <label key={option.id} className="flex items-center gap-2 text-sm"><input type="radio" name="optionId" value={option.id} required className="accent-primary" />{option.label}</label>)}<Button type="submit" size="sm">Voter</Button></form> : null}
                    {result?.available ? <div className="mt-3 space-y-2 border-t pt-3">{result.results.map((item) => {
                      const total = result.results.reduce((sum, row) => sum + Number(row.vote_count), 0);
                      const percent = total ? Math.round((Number(item.vote_count) / total) * 100) : 0;
                      return <div key={item.option_id} className="space-y-1"><div className="flex justify-between gap-2 text-xs"><span>{item.option_label}</span><span className="tabular-nums">{item.vote_count} · {percent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></div></div>;
                    })}<p className="text-[11px] text-muted-foreground">{result.results.reduce((sum, row) => sum + Number(row.vote_count), 0)} participation(s)</p></div> : alreadyVoted ? <p className="mt-2 text-xs text-muted-foreground">Votre vote est enregistré. Les résultats ne sont pas encore disponibles.</p> : closed ? <p className="mt-2 text-xs text-muted-foreground">Ce sondage est clôturé.</p> : null}
                  </div>;
                })}
                {!polls.length ? <p className="text-sm text-muted-foreground">Aucun sondage dans cet espace.</p> : null}
                <form action={createCommunicationPoll} className="space-y-3 rounded-lg bg-muted/30 p-3">
                  <input type="hidden" name="spaceId" value={selectedSpace.id} /><p className="text-sm font-semibold">Créer un sondage</p>
                  <Input name="question" minLength={5} maxLength={500} placeholder="Votre question…" required />
                  <textarea name="options" rows={3} placeholder={"Une réponse par ligne\nOui\nNon"} className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm" required />
                  <label className="block space-y-1 text-xs text-muted-foreground">Date de clôture (facultative)<Input name="closesOn" type="datetime-local" /></label>
                  <Button type="submit" size="sm" variant="outline">Publier le sondage</Button>
                </form>
              </CardContent>
            </Card> : null}
          </> : <Card><CardContent className="flex min-h-64 flex-col items-center justify-center p-8 text-center"><MessageSquare className="mb-3 size-8 text-muted-foreground" /><h2 className="font-semibold">Bienvenue dans DailyFlow Connect</h2><p className="mt-2 max-w-md text-sm text-muted-foreground">Les annonces, discussions et sondages auxquels vous êtes autorisé apparaîtront ici. Un responsable peut créer votre premier espace.</p></CardContent></Card>}
        </div>
      </div>

      {canCreateSpace ? <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Modération des messages</CardTitle>
          <CardDescription>Signalements transmis par les membres. Le texte signalé est conservé pour permettre une vérification.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(reportsResult.data ?? []).map((report) => (
            <div key={report.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="warning">{report.reason === "confidential_data" ? "Information confidentielle" : report.reason === "harassment" ? "Harcèlement" : report.reason === "spam" ? "Spam" : report.reason === "inappropriate" ? "Contenu inapproprié" : "Autre motif"}</Badge>
                <span className="text-xs text-muted-foreground">{dateLabel(report.created_at)}</span>
              </div>
              <blockquote className="rounded-md bg-muted/40 p-3 text-sm">{report.reported_message_body}</blockquote>
              {report.details ? <p className="text-sm text-muted-foreground">Précisions : {report.details}</p> : null}
              <div className="flex flex-wrap gap-2">
                {(["reviewed", "dismissed", "message_removed"] as const).map((decision) => (
                  <form key={decision} action={moderateCommunicationMessageReport}>
                    <input type="hidden" name="reportId" value={report.id} />
                    <input type="hidden" name="decision" value={decision} />
                    <Button type="submit" size="sm" variant={decision === "message_removed" ? "destructive" : "outline"}>
                      {decision === "reviewed" ? "Examiner" : decision === "dismissed" ? "Classer sans suite" : "Supprimer le message"}
                    </Button>
                  </form>
                ))}
              </div>
            </div>
          ))}
          {!reportsResult.data?.length ? <p className="text-sm text-muted-foreground">Aucun signalement en attente.</p> : null}
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Bell className="size-4" /> Notifications récentes</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {(notificationsResult.data ?? []).map((notification) => <Link key={notification.id} href={`/connect?space=${notification.space_id}`} className="flex items-center justify-between gap-3 rounded-xl border bg-gradient-to-br from-card to-muted/20 p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"><span className="min-w-0"><span className="block text-sm font-medium">{notification.notification_type === "announcement" ? "Nouvelle annonce" : notification.notification_type === "new_poll" ? "Nouveau sondage" : "Nouveau message"}</span><span className="block text-xs text-muted-foreground">{dateLabel(notification.created_at)} · Ouvrir la conversation pour marquer comme lu</span></span><MessageSquare className="size-4 shrink-0 text-muted-foreground" /></Link>)}
          {!notificationsResult.data?.length ? <p className="text-sm text-muted-foreground">Aucune nouvelle notification.</p> : null}
        </CardContent>
      </Card>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="size-3" /> Les espaces et messages sont isolés par entreprise et par membres autorisés. Les données financières ne sont pas affichées dans Connect.</p>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Award, CheckCircle2, Flag, Target, TrendingUp, Trophy } from "lucide-react";

import { addGoalTeamMember, archiveGoalTeam, assignGoalToMember, assignGoalToTeam, createGoal, createGoalCampaign, createGoalTeam, removeGoalTeamMember, revokeGoalAssignment, revokeGoalTeamAssignment, updateGoalProgress } from "@/app/actions/goals";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney, currencyExponent, type CurrencyCode } from "@/lib/money";
import { getUserPermissionCodes, requireModuleReadPermission } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

export const metadata: Metadata = { title: "Objectifs" };
type PageProps = { searchParams?: Promise<{ success?: string; error?: string; period?: string; user_id?: string }> };

const errors: Record<string, string> = {
  "no-location": "Sélectionnez d&#39;abord un établissement.",
  forbidden: "Votre rôle ne permet pas de gérer les objectifs.",
  invalid: "Vérifiez le titre, la cible et les dates.",
  save: "L&#39;objectif n&#39;a pas pu être créé. Réessayez.",
  update: "La progression n'a pas pu être enregistrée.",
  member: "Ce compte n'est plus membre actif de l'entreprise.",
  "member-permission": "Ce membre ne dispose pas des permissions nécessaires pour consulter cet objectif.",
  "team-member-permission": "Ce membre ne peut pas rejoindre cette équipe car un objectif attribué nécessite des permissions supplémentaires.",
  "member-location": "Ce membre n’a pas accès à cet établissement.",
  "team-member-location": "Ce membre ne peut pas rejoindre cette équipe car il n’a pas accès à l’un de ses établissements.",
  "team-location": "Tous les membres de cette équipe doivent avoir accès à l’établissement de l’objectif.",
  "team-permission": "Tous les membres de cette équipe doivent avoir les permissions nécessaires pour recevoir cet objectif.",
  assign: "Affectation impossible.",
  team: "Création d’équipe impossible.",
  "team-member": "Ajout du membre impossible.",
  "team-assign": "Affectation collective impossible.",
  "team-member-remove": "Impossible de retirer ce membre de l’équipe.",
  "team-archive": "Impossible d’archiver cette équipe.",
  "campaign-invalid": "Vérifiez les informations et sélectionnez au moins deux établissements.",
  "campaign-location": "Un des établissements sélectionnés est inactif ou inaccessible.",
  "campaign-save": "La création de l’objectif multi-établissements a échoué.",
  "assignment-revoke": "Impossible de retirer cette affectation individuelle.",
  "team-assignment-revoke": "Impossible de retirer cette affectation collective.",
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(value + "T12:00:00Z"));
}

function shiftDate(value: string, days: number) {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function validToday(timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  }
}

export default async function GoalsPage({ searchParams }: PageProps) {
  await requireModuleReadPermission("goals");
  const [context, params] = await Promise.all([
    getActiveBusinessContext(),
    searchParams ?? Promise.resolve({} as NonNullable<Awaited<PageProps["searchParams"]>>),
  ]);
  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );
  const canManage = permissions.has("goals.manage");
  const today = validToday(context.activeOrganization.timezone || "Africa/Abidjan");
  const requestedPeriod = params.period ?? "30";
  const period = ["7", "30", "90", "all"].includes(requestedPeriod) ? requestedPeriod : "30";
  const periodDays = period === "all" ? null : Number(period);
  const periodFromDate = periodDays === null ? "2000-01-01" : shiftDate(today, -(periodDays - 1));
  const periodToDate = today;
  const previousPeriodFromDate = periodDays === null ? null : shiftDate(periodFromDate, -periodDays);
  const previousPeriodToDate = periodDays === null ? null : shiftDate(periodFromDate, -1);

  if (!context.activeLocation) {
    return <div className="space-y-6"><PageHeader title="Objectifs" description="Définissez et suivez les résultats à atteindre."/><Card><CardContent className="p-6 text-center"><p className="text-sm font-medium">Aucun établissement sélectionné</p><Link href="/locations" className="mt-3 inline-block text-sm text-primary hover:underline">Voir les établissements</Link></CardContent></Card></div>;
  }

  const { data: goals, error } = await context.supabase
    .from("goals")
    .select("id,title,description,goal_type,product_id,target_value,current_value,unit_label,starts_on,due_on,status,created_at")
    .eq("organization_id", context.activeOrganization.id)
    .eq("location_id", context.activeLocation.id)
    .order("due_on", { ascending: true })
    .limit(200);
  if (error) throw new Error("Impossible de charger les objectifs.");

  const automaticGoals = (goals ?? []).filter((goal) => goal.goal_type !== "manual" && goal.status !== "cancelled");
  const metricResults = await Promise.all(automaticGoals.map(async (goal) => {
    const { data, error: metricError } = await context.supabase.rpc("get_goal_metric_progress", {
      p_organization_id: context.activeOrganization.id,
      p_location_id: context.activeLocation!.id,
      p_goal_id: goal.id,
    });
    if (metricError) throw new Error("Impossible de calculer la progression automatique des objectifs.");
    return [goal.id, Number(data ?? 0)] as const;
  }));
  const metricValues = new Map(metricResults);

  const [assignmentsResult, membersResult, teamsResult, teamMembersResult, teamAssignmentsResult, auditResult, productsResult, leaderboardResult, organizationLeaderboardResult, previousLeaderboardResult, previousOrganizationLeaderboardResult, rewardLeaderboardResult, teamRewardLeaderboardResult, teamPerformanceResult, previousTeamPerformanceResult, locationComparisonResult, previousLocationComparisonResult, locationsResult, campaignLinksResult, assignmentEventsResult] = await Promise.all([
    context.supabase.from("goal_assignments").select("goal_id,user_id").eq("organization_id", context.activeOrganization.id).eq("location_id", context.activeLocation.id),
    canManage ? context.supabase.rpc("list_goal_members", { p_organization_id: context.activeOrganization.id }) : Promise.resolve({ data: [], error: null }),
    context.supabase.from("goal_teams").select("id,name,description").eq("organization_id", context.activeOrganization.id).eq("is_active", true).order("name"),
    context.supabase.from("goal_team_members").select("team_id,user_id").eq("organization_id", context.activeOrganization.id),
    context.supabase.from("goal_team_assignments").select("goal_id,team_id").eq("organization_id", context.activeOrganization.id).eq("location_id", context.activeLocation.id),
    context.supabase.from("goal_audit_events").select("id,goal_id,event_type,old_values,new_values,created_at").eq("organization_id", context.activeOrganization.id).eq("location_id", context.activeLocation.id).gte("created_at", periodFromDate + "T00:00:00.000Z").lte("created_at", periodToDate + "T23:59:59.999Z").order("created_at", { ascending: false }).limit(100),
    permissions.has("stock.read") ? context.supabase.from("products").select("id,name,unit_code").eq("organization_id", context.activeOrganization.id).eq("track_inventory", true).eq("is_active", true).order("name") : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_goal_leaderboard_period", { p_organization_id: context.activeOrganization.id, p_location_id: context.activeLocation.id, p_from_date: periodFromDate, p_to_date: periodToDate, p_limit: 10 }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_organization_goal_leaderboard_period", { p_organization_id: context.activeOrganization.id, p_from_date: periodFromDate, p_to_date: periodToDate, p_limit: 10 }) : Promise.resolve({ data: [], error: null }),
    canManage && previousPeriodFromDate && previousPeriodToDate ? context.supabase.rpc("get_goal_leaderboard_period", { p_organization_id: context.activeOrganization.id, p_location_id: context.activeLocation.id, p_from_date: previousPeriodFromDate, p_to_date: previousPeriodToDate, p_limit: 50 }) : Promise.resolve({ data: [], error: null }),
    canManage && previousPeriodFromDate && previousPeriodToDate ? context.supabase.rpc("get_organization_goal_leaderboard_period", { p_organization_id: context.activeOrganization.id, p_from_date: previousPeriodFromDate, p_to_date: previousPeriodToDate, p_limit: 50 }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_goal_reward_leaderboard", { p_organization_id: context.activeOrganization.id, p_from_date: periodFromDate, p_to_date: periodToDate, p_limit: 10 }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_goal_team_reward_leaderboard", { p_organization_id: context.activeOrganization.id, p_from_date: periodFromDate, p_to_date: periodToDate, p_limit: 10 }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_goal_team_performance_period", { p_organization_id: context.activeOrganization.id, p_location_id: context.activeLocation.id, p_from_date: periodFromDate, p_to_date: periodToDate, p_limit: 20 }) : Promise.resolve({ data: [], error: null }),
    canManage && previousPeriodFromDate && previousPeriodToDate ? context.supabase.rpc("get_goal_team_performance_period", { p_organization_id: context.activeOrganization.id, p_location_id: context.activeLocation.id, p_from_date: previousPeriodFromDate, p_to_date: previousPeriodToDate, p_limit: 50 }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.rpc("get_goal_location_comparison_period", { p_organization_id: context.activeOrganization.id, p_from_date: periodFromDate, p_to_date: periodToDate }) : Promise.resolve({ data: [], error: null }),
    canManage && previousPeriodFromDate && previousPeriodToDate ? context.supabase.rpc("get_goal_location_comparison_period", { p_organization_id: context.activeOrganization.id, p_from_date: previousPeriodFromDate, p_to_date: previousPeriodToDate }) : Promise.resolve({ data: [], error: null }),
    canManage ? context.supabase.from("locations").select("id,name").eq("organization_id", context.activeOrganization.id).eq("is_active", true).order("name") : Promise.resolve({ data: [], error: null }),
    context.supabase.from("goal_campaign_locations").select("campaign_id,location_id,goal_id").eq("organization_id", context.activeOrganization.id),
    canManage ? context.supabase.from("goal_assignment_events").select("id,goal_id,target_user_id,team_id,event_type,created_at").eq("organization_id", context.activeOrganization.id).eq("location_id", context.activeLocation.id).gte("created_at", periodFromDate + "T00:00:00.000Z").lte("created_at", periodToDate + "T23:59:59.999Z").order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
  ]);
  if (assignmentsResult.error) throw new Error("Impossible de charger les affectations des objectifs.");
  if (membersResult.error) throw new Error("Impossible de charger les membres disponibles.");
  if (teamsResult.error || teamMembersResult.error || teamAssignmentsResult.error) throw new Error("Impossible de charger les équipes.");
  if (auditResult.error) throw new Error("Impossible de charger l’historique des objectifs.");
  if (productsResult.error) throw new Error("Impossible de charger les produits suivis en stock.");
  if (leaderboardResult.error || organizationLeaderboardResult.error || previousLeaderboardResult.error || previousOrganizationLeaderboardResult.error || rewardLeaderboardResult.error || teamRewardLeaderboardResult.error || teamPerformanceResult.error || previousTeamPerformanceResult.error || locationComparisonResult.error || previousLocationComparisonResult.error) throw new Error("Impossible de charger les comparaisons de performance.");
  if (locationsResult.error || campaignLinksResult.error) throw new Error("Impossible de charger les objectifs multi-établissements.");
  if (assignmentEventsResult.error) throw new Error("Impossible de charger l’historique des affectations.");
  const campaignLinks = campaignLinksResult.data ?? [];
  const campaignIds = [...new Set(campaignLinks.map((item) => item.campaign_id))];
  const campaignGoalIds = [...new Set(campaignLinks.map((item) => item.goal_id))];
  const [campaignsResult, campaignGoalsResult] = campaignIds.length ? await Promise.all([
    context.supabase.from("goal_campaigns").select("id,title,description,goal_type,target_value,unit_label,starts_on,due_on").eq("organization_id", context.activeOrganization.id).in("id", campaignIds),
    context.supabase.from("goals").select("id,title,goal_type,product_id,target_value,current_value,unit_label,starts_on,due_on,status,location_id").eq("organization_id", context.activeOrganization.id).in("id", campaignGoalIds),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  if (campaignsResult.error || campaignGoalsResult.error) throw new Error("Impossible de charger les objectifs multi-établissements.");
  const campaignNames = new Map((locationsResult.data ?? []).map((location) => [location.id, location.name]));
  const campaignGoals = campaignGoalsResult.data ?? [];
  const campaignMetrics = await Promise.all(campaignGoals.filter((goal) => goal.goal_type !== "manual" && goal.status !== "cancelled").map(async (goal) => {
    const { data, error: metricError } = await context.supabase.rpc("get_goal_metric_progress", {
      p_organization_id: context.activeOrganization.id, p_location_id: goal.location_id, p_goal_id: goal.id,
    });
    if (metricError) throw new Error("Impossible de calculer la progression multi-établissements.");
    return [goal.id, Number(data ?? 0)] as const;
  }));
  const campaignMetricValues = new Map(campaignMetrics);
  const campaignLeaderboardResults = canManage ? await Promise.all((campaignsResult.data ?? []).map(async (campaign) => {
    const { data, error: rankingError } = await context.supabase.rpc("get_goal_campaign_leaderboard", {
      p_organization_id: context.activeOrganization.id, p_campaign_id: campaign.id, p_limit: 10,
    });
    if (rankingError) throw new Error("Impossible de charger le classement consolidé des objectifs.");
    return [campaign.id, data ?? []] as const;
  })) : [];
  const campaignLeaderboards = new Map(campaignLeaderboardResults);
  const campaignGoalsById = new Map(campaignGoals.map((goal) => [goal.id, goal]));
  const campaignLocationsByCampaign = new Map<string, typeof campaignLinks>();
  for (const link of campaignLinks) {
    const current = campaignLocationsByCampaign.get(link.campaign_id) ?? [];
    current.push(link);
    campaignLocationsByCampaign.set(link.campaign_id, current);
  }
  const stockProducts = productsResult.data ?? [];
  const stockProductLabels = new Map(stockProducts.map((product) => [product.id, product.name]));
  type GoalMember = { user_id: string; email: string; role_name: string };
  const goalMembers = (membersResult.data ?? []) as GoalMember[];
  const requestedHistoryUser = canManage ? goalMembers.find((member) => member.user_id === params.user_id) : undefined;
  const historyUserId = requestedHistoryUser?.user_id ?? context.user.id;
  const historyResult = await context.supabase.rpc("get_goal_performance_history", {
    p_organization_id: context.activeOrganization.id, p_location_id: context.activeLocation.id,
    p_user_id: historyUserId, p_from_date: periodFromDate, p_to_date: periodToDate,
  });
  if (historyResult.error) throw new Error("Impossible de charger l’historique des performances.");
  const performanceHistory = (historyResult.data ?? []) as Array<{
    snapshot_date: string; assigned_goals: number; completed_goals: number;
    completion_rate: number; average_progress: number | null;
  }>;
  const rewardsResult = await context.supabase.from("goal_reward_events")
    .select("id,goal_title,points,badge_code,awarded_at")
    .eq("organization_id", context.activeOrganization.id)
    .eq("recipient_id", context.user.id)
    .order("awarded_at", { ascending: false })
    .limit(50);
  if (rewardsResult.error) throw new Error("Impossible de charger vos récompenses.");
  const rewardEvents = rewardsResult.data ?? [];
  const totalRewardPoints = rewardEvents.reduce((total, reward) => total + reward.points, 0);
  const nextRewardMilestone = [50, 100, 250, 500, 1000].find((milestone) => milestone > totalRewardPoints) ?? null;
  const earnedRewardBadge = totalRewardPoints >= 1000 ? "Champion" : totalRewardPoints >= 500 ? "Expert" : totalRewardPoints >= 250 ? "Performant" : totalRewardPoints >= 100 ? "Engagé" : totalRewardPoints >= 50 ? "Motivé" : "Débutant";
  const historyChartPoints = performanceHistory.map((point, index) => {
    const x = performanceHistory.length === 1 ? 320 : 24 + index * (592 / (performanceHistory.length - 1));
    const y = 154 - Math.max(0, Math.min(100, Number(point.completion_rate))) * 1.25;
    return x + "," + y;
  }).join(" ");
  const memberLabels = new Map(goalMembers.map((member) => [member.user_id, member.email + " · " + member.role_name]));
  type GoalTeam = { id: string; name: string; description: string | null };
  const goalTeams = (teamsResult.data ?? []) as GoalTeam[];
  const leaderboardEntries = (leaderboardResult.data ?? []) as Array<{ user_id: string; email: string | null; assigned_goals: number; completed_goals: number; completion_rate: number }>;
  const organizationLeaderboardEntries = (organizationLeaderboardResult.data ?? []) as Array<{ user_id: string; email: string | null; assigned_goals: number; completed_goals: number; completion_rate: number }>;
  const rewardLeaderboardEntries = (rewardLeaderboardResult.data ?? []) as Array<{ user_id: string; email: string | null; points: number; rewards: number; completed_goals: number }>;
  const teamRewardLeaderboardEntries = (teamRewardLeaderboardResult.data ?? []) as Array<{ team_id: string; team_name: string; points: number; rewards: number; completed_goals: number }>;
  const previousLeaderboardEntries = (previousLeaderboardResult.data ?? []) as Array<{ user_id: string; email: string | null; assigned_goals: number; completed_goals: number; completion_rate: number }>;
  const previousOrganizationLeaderboardEntries = (previousOrganizationLeaderboardResult.data ?? []) as Array<{ user_id: string; email: string | null; assigned_goals: number; completed_goals: number; completion_rate: number }>;
  type TeamPerformance = { team_id: string; team_name: string; member_count: number; assigned_goals: number; completed_goals: number; completion_rate: number };
  type LocationComparison = { location_id: string; location_name: string; assigned_goals: number; completed_goals: number; completion_rate: number; teams_involved: number };
  const teamPerformanceEntries = (teamPerformanceResult.data ?? []) as TeamPerformance[];
  const previousTeamPerformanceEntries = (previousTeamPerformanceResult.data ?? []) as TeamPerformance[];
  const locationComparisonEntries = (locationComparisonResult.data ?? []) as LocationComparison[];
  const previousLocationComparisonEntries = (previousLocationComparisonResult.data ?? []) as LocationComparison[];
  const previousTeamPerformanceById = new Map(previousTeamPerformanceEntries.map((entry) => [entry.team_id, entry]));
  const previousLocationComparisonById = new Map(previousLocationComparisonEntries.map((entry) => [entry.location_id, entry]));
  const previousLeaderboardByUser = new Map(previousLeaderboardEntries.map((entry) => [entry.user_id, entry]));
  const previousOrganizationLeaderboardByUser = new Map(previousOrganizationLeaderboardEntries.map((entry) => [entry.user_id, entry]));
  const teamMembersByTeam = new Map<string, string[]>();
  for (const item of teamMembersResult.data ?? []) {
    const current = teamMembersByTeam.get(item.team_id) ?? [];
    current.push(item.user_id);
    teamMembersByTeam.set(item.team_id, current);
  }
  const teamLabels = new Map(goalTeams.map((team) => [team.id, team.name]));
  const teamAssignmentsByGoal = new Map<string, string[]>();
  for (const item of teamAssignmentsResult.data ?? []) {
    const current = teamAssignmentsByGoal.get(item.goal_id) ?? [];
    current.push(item.team_id);
    teamAssignmentsByGoal.set(item.goal_id, current);
  }
  const assignmentsByGoal = new Map<string, string[]>();
  for (const assignment of assignmentsResult.data ?? []) {
    const current = assignmentsByGoal.get(assignment.goal_id) ?? [];
    current.push(assignment.user_id);
    assignmentsByGoal.set(assignment.goal_id, current);
  }

  // Détecte les objectifs collectifs dont le rythme actuel compromet l'échéance.
  const teamRiskSignals: Array<{
    goal_id: string; goal_title: string; team_id: string; team_name: string;
    current_percent: number; expected_percent: number; due_on: string; goal_type: string;
    severity: "overdue" | "at_risk";
  }> = [];
  for (const goal of goals ?? []) {
    if (goal.status !== "active" || goal.due_on < today) {
      if (goal.status === "active" && goal.due_on < today) {
        for (const teamId of teamAssignmentsByGoal.get(goal.id) ?? []) {
          teamRiskSignals.push({
            goal_id: goal.id, goal_title: goal.title, team_id: teamId,
            team_name: teamLabels.get(teamId) ?? "Équipe",
            current_percent: Math.min(100, Math.max(0, Math.round((goal.goal_type === "manual" ? Number(goal.current_value) : metricValues.get(goal.id) ?? 0) / Number(goal.target_value) * 100))),
            expected_percent: 100, due_on: goal.due_on, goal_type: goal.goal_type, severity: "overdue",
          });
        }
      }
      continue;
    }
    if (goal.starts_on > today) continue;
    const startMs = new Date(goal.starts_on + "T00:00:00Z").getTime();
    const dueMs = new Date(goal.due_on + "T00:00:00Z").getTime();
    const todayMs = new Date(today + "T00:00:00Z").getTime();
    const totalDays = Math.max(1, Math.ceil((dueMs - startMs) / 86_400_000));
    const elapsedDays = Math.max(0, Math.min(totalDays, Math.ceil((todayMs - startMs) / 86_400_000)));
    const expectedPercent = Math.round(elapsedDays / totalDays * 100);
    const currentValue = goal.goal_type === "manual" ? Number(goal.current_value) : metricValues.get(goal.id) ?? 0;
    const currentPercent = Math.min(100, Math.max(0, Math.round(currentValue / Number(goal.target_value) * 100)));
    // Pour un plafond de dépenses, dépasser le rythme budgétaire est le risque ;
    // pour les autres objectifs, c'est au contraire un retard de progression.
    const paceGap = goal.goal_type === "expense_limit"
      ? currentPercent - expectedPercent
      : expectedPercent - currentPercent;
    if (paceGap < 15) continue;
    for (const teamId of teamAssignmentsByGoal.get(goal.id) ?? []) {
      teamRiskSignals.push({
        goal_id: goal.id, goal_title: goal.title, team_id: teamId,
        team_name: teamLabels.get(teamId) ?? "Équipe",
        current_percent: currentPercent, expected_percent: expectedPercent,
        due_on: goal.due_on, goal_type: goal.goal_type, severity: "at_risk",
      });
    }
  }
  teamRiskSignals.sort((a, b) => (a.severity === b.severity ? a.due_on.localeCompare(b.due_on) : a.severity === "overdue" ? -1 : 1));

  const auditEvents = auditResult.data ?? [];
  const goalTitles = new Map((goals ?? []).map((goal) => [goal.id, goal.title]));
  const eventLabels: Record<string, string> = { created: "Objectif créé", progress_updated: "Progression modifiée", status_changed: "Statut modifié", goal_updated: "Paramètres modifiés", deleted: "Objectif supprimé" };
  const activeGoals = (goals ?? []).filter((goal) => goal.status === "active").length;
  const completedGoals = (goals ?? []).filter((goal) => goal.status === "completed").length;
  const overdueGoals = (goals ?? []).filter((goal) => goal.status === "active" && goal.due_on < today).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Objectifs"
        description={`Objectifs et résultats — ${context.activeLocation.name}`}
        badge={<Badge variant="info">Suivi des résultats</Badge>}
        actions={<Link href="/reports" className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-accent">Rapports <ArrowUpRight className="size-4"/></Link>}
      />
      {params.success === "created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">L&#39;objectif a été créé.</p> : null}
      {params.success === "updated" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">La progression a été mise à jour.</p> : null}
      {params.success === "assigned" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">L’objectif a été attribué au membre sélectionné.</p> : null}
      {params.success === "team-created" || params.success === "team-member" || params.success === "team-assigned" || params.success === "team-member-removed" || params.success === "team-archived" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">{params.success === "team-created" ? "Équipe créée." : params.success === "team-member" ? "Membre ajouté à l’équipe." : params.success === "team-assigned" ? "Objectif attribué à l’équipe." : params.success === "team-member-removed" ? "Membre retiré de l’équipe." : "Équipe archivée."}</p> : null}
      {params.success === "campaign-created" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Objectif créé pour les établissements sélectionnés.</p> : null}
      {params.success === "assignment-revoked" || params.success === "team-assignment-revoked" ? <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">{params.success === "assignment-revoked" ? "Affectation individuelle retirée." : "Affectation de l’équipe retirée."}</p> : null}
      {params.error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errors[params.error] ?? "Une erreur est survenue."}</p> : null}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Award className="size-5 text-primary"/>Mes récompenses</CardTitle><CardDescription>Gagnez des points de reconnaissance lorsque les objectifs qui vous sont attribués sont atteints. Ces points ne sont pas de l’argent et ne sont pas convertibles en paiement.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <div className="rounded-xl border bg-muted/20 p-4"><p className="text-sm text-muted-foreground">Total de points</p><p className="mt-1 text-3xl font-bold tabular-nums">{totalRewardPoints}</p><Badge variant="secondary" className="mt-2">{earnedRewardBadge}</Badge>{nextRewardMilestone ? <p className="mt-3 text-xs text-muted-foreground">{nextRewardMilestone-totalRewardPoints} points avant le prochain niveau ({nextRewardMilestone}).</p> : <p className="mt-3 text-xs text-muted-foreground">Tous les niveaux sont débloqués.</p>}</div>
          <div className="space-y-2">{rewardEvents.length ? rewardEvents.slice(0,5).map((reward) => <div key={reward.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{reward.goal_title}</p><p className="text-xs text-muted-foreground">{dateLabel(reward.awarded_at.slice(0,10))}</p></div><Badge variant="success">+{reward.points} pts</Badge></div>) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Vos premières récompenses apparaîtront ici après l’atteinte d’un objectif qui vous est attribué.</p>}</div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Objectifs en cours</p><p className="mt-1 text-2xl font-semibold tabular-nums">{activeGoals}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><Target className="size-5"/></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">Objectifs atteints</p><p className="mt-1 text-2xl font-semibold tabular-nums">{completedGoals}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><CheckCircle2 className="size-5"/></span></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-5"><div><p className="text-sm text-muted-foreground">En retard</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overdueGoals}</p></div><span className="rounded-lg bg-secondary p-3 text-primary"><TrendingUp className="size-5"/></span></CardContent></Card>
      </div>

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Créer un objectif</CardTitle><CardDescription>Créez un objectif manuel ou automatique : ventes, chiffre d’affaires, plafond de dépenses ou stock d’un produit. Les types proposés respectent vos permissions.</CardDescription></CardHeader>
          <CardContent>
            <form action={createGoal} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1.5 text-sm font-medium">Nom de l&apos;objectif *<Input name="title" required minLength={2} maxLength={120} placeholder="Ex. Atteindre 300 ventes"/></label>
              <label className="grid gap-1.5 text-sm font-medium">Type *
                <select name="goal_type" defaultValue="manual" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="manual">Progression manuelle</option>{permissions.has("sales.read") ? <option value="sales_count">Nombre de ventes validées</option> : null}{permissions.has("finance.read") && permissions.has("sales.read") ? <option value="sales_revenue">Chiffre d’affaires réalisé</option> : null}{permissions.has("finance.read") ? <option value="expense_limit">Plafond de dépenses</option> : null}{permissions.has("stock.read") && stockProducts.length ? <option value="stock_quantity">Stock disponible d’un produit</option> : null}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">Valeur cible *<Input name="target_value" type="number" min="0.01" step="0.01" required placeholder="100"/><span className="text-xs font-normal text-muted-foreground">Pour un objectif de stock, indiquez un nombre entier (ex. 100 articles).</span></label>
              <label className="grid gap-1.5 text-sm font-medium">Unité *<Input name="unit_label" required maxLength={24} defaultValue="unités" placeholder="ventes, clients, tâches…"/><span className="text-xs font-normal text-muted-foreground">Pour les objectifs financiers, DailyFlow utilise automatiquement {context.activeOrganization.base_currency}.</span></label>
              {permissions.has("stock.read") ? <label className="grid gap-1.5 text-sm font-medium">Produit concerné (objectif de stock)<select name="product_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Choisir un produit si nécessaire…</option>{stockProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.unit_code}</option>)}</select></label> : null}
              <label className="grid gap-1.5 text-sm font-medium">Date de début *<Input name="starts_on" type="date" required/></label>
              <label className="grid gap-1.5 text-sm font-medium">Échéance *<Input name="due_on" type="date" required/></label>
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 xl:col-span-3">Description<Input name="description" maxLength={1000} placeholder="Précisez le résultat attendu (facultatif)"/></label>
              <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Créer l&apos;objectif</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : <Card><CardContent className="flex items-center gap-3 p-4"><Badge variant="outline">Lecture seule</Badge><p className="text-sm text-muted-foreground">Vous pouvez suivre les objectifs, mais pas les créer ni modifier leur progression.</p></CardContent></Card>}


      {canManage && (locationsResult.data?.length ?? 0) >= 2 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Objectif commun à plusieurs établissements</CardTitle><CardDescription>La cible définie s’applique à chaque établissement sélectionné. Chaque établissement conserve sa propre progression et son propre suivi.</CardDescription></CardHeader>
          <CardContent>
            <form action={createGoalCampaign} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Nom de l’objectif *<Input name="title" required minLength={2} maxLength={120} placeholder="Ex. Développer les ventes du réseau"/></label>
              <label className="grid gap-1.5 text-sm font-medium">Type *
                <select name="goal_type" defaultValue="manual" className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                  <option value="manual">Progression manuelle</option>{permissions.has("sales.read") ? <option value="sales_count">Nombre de ventes validées</option> : null}{permissions.has("finance.read") && permissions.has("sales.read") ? <option value="sales_revenue">Chiffre d’affaires réalisé</option> : null}{permissions.has("finance.read") ? <option value="expense_limit">Plafond de dépenses</option> : null}{permissions.has("stock.read") && stockProducts.length ? <option value="stock_quantity">Stock disponible d’un produit</option> : null}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">Cible par établissement *<Input name="target_value" type="number" min="0.01" step="0.01" required placeholder="100"/><span className="text-xs font-normal text-muted-foreground">Pour un objectif de stock, indiquez un nombre entier (ex. 100 articles).</span></label>
              <label className="grid gap-1.5 text-sm font-medium">Unité *<Input name="unit_label" required maxLength={24} defaultValue="unités"/><span className="text-xs font-normal text-muted-foreground">Les montants utilisent {context.activeOrganization.base_currency} ; le stock utilise l’unité du produit.</span></label>
              {permissions.has("stock.read") ? <label className="grid gap-1.5 text-sm font-medium">Produit (objectif de stock)<select name="product_id" defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="">Choisir un produit si nécessaire…</option>{stockProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.unit_code}</option>)}</select></label> : null}
              <label className="grid gap-1.5 text-sm font-medium">Date de début *<Input name="starts_on" type="date" required/></label>
              <label className="grid gap-1.5 text-sm font-medium">Échéance *<Input name="due_on" type="date" required/></label>
              <fieldset className="grid gap-2 rounded-lg border p-3 sm:col-span-2 xl:col-span-3"><legend className="px-1 text-sm font-medium">Établissements concernés * (minimum 2)</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{locationsResult.data?.map((location) => <label key={location.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="location_ids" value={location.id} className="size-4 rounded border-input"/>{location.name}</label>)}</div></fieldset>
              <div className="sm:col-span-2 xl:col-span-3"><Button type="submit">Créer l’objectif multi-établissements</Button></div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {campaignsResult.data?.length ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Suivi consolidé multi-établissements</CardTitle><CardDescription>Progression par établissement autorisé. Les données des établissements non accessibles ne sont jamais incluses dans votre vue.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {campaignsResult.data.map((campaign) => {
              const links = campaignLocationsByCampaign.get(campaign.id) ?? [];
              const visibleGoals = links.map((link) => ({ link, goal: campaignGoalsById.get(link.goal_id) })).filter((item) => item.goal);
              const done = visibleGoals.filter(({ goal }) => goal?.status === "completed").length;
              return <div key={campaign.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{campaign.title}</p>{campaign.description ? <p className="text-sm text-muted-foreground">{campaign.description}</p> : null}</div><Badge variant="secondary">{visibleGoals.length} établissement(s) visible(s)</Badge></div>
                <p className="mt-1 text-xs text-muted-foreground">Cible par établissement : {Number(campaign.target_value).toLocaleString("fr-FR")} {campaign.unit_label} · {done}/{visibleGoals.length} objectif(s) atteint(s)</p>
                <div className="mt-3 space-y-3">{visibleGoals.map(({ link, goal }) => {
                  if (!goal) return null;
                  const current = goal.goal_type === "manual" ? Number(goal.current_value) : campaignMetricValues.get(goal.id) ?? 0;
                  const percent = Math.max(0, Math.min(100, Math.round(current / Number(goal.target_value) * 100)));
                  return <div key={goal.id}><div className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate">{campaignNames.get(link.location_id) ?? "Établissement"}</span><span className="shrink-0 tabular-nums">{current.toLocaleString("fr-FR")} / {Number(goal.target_value).toLocaleString("fr-FR")} · {percent}%</span></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: percent + "%" }}/></div></div>;
                })}</div>
              </div>;
            })}
          </CardContent>
        </Card>
      ) : null}

      {canManage && (campaignsResult.data ?? []).length ? <Card>
        <CardHeader><CardTitle className="text-base">Classements consolidés par objectif réseau</CardTitle><CardDescription>Les résultats regroupent les établissements accessibles. Un même objectif n’est compté qu’une fois par membre, même s’il lui a été attribué individuellement et collectivement.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {(campaignsResult.data ?? []).map((campaign) => {
            const entries = (campaignLeaderboards.get(campaign.id) ?? []) as Array<{ user_id: string; email: string | null; assigned_goals: number; completed_goals: number; completion_rate: number }>;
            return <div key={campaign.id} className="rounded-lg border p-3">
              <p className="text-sm font-semibold">{campaign.title}</p>
              {entries.length ? <div className="mt-2 space-y-2">{entries.map((entry,index) => <div key={entry.user_id} className="flex items-center gap-2 text-sm"><span className="w-6 text-xs text-muted-foreground">{index+1}.</span><span className="min-w-0 flex-1 truncate">{entry.email ?? "Membre"}</span><span className="shrink-0 tabular-nums text-xs">{entry.completed_goals}/{entry.assigned_goals} · {Number(entry.completion_rate).toLocaleString("fr-FR")}%</span></div>)}</div> : <p className="mt-2 text-xs text-muted-foreground">Le classement apparaîtra après les premières affectations.</p>}
            </div>;
          })}
        </CardContent>
      </Card> : null}

      {canManage ? <Card>
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-sm font-medium">Période de comparaison</p><p className="text-xs text-muted-foreground">Les objectifs sont regroupés selon leur date d’attribution.</p></div>
          <form method="get" className="flex items-center gap-2">
            <label htmlFor="goal-ranking-period" className="sr-only">Période du classement</label>
            <select id="goal-ranking-period" name="period" defaultValue={period} className="h-10 rounded-md border border-input bg-card px-3 text-sm">
              <option value="7">7 derniers jours</option><option value="30">30 derniers jours</option><option value="90">90 derniers jours</option><option value="all">Depuis le début</option>
            </select>
            <Button type="submit" size="sm" variant="outline">Appliquer</Button>
          </form>
        </CardContent>
      </Card> : null}
      {canManage ? <Card>
        <CardHeader><CardTitle className="text-base">Classement général de l’entreprise</CardTitle><CardDescription>Classement consolidé sur tous les établissements auxquels vous avez accès. Les objectifs d’équipe et individuels sont fusionnés sans doublons. Les nouvelles affectations collectives conservent la composition de l’équipe au moment de leur attribution.</CardDescription></CardHeader>
        <CardContent>
          {organizationLeaderboardEntries.length ? <div className="space-y-2">{organizationLeaderboardEntries.map((entry,index) => {
            const previous = previousOrganizationLeaderboardByUser.get(entry.user_id);
            const delta = previous ? Number(entry.completion_rate) - Number(previous.completion_rate) : null;
            return <div key={entry.user_id} className="flex items-center gap-3 rounded-lg border p-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.email ?? "Membre"}</p><p className="text-xs text-muted-foreground">{entry.completed_goals} atteint(s) sur {entry.assigned_goals} attribué(s){previous ? ` · période précédente : ${previous.completed_goals}/${previous.assigned_goals}` : ""}</p></div><div className="w-24 shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{Number(entry.completion_rate).toLocaleString("fr-FR")}%</p>{delta !== null ? <p className={`text-[11px] tabular-nums ${delta > 0 ? "text-emerald-600" : delta < 0 ? "text-destructive" : "text-muted-foreground"}`}>{delta > 0 ? "+" : ""}{delta.toLocaleString("fr-FR")} pts</p> : null}<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: Math.max(0,Math.min(100,Number(entry.completion_rate))) + "%" }}/></div></div></div>;
          })}</div> : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Le classement général apparaîtra après les premières affectations.</p>}
        </CardContent>
      </Card> : null}
      {canManage ? <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Trophy className="size-5 text-primary"/>Palmarès des récompenses</CardTitle><CardDescription>Classements individuels et collectifs calculés à partir des points réellement attribués pendant la période sélectionnée. Les récompenses d’équipe sont comptées une fois par équipe et par objectif.</CardDescription></CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Meilleurs collaborateurs</h3>
            {rewardLeaderboardEntries.length ? rewardLeaderboardEntries.map((entry,index) => <div key={entry.user_id} className="flex items-center gap-3 rounded-lg border p-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{index===0 ? "🥇" : index===1 ? "🥈" : index===2 ? "🥉" : index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.email ?? "Collaborateur"}</p><p className="text-xs text-muted-foreground">{entry.completed_goals} objectif(s) atteint(s) · {entry.rewards} récompense(s)</p></div><Badge variant="success">{entry.points} pts</Badge></div>) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Le classement apparaîtra après les premières récompenses.</p>}
          </section>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Meilleures équipes</h3>
            {teamRewardLeaderboardEntries.length ? teamRewardLeaderboardEntries.map((entry,index) => <div key={entry.team_id} className="flex items-center gap-3 rounded-lg border p-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{index===0 ? "🥇" : index===1 ? "🥈" : index===2 ? "🥉" : index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.team_name}</p><p className="text-xs text-muted-foreground">{entry.completed_goals} objectif(s) collectif(s) atteint(s) · {entry.rewards} récompense(s)</p></div><Badge variant="success">{entry.points} pts</Badge></div>) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Le classement des équipes apparaîtra après les premiers objectifs collectifs atteints.</p>}
          </section>
        </CardContent>
      </Card> : null}

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Alertes de vigilance des équipes</CardTitle><CardDescription>DailyFlow repère les objectifs collectifs en retard ou dont la progression est nettement inférieure au rythme nécessaire pour atteindre l’échéance. Les alertes sont recalculées à chaque consultation.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Objectifs à risque</p><p className="mt-1 text-2xl font-semibold tabular-nums">{teamRiskSignals.filter((signal) => signal.severity === "at_risk").length}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Objectifs en retard</p><p className="mt-1 text-2xl font-semibold tabular-nums">{teamRiskSignals.filter((signal) => signal.severity === "overdue").length}</p></div>
            </div>
            {teamRiskSignals.length ? teamRiskSignals.slice(0, 12).map((signal) => (
              <div key={signal.team_id + ":" + signal.goal_id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant={signal.severity === "overdue" ? "destructive" : "warning"}>{signal.severity === "overdue" ? "En retard" : "À surveiller"}</Badge><span className="text-sm font-semibold">{signal.team_name}</span></div><p className="mt-1 truncate text-sm">{signal.goal_title}</p><p className="text-xs text-muted-foreground">Échéance : {dateLabel(signal.due_on)}</p></div>
                <div className="shrink-0 text-left sm:text-right"><p className="text-sm font-semibold tabular-nums">{signal.current_percent}% {signal.goal_type === "expense_limit" ? "du plafond consommé" : "réalisé"}</p>{signal.severity === "at_risk" ? <p className="text-xs text-muted-foreground">{signal.goal_type === "expense_limit" ? "Consommation budgétaire attendue" : "Rythme attendu"} : {signal.expected_percent}%</p> : <p className="text-xs text-destructive">Échéance dépassée</p>}</div>
              </div>
            )) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucune alerte : les objectifs collectifs suivent leur rythme ou sont déjà terminés.</p>}
            {teamRiskSignals.length > 12 ? <p className="text-xs text-muted-foreground">12 alertes affichées sur {teamRiskSignals.length}.</p> : null}
          </CardContent>
        </Card>
      ) : null}
      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Performances des équipes</CardTitle><CardDescription>Comparaison des équipes de cet établissement. La période porte sur les affectations créées pendant la fenêtre choisie ; le taux utilise le statut actuel des objectifs. Chaque objectif collectif est compté une fois par équipe.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {teamPerformanceEntries.length ? teamPerformanceEntries.map((entry,index) => {
              const previous = previousTeamPerformanceById.get(entry.team_id);
              const delta = previous ? Number(entry.completion_rate)-Number(previous.completion_rate) : null;
              const percent = Math.max(0,Math.min(100,Number(entry.completion_rate)));
              return <div key={entry.team_id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{index+1}. {entry.team_name}</p><p className="text-xs text-muted-foreground">{entry.member_count} membre(s) · {entry.completed_goals}/{entry.assigned_goals} objectif(s) atteint(s)</p></div><div className="text-right"><p className="text-sm font-semibold tabular-nums">{percent.toLocaleString("fr-FR")}%</p>{delta !== null ? <p className={`text-[11px] tabular-nums ${delta>0?"text-emerald-600":delta<0?"text-destructive":"text-muted-foreground"}`}>{delta>0?"+":""}{delta.toLocaleString("fr-FR")} pts vs période précédente</p> : null}</div></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:percent+"%"}}/></div>
              </div>;
            }) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucune affectation collective sur cette période.</p>}
          </CardContent>
        </Card>
      ) : null}
      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Comparaison des établissements accessibles</CardTitle><CardDescription>Les objectifs sont rattachés à leur date d’affectation dans la période choisie ; leur statut est celui du jour de consultation. Seuls les établissements auxquels votre compte a accès sont comparés.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {locationComparisonEntries.length ? locationComparisonEntries.map((entry,index) => {
              const previous = previousLocationComparisonById.get(entry.location_id);
              const delta = previous ? Number(entry.completion_rate)-Number(previous.completion_rate) : null;
              const percent = Math.max(0,Math.min(100,Number(entry.completion_rate)));
              return <div key={entry.location_id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{index+1}. {entry.location_name}</p><p className="text-xs text-muted-foreground">{entry.completed_goals}/{entry.assigned_goals} objectif(s) atteint(s) · {entry.teams_involved} équipe(s) impliquée(s)</p></div><div className="text-right"><p className="text-sm font-semibold tabular-nums">{percent.toLocaleString("fr-FR")}%</p>{delta !== null ? <p className={`text-[11px] tabular-nums ${delta>0?"text-emerald-600":delta<0?"text-destructive":"text-muted-foreground"}`}>{delta>0?"+":""}{delta.toLocaleString("fr-FR")} pts vs période précédente</p> : null}</div></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:percent+"%"}}/></div>
              </div>;
            }) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucun établissement accessible à comparer.</p>}
          </CardContent>
        </Card>
      ) : null}
      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Classement des performances</CardTitle><CardDescription>Classement des membres selon les objectifs qui leur sont attribués dans cet établissement. Les objectifs d’équipe comptent pour chaque membre actif de l’équipe.</CardDescription></CardHeader>
          <CardContent>
            {leaderboardEntries.length ? <div className="space-y-2">{leaderboardEntries.map((entry, index) => {
              const previous = previousLeaderboardByUser.get(entry.user_id);
              const delta = previous ? Number(entry.completion_rate) - Number(previous.completion_rate) : null;
              return <div key={entry.user_id} className="flex items-center gap-3 rounded-lg border p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{index + 1}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.email ?? "Membre"}</p><p className="text-xs text-muted-foreground">{entry.completed_goals} atteint(s) sur {entry.assigned_goals} attribué(s){previous ? ` · précédent : ${previous.completed_goals}/${previous.assigned_goals}` : ""}</p></div>
                <div className="w-20 shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{Number(entry.completion_rate).toLocaleString("fr-FR")}%</p>{delta !== null ? <p className={`text-[11px] tabular-nums ${delta > 0 ? "text-emerald-600" : delta < 0 ? "text-destructive" : "text-muted-foreground"}`}>{delta > 0 ? "+" : ""}{delta.toLocaleString("fr-FR")} pts</p> : null}<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: Math.max(0, Math.min(100, Number(entry.completion_rate))) + "%" }}/></div></div>
              </div>;
            })}</div> : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Le classement apparaîtra lorsque des objectifs seront attribués à des membres.</p>}
          </CardContent>
        </Card>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Équipes et objectifs collectifs</CardTitle><CardDescription>Créez des équipes à partir des comptes actifs de l’entreprise, puis attribuez-leur des objectifs communs.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <form action={createGoalTeam} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <Input name="name" required minLength={2} maxLength={80} placeholder="Nom de l’équipe"/>
              <Input name="description" maxLength={500} placeholder="Description (facultatif)"/>
              <Button type="submit">Créer l’équipe</Button>
            </form>
            {goalTeams.length ? <div className="space-y-3">{goalTeams.map((team) => {
              const memberIds = teamMembersByTeam.get(team.id) ?? [];
              return <div key={team.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{team.name}</p>{team.description ? <p className="text-xs text-muted-foreground">{team.description}</p> : null}</div><Badge variant="secondary">{memberIds.length} membre(s)</Badge></div>
                <div className="mt-2 flex flex-wrap gap-2">{memberIds.length ? memberIds.map((id) => <div key={id} className="inline-flex items-center gap-2 rounded-full bg-secondary px-2.5 py-1 text-xs">{memberLabels.get(id) ?? "Membre"}<form action={removeGoalTeamMember}><input type="hidden" name="team_id" value={team.id}/><input type="hidden" name="user_id" value={id}/><button type="submit" aria-label={"Retirer " + (memberLabels.get(id) ?? "ce membre")} className="font-semibold text-destructive hover:underline">×</button></form></div>) : <span className="text-xs text-muted-foreground">Aucun membre</span>}</div>
                <form action={archiveGoalTeam} className="mt-3"><input type="hidden" name="team_id" value={team.id}/><Button type="submit" size="sm" variant="destructive">Archiver l’équipe</Button></form>
                <form action={addGoalTeamMember} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input type="hidden" name="team_id" value={team.id}/>
                  <select name="user_id" required defaultValue="" className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-sm"><option value="" disabled>Ajouter un membre actif…</option>{goalMembers.filter((member) => !memberIds.includes(member.user_id)).map((member) => <option key={member.user_id} value={member.user_id}>{member.email} · {member.role_name}</option>)}</select>
                  <Button type="submit" size="sm" variant="outline" disabled={goalMembers.every((member) => memberIds.includes(member.user_id))}>Ajouter</Button>
                </form>
              </div>;
            })}</div> : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucune équipe pour le moment.</p>}
          </CardContent>
        </Card>
      ) : null}

      {canManage ? <Card>
        <CardHeader><CardTitle className="text-base">Historique des affectations</CardTitle><CardDescription>Les attributions et révocations restent enregistrées après le retrait d’un membre ou d’une équipe.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          {(assignmentEventsResult.data ?? []).length ? (assignmentEventsResult.data ?? []).map((event) => <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span>{event.event_type === "member_assigned" ? "Membre affecté" : event.event_type === "member_revoked" ? "Affectation individuelle retirée" : event.event_type === "team_assigned" ? "Équipe affectée" : "Affectation collective retirée"} · {goalTitles.get(event.goal_id) ?? "Objectif"} · {event.target_user_id ? memberLabels.get(event.target_user_id) ?? "Membre" : event.team_id ? teamLabels.get(event.team_id) ?? "Équipe" : ""}</span><time className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time></div>) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucune affectation modifiée pour le moment.</p>}
        </CardContent>
      </Card> : null}

      <Card>
        <CardHeader><CardTitle className="text-base">Évolution des performances</CardTitle><CardDescription>Une photographie quotidienne des objectifs attribués et atteints, conservée automatiquement. Les données historiques commencent à la mise en service de ce suivi.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {canManage ? <form method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="period" value={period}/>
            <label className="grid flex-1 gap-1 text-sm font-medium">Collaborateur suivi
              <select name="user_id" defaultValue={historyUserId} className="h-10 rounded-md border border-input bg-card px-3 text-sm">
                <option value={context.user.id}>Mon activité</option>
                {goalMembers.filter((member) => member.user_id !== context.user.id).map((member) => <option key={member.user_id} value={member.user_id}>{member.email} · {member.role_name}</option>)}
              </select>
            </label>
            <Button type="submit" variant="outline" size="sm">Afficher l’évolution</Button>
          </form> : null}
          {performanceHistory.length ? <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Objectifs suivis</p><p className="mt-1 text-xl font-semibold tabular-nums">{performanceHistory[performanceHistory.length - 1].assigned_goals}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Objectifs atteints</p><p className="mt-1 text-xl font-semibold tabular-nums">{performanceHistory[performanceHistory.length - 1].completed_goals}</p></div>
              <div className="col-span-2 rounded-lg border p-3 sm:col-span-1"><p className="text-xs text-muted-foreground">Taux de réussite</p><p className="mt-1 text-xl font-semibold tabular-nums">{Number(performanceHistory[performanceHistory.length - 1].completion_rate).toLocaleString("fr-FR")}%</p></div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Taux d’objectifs atteints</p><span className="text-xs text-muted-foreground">{performanceHistory.length} relevé(s) quotidien(s)</span></div>
              <svg viewBox="0 0 640 190" role="img" aria-label="Évolution quotidienne du taux d’objectifs atteints" className="h-auto w-full overflow-visible">
                {[0,25,50,75,100].map((value) => <g key={value}><line x1="24" x2="616" y1={154-value*1.25} y2={154-value*1.25} stroke="currentColor" opacity=".12" strokeDasharray="4 4"/><text x="18" y={158-value*1.25} textAnchor="end" fontSize="10" fill="currentColor" opacity=".65">{value}%</text></g>)}
                {performanceHistory.length > 1 ? <polyline points={historyChartPoints} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-primary"/> : null}
                {performanceHistory.map((point,index) => {
                  const x=performanceHistory.length===1?320:24+index*(592/(performanceHistory.length-1));
                  const y=154-Math.max(0,Math.min(100,Number(point.completion_rate)))*1.25;
                  return <circle key={point.snapshot_date} cx={x} cy={y} r="4" fill="currentColor" className="text-primary"><title>{dateLabel(point.snapshot_date)} : {Number(point.completion_rate).toLocaleString("fr-FR")}%</title></circle>;
                })}
                <text x="24" y="180" fontSize="10" fill="currentColor" opacity=".65">{dateLabel(performanceHistory[0].snapshot_date)}</text>
                <text x="616" y="180" textAnchor="end" fontSize="10" fill="currentColor" opacity=".65">{dateLabel(performanceHistory[performanceHistory.length-1].snapshot_date)}</text>
              </svg>
              <p className="mt-1 text-xs text-muted-foreground">Le graphique montre le taux d’objectifs atteints à chaque relevé quotidien. Les objectifs de dépenses ne sont pas inclus dans la progression moyenne.</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Historique quotidien</p>
              {[...performanceHistory].reverse().slice(0,14).map((point) => <div key={point.snapshot_date} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span className="text-muted-foreground">{dateLabel(point.snapshot_date)}</span><span className="tabular-nums">{point.completed_goals}/{point.assigned_goals} atteint(s)</span><span className="font-semibold tabular-nums">{Number(point.completion_rate).toLocaleString("fr-FR")}%</span>
              </div>)}
            </div>
          </> : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Aucun relevé historique disponible pour cette période. Les relevés sont créés automatiquement chaque jour. Revenez après le prochain relevé pour commencer à visualiser l’évolution.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Historique des résultats et progressions</CardTitle><CardDescription>{auditEvents.length} événement(s) sur la période sélectionnée · Les créations, progressions, changements de statut et suppressions sont conservés automatiquement.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {auditEvents.length ? auditEvents.map((event) => {
            const oldValue = event.old_values as Record<string, unknown> | null;
            const newValue = event.new_values as Record<string, unknown> | null;
            const previous = oldValue?.current_value;
            const next = newValue?.current_value;
            return <div key={event.id} className="flex flex-col gap-1 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="text-sm font-medium">{eventLabels[event.event_type] ?? "Modification"} · {goalTitles.get(event.goal_id) ?? String(newValue?.title ?? oldValue?.title ?? "Objectif")}</p>
                {event.event_type === "progress_updated" ? <p className="text-xs text-muted-foreground">Progression : {String(previous ?? "—")} → {String(next ?? "—")}</p> : null}
                {event.event_type === "status_changed" ? <p className="text-xs text-muted-foreground">Statut : {String(oldValue?.status ?? "—")} → {String(newValue?.status ?? "—")}</p> : null}
                {event.event_type === "goal_updated" ? <p className="text-xs text-muted-foreground">Cible : {String(oldValue?.target_value ?? "—")} → {String(newValue?.target_value ?? "—")}</p> : null}
              </div>
              <time className="shrink-0 text-xs text-muted-foreground">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time>
            </div>;
          }) : <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Aucun changement enregistré pour le moment.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Suivi des objectifs</CardTitle><CardDescription>{goals?.length ?? 0} objectif(s) affiché(s), maximum 200.</CardDescription></CardHeader>
        <CardContent>
          {!goals?.length ? <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center"><Flag className="mb-2 size-6 text-muted-foreground"/><p className="text-sm font-medium">Aucun objectif défini</p><p className="mt-1 text-xs text-muted-foreground">Créez un premier objectif pour donner un cap à votre équipe.</p></div> : (
            <div className="space-y-4">
              {goals.map((goal) => {
                const current = goal.goal_type === "manual" ? Number(goal.current_value) : metricValues.get(goal.id) ?? 0;
                const target = Number(goal.target_value);
                const rawPercent = Math.round(current / target * 100);
                const percent = Math.min(100, rawPercent);
                const overLimit = goal.goal_type === "expense_limit" && current > target;
                const reached = goal.goal_type === "expense_limit" ? !overLimit : current >= target;
                const overdue = goal.status === "active" && goal.due_on < today;
                return <div key={goal.id} className="rounded-xl border p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{goal.title}</p><Badge variant={goal.status === "cancelled" ? "secondary" : overLimit || overdue ? "destructive" : reached ? "default" : "outline"}>{goal.status === "cancelled" ? "Annulé" : goal.goal_type === "expense_limit" ? overLimit ? "Plafond dépassé" : "Sous le plafond" : goal.status === "completed" || reached ? "Atteint" : overdue ? "En retard" : "En cours"}</Badge><Badge variant="secondary">{goal.goal_type === "manual" ? "Manuel" : goal.goal_type === "sales_count" ? "Nombre de ventes" : goal.goal_type === "sales_revenue" ? "Chiffre d’affaires" : goal.goal_type === "expense_limit" ? "Plafond de dépenses" : "Stock disponible"}</Badge></div>{goal.description ? <p className="mt-1 text-sm text-muted-foreground">{goal.description}</p> : null}{goal.goal_type === "stock_quantity" && goal.product_id ? <p className="mt-1 text-xs text-muted-foreground">Produit : {stockProductLabels.get(goal.product_id) ?? "Produit suivi"}</p> : null}<p className="mt-1 text-xs text-muted-foreground">{dateLabel(goal.starts_on)} – {dateLabel(goal.due_on)}</p><p className="mt-2 text-xs text-muted-foreground">{(assignmentsByGoal.get(goal.id) ?? []).length > 0 ? "Membres : " + (assignmentsByGoal.get(goal.id) ?? []).map((id) => memberLabels.get(id) ?? "Membre").join(", ") : "Aucun membre attribué"}{(teamAssignmentsByGoal.get(goal.id) ?? []).length > 0 ? " · Équipes : " + (teamAssignmentsByGoal.get(goal.id) ?? []).map((id) => teamLabels.get(id) ?? "Équipe").join(", ") : ""}</p></div>
                    <div className="shrink-0 sm:text-right"><p className="text-lg font-semibold tabular-nums">{goal.goal_type === "sales_revenue" || goal.goal_type === "expense_limit" ? formatMoney(Math.round(current * 10 ** currencyExponent(context.activeOrganization.base_currency as CurrencyCode)), context.activeOrganization.base_currency as CurrencyCode) : current.toLocaleString("fr-FR")} / {goal.goal_type === "sales_revenue" || goal.goal_type === "expense_limit" ? formatMoney(Math.round(target * 10 ** currencyExponent(context.activeOrganization.base_currency as CurrencyCode)), context.activeOrganization.base_currency as CurrencyCode) : target.toLocaleString("fr-FR")} {goal.goal_type === "sales_revenue" || goal.goal_type === "expense_limit" ? "" : goal.unit_label}</p><p className="text-xs text-muted-foreground">{goal.goal_type === "expense_limit" ? rawPercent + "% du plafond utilisé" : percent + "% réalisé"}</p></div>
                  </div>
                  <div role="progressbar" aria-label={"Progression de l’objectif " + goal.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"><div className={overLimit || overdue ? "h-full rounded-full bg-destructive" : reached ? "h-full rounded-full bg-emerald-500" : "h-full rounded-full bg-primary"} style={{ width: percent + "%" }}/></div>
                  {canManage && (teamAssignmentsByGoal.get(goal.id) ?? []).length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{(teamAssignmentsByGoal.get(goal.id) ?? []).map((teamId) => <form key={teamId} action={revokeGoalTeamAssignment}><input type="hidden" name="goal_id" value={goal.id}/><input type="hidden" name="team_id" value={teamId}/><Button type="submit" size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive">Retirer {teamLabels.get(teamId) ?? "l’équipe"}</Button></form>)}</div> : null}
                  {canManage && (assignmentsByGoal.get(goal.id) ?? []).length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{(assignmentsByGoal.get(goal.id) ?? []).map((userId) => <form key={userId} action={revokeGoalAssignment}><input type="hidden" name="goal_id" value={goal.id}/><input type="hidden" name="user_id" value={userId}/><Button type="submit" size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive">Retirer {memberLabels.get(userId) ?? "le membre"}</Button></form>)}</div> : null}
                  {canManage && goal.status === "active" && goalTeams.length ? <form action={assignGoalToTeam} className="mt-3 flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-end"><input type="hidden" name="goal_id" value={goal.id}/><label className="grid flex-1 gap-1 text-xs font-medium">Attribuer à une équipe<select name="team_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="" disabled>Choisir une équipe…</option>{goalTeams.filter((team) => (teamMembersByTeam.get(team.id) ?? []).length > 0).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label><Button type="submit" size="sm" variant="outline" disabled={goalTeams.every((team) => (teamMembersByTeam.get(team.id) ?? []).length === 0)}>Attribuer à l’équipe</Button></form> : null}
                  {canManage && goal.status === "active" ? <form action={assignGoalToMember} className="mt-3 flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-end"><input type="hidden" name="goal_id" value={goal.id}/><label className="grid flex-1 gap-1 text-xs font-medium">Attribuer à un membre actif<select name="user_id" required defaultValue="" className="h-10 rounded-md border border-input bg-card px-3 text-sm"><option value="" disabled>Choisir un membre…</option>{goalMembers.map((member) => <option key={member.user_id} value={member.user_id}>{member.email} · {member.role_name}</option>)}</select></label><Button type="submit" size="sm" variant="outline">Attribuer</Button></form> : null}
                  {canManage && goal.goal_type === "manual" && goal.status === "active" ? <form action={updateGoalProgress} className="mt-3 flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-end"><input type="hidden" name="goal_id" value={goal.id}/><label className="grid flex-1 gap-1 text-xs font-medium">Progression actuelle ({goal.unit_label})<Input name="current_value" type="number" min="0" step="0.01" required defaultValue={String(goal.current_value)}/></label><Button type="submit" size="sm" variant="outline">Mettre à jour</Button></form> : null}
                </div>;
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Les objectifs automatiques utilisent les données réelles : ventes validées, chiffre d’affaires, dépenses et stock disponible. Les données financières et de stock ne sont visibles qu’aux membres disposant des permissions correspondantes.</p>
    </div>
  );
}

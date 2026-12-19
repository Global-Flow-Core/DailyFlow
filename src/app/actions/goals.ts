"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

function textValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function getGoalContext() {
  const context = await getActiveBusinessContext();
  if (!context.activeLocation) redirect("/goals?error=no-location");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("goals.manage")) redirect("/goals?error=forbidden");
  return context;
}

export async function createGoal(formData: FormData) {
  const context = await getGoalContext();
  const title = textValue(formData, "title");
  const description = textValue(formData, "description");
  const type = textValue(formData, "goal_type");
  const productId = textValue(formData, "product_id");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const typeAllowed = type === "manual"
    || (type === "sales_count" && permissions.has("sales.read"))
    || (type === "sales_revenue" && permissions.has("finance.read") && permissions.has("sales.read"))
    || (type === "expense_limit" && permissions.has("finance.read"))
    || (type === "stock_quantity" && permissions.has("stock.read") && /^[0-9a-f-]{36}$/i.test(productId));
  const targetRaw = textValue(formData, "target_value");
  const unit = textValue(formData, "unit_label");
  const startsOn = textValue(formData, "starts_on");
  const dueOn = textValue(formData, "due_on");
  const target = Number(targetRaw);
  let resolvedUnit = type === "sales_revenue" || type === "expense_limit"
    ? context.activeOrganization.base_currency
    : unit;
  if (type === "stock_quantity" && /^[0-9a-f-]{36}$/i.test(productId)) {
    const { data: product, error: productError } = await context.supabase
      .from("products").select("unit_code").eq("id", productId)
      .eq("organization_id", context.activeOrganization.id)
      .eq("track_inventory", true).eq("is_active", true).maybeSingle();
    if (productError || !product) redirect("/goals?error=invalid");
    resolvedUnit = product.unit_code;
  }

  if (title.length < 2 || title.length > 120 || description.length > 1000 ||
      !typeAllowed ||
      !/^(?:\d+)(?:\.\d{1,2})?$/.test(targetRaw) ||
      !Number.isFinite(target) || target <= 0 || target > 99999999999999 || (type === "stock_quantity" && !Number.isSafeInteger(target)) ||
      unit.length < 1 || unit.length > 24 || !validDate(startsOn) ||
      !validDate(dueOn) || dueOn < startsOn) {
    redirect("/goals?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_goal", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_title: title,
    p_description: description || null,
    p_goal_type: type,
    p_target_value: target,
    p_unit_label: resolvedUnit,
    p_starts_on: startsOn,
    p_due_on: dueOn,
    p_product_id: type === "stock_quantity" ? productId : null,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    redirect("/goals?error=save");
  }
  revalidatePath("/goals");
  revalidatePath("/dashboard");
  redirect("/goals?success=created");
}

export async function updateGoalProgress(formData: FormData) {
  const context = await getGoalContext();
  const goalId = textValue(formData, "goal_id");
  const currentRaw = textValue(formData, "current_value");
  const current = Number(currentRaw);
  if (!/^[0-9a-f-]{36}$/i.test(goalId) ||
      !/^(?:\d+)(?:\.\d{1,2})?$/.test(currentRaw) ||
      !Number.isFinite(current) || current < 0 || current > 99999999999999) {
    redirect("/goals?error=invalid");
  }
  const { error } = await context.supabase.rpc("update_manual_goal_progress", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_goal_id: goalId,
    p_current_value: current,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    redirect("/goals?error=update");
  }
  revalidatePath("/goals");
  revalidatePath("/dashboard");
  redirect("/goals?success=updated");
}


export async function assignGoalToMember(formData: FormData) {
  const context = await getGoalContext();
  const goalId = textValue(formData, "goal_id");
  const userId = textValue(formData, "user_id");
  if (!/^[0-9a-f-]{36}$/i.test(goalId) || !/^[0-9a-f-]{36}$/i.test(userId)) {
    redirect("/goals?error=invalid");
  }
  const { error } = await context.supabase.rpc("assign_goal_to_member", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation!.id,
    p_goal_id: goalId,
    p_user_id: userId,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    if (error.message.includes("member_not_active")) redirect("/goals?error=member");
    if (error.message.includes("member_missing_goal_permissions")) redirect("/goals?error=member-permission");
    if (error.message.includes("member_missing_location_access")) redirect("/goals?error=member-location");
    redirect("/goals?error=assign");
  }
  revalidatePath("/goals");
  redirect("/goals?success=assigned");
}


export async function markGoalNotificationRead(formData: FormData) {
  const context = await getActiveBusinessContext();
  const notificationId = textValue(formData, "notification_id");
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) redirect("/notifications?error=invalid");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("goals.read")) redirect("/notifications?error=forbidden");
  const { error } = await context.supabase.rpc("mark_goal_notification_read", {
    p_notification_id: notificationId,
  });
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  revalidatePath("/");
}


export async function createGoalTeam(formData: FormData) {
  const context = await getGoalContext();
  const name = textValue(formData, "name");
  const description = textValue(formData, "description");
  if (name.length < 2 || name.length > 80 || description.length > 500) redirect("/goals?error=team");
  const { error } = await context.supabase.rpc("create_goal_team", {
    p_organization_id: context.activeOrganization.id,
    p_name: name,
    p_description: description || null,
  });
  if (error) redirect("/goals?error=team");
  revalidatePath("/goals");
  redirect("/goals?success=team-created");
}

export async function addGoalTeamMember(formData: FormData) {
  const context = await getGoalContext();
  const teamId = textValue(formData, "team_id");
  const userId = textValue(formData, "user_id");
  if (!/^[0-9a-f-]{36}$/i.test(teamId) || !/^[0-9a-f-]{36}$/i.test(userId)) redirect("/goals?error=invalid");
  const { error } = await context.supabase.rpc("add_goal_team_member", {
    p_organization_id: context.activeOrganization.id,
    p_team_id: teamId,
    p_user_id: userId,
  });
  if (error) redirect(error.message.includes("member_not_active") ? "/goals?error=member" : error.message.includes("member_missing_location_access") ? "/goals?error=team-member-location" : error.message.includes("member_missing_goal_permissions") ? "/goals?error=team-member-permission" : "/goals?error=team-member");
  revalidatePath("/goals");
  redirect("/goals?success=team-member");
}

export async function assignGoalToTeam(formData: FormData) {
  const context = await getGoalContext();
  const goalId = textValue(formData, "goal_id");
  const teamId = textValue(formData, "team_id");
  if (!/^[0-9a-f-]{36}$/i.test(goalId) || !/^[0-9a-f-]{36}$/i.test(teamId)) redirect("/goals?error=invalid");
  const { error } = await context.supabase.rpc("assign_goal_to_team", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation!.id,
    p_goal_id: goalId,
    p_team_id: teamId,
  });
  if (error) redirect(error.message.includes("team_member_missing_location_access") ? "/goals?error=team-location" : error.message.includes("team_member_missing_goal_permissions") ? "/goals?error=team-permission" : "/goals?error=team-assign");
  revalidatePath("/goals");
  redirect("/goals?success=team-assigned");
}


export async function removeGoalTeamMember(formData: FormData) {
  const context = await getGoalContext();
  const teamId = textValue(formData, "team_id");
  const userId = textValue(formData, "user_id");
  if (!/^[0-9a-f-]{36}$/i.test(teamId) || !/^[0-9a-f-]{36}$/i.test(userId)) redirect("/goals?error=invalid");
  const { error } = await context.supabase.rpc("remove_goal_team_member", {
    p_organization_id: context.activeOrganization.id,
    p_team_id: teamId,
    p_user_id: userId,
  });
  if (error) redirect("/goals?error=team-member-remove");
  revalidatePath("/goals");
  redirect("/goals?success=team-member-removed");
}

export async function archiveGoalTeam(formData: FormData) {
  const context = await getGoalContext();
  const teamId = textValue(formData, "team_id");
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) redirect("/goals?error=invalid");
  const { error } = await context.supabase.rpc("archive_goal_team", {
    p_organization_id: context.activeOrganization.id,
    p_team_id: teamId,
  });
  if (error) redirect("/goals?error=team-archive");
  revalidatePath("/goals");
  redirect("/goals?success=team-archived");
}


export async function createGoalCampaign(formData: FormData) {
  const context = await getGoalContext();
  const title = textValue(formData, "title");
  const description = textValue(formData, "description");
  const type = textValue(formData, "goal_type");
  const targetRaw = textValue(formData, "target_value");
  const unit = textValue(formData, "unit_label");
  const startsOn = textValue(formData, "starts_on");
  const dueOn = textValue(formData, "due_on");
  const productId = textValue(formData, "product_id");
  const locationIds = formData.getAll("location_ids").filter((value): value is string => typeof value === "string");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const target = Number(targetRaw);
  const typeAllowed = type === "manual"
    || (type === "sales_count" && permissions.has("sales.read"))
    || (type === "sales_revenue" && permissions.has("finance.read") && permissions.has("sales.read"))
    || (type === "expense_limit" && permissions.has("finance.read"))
    || (type === "stock_quantity" && permissions.has("stock.read") && /^[0-9a-f-]{36}$/i.test(productId));
  if (title.length < 2 || title.length > 120 || description.length > 1000 ||
      !typeAllowed || !/^(?:\d+)(?:\.\d{1,2})?$/.test(targetRaw) ||
      !Number.isFinite(target) || target <= 0 || target > 99999999999999 || (type === "stock_quantity" && !Number.isSafeInteger(target)) ||
      unit.length < 1 || unit.length > 24 || !validDate(startsOn) || !validDate(dueOn) ||
      dueOn < startsOn || locationIds.length < 2 || locationIds.length > 50 ||
      locationIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id)) ||
      new Set(locationIds).size !== locationIds.length) {
    redirect("/goals?error=campaign-invalid");
  }
  if (type === "stock_quantity") {
    const { data: product, error } = await context.supabase.from("products").select("id")
      .eq("id", productId).eq("organization_id", context.activeOrganization.id)
      .eq("track_inventory", true).eq("is_active", true).maybeSingle();
    if (error || !product) redirect("/goals?error=campaign-invalid");
  }
  const { error } = await context.supabase.rpc("create_goal_campaign", {
    p_organization_id: context.activeOrganization.id,
    p_title: title,
    p_description: description || null,
    p_goal_type: type,
    p_target_value: target,
    p_unit_label: unit,
    p_starts_on: startsOn,
    p_due_on: dueOn,
    p_location_ids: locationIds,
    p_product_id: type === "stock_quantity" ? productId : null,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    redirect(error.message.includes("campaign_location_forbidden_or_inactive") ? "/goals?error=campaign-location" : "/goals?error=campaign-save");
  }
  revalidatePath("/goals");
  revalidatePath("/dashboard");
  redirect("/goals?success=campaign-created");
}


export async function revokeGoalAssignment(formData: FormData) {
  const context = await getGoalContext();
  const goalId = textValue(formData, "goal_id");
  const userId = textValue(formData, "user_id");
  if (!/^[0-9a-f-]{36}$/i.test(goalId) || !/^[0-9a-f-]{36}$/i.test(userId)) {
    redirect("/goals?error=invalid");
  }
  const { error } = await context.supabase.rpc("revoke_goal_assignment", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation!.id,
    p_goal_id: goalId,
    p_user_id: userId,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    redirect("/goals?error=assignment-revoke");
  }
  revalidatePath("/goals");
  redirect("/goals?success=assignment-revoked");
}

export async function revokeGoalTeamAssignment(formData: FormData) {
  const context = await getGoalContext();
  const goalId = textValue(formData, "goal_id");
  const teamId = textValue(formData, "team_id");
  if (!/^[0-9a-f-]{36}$/i.test(goalId) || !/^[0-9a-f-]{36}$/i.test(teamId)) {
    redirect("/goals?error=invalid");
  }
  const { error } = await context.supabase.rpc("revoke_goal_team_assignment", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation!.id,
    p_goal_id: goalId,
    p_team_id: teamId,
  });
  if (error) {
    if (error.code === "42501") redirect("/goals?error=forbidden");
    redirect("/goals?error=team-assignment-revoke");
  }
  revalidatePath("/goals");
  redirect("/goals?success=team-assignment-revoked");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const EVENT_TYPES = ["meeting", "appointment", "task", "deadline", "training", "conference", "workday", "other"];
const REMINDERS = [0, 10, 15, 30, 60, 1440];

export async function createCalendarEvent(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const eventType = String(formData.get("eventType") ?? "other");
  const scope = String(formData.get("scope") ?? "personal");
  const startsAtInput = String(formData.get("startsAt") ?? "");
  const endsAtInput = String(formData.get("endsAt") ?? "");
  const reminderMinutes = Number(formData.get("reminderMinutes") ?? 15);
  const assignedUserId = String(formData.get("assignedUserId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();

  if (
    title.length < 2 || title.length > 160 ||
    description.length > 2000 ||
    !EVENT_TYPES.includes(eventType) ||
    !["personal", "company", "assigned"].includes(scope) ||
    !REMINDERS.includes(reminderMinutes) ||
    !startsAtInput || !endsAtInput
  ) redirect("/calendar?error=invalid");

  const startsAt = new Date(startsAtInput);
  const endsAt = new Date(endsAtInput);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    redirect("/calendar?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const permissions = await getUserPermissionCodes(context.supabase, organizationId, context.user.id);
  const canManage = permissions.has("calendar.manage");
  if (!permissions.has("calendar.read")) redirect("/calendar?error=forbidden");
  if (scope !== "personal" && !canManage) redirect("/calendar?error=forbidden");
  if (scope === "assigned" && !assignedUserId) redirect("/calendar?error=invalid");

  const { error } = await context.supabase.from("calendar_events").insert({
    organization_id: organizationId,
    location_id: locationId || null,
    created_by: context.user.id,
    assigned_user_id: scope === "assigned" ? assignedUserId : null,
    title,
    description: description || null,
    event_type: eventType,
    visibility: scope,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reminder_minutes: reminderMinutes,
  });

  if (error) {
    if (error.code === "42501") redirect("/calendar?error=forbidden");
    redirect("/calendar?error=save");
  }

  revalidatePath("/calendar");
  revalidatePath("/notifications");
  redirect("/calendar?success=created");
}

export async function cancelCalendarEvent(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) redirect("/calendar?error=invalid");

  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );

  if (!permissions.has("calendar.read")) redirect("/calendar?error=forbidden");

  const { error } = await context.supabase
    .from("calendar_events")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", eventId)
    .eq("organization_id", context.activeOrganization.id)
    .eq("status", "scheduled");

  if (error) redirect(error.code === "42501" ? "/calendar?error=forbidden" : "/calendar?error=save");
  if (!permissions.has("calendar.manage")) {
    // RLS limits this branch to the creator's own personal events.
  }

  revalidatePath("/calendar");
  redirect("/calendar?success=cancelled");
}


export async function markCalendarNotificationRead(formData: FormData) {
  const notificationId = String(formData.get("notificationId") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) redirect("/notifications?error=invalid");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("calendar.read")) redirect("/notifications?error=forbidden");
  const { error } = await context.supabase
    .from("calendar_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("organization_id", context.activeOrganization.id)
    .eq("recipient_id", context.user.id);
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  redirect("/notifications");
}

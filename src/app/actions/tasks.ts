"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

function value(formData: FormData, key: string): string {
  const raw = formData.get(key);
  return typeof raw === "string" ? raw.trim() : "";
}

export async function createTask(formData: FormData) {
  const context = await getActiveBusinessContext();
  if (!context.activeLocation) redirect("/tasks?error=no-location");

  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );
  if (!permissions.has("tasks.manage")) redirect("/tasks?error=forbidden");

  const title = value(formData, "title");
  const description = value(formData, "description");
  const priority = value(formData, "priority");
  const assignee = value(formData, "assigned_to");
  const dueRaw = value(formData, "due_at");
  const dueAt = dueRaw ? new Date(dueRaw) : null;

  if (title.length < 2 || title.length > 140 || description.length > 2000
      || !["low", "normal", "high", "urgent"].includes(priority)
      || !/^[0-9a-f-]{36}$/i.test(assignee)
      || (dueRaw && (!dueAt || !Number.isFinite(dueAt.getTime())))) {
    redirect("/tasks?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_task", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_title: title,
    p_description: description || null,
    p_priority: priority,
    p_due_at: dueAt?.toISOString() ?? null,
    p_assigned_to: assignee,
  });
  if (error) {
    if (error.code === "42501") redirect("/tasks?error=forbidden");
    if (error.message.includes("assignee_not_active")) redirect("/tasks?error=member");
    if (error.message.includes("assignee_location_forbidden")) redirect("/tasks?error=location");
    redirect("/tasks?error=save");
  }

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  redirect("/tasks?success=created");
}

export async function updateAssignedTask(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );
  if (!permissions.has("tasks.update_assigned")) redirect("/tasks?error=forbidden");

  const taskId = value(formData, "task_id");
  const status = value(formData, "status");
  const progressRaw = value(formData, "progress");
  const progress = status === "completed" ? 100 : Number(progressRaw);

  if (!/^[0-9a-f-]{36}$/i.test(taskId)
      || !["todo", "in_progress", "blocked", "completed"].includes(status)
      || !Number.isInteger(progress) || progress < 0 || progress > 100) {
    redirect("/tasks?error=invalid");
  }

  const { error } = await context.supabase.rpc("update_assigned_task", {
    p_task_id: taskId,
    p_status: status,
    p_progress: progress,
  });
  if (error) {
    if (error.code === "42501") redirect("/tasks?error=forbidden");
    redirect("/tasks?error=update");
  }

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  redirect("/tasks?success=updated");
}


export async function markTaskNotificationRead(formData: FormData) {
  const context = await getActiveBusinessContext();
  const notificationId = value(formData, "notification_id");
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) redirect("/notifications?error=invalid");
  const permissions = await getUserPermissionCodes(
    context.supabase, context.activeOrganization.id, context.user.id,
  );
  if (!permissions.has("tasks.read")) redirect("/notifications?error=forbidden");
  const { error } = await context.supabase
    .from("task_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("organization_id", context.activeOrganization.id)
    .eq("recipient_id", context.user.id)
    .is("read_at", null);
  if (error) redirect("/notifications?error=save");
  revalidatePath("/notifications");
  revalidatePath("/");
}

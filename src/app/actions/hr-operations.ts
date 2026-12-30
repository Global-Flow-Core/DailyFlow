"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

function validDate(input: string) {
  if (!DATE.test(input)) return false;
  const date = new Date(input + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input;
}

async function getLinkedEmployee(employeeId: string) {
  const context = await getActiveBusinessContext();
  if (!UUID.test(employeeId)) redirect("/myhr?error=invalid");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("myhr.read")) redirect("/myhr?error=forbidden");
  const { data, error } = await context.supabase.from("employees")
    .select("id").eq("id", employeeId)
    .eq("organization_id", context.activeOrganization.id)
    .eq("user_id", context.user.id).eq("status", "active").maybeSingle();
  if (error || !data) redirect("/myhr?error=forbidden");
  return context;
}

export async function clockEmployeeAttendance(formData: FormData) {
  const employeeId = value(formData, "employee_id");
  const locationId = value(formData, "location_id");
  const action = value(formData, "action");
  const context = await getLinkedEmployee(employeeId);
  if (!UUID.test(locationId) || !["check_in", "check_out"].includes(action)) redirect("/myhr?error=invalid");
  const { error } = await context.supabase.rpc("record_employee_attendance", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_action: action,
  });
  if (error) redirect("/myhr?error=" + (error.code === "23505" ? "attendance_exists" : "attendance"));
  revalidatePath("/myhr");
  redirect("/myhr?success=attendance");
}

export async function requestEmployeeLeave(formData: FormData) {
  const employeeId = value(formData, "employee_id");
  const locationId = value(formData, "location_id");
  const leaveType = value(formData, "leave_type");
  const startDate = value(formData, "start_date");
  const endDate = value(formData, "end_date");
  const reason = value(formData, "reason");
  const context = await getLinkedEmployee(employeeId);
  if (!UUID.test(locationId) || !["annual", "sick", "unpaid", "parental", "exceptional", "other"].includes(leaveType)
    || !validDate(startDate) || !validDate(endDate) || endDate < startDate || reason.length > 1000) {
    redirect("/myhr?error=invalid");
  }
  const { error } = await context.supabase.rpc("create_employee_leave_request", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_leave_type: leaveType,
    p_start_date: startDate,
    p_end_date: endDate,
    p_reason: reason || null,
  });
  if (error) redirect("/myhr?error=" + (error.code === "23P01" ? "leave_overlap" : "leave"));
  revalidatePath("/myhr");
  revalidatePath("/employees");
  redirect("/myhr?success=leave");
}

export async function linkEmployeeAccount(formData: FormData) {
  const employeeId = value(formData, "employee_id");
  const userId = value(formData, "user_id");
  const context = await getActiveBusinessContext();
  if (!UUID.test(employeeId) || !UUID.test(userId)) redirect("/employees?error=invalid");
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("hr.manage")) redirect("/employees?error=forbidden");
  const { error } = await context.supabase.rpc("link_employee_account", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_user_id: userId,
  });
  if (error) redirect("/employees?error=link");
  revalidatePath("/employees");
  redirect("/employees?success=linked");
}

export async function reviewEmployeeLeave(formData: FormData) {
  const requestId = value(formData, "request_id");
  const decision = value(formData, "decision");
  const reviewNote = value(formData, "review_note");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("leaves.manage")) redirect("/employees?error=forbidden");
  if (!UUID.test(requestId) || !["approved", "rejected"].includes(decision) || reviewNote.length > 1000) redirect("/employees?error=invalid");
  const { error } = await context.supabase.rpc("review_employee_leave_request", {
    p_organization_id: context.activeOrganization.id,
    p_request_id: requestId,
    p_decision: decision,
    p_review_note: reviewNote || null,
  });
  if (error) redirect("/employees?error=leave_review");
  revalidatePath("/employees");
  revalidatePath("/myhr");
  redirect("/employees?success=leave_reviewed");
}

export async function createEmployeePerformanceReview(formData: FormData) {
  const employeeId = value(formData, "employee_id");
  const locationId = value(formData, "location_id");
  const periodStart = value(formData, "period_start");
  const periodEnd = value(formData, "period_end");
  const rating = Number(value(formData, "overall_rating"));
  const strengths = value(formData, "strengths");
  const improvements = value(formData, "improvement_areas");
  const comments = value(formData, "manager_comments");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("reviews.manage")) redirect("/employees?error=forbidden");
  if (!UUID.test(employeeId) || !UUID.test(locationId) || !validDate(periodStart) || !validDate(periodEnd)
    || periodEnd < periodStart || !Number.isInteger(rating) || rating < 1 || rating > 5
    || strengths.length < 1 || strengths.length > 3000 || improvements.length < 1 || improvements.length > 3000
    || comments.length > 3000) redirect("/employees?error=invalid");
  const { error } = await context.supabase.rpc("create_employee_review", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_period_start: periodStart,
    p_period_end: periodEnd,
    p_overall_rating: rating,
    p_strengths: strengths,
    p_improvement_areas: improvements,
    p_manager_comments: comments || null,
  });
  if (error) redirect("/employees?error=review");
  revalidatePath("/employees");
  revalidatePath("/myhr");
  redirect("/employees?success=review");
}

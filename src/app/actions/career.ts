"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validDate(value: string) {
  if (!DATE.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createCareerHistory(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("career.manage")) redirect("/career?error=forbidden");

  const employeeId = field(formData, "employee_id");
  const locationId = field(formData, "location_id");
  const jobTitle = field(formData, "job_title");
  const department = field(formData, "department");
  const employmentType = field(formData, "employment_type");
  const startDate = field(formData, "start_date");
  const endDate = field(formData, "end_date");
  const summary = field(formData, "summary");

  if (!UUID.test(employeeId) || !UUID.test(locationId) || !jobTitle || jobTitle.length > 160
    || department.length > 120 || !["permanent", "fixed_term", "temporary", "intern", "contractor"].includes(employmentType)
    || !validDate(startDate) || (endDate && (!validDate(endDate) || endDate < startDate)) || summary.length > 2000) {
    redirect("/career?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_employee_career_history", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_job_title: jobTitle,
    p_department: department || null,
    p_employment_type: employmentType,
    p_start_date: startDate,
    p_end_date: endDate || null,
    p_summary: summary || null,
  });
  if (error) redirect("/career?error=history");
  revalidatePath("/career");
  redirect("/career?success=history");
}

export async function shareCareerProfile(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("career.read")) redirect("/career?error=forbidden");
  const targetOrganizationId = field(formData, "target_organization_id");
  const duration = Number(field(formData, "expires_in_days"));
  if (!UUID.test(targetOrganizationId) || ![30, 90, 180].includes(duration)
    || !context.organizations.some((organization) => organization.id === targetOrganizationId)) {
    redirect("/career?error=invalid");
  }
  const { error } = await context.supabase.rpc("share_employee_career_profile", {
    p_target_organization_id: targetOrganizationId,
    p_expires_in_days: duration,
  });
  if (error) redirect("/career?error=share");
  revalidatePath("/career");
  redirect("/career?success=shared");
}

export async function revokeCareerProfileShare(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("career.read")) redirect("/career?error=forbidden");
  const targetOrganizationId = field(formData, "target_organization_id");
  if (!UUID.test(targetOrganizationId) || !context.organizations.some((organization) => organization.id === targetOrganizationId)) {
    redirect("/career?error=invalid");
  }
  const { error } = await context.supabase.rpc("revoke_employee_career_profile", {
    p_target_organization_id: targetOrganizationId,
  });
  if (error) redirect("/career?error=revoke");
  revalidatePath("/career");
  redirect("/career?success=revoked");
}

export async function submitCareerReviewDispute(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("career.read")) redirect("/career?error=forbidden");
  const reviewId = field(formData, "review_id");
  const message = field(formData, "message");
  if (!UUID.test(reviewId) || message.length < 10 || message.length > 3000) redirect("/career?error=invalid");
  const { error } = await context.supabase.rpc("submit_employee_review_dispute", {
    p_review_id: reviewId,
    p_message: message,
  });
  if (error) redirect("/career?error=dispute");
  revalidatePath("/career");
  redirect("/career?success=disputed");
}

export async function respondCareerReviewDispute(formData: FormData) {
  const context = await getActiveBusinessContext();
  const disputeId = field(formData, "dispute_id");
  const response = field(formData, "response");
  const resolve = field(formData, "resolve") === "true";
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("career.manage")) redirect("/career?error=forbidden");
  if (!UUID.test(disputeId) || response.length < 1 || response.length > 3000) redirect("/career?error=invalid");
  const { error } = await context.supabase.rpc("respond_employee_review_dispute", {
    p_dispute_id: disputeId,
    p_response: response,
    p_resolve: resolve,
  });
  if (error) redirect("/career?error=response");
  revalidatePath("/career");
  redirect("/career?success=response");
}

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

export async function createRecruitmentJob(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("recruitment.manage")) redirect("/recruitment?error=forbidden");
  const locationId = field(formData, "location_id");
  const title = field(formData, "title");
  const department = field(formData, "department");
  const employmentType = field(formData, "employment_type");
  const description = field(formData, "description");
  const closingDate = field(formData, "closing_date");
  if (!UUID.test(locationId) || !title || title.length > 160 || department.length > 120
    || !["permanent", "fixed_term", "temporary", "intern", "contractor"].includes(employmentType)
    || !description || description.length > 5000 || (closingDate && !validDate(closingDate))) {
    redirect("/recruitment?error=invalid");
  }
  const { error } = await context.supabase.rpc("create_recruitment_job", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: locationId,
    p_title: title,
    p_department: department || null,
    p_employment_type: employmentType,
    p_description: description,
    p_closing_date: closingDate || null,
  });
  if (error) redirect("/recruitment?error=job");
  revalidatePath("/recruitment");
  redirect("/recruitment?success=job");
}

export async function updateRecruitmentJobStatus(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("recruitment.manage")) redirect("/recruitment?error=forbidden");
  const jobId = field(formData, "job_id");
  const status = field(formData, "status");
  if (!UUID.test(jobId) || !["draft", "open", "closed"].includes(status)) redirect("/recruitment?error=invalid");
  const { error } = await context.supabase.rpc("update_recruitment_job_status", {
    p_organization_id: context.activeOrganization.id,
    p_job_id: jobId,
    p_status: status,
  });
  if (error) redirect("/recruitment?error=status");
  revalidatePath("/recruitment");
  redirect("/recruitment?success=status");
}

export async function createRecruitmentApplication(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("recruitment.manage")) redirect("/recruitment?error=forbidden");
  const jobId = field(formData, "job_id");
  const name = field(formData, "candidate_name");
  const email = field(formData, "candidate_email");
  const phone = field(formData, "candidate_phone");
  const notes = field(formData, "notes");
  if (!UUID.test(jobId) || name.length < 1 || name.length > 160
    || email.length < 3 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || phone.length > 40 || notes.length > 3000) redirect("/recruitment?error=invalid");
  const { error } = await context.supabase.rpc("create_recruitment_application", {
    p_organization_id: context.activeOrganization.id,
    p_job_id: jobId,
    p_candidate_name: name,
    p_candidate_email: email,
    p_candidate_phone: phone || null,
    p_notes: notes || null,
  });
  if (error) redirect("/recruitment?error=application");
  revalidatePath("/recruitment");
  redirect("/recruitment?success=application");
}

export async function updateRecruitmentApplicationStage(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("recruitment.manage")) redirect("/recruitment?error=forbidden");
  const applicationId = field(formData, "application_id");
  const stage = field(formData, "stage");
  const notes = field(formData, "notes");
  if (!UUID.test(applicationId) || !["applied", "screening", "interview", "offer", "hired", "rejected"].includes(stage) || notes.length > 3000) {
    redirect("/recruitment?error=invalid");
  }
  const { error } = await context.supabase.rpc("update_recruitment_application_stage", {
    p_organization_id: context.activeOrganization.id,
    p_application_id: applicationId,
    p_stage: stage,
    p_notes: notes || null,
  });
  if (error) redirect("/recruitment?error=stage");
  revalidatePath("/recruitment");
  redirect("/recruitment?success=stage");
}

export async function createEmployeeContract(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("contracts.manage")) redirect("/contracts?error=forbidden");
  const employeeId = field(formData, "employee_id");
  const locationId = field(formData, "location_id");
  const contractType = field(formData, "contract_type");
  const positionTitle = field(formData, "position_title");
  const startDate = field(formData, "start_date");
  const endDate = field(formData, "end_date");
  const reference = field(formData, "reference");
  const notes = field(formData, "notes");
  if (!UUID.test(employeeId) || !UUID.test(locationId)
    || !["permanent", "fixed_term", "temporary", "internship", "contractor"].includes(contractType)
    || !positionTitle || positionTitle.length > 160 || !validDate(startDate)
    || (endDate && (!validDate(endDate) || endDate < startDate))
    || reference.length > 80 || notes.length > 3000) redirect("/contracts?error=invalid");
  const { error } = await context.supabase.rpc("create_employee_contract", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_contract_type: contractType,
    p_position_title: positionTitle,
    p_start_date: startDate,
    p_end_date: endDate || null,
    p_reference: reference || null,
    p_notes: notes || null,
  });
  if (error) redirect("/contracts?error=contract");
  revalidatePath("/contracts");
  redirect("/contracts?success=contract");
}

export async function updateEmployeeContractStatus(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("contracts.manage")) redirect("/contracts?error=forbidden");
  const contractId = field(formData, "contract_id");
  const status = field(formData, "status");
  if (!UUID.test(contractId) || !["active", "expired", "terminated"].includes(status)) redirect("/contracts?error=invalid");
  const { error } = await context.supabase.rpc("update_employee_contract_status", {
    p_organization_id: context.activeOrganization.id,
    p_contract_id: contractId,
    p_status: status,
  });
  if (error) redirect("/contracts?error=status");
  revalidatePath("/contracts");
  redirect("/contracts?success=status");
}

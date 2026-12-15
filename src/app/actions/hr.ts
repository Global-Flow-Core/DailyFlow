"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const EMPLOYMENT_TYPES = ["permanent", "fixed_term", "temporary", "intern", "contractor"] as const;
const EMPLOYEE_STATUSES = ["active", "on_leave", "suspended"] as const;
const DEPARTURE_REASONS = ["dismissal", "resignation", "contract_end", "mutual_agreement", "retirement", "other"] as const;

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function getHrWriteContext(path: string) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("hr.manage")) redirect(`${path}?error=forbidden`);
  return context;
}

export async function createEmployee(formData: FormData) {
  const context = await getHrWriteContext("/employees");
  const employeeNumber = readText(formData, "employee_number");
  const firstName = readText(formData, "first_name");
  const lastName = readText(formData, "last_name");
  const email = readText(formData, "email");
  const phone = readText(formData, "phone");
  const jobTitle = readText(formData, "job_title");
  const department = readText(formData, "department");
  const employmentType = readText(formData, "employment_type");
  const hiredOn = readText(formData, "hired_on");
  const notes = readText(formData, "notes");
  const locationIds = Array.from(new Set(
    formData.getAll("location_ids").filter((value): value is string => typeof value === "string").map((value) => value.trim()),
  ));
  const primaryLocationId = readText(formData, "primary_location_id");

  if (
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,39}$/.test(employeeNumber) ||
    firstName.length < 1 || firstName.length > 100 ||
    lastName.length < 1 || lastName.length > 100 ||
    email.length > 320 || phone.length > 40 ||
    jobTitle.length > 120 || department.length > 100 ||
    !EMPLOYMENT_TYPES.includes(employmentType as (typeof EMPLOYMENT_TYPES)[number]) ||
    !isValidDate(hiredOn) || notes.length > 1000 ||
    locationIds.length < 1 || locationIds.length > 20 ||
    !locationIds.includes(primaryLocationId) ||
    locationIds.some((id) => !context.locations.some((location) => location.id === id))
  ) redirect("/employees?error=invalid");

  const { error } = await context.supabase.rpc("create_employee", {
    p_organization_id: context.activeOrganization.id,
    p_employee_number: employeeNumber,
    p_first_name: firstName,
    p_last_name: lastName,
    p_email: email || null,
    p_phone: phone || null,
    p_job_title: jobTitle || null,
    p_department: department || null,
    p_employment_type: employmentType,
    p_hired_on: hiredOn,
    p_notes: notes || null,
    p_location_ids: locationIds,
    p_primary_location_id: primaryLocationId,
  });

  if (error) {
    if (error.code === "42501") redirect("/employees?error=forbidden");
    if (error.code === "23505") redirect("/employees?error=duplicate");
    if (error.code === "22023") redirect("/employees?error=invalid");
    redirect("/employees?error=save");
  }

  revalidatePath("/employees");
  redirect("/employees?success=created");
}

export async function updateEmployeeStatus(formData: FormData) {
  const context = await getHrWriteContext("/employees");
  const employeeId = readText(formData, "employee_id");
  const status = readText(formData, "status");
  if (
    !/^[0-9a-f-]{36}$/i.test(employeeId) ||
    !EMPLOYEE_STATUSES.includes(status as (typeof EMPLOYEE_STATUSES)[number])
  ) redirect("/employees?error=invalid");

  const { error } = await context.supabase.rpc("update_employee_status", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_status: status,
  });

  if (error) {
    if (error.code === "42501") redirect("/employees?error=forbidden");
    redirect("/employees?error=save");
  }

  revalidatePath("/employees");
  redirect("/employees?success=status");
}

export async function terminateEmployee(formData: FormData) {
  const context = await getHrWriteContext("/employees");
  const employeeId = readText(formData, "employee_id");
  const reason = readText(formData, "departure_reason");
  const departureDate = readText(formData, "departure_date");
  const notes = readText(formData, "departure_notes");

  if (
    !/^[0-9a-f-]{36}$/i.test(employeeId) ||
    !DEPARTURE_REASONS.includes(reason as (typeof DEPARTURE_REASONS)[number]) ||
    !isValidDate(departureDate) ||
    departureDate > new Date().toISOString().slice(0, 10) ||
    notes.length > 1000
  ) redirect("/employees?error=invalid");

  const { error } = await context.supabase.rpc("terminate_employee", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_reason: reason,
    p_departure_date: departureDate,
    p_notes: notes || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/employees?error=forbidden");
    if (error.code === "22023" || error.code === "P0002") redirect("/employees?error=invalid");
    redirect("/employees?error=save");
  }

  revalidatePath("/employees");
  revalidatePath("/members/activity");
  redirect("/employees?success=terminated");
}

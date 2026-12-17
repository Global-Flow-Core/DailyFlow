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
  if (!UUID.test(employeeId) || !UUID.test(locationId)
    || !["permanent", "fixed_term", "temporary", "internship", "contractor"].includes(contractType)
    || !positionTitle || positionTitle.length > 160 || !validDate(startDate)
    || (endDate && (!validDate(endDate) || endDate < startDate))
    || reference.length > 80) redirect("/contracts?error=invalid");
  const { error } = await context.supabase.rpc("create_employee_contract", {
    p_organization_id: context.activeOrganization.id,
    p_employee_id: employeeId,
    p_location_id: locationId,
    p_contract_type: contractType,
    p_position_title: positionTitle,
    p_start_date: startDate,
    p_end_date: endDate || null,
    p_reference: reference || null,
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

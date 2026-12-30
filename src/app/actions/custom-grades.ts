"use server";

import { revalidatePath } from "next/cache";
import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[a-z][a-z0-9_]{1,47}$/;

export type CustomGradeActionResult =
  | { ok: true; customRoleId: string }
  | { ok: false; error: "invalid" | "forbidden" | "conflict" | "save" };

async function requireOwner() {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id);
  if (role !== "owner") return { ok: false as const };
  return { ok: true as const, context };
}

export async function saveCustomEmployeeGrade(
  _previous: CustomGradeActionResult | null,
  formData: FormData,
): Promise<CustomGradeActionResult> {
  const customRoleId = String(formData.get("customRoleId") ?? "").trim() || null;
  const name = String(formData.get("name") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toLowerCase();
  const description = String(formData.get("description") ?? "").trim();
  const permissionIds = formData.getAll("permissionIds").map((value) => String(value).trim());

  if ((customRoleId !== null && !UUID_PATTERN.test(customRoleId)) ||
      name.length < 2 || name.length > 80 || !CODE_PATTERN.test(code) ||
      description.length > 500 || permissionIds.length > 250 ||
      permissionIds.some((id) => !UUID_PATTERN.test(id)) ||
      new Set(permissionIds).size !== permissionIds.length) {
    return { ok: false, error: "invalid" };
  }

  const access = await requireOwner();
  if (!access.ok) return { ok: false, error: "forbidden" };
  const { context } = access;
  const { data, error } = await context.supabase.rpc("save_organization_custom_role", {
    p_organization_id: context.activeOrganization.id,
    p_custom_role_id: customRoleId,
    p_name: name,
    p_code: code,
    p_description: description || null,
    p_permission_ids: permissionIds,
  });

  if (error) {
    if (error.code === "42501") return { ok: false, error: "forbidden" };
    if (error.code === "23505") return { ok: false, error: "conflict" };
    if (error.code === "22023" || error.code === "P0002") return { ok: false, error: "invalid" };
    return { ok: false, error: "save" };
  }

  revalidatePath("/permissions");
  revalidatePath("/members");
  revalidatePath("/dashboard");
  return { ok: true, customRoleId: String(data) };
}

export async function assignCustomEmployeeGrade(formData: FormData): Promise<void> {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const rawCustomRoleId = String(formData.get("customRoleId") ?? "").trim();
  const customRoleId = rawCustomRoleId || null;
  if (!UUID_PATTERN.test(memberId) || (customRoleId !== null && !UUID_PATTERN.test(customRoleId))) {
    throw new Error("Le membre ou le grade sélectionné est invalide.");
  }

  const access = await requireOwner();
  if (!access.ok) throw new Error("Seul le propriétaire peut attribuer un grade personnalisé.");
  const { context } = access;
  const { error } = await context.supabase.rpc("assign_organization_custom_role", {
    p_organization_id: context.activeOrganization.id,
    p_member_id: memberId,
    p_custom_role_id: customRoleId,
  });
  if (error) {
    if (error.code === "42501") throw new Error("Vous n'êtes pas autorisé à attribuer ce grade.");
    throw new Error("Impossible d'attribuer ce grade. Vérifiez que le membre est un employé actif.");
  }

  revalidatePath("/permissions");
  revalidatePath("/members");
  revalidatePath("/dashboard");
}

export async function archiveCustomEmployeeGrade(formData: FormData): Promise<void> {
  const customRoleId = String(formData.get("customRoleId") ?? "").trim();
  if (!UUID_PATTERN.test(customRoleId)) {
    throw new Error("Le grade sélectionné est invalide.");
  }

  const access = await requireOwner();
  if (!access.ok) throw new Error("Seul le propriétaire peut archiver un grade.");
  const { context } = access;
  const { error } = await context.supabase.rpc("archive_organization_custom_role", {
    p_organization_id: context.activeOrganization.id,
    p_custom_role_id: customRoleId,
  });
  if (error) throw new Error("Impossible d'archiver ce grade.");
  revalidatePath("/permissions");
  revalidatePath("/members");
  revalidatePath("/dashboard");
}

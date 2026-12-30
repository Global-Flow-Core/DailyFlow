"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";

import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function assignMemberLocation(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();

  if (!UUID_PATTERN.test(memberId) || !UUID_PATTERN.test(locationId)) {
    redirect("/members?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);

  if (role !== "owner" && role !== "admin") {
    redirect("/members?error=forbidden");
  }

  const [memberResult, locationResult] = await Promise.all([
    context.supabase
      .from("organization_members")
      .select("id")
      .eq("id", memberId)
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .maybeSingle(),
    context.supabase
      .from("locations")
      .select("id")
      .eq("id", locationId)
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (memberResult.error || locationResult.error) {
    redirect("/members?error=save");
  }
  if (!memberResult.data || !locationResult.data) {
    redirect("/members?error=forbidden");
  }

  const { error } = await context.supabase.from("member_locations").insert({
    organization_id: organizationId,
    member_id: memberId,
    location_id: locationId,
  });

  if (error?.code === "23505") {
    redirect("/members?error=duplicate");
  }
  if (error?.code === "42501") {
    redirect("/members?error=forbidden");
  }
  if (error) {
    redirect("/members?error=save");
  }

  revalidatePath("/members");
  revalidatePath("/dashboard");
  redirect("/members?success=assignment");
}

export async function removeMemberLocationAssignment(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();
  if (!UUID_PATTERN.test(memberId) || !UUID_PATTERN.test(locationId)) {
    redirect("/members?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if (role !== "owner" && role !== "admin") {
    redirect("/members?error=forbidden");
  }

  const { error } = await context.supabase.rpc("remove_member_location_assignment", {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_location_id: locationId,
  });

  if (error) {
    if (error.code === "42501") redirect("/members?error=forbidden");
    if (error.code === "22023") redirect("/members?error=last-location");
    if (error.code === "P0002") redirect("/members?error=invalid");
    redirect("/members?error=save");
  }

  revalidatePath("/members");
  revalidatePath("/dashboard");
  revalidatePath("/members/activity");
  redirect("/members?success=location-removed");
}



export type InvitationActionResult =
  | { ok: true; invitationUrl: string; method: "email" | "phone"; destination: string }
  | { ok: false; error: "invalid" | "forbidden" | "save" };

export async function createEmployeeInvitation(
  _previous: InvitationActionResult | null,
  formData: FormData,
): Promise<InvitationActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const roleId = String(formData.get("roleId") ?? "").trim();
  const customRoleId = String(formData.get("customRoleId") ?? "").trim() || null;
  const locationIds = formData.getAll("locationIds").map((value) => String(value));
  if (
    ((email.length > 0) === (phone.length > 0)) ||
    (email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    (phone.length > 0 && !/^\+[1-9]\d{7,14}$/.test(phone)) ||
    !UUID_PATTERN.test(roleId) ||
    (customRoleId !== null && !UUID_PATTERN.test(customRoleId)) ||
    locationIds.length < 1 ||
    locationIds.length > 20 ||
    locationIds.some((id) => !UUID_PATTERN.test(id)) ||
    new Set(locationIds).size !== locationIds.length
  ) {
    return { ok: false, error: "invalid" };
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if ((role !== "owner" && role !== "admin") || (customRoleId !== null && role !== "owner")) {
    return { ok: false, error: "forbidden" };
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await context.supabase.rpc("create_employee_invitation_by_contact", {
    p_organization_id: organizationId,
    p_email: email || null,
    p_phone: phone || null,
    p_role_id: roleId,
    p_custom_role_id: customRoleId,
    p_token_hash: tokenHash,
    p_location_ids: locationIds,
    p_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  });

  if (error) {
    if (error.code === "42501") return { ok: false, error: "forbidden" };
    if (error.code === "22023" || error.code === "23505") return { ok: false, error: "invalid" };
    return { ok: false, error: "save" };
  }

  revalidatePath("/members");
  return { ok: true, invitationUrl: `/accept-invitation#${token}`, method: phone ? "phone" : "email", destination: phone || email };
}

export async function acceptEmployeeInvitation(token: string): Promise<
  { ok: true } | { ok: false; error: "invalid" | "forbidden" | "save" }
> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { ok: false, error: "forbidden" };
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await supabase.rpc("accept_employee_invitation", {
    p_token_hash: tokenHash,
  });
  if (error) {
    if (error.code === "42501" || error.code === "22023") return { ok: false, error: "invalid" };
    if (error.code === "23505") return { ok: false, error: "forbidden" };
    return { ok: false, error: "save" };
  }
  revalidatePath("/members");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function revokeEmployeeInvitation(formData: FormData) {
  const invitationId = String(formData.get("invitationId") ?? "").trim();
  if (!UUID_PATTERN.test(invitationId)) redirect("/members?error=invalid");
  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if (role !== "owner" && role !== "admin") redirect("/members?error=forbidden");
  const { error } = await context.supabase.rpc("revoke_employee_invitation", {
    p_organization_id: organizationId,
    p_invitation_id: invitationId,
  });
  if (error) redirect(error.code === "42501" ? "/members?error=forbidden" : "/members?error=save");
  revalidatePath("/members");
  redirect("/members?success=revoked");
}


export async function terminateOrganizationMember(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const departureDate = String(formData.get("departureDate") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!UUID_PATTERN.test(memberId) ||
      !["dismissal", "resignation", "contract_end", "mutual_agreement", "retirement", "other"].includes(reason) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
      notes.length > 1000) {
    redirect("/members?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if (role !== "owner" && role !== "admin") redirect("/members?error=forbidden");

  const { error } = await context.supabase.rpc("terminate_organization_member", {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_reason: reason,
    p_departure_date: departureDate,
    p_notes: notes || null,
  });
  if (error) {
    if (error.code === "42501") redirect("/members?error=forbidden");
    if (error.code === "22023" || error.code === "P0002") redirect("/members?error=invalid");
    redirect("/members?error=save");
  }

  revalidatePath("/members");
  revalidatePath("/members/activity");
  redirect("/members?success=terminated");
}


export async function promoteOrganizationMember(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const newRoleId = String(formData.get("newRoleId") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!UUID_PATTERN.test(memberId) || !UUID_PATTERN.test(newRoleId) || notes.length > 1000) {
    redirect("/members?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if (role !== "owner" && role !== "admin") redirect("/members?error=forbidden");

  const { error } = await context.supabase.rpc("promote_organization_member", {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_new_role_id: newRoleId,
    p_notes: notes || null,
  });
  if (error) {
    if (error.code === "42501") redirect("/members?error=forbidden");
    if (error.code === "22023" || error.code === "P0002") redirect("/members?error=invalid");
    redirect("/members?error=save");
  }

  revalidatePath("/members");
  revalidatePath("/permissions");
  revalidatePath("/dashboard");
  revalidatePath("/members/activity");
  redirect("/members?success=promoted");
}

export async function assignMemberCustomGrade(formData: FormData) {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const customRoleId = String(formData.get("customRoleId") ?? "").trim() || null;
  if (!UUID_PATTERN.test(memberId) || (customRoleId !== null && !UUID_PATTERN.test(customRoleId))) {
    redirect("/members?error=invalid");
  }

  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const role = await getUserOrganizationRole(context.supabase, organizationId, context.user.id);
  if (role !== "owner") redirect("/members?error=forbidden");

  const { error } = await context.supabase.rpc("assign_organization_custom_role", {
    p_organization_id: organizationId,
    p_member_id: memberId,
    p_custom_role_id: customRoleId,
  });
  if (error) {
    if (error.code === "42501") redirect("/members?error=forbidden");
    if (error.code === "22023" || error.code === "P0002") redirect("/members?error=invalid");
    redirect("/members?error=save");
  }
  revalidatePath("/members");
  revalidatePath("/permissions");
  revalidatePath("/dashboard");
  redirect("/members?success=custom-grade");
}

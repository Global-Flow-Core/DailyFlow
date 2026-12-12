"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserOrganizationRole } from "@/lib/organizations";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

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

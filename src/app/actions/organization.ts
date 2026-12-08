"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

export async function selectActiveOrganization(formData: FormData) {
  const organizationId = String(formData.get("organizationId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(organizationId)) {
    redirect("/dashboard?organization=invalid");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [membershipResult, ownerResult] = await Promise.all([
    supabase
      .from("organization_members")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("organizations")
      .select("id")
      .eq("id", organizationId)
      .eq("owner_user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  if (membershipResult.error || ownerResult.error) {
    redirect("/dashboard?organization=unavailable");
  }

  if (!membershipResult.data && !ownerResult.data) {
    redirect("/dashboard?organization=forbidden");
  }

  const cookieStore = await cookies();
  cookieStore.set("dailyflow_active_organization", organizationId, cookieOptions);
  cookieStore.delete("dailyflow_active_location");
  redirect("/dashboard");
}

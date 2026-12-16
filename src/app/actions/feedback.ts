"use server";

import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { createClient } from "@/lib/supabase/server";

function field(formData: FormData, key: string, max: number): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function consumePublicFeedbackRateLimit(): Promise<boolean> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return false;

  const requestHeaders = await headers();
  // Trust only the hosting platform's normalized client-IP header.
  // Do not fall back to x-forwarded-for, which can contain client-supplied values.
  const candidate = requestHeaders.get("x-real-ip")?.trim() || "";
  const normalizedIp = candidate.replace(/^\[([^\]]+)\](?::\d+)?$/, "$1");

  // Fail closed if the hosting proxy does not provide a valid client IP.
  if (!isIP(normalizedIp)) return false;

  const fingerprint = createHash("sha256")
    .update(`${serviceKey}:${normalizedIp}`)
    .digest("hex");

  const admin = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.rpc("consume_customer_feedback_rate_limit", {
    p_ip_fingerprint: fingerprint,
  });

  return !error && data === true;
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] ?? character);
}

async function sendFeedbackNotification(
  organizationId: string,
  feedbackId: string,
  feedback: { name: string; email: string; rating: number; type: string; message: string; location: string },
) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return;

  const admin = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: settings } = await admin
    .from("organization_feedback_settings")
    .select("notification_email, notifications_enabled")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!settings?.notifications_enabled || !settings.notification_email) {
    await admin.from("customer_feedback").update({ notification_status: "not_configured" }).eq("id", feedbackId);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const sender = process.env.DAILYFLOW_EMAIL_FROM;
  if (!apiKey || !sender) {
    await admin.from("customer_feedback").update({ notification_status: "not_configured" }).eq("id", feedbackId);
    return;
  }

  const subjectLabels: Record<string, string> = {
    review: "Nouvel avis client",
    suggestion: "Nouvelle suggestion client",
    complaint: "Nouvelle réclamation client",
  };
  const html = [
    "<h2>", subjectLabels[feedback.type] ?? "Nouveau retour client", "</h2>",
    "<p><strong>Client :</strong> ", escapeHtml(feedback.name), "</p>",
    "<p><strong>E-mail :</strong> ", escapeHtml(feedback.email || "Non renseigné"), "</p>",
    "<p><strong>Note :</strong> ", String(feedback.rating), "/5</p>",
    "<p><strong>Établissement :</strong> ", escapeHtml(feedback.location || "Tous les établissements"), "</p>",
    "<p><strong>Message :</strong></p><p>", escapeHtml(feedback.message).replace(/\n/g, "<br />"), "</p>",
    "<p>Connectez-vous à DailyFlow pour consulter et traiter ce retour.</p>",
  ].join("");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: sender,
        to: [settings.notification_email],
        subject: subjectLabels[feedback.type] ?? "Nouveau retour client DailyFlow",
        html,
      }),
      cache: "no-store",
    });

    await admin
      .from("customer_feedback")
      .update({ notification_status: response.ok ? "sent" : "failed" })
      .eq("id", feedbackId);
  } catch {
    await admin.from("customer_feedback").update({ notification_status: "failed" }).eq("id", feedbackId);
  }
}

export async function saveFeedbackSettings(formData: FormData) {
  const context = await getActiveBusinessContext();
  const organizationId = context.activeOrganization.id;
  const permissions = await getUserPermissionCodes(
    context.supabase,
    organizationId,
    context.user.id,
  );

  if (!permissions.has("feedback.manage")) {
    redirect("/settings/feedback?error=forbidden");
  }

  const email = field(formData, "notificationEmail", 254).toLowerCase();
  const enabled = formData.get("notificationsEnabled") === "on";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/settings/feedback?error=email");
  }

  const { error } = await context.supabase.rpc("save_organization_feedback_settings", {
    p_organization_id: organizationId,
    p_notification_email: email || null,
    p_notifications_enabled: enabled,
  });

  if (error) redirect("/settings/feedback?error=save");
  revalidatePath("/settings/feedback");
  revalidatePath("/settings");
  redirect("/settings/feedback?saved=1");
}

export async function updateCustomerFeedbackStatus(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("feedback.manage")) {
    redirect("/settings/feedback?error=forbidden");
  }

  const feedbackId = field(formData, "feedbackId", 64);
  const status = field(formData, "status", 20);
  if (!/^[0-9a-f-]{36}$/i.test(feedbackId) || !["new", "in_progress", "resolved"].includes(status)) {
    redirect("/settings/feedback?error=invalid");
  }

  const { error } = await context.supabase.rpc("update_customer_feedback_status", {
    p_feedback_id: feedbackId,
    p_organization_id: context.activeOrganization.id,
    p_status: status,
  });
  if (error) redirect("/settings/feedback?error=save");

  revalidatePath("/settings/feedback");
  redirect("/settings/feedback?saved=1");
}

export async function submitCustomerFeedback(formData: FormData) {
  const organizationId = field(formData, "organizationId", 64);
  const locationId = field(formData, "locationId", 64);
  const name = field(formData, "customerName", 120);
  const email = field(formData, "customerEmail", 254).toLowerCase();
  const rating = Number(field(formData, "rating", 1));
  const type = field(formData, "feedbackType", 20);
  const message = field(formData, "message", 4000);
  const website = field(formData, "website", 200);

  if (
    !/^[0-9a-f-]{36}$/i.test(organizationId) ||
    (locationId && !/^[0-9a-f-]{36}$/i.test(locationId)) ||
    name.length < 1 ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    !["review", "suggestion", "complaint"].includes(type) ||
    message.length < 10 ||
    website
  ) {
    redirect(`/feedback/${organizationId}?error=invalid`);
  }

  if (!(await consumePublicFeedbackRateLimit())) {
    redirect(`/feedback/${organizationId}?error=rate_limit`);
  }

  // Public submissions must pass through the server-side rate limiter above.
  // Use the service-role client only after that check; the RPC is not exposed to anon/authenticated.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    redirect(`/feedback/${organizationId}?error=submit`);
  }
  const admin = createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: feedbackId, error } = await admin.rpc("submit_customer_feedback", {
    p_organization_id: organizationId,
    p_location_id: locationId || null,
    p_customer_name: name,
    p_customer_email: email || null,
    p_rating: rating,
    p_feedback_type: type,
    p_message: message,
    p_website: website,
  });

  if (error || !feedbackId) {
    redirect(`/feedback/${organizationId}?error=submit`);
  }

  const { data: publicForm } = await supabase.rpc("get_public_feedback_form", {
    p_organization_id: organizationId,
  });
  const locations = Array.isArray(publicForm?.locations) ? publicForm.locations : [];
  const location = locations.find((item: { id: string; name: string }) => item.id === locationId);

  await sendFeedbackNotification(organizationId, feedbackId, {
    name,
    email,
    rating,
    type,
    message,
    location: location?.name ?? "",
  });

  redirect(`/feedback/${organizationId}?success=1`);
}

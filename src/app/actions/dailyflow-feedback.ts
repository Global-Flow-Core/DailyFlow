"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserOrganizationRole } from "@/lib/organizations";

export async function submitDailyFlowFeedback(formData: FormData) {
  const context = await getActiveBusinessContext();
  const role = await getUserOrganizationRole(context.supabase, context.activeOrganization.id, context.user.id);
  if (role !== "owner" && role !== "admin") redirect("/settings/dailyflow-feedback?error=forbidden");

  const category = String(formData.get("category") ?? "").trim();
  const rating = Number(formData.get("rating"));
  const message = String(formData.get("message") ?? "").trim();
  if (!["suggestion", "bug", "experience", "feature", "other"].includes(category) ||
      !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      message.length < 10 || message.length > 5000) {
    redirect("/settings/dailyflow-feedback?error=invalid");
  }

  const { data: feedbackId, error } = await context.supabase.rpc("submit_dailyflow_feedback", {
    p_organization_id: context.activeOrganization.id,
    p_category: category,
    p_rating: rating,
    p_message: message,
  });
  if (error || !feedbackId) redirect("/settings/dailyflow-feedback?error=save");

  const apiKey = process.env.RESEND_API_KEY;
  const recipient = process.env.DAILYFLOW_FEEDBACK_EMAIL;
  const from = process.env.DAILYFLOW_EMAIL_FROM;
  let emailSent = false;
  if (apiKey && recipient && from) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from, to: [recipient],
          subject: `Nouvel avis DailyFlow — ${context.activeOrganization.name}`,
          text: [
            "Nouvel avis sur DailyFlow",
            `Entreprise : ${context.activeOrganization.name}`,
            `Établissement : ${context.activeLocation?.name ?? "Non précisé"}`,
            `Compte : ${context.user.email ?? "Non renseigné"}`,
            `Catégorie : ${category}`, `Note : ${rating}/5`, "", message,
            `Référence : ${feedbackId}`,
          ].join("\n"),
        }),
        cache: "no-store",
      });
      emailSent = response.ok;
    } catch {
      emailSent = false;
    }
  }

  revalidatePath("/settings/dailyflow-feedback");
  redirect(emailSent ? "/settings/dailyflow-feedback?success=sent" : "/settings/dailyflow-feedback?success=saved");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(code: string): never {
  redirect(`/connect?error=${encodeURIComponent(code)}`);
}

export async function createCommunicationSpace(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const type = String(formData.get("spaceType") ?? "");
  const locationId = String(formData.get("locationId") ?? "").trim();
  const memberIds = formData.getAll("memberIds").map((value) => String(value));
  if (title.length < 2 || title.length > 120 || !["announcement", "group"].includes(type)
      || (locationId && !UUID_PATTERN.test(locationId))
      || memberIds.length < 1 || memberIds.length > 100
      || memberIds.some((id) => !UUID_PATTERN.test(id))
      || new Set(memberIds).size !== memberIds.length) fail("invalid");

  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("connect.read") || !permissions.has("members.manage")) fail("forbidden");
  const { data, error } = await context.supabase.rpc("create_communication_space", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: locationId || null,
    p_space_type: type,
    p_title: title,
    p_description: description || null,
    p_member_ids: memberIds,
  });
  if (error || !data) fail(error?.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${data}&success=space-created`);
}

export async function sendCommunicationMessage(formData: FormData) {
  const spaceId = String(formData.get("spaceId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!UUID_PATTERN.test(spaceId) || body.length < 1 || body.length > 5000) fail("invalid");
  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.from("communication_messages").insert({
    organization_id: context.activeOrganization.id,
    space_id: spaceId,
    sender_id: context.user.id,
    body,
  });
  if (error) fail(error.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${spaceId}&success=message-sent`);
}

export async function createCommunicationPoll(formData: FormData) {
  const spaceId = String(formData.get("spaceId") ?? "");
  const question = String(formData.get("question") ?? "").trim();
  const options = String(formData.get("options") ?? "").split("\n").map((value) => value.trim()).filter(Boolean);
  const closesOn = String(formData.get("closesOn") ?? "").trim();
  const closesAt = closesOn ? new Date(closesOn) : null;
  if (!UUID_PATTERN.test(spaceId) || question.length < 5 || question.length > 500
      || options.length < 2 || options.length > 10
      || (closesOn && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(closesOn)
        || !closesAt || Number.isNaN(closesAt.getTime()) || closesAt.getTime() <= Date.now()))) fail("invalid");
  const context = await getActiveBusinessContext();
  const { data, error } = await context.supabase.rpc("create_communication_poll", {
    p_organization_id: context.activeOrganization.id,
    p_space_id: spaceId,
    p_question: question,
    p_options: options,
    p_closes_at: closesAt ? closesAt.toISOString() : null,
    p_results_visibility: "after_vote",
    p_allow_vote_change: false,
  });
  if (error || !data) fail(error?.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${spaceId}&success=poll-created`);
}

export async function voteCommunicationPoll(formData: FormData) {
  const pollId = String(formData.get("pollId") ?? "");
  const optionId = String(formData.get("optionId") ?? "");
  const spaceId = String(formData.get("spaceId") ?? "");
  if (!UUID_PATTERN.test(pollId) || !UUID_PATTERN.test(optionId) || !UUID_PATTERN.test(spaceId)) fail("invalid");
  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.from("communication_poll_votes").insert({
    organization_id: context.activeOrganization.id,
    poll_id: pollId,
    option_id: optionId,
    user_id: context.user.id,
  });
  if (error) fail(error.code === "23505" ? "already-voted" : error.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${spaceId}&success=voted`);
}

export async function markCommunicationNotificationRead(formData: FormData) {
  const notificationId = String(formData.get("notificationId") ?? "");
  if (!UUID_PATTERN.test(notificationId)) fail("invalid");
  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.from("communication_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_id", context.user.id)
    .is("read_at", null);
  if (error) fail("save");
  revalidatePath("/connect");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function markAllCommunicationNotificationsRead() {
  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.from("communication_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("organization_id", context.activeOrganization.id)
    .eq("recipient_id", context.user.id)
    .is("read_at", null);
  if (error) fail("save");
  revalidatePath("/connect");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  redirect("/notifications?view=all&success=all-read");
}

export async function markCommunicationSpaceRead(formData: FormData) {
  const spaceId = String(formData.get("spaceId") ?? "");
  if (!UUID_PATTERN.test(spaceId)) fail("invalid");
  const context = await getActiveBusinessContext();
  const { data: incoming, error: messagesError } = await context.supabase
    .from("communication_messages").select("id")
    .eq("organization_id", context.activeOrganization.id)
    .eq("space_id", spaceId).neq("sender_id", context.user.id)
    .is("deleted_at", null);
  if (messagesError) fail("save");
  const messageIds = (incoming ?? []).map((message) => message.id);
  if (messageIds.length) {
    const { data: existing, error: receiptsError } = await context.supabase
      .from("communication_message_receipts").select("message_id")
      .eq("user_id", context.user.id).in("message_id", messageIds);
    if (receiptsError) fail("save");
    const readIds = new Set((existing ?? []).map((receipt) => receipt.message_id));
    const newReceipts = messageIds.filter((id) => !readIds.has(id)).map((messageId) => ({
      organization_id: context.activeOrganization.id,
      message_id: messageId,
      user_id: context.user.id,
    }));
    if (newReceipts.length) {
      const { error } = await context.supabase.from("communication_message_receipts").insert(newReceipts);
      if (error) fail("save");
    }
  }
  revalidatePath("/connect");
  redirect(`/connect?space=${spaceId}&success=read-confirmed`);
}

export async function reportCommunicationMessage(formData: FormData) {
  const messageId = String(formData.get("messageId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const details = String(formData.get("details") ?? "").trim();
  const spaceId = String(formData.get("spaceId") ?? "");
  if (!UUID_PATTERN.test(messageId) || !UUID_PATTERN.test(spaceId)
      || !["inappropriate", "harassment", "spam", "confidential_data", "other"].includes(reason)
      || details.length > 1000) fail("invalid");
  const context = await getActiveBusinessContext();
  const { error } = await context.supabase.rpc("report_communication_message", {
    p_organization_id: context.activeOrganization.id,
    p_message_id: messageId,
    p_reason: reason,
    p_details: details || null,
  });
  if (error) fail(error.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${spaceId}&success=report-sent`);
}

export async function moderateCommunicationMessageReport(formData: FormData) {
  const reportId = String(formData.get("reportId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!UUID_PATTERN.test(reportId)
      || !["reviewed", "dismissed", "message_removed"].includes(decision)) fail("invalid");
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("connect.read") || !permissions.has("members.manage")) fail("forbidden");
  const { error } = await context.supabase.rpc("moderate_communication_message_report", {
    p_organization_id: context.activeOrganization.id,
    p_report_id: reportId,
    p_decision: decision,
  });
  if (error) fail(error.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect("/connect?success=moderation-saved");
}

export async function startDirectCommunication(formData: FormData) {
  const recipientId = String(formData.get("recipientId") ?? "");
  if (!UUID_PATTERN.test(recipientId)) fail("invalid");
  const context = await getActiveBusinessContext();
  const { data, error } = await context.supabase.rpc("create_communication_direct_space", {
    p_organization_id: context.activeOrganization.id,
    p_recipient_id: recipientId,
  });
  if (error || !data) fail(error?.code === "42501" ? "forbidden" : "save");
  revalidatePath("/connect");
  redirect(`/connect?space=${data}`);
}


/** Mark a conversation as read automatically when it is opened. */
export async function markCommunicationSpaceReadOnOpen(spaceId: string): Promise<void> {
  if (!UUID_PATTERN.test(spaceId)) return;
  const context = await getActiveBusinessContext();
  const [messagesResult] = await Promise.all([
    context.supabase
      .from("communication_messages")
      .select("id")
      .eq("organization_id", context.activeOrganization.id)
      .eq("space_id", spaceId)
      .neq("sender_id", context.user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
    context.supabase.from("communication_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("organization_id", context.activeOrganization.id)
      .eq("recipient_id", context.user.id)
      .eq("space_id", spaceId)
      .is("read_at", null),
  ]);
  if (messagesResult.error) return;

  const messageIds = (messagesResult.data ?? []).map((message) => message.id);
  if (!messageIds.length) return;

  const { data: existing, error: receiptsError } = await context.supabase
    .from("communication_message_receipts")
    .select("message_id")
    .eq("organization_id", context.activeOrganization.id)
    .eq("user_id", context.user.id)
    .in("message_id", messageIds);
  if (receiptsError) return;

  const readIds = new Set((existing ?? []).map((receipt) => receipt.message_id));
  const newReceipts = messageIds.filter((id) => !readIds.has(id)).map((messageId) => ({
    organization_id: context.activeOrganization.id,
    message_id: messageId,
    user_id: context.user.id,
  }));
  if (newReceipts.length) {
    await context.supabase.from("communication_message_receipts").insert(newReceipts);
  }
}

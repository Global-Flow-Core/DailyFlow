"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getUserPermissionCodes } from "@/lib/permissions";
import { currencyExponent, type CurrencyCode } from "@/lib/money";
import { getActiveBusinessContext } from "@/lib/supabase/active-context";

const PAYMENT_METHODS = ["cash", "mobile_money", "bank_transfer", "card", "other"] as const;

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseAmount(raw: string, currency: CurrencyCode): number | null {
  if (!/^(?:\d+)(?:\.\d+)?$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const exponent = currencyExponent(currency);
  const fraction = raw.split(".")[1] ?? "";
  if (fraction.length > exponent) return null;
  const minor = Math.round(amount * 10 ** exponent);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

async function getFinanceWriteContext(path: string) {
  const context = await getActiveBusinessContext();
  if (!context.activeLocation) redirect(`${path}?error=no-location`);

  const permissions = await getUserPermissionCodes(
    context.supabase,
    context.activeOrganization.id,
    context.user.id,
  );
  if (!permissions.has("finance.manage")) redirect(`${path}?error=forbidden`);

  const currency = context.activeOrganization.base_currency as CurrencyCode;
  if (!["XOF", "XAF", "NGN", "GHS", "KES", "USD", "EUR"].includes(currency)) {
    redirect(`${path}?error=currency`);
  }
  return { ...context, currency };
}

export async function createExpense(formData: FormData) {
  const context = await getFinanceWriteContext("/expenses");
  const category = readText(formData, "category");
  const description = readText(formData, "description");
  const vendor = readText(formData, "vendor");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const expenseDate = readText(formData, "expense_date");
  const paymentMethod = readText(formData, "payment_method");
  const reference = readText(formData, "reference");

  if (
    category.length < 1 || category.length > 80 ||
    description.length < 1 || description.length > 500 ||
    vendor.length > 180 || reference.length > 160 ||
    amount === null || !isValidISODate(expenseDate) ||
    !PAYMENT_METHODS.includes(paymentMethod as (typeof PAYMENT_METHODS)[number])
  ) redirect("/expenses?error=invalid");

  const { error } = await context.supabase.rpc("create_expense", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_category: category,
    p_description: description,
    p_amount_minor: amount,
    p_currency: context.currency,
    p_expense_date: expenseDate,
    p_payment_method: paymentMethod,
    p_vendor: vendor || null,
    p_reference: reference || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/expenses?error=forbidden");
    if (error.code === "22023") redirect("/expenses?error=invalid");
    redirect("/expenses?error=save");
  }

  revalidatePath("/expenses");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/expenses?success=created");
}

export async function createOtherRevenue(formData: FormData) {
  const context = await getFinanceWriteContext("/revenues");
  const category = readText(formData, "category");
  const description = readText(formData, "description");
  const source = readText(formData, "source");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const revenueDate = readText(formData, "revenue_date");
  const paymentMethod = readText(formData, "payment_method");
  const reference = readText(formData, "reference");

  if (
    category.length < 1 || category.length > 80 ||
    description.length < 1 || description.length > 500 ||
    source.length > 180 || reference.length > 160 ||
    amount === null || !isValidISODate(revenueDate) ||
    !PAYMENT_METHODS.includes(paymentMethod as (typeof PAYMENT_METHODS)[number])
  ) redirect("/revenues?error=invalid");

  const { error } = await context.supabase.rpc("create_other_revenue", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_category: category,
    p_description: description,
    p_amount_minor: amount,
    p_currency: context.currency,
    p_revenue_date: revenueDate,
    p_payment_method: paymentMethod,
    p_source: source || null,
    p_reference: reference || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/revenues?error=forbidden");
    if (error.code === "22023") redirect("/revenues?error=invalid");
    redirect("/revenues?error=save");
  }

  revalidatePath("/revenues");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/revenues?success=created");
}


export async function archiveBudget(formData: FormData) {
  const context = await getFinanceWriteContext("/budgets");
  const budgetId = readText(formData, "budget_id");
  if (!/^[0-9a-f-]{36}$/i.test(budgetId)) redirect("/budgets?error=invalid");

  const { error } = await context.supabase.rpc("archive_budget", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_budget_id: budgetId,
  });

  if (error) {
    if (error.code === "42501") redirect("/budgets?error=forbidden");
    if (error.code === "22023") redirect("/budgets?error=not-active");
    redirect("/budgets?error=archive");
  }

  revalidatePath("/budgets");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/budgets?success=archived");
}

export async function updateBudgetTarget(formData: FormData) {
  const context = await getFinanceWriteContext("/budgets");
  const budgetId = readText(formData, "budget_id");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const notes = readText(formData, "notes");
  if (!/^[0-9a-f-]{36}$/i.test(budgetId) || amount === null || notes.length > 500) {
    redirect("/budgets?error=invalid");
  }

  const { error } = await context.supabase.rpc("update_budget_target", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_budget_id: budgetId,
    p_amount_minor: amount,
    p_notes: notes || null,
  });
  if (error) {
    if (error.code === "42501") redirect("/budgets?error=forbidden");
    if (error.code === "22023") redirect("/budgets?error=not-active");
    redirect("/budgets?error=update");
  }
  revalidatePath("/budgets");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/budgets?success=updated");
}

export async function createBudget(formData: FormData) {
  const context = await getFinanceWriteContext("/budgets");
  const category = readText(formData, "category");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const periodStart = readText(formData, "period_start");
  const periodEnd = readText(formData, "period_end");
  const notes = readText(formData, "notes");

  const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  const durationDays = validDate(periodStart) && validDate(periodEnd)
    ? (Date.parse(periodEnd + "T00:00:00.000Z") - Date.parse(periodStart + "T00:00:00.000Z")) / 86_400_000
    : -1;

  if (
    category.length < 1 || category.length > 80 ||
    amount === null || !validDate(periodStart) || !validDate(periodEnd) ||
    durationDays < 0 || durationDays > 366 || notes.length > 500
  ) redirect("/budgets?error=invalid");

  const { error } = await context.supabase.rpc("create_budget", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_category: category,
    p_amount_minor: amount,
    p_currency: context.currency,
    p_period_start: periodStart,
    p_period_end: periodEnd,
    p_notes: notes || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/budgets?error=forbidden");
    if (error.code === "23505") redirect("/budgets?error=overlap");
    if (error.code === "22023") redirect("/budgets?error=invalid");
    redirect("/budgets?error=save");
  }

  revalidatePath("/budgets");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/budgets?success=created");
}



type DocumentItemInput = {
  description: string;
  quantity: number;
  unit_price_minor: number;
  discount_minor: number;
  tax_rate_bps: number;
};

function parseNonNegativeAmount(raw: string, currency: CurrencyCode): number | null {
  if (!/^(?:\d+)(?:\.\d+)?$/.test(raw)) return null;
  const exponent = currencyExponent(currency);
  if ((raw.split(".")[1] ?? "").length > exponent) return null;
  if (Number(raw) === 0) return 0;
  return parseAmount(raw, currency);
}

function parseDocumentItems(raw: string, currency: CurrencyCode): DocumentItemInput[] | null {
  if (!raw || raw.length > 50_000) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 100) return null;

  const result: DocumentItemInput[] = [];
  for (const value of parsed) {
    if (!value || typeof value !== "object") return null;
    const item = value as Record<string, unknown>;
    const description = typeof item.description === "string" ? item.description.trim() : "";
    const quantityRaw = typeof item.quantity === "string" ? item.quantity : "";
    const priceRaw = typeof item.unit_price === "string" ? item.unit_price : "";
    const discountRaw = typeof item.discount === "string" && item.discount !== "" ? item.discount : "0";
    const taxRaw = typeof item.tax_rate === "string" && item.tax_rate !== "" ? item.tax_rate : "0";
    const quantity = Number(quantityRaw);
    const unitPrice = parseNonNegativeAmount(priceRaw, currency);
    const discount = parseNonNegativeAmount(discountRaw, currency);
    if (
      description.length < 1 || description.length > 250 ||
      !/^(?:\d+)(?:\.\d{1,3})?$/.test(quantityRaw) ||
      !Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000 ||
      unitPrice === null || discount === null ||
      !/^(?:\d{1,3})(?:\.\d{1,2})?$/.test(taxRaw)
    ) return null;
    const [whole, fraction = ""] = taxRaw.split(".");
    const taxRateBps = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (!Number.isInteger(taxRateBps) || taxRateBps < 0 || taxRateBps > 10_000) return null;
    result.push({
      description,
      quantity,
      unit_price_minor: unitPrice,
      discount_minor: discount,
      tax_rate_bps: taxRateBps,
    });
  }
  return result;
}

function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function createInvoice(formData: FormData) {
  const context = await getFinanceWriteContext("/invoices");
  const customerId = readText(formData, "customer_id");
  const items = parseDocumentItems(readText(formData, "items_json"), context.currency);
  const issueDate = readText(formData, "issue_date");
  const dueDate = readText(formData, "due_date");
  const notes = readText(formData, "notes");

  if (!items || !isValidISODate(issueDate) || !isValidISODate(dueDate) ||
      dueDate < issueDate || notes.length > 1000) {
    redirect("/invoices?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_invoice", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_customer_id: customerId || null,
    p_issue_date: issueDate,
    p_due_date: dueDate,
    p_items: items,
    p_notes: notes || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/invoices?error=forbidden");
    if (error.code === "22023") redirect("/invoices?error=invalid");
    redirect("/invoices?error=save");
  }

  revalidatePath("/invoices");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/invoices?success=created");
}

export async function recordInvoicePayment(formData: FormData) {
  const context = await getFinanceWriteContext("/invoices");
  const invoiceId = readText(formData, "invoice_id");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const paymentMethod = readText(formData, "payment_method");
  const reference = readText(formData, "reference");
  const receivedAt = readText(formData, "received_at");

  if (
    !/^[0-9a-f-]{36}$/i.test(invoiceId) || amount === null ||
    !PAYMENT_METHODS.includes(paymentMethod as (typeof PAYMENT_METHODS)[number]) ||
    !isValidISODate(receivedAt) || reference.length > 160
  ) redirect("/invoices?error=invalid-payment");

  const { error } = await context.supabase.rpc("record_invoice_payment", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_invoice_id: invoiceId,
    p_amount_minor: amount,
    p_currency: context.currency,
    p_payment_method: paymentMethod,
    p_reference: reference || null,
    p_received_at: receivedAt,
  });

  if (error) {
    if (error.code === "42501") redirect("/invoices?error=forbidden");
    if (error.code === "22023") redirect("/invoices?error=invalid-payment");
    redirect("/invoices?error=payment-save");
  }

  revalidatePath("/invoices");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/invoices?success=payment");
}


export async function createQuote(formData: FormData) {
  const context = await getFinanceWriteContext("/quotes");
  const customerId = readText(formData, "customer_id");
  const items = parseDocumentItems(readText(formData, "items_json"), context.currency);
  const issueDate = readText(formData, "issue_date");
  const validUntil = readText(formData, "valid_until");
  const notes = readText(formData, "notes");

  if (!items || !isValidISODate(issueDate) || !isValidISODate(validUntil) ||
      validUntil < issueDate || notes.length > 1000) {
    redirect("/quotes?error=invalid");
  }

  const { error } = await context.supabase.rpc("create_quote", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_customer_id: customerId || null,
    p_issue_date: issueDate,
    p_valid_until: validUntil,
    p_items: items,
    p_notes: notes || null,
  });

  if (error) {
    if (error.code === "42501") redirect("/quotes?error=forbidden");
    if (error.code === "22023") redirect("/quotes?error=invalid");
    redirect("/quotes?error=save");
  }

  revalidatePath("/quotes");
  redirect("/quotes?success=created");
}

export async function updateQuoteStatus(formData: FormData) {
  const context = await getFinanceWriteContext("/quotes");
  const quoteId = readText(formData, "quote_id");
  const newStatus = readText(formData, "new_status");
  if (
    !/^[0-9a-f-]{36}$/i.test(quoteId) ||
    !["accepted", "rejected", "cancelled"].includes(newStatus)
  ) redirect("/quotes?error=invalid-status");

  const { error } = await context.supabase.rpc("update_quote_status", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_quote_id: quoteId,
    p_new_status: newStatus,
  });
  if (error) {
    if (error.code === "42501") redirect("/quotes?error=forbidden");
    if (error.message.includes("quote_expired")) redirect("/quotes?error=expired");
    redirect("/quotes?error=invalid-status");
  }
  revalidatePath("/quotes");
  redirect("/quotes?success=status");
}

export async function convertQuoteToInvoice(formData: FormData) {
  const context = await getFinanceWriteContext("/quotes");
  const quoteId = readText(formData, "quote_id");
  const dueDate = readText(formData, "due_date");
  if (!/^[0-9a-f-]{36}$/i.test(quoteId) || !isValidISODate(dueDate)) {
    redirect("/quotes?error=invalid");
  }
  const { error } = await context.supabase.rpc("convert_quote_to_invoice", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_quote_id: quoteId,
    p_due_date: dueDate,
  });
  if (error) {
    if (error.code === "42501") redirect("/quotes?error=forbidden");
    redirect("/quotes?error=convert");
  }
  revalidatePath("/quotes");
  revalidatePath("/invoices");
  revalidatePath("/finances");
  redirect("/quotes?success=converted");
}

export async function cancelInvoice(formData: FormData) {
  const context = await getFinanceWriteContext("/invoices");
  const invoiceId = readText(formData, "invoice_id");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) redirect("/invoices?error=invalid");

  const { error } = await context.supabase.rpc("cancel_unpaid_invoice", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_invoice_id: invoiceId,
  });

  if (error) {
    if (error.code === "42501") redirect("/invoices?error=forbidden");
    if (error.code === "22023") redirect("/invoices?error=not-cancellable");
    redirect("/invoices?error=cancel-save");
  }

  revalidatePath("/invoices");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/invoices?success=cancelled");
}


export async function createInvoiceCreditNote(formData: FormData) {
  const context = await getFinanceWriteContext("/invoices");
  const invoiceId = readText(formData, "invoice_id");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const reason = readText(formData, "reason");
  const issuedOn = readText(formData, "issued_on");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId) || amount === null ||
      reason.length < 3 || reason.length > 500 || !isValidISODate(issuedOn)) {
    redirect("/invoices?error=invalid-credit-note");
  }
  const { error } = await context.supabase.rpc("create_invoice_credit_note", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_invoice_id: invoiceId,
    p_amount_minor: amount,
    p_reason: reason,
    p_issued_on: issuedOn,
  });
  if (error) {
    if (error.code === "42501") redirect("/invoices?error=forbidden");
    if (error.code === "22023") redirect("/invoices?error=credit-note-invalid");
    redirect("/invoices?error=credit-note-save");
  }
  revalidatePath("/invoices");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/invoices?success=credit-note");
}

export async function recordInvoiceRefund(formData: FormData) {
  const context = await getFinanceWriteContext("/invoices");
  const invoiceId = readText(formData, "invoice_id");
  const creditNoteId = readText(formData, "credit_note_id");
  const amount = parseAmount(readText(formData, "amount"), context.currency);
  const paymentMethod = readText(formData, "payment_method");
  const reference = readText(formData, "reference");
  const refundedAt = readText(formData, "refunded_at");
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId) || !/^[0-9a-f-]{36}$/i.test(creditNoteId) ||
      amount === null || !PAYMENT_METHODS.includes(paymentMethod as (typeof PAYMENT_METHODS)[number]) ||
      !isValidISODate(refundedAt) || reference.length > 160) {
    redirect("/invoices?error=invalid-refund");
  }
  const { error } = await context.supabase.rpc("record_invoice_refund", {
    p_organization_id: context.activeOrganization.id,
    p_location_id: context.activeLocation.id,
    p_invoice_id: invoiceId,
    p_credit_note_id: creditNoteId,
    p_amount_minor: amount,
    p_payment_method: paymentMethod,
    p_reference: reference || null,
    p_refunded_at: refundedAt,
  });
  if (error) {
    if (error.code === "42501") redirect("/invoices?error=forbidden");
    if (error.code === "22023") redirect("/invoices?error=refund-invalid");
    redirect("/invoices?error=refund-save");
  }
  revalidatePath("/invoices");
  revalidatePath("/finances");
  revalidatePath("/dashboard");
  redirect("/invoices?success=refund");
}

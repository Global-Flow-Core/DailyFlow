"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getActiveBusinessContext } from "@/lib/supabase/active-context";
import { getUserPermissionCodes } from "@/lib/permissions";

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validEmail(email: string): boolean {
  return email === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function countryCode(value: string, fallback: string): string | null {
  const code = (value || fallback).trim().toUpperCase();
  if (!code) return null;
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

export async function createCustomer(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("customers.manage")) redirect("/customers?error=forbidden");
  const name = readText(formData, "name");
  const customerType = readText(formData, "customer_type") || "individual";
  const companyName = readText(formData, "company_name");
  const email = readText(formData, "email").toLowerCase();
  const phone = readText(formData, "phone");
  const taxNumber = readText(formData, "tax_number");
  const addressLine = readText(formData, "address_line");
  const city = readText(formData, "city");
  const country = countryCode(readText(formData, "country_code"), context.activeOrganization.country_code);
  const notes = readText(formData, "notes");

  if (
    name.length < 1 ||
    name.length > 180 ||
    !["individual", "company"].includes(customerType) ||
    !validEmail(email) ||
    phone.length > 40 ||
    taxNumber.length > 80 ||
    addressLine.length > 240 ||
    city.length > 120 ||
    notes.length > 1000 ||
    (readText(formData, "country_code") !== "" && country === null)
  ) {
    redirect("/customers?error=invalid");
  }

  const { error } = await context.supabase.from("customers").insert({
    organization_id: context.activeOrganization.id,
    customer_type: customerType,
    name,
    company_name: companyName || (customerType === "company" ? name : null),
    email: email || null,
    phone: phone || null,
    tax_number: taxNumber || null,
    address_line: addressLine || null,
    city: city || null,
    country_code: country,
    notes: notes || null,
    is_active: true,
    created_by: context.user.id,
  });

  if (error) {
    if (error.code === "42501") {
      redirect("/customers?error=forbidden");
    }
    redirect("/customers?error=save");
  }

  revalidatePath("/customers");
  revalidatePath("/sales");
  revalidatePath("/dashboard");
  redirect("/customers?success=created");
}

export async function createSupplier(formData: FormData) {
  const context = await getActiveBusinessContext();
  const permissions = await getUserPermissionCodes(context.supabase, context.activeOrganization.id, context.user.id);
  if (!permissions.has("suppliers.manage")) redirect("/suppliers?error=forbidden");
  const name = readText(formData, "name");
  const contactName = readText(formData, "contact_name");
  const email = readText(formData, "email").toLowerCase();
  const phone = readText(formData, "phone");
  const taxNumber = readText(formData, "tax_number");
  const addressLine = readText(formData, "address_line");
  const city = readText(formData, "city");
  const country = countryCode(readText(formData, "country_code"), context.activeOrganization.country_code);
  const notes = readText(formData, "notes");

  if (
    name.length < 1 ||
    name.length > 180 ||
    contactName.length > 160 ||
    !validEmail(email) ||
    phone.length > 40 ||
    taxNumber.length > 80 ||
    addressLine.length > 240 ||
    city.length > 120 ||
    notes.length > 1000 ||
    (readText(formData, "country_code") !== "" && country === null)
  ) {
    redirect("/suppliers?error=invalid");
  }

  const { error } = await context.supabase.from("suppliers").insert({
    organization_id: context.activeOrganization.id,
    name,
    contact_name: contactName || null,
    email: email || null,
    phone: phone || null,
    tax_number: taxNumber || null,
    address_line: addressLine || null,
    city: city || null,
    country_code: country,
    notes: notes || null,
    is_active: true,
    created_by: context.user.id,
  });

  if (error) {
    if (error.code === "42501") {
      redirect("/suppliers?error=forbidden");
    }
    redirect("/suppliers?error=save");
  }

  revalidatePath("/suppliers");
  revalidatePath("/dashboard");
  redirect("/suppliers?success=created");
}

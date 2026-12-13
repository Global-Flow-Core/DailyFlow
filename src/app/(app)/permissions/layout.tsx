"use server";

import { requireModuleReadPermission } from "@/lib/permissions";

export default async function ModuleAccessLayout({ children }: { children: React.ReactNode }) {
  await requireModuleReadPermission("permissions");
  return children;
}

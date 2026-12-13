import type { ReactNode } from "react";

import { requireModuleReadPermission } from "@/lib/permissions";

export default async function ModuleAccessLayout({ children }: { children: ReactNode }) {
  await requireModuleReadPermission("subscription");
  return children;
}

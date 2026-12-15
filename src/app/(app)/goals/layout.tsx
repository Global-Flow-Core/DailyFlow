import type { ReactNode } from "react";

import { requireModuleReadPermission } from "@/lib/permissions";

export default async function GoalsLayout({ children }: { children: ReactNode }) {
  await requireModuleReadPermission("goals");
  return children;
}

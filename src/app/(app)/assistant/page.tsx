import { requireModuleReadPermission } from "@/lib/permissions";
import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/module-placeholder";
import { requireModule } from "@/config/modules";

const mod = requireModule("assistant");

export const metadata: Metadata = { title: mod.label };

export default async function Page() {
  await requireModuleReadPermission("assistant");
  return <ModulePlaceholder module={mod} />;
}

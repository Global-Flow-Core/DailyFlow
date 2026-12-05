import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/module-placeholder";
import { requireModule } from "@/config/modules";

const mod = requireModule("notifications");

export const metadata: Metadata = { title: mod.label };

export default function Page() {
  return <ModulePlaceholder module={mod} />;
}

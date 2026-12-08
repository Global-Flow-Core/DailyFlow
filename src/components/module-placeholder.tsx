import type { ModuleDef } from "@/config/modules";
import { ModuleWorkspace } from "@/components/module-workspace";

/** Interface visuelle du module : données et actions métier non connectées à ce stade. */
export function ModulePlaceholder({ module: mod }: { module: ModuleDef }) {
  return <ModuleWorkspace module={mod} />;
}

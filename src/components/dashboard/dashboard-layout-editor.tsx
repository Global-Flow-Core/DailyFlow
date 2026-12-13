"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff } from "lucide-react";

import { saveDashboardPreferences } from "@/app/actions/interface-preferences";
import { Button } from "@/components/ui/button";

export type DashboardWidgetOption = {
  id: string;
  label: string;
  description: string;
  visible: boolean;
};

export type DashboardShortcutOption = {
  slug: string;
  label: string;
  enabled: boolean;
};

export function DashboardLayoutEditor({ widgets, shortcuts }: { widgets: DashboardWidgetOption[]; shortcuts: DashboardShortcutOption[] }) {
  const [items, setItems] = useState(widgets);
  const [selectedShortcuts, setSelectedShortcuts] = useState(shortcuts.filter((shortcut) => shortcut.enabled).map((shortcut) => shortcut.slug));

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function toggle(id: string) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, visible: !item.visible } : item));
  }

  function toggleShortcut(slug: string) {
    setSelectedShortcuts((current) => current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug]);
  }

  return (
    <form action={saveDashboardPreferences} className="space-y-5">
      <input type="hidden" name="dashboard_widget_order" value={items.map((item) => item.id).join(",")} />
      <input type="hidden" name="dashboard_visible_widgets" value={items.filter((item) => item.visible).map((item) => item.id).join(",")} />
      <input type="hidden" name="dashboard_shortcuts" value={selectedShortcuts.join(",")} />
      <ol className="space-y-2">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">{index + 1}</span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={"Monter " + item.label} disabled={index === 0} onClick={() => move(index, -1)}>
              <ArrowUp className="size-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label={"Descendre " + item.label} disabled={index === items.length - 1} onClick={() => move(index, 1)}>
              <ArrowDown className="size-4" />
            </Button>
            <Button type="button" variant={item.visible ? "secondary" : "outline"} size="sm" onClick={() => toggle(item.id)} aria-pressed={item.visible}>
              {item.visible ? <><Eye className="mr-1 size-4" /> Affiché</> : <><EyeOff className="mr-1 size-4" /> Masqué</>}
            </Button>
          </li>
        ))}
      </ol>
      {shortcuts.length > 0 ? (
        <section className="space-y-3 rounded-xl border p-4">
          <div><h3 className="text-sm font-semibold">Choisir mes raccourcis</h3><p className="text-xs text-muted-foreground">Sélectionnez les modules autorisés que vous souhaitez retrouver sur votre accueil.</p></div>
          <div className="grid gap-2 sm:grid-cols-2">
            {shortcuts.map((shortcut) => (
              <label key={shortcut.slug} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm">
                <input type="checkbox" checked={selectedShortcuts.includes(shortcut.slug)} onChange={() => toggleShortcut(shortcut.slug)} />
                {shortcut.label}
              </label>
            ))}
          </div>
        </section>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Les éléments financiers et raccourcis sont filtrés selon vos permissions.</p>
        <Button type="submit">Enregistrer mon tableau de bord</Button>
      </div>
    </form>
  );
}

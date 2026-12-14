"use client";

import { useState } from "react";
import { Volume2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { saveNotificationPreferences } from "@/app/actions/notification-preferences";
import { MESSAGE_SOUNDS, playMessageSound, type MessageSound } from "@/lib/notification-sounds";

export function NotificationSoundPreferences({
  enabled,
  sound,
  volume,
}: {
  enabled: boolean;
  sound: MessageSound;
  volume: number;
}) {
  const [previewing, setPreviewing] = useState(false);

  function preview() {
    setPreviewing(true);
    playMessageSound(sound, volume);
    window.setTimeout(() => setPreviewing(false), 700);
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary"><Volume2 className="size-5" /></div>
        <div>
          <h2 className="font-semibold">Alertes sonores des messages</h2>
          <p className="text-sm text-muted-foreground">Choisissez le son qui vous avertit lorsqu’un nouveau message vous est destiné.</p>
        </div>
      </div>
      <form action={saveNotificationPreferences} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="notification_preferences_form" value="1" />
        <label className="flex items-center gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
          <input type="checkbox" name="message_sound_enabled" value="true" defaultChecked={enabled} className="size-4 accent-primary" />
          <span><span className="block font-medium">Activer la sonnerie</span><span className="text-xs text-muted-foreground">Désactive uniquement le son, pas les alertes visuelles.</span></span>
        </label>
        <label className="grid gap-2 text-sm font-medium">Type de sonnerie
          <select name="message_sound" defaultValue={sound} className="h-10 rounded-lg border border-input bg-background px-3">
            {Object.entries(MESSAGE_SOUNDS).map(([key, preset]) => <option key={key} value={key}>{preset.label}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">Volume
          <span className="flex items-center gap-3">
            <input type="range" name="message_sound_volume" min="0" max="100" defaultValue={volume} className="w-full accent-primary" />
            <span className="text-xs tabular-nums text-muted-foreground">{volume}%</span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <Button type="submit">Enregistrer les alertes</Button>
          <Button type="button" variant="outline" onClick={preview} disabled={previewing || volume === 0}>
            {previewing ? "Lecture…" : "Écouter un aperçu"}
          </Button>
          <span className="text-xs text-muted-foreground">Le navigateur ou le téléphone peut demander une première interaction avant d’autoriser le son.</span>
        </div>
      </form>
    </section>
  );
}

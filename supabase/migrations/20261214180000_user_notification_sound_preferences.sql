-- Personal notification sound preferences; each user controls their own alerts.
alter table public.user_interface_preferences
  add column if not exists message_sound_enabled boolean not null default true,
  add column if not exists message_sound text not null default 'chime'
    check (message_sound in ('chime','soft','digital','pulse','bell')),
  add column if not exists message_sound_volume integer not null default 65
    check (message_sound_volume between 0 and 100);

-- Each authenticated user controls only their own dashboard arrangement.
alter table public.user_interface_preferences
  add column if not exists dashboard_widget_order text[] not null
    default array['context','kpis','analytics','finance_details','operations','shortcuts']::text[],
  add column if not exists dashboard_hidden_widgets text[] not null
    default '{}'::text[],
  add column if not exists dashboard_shortcuts text[] default null;

alter table public.user_interface_preferences
  drop constraint if exists user_interface_preferences_dashboard_widget_order_check,
  add constraint user_interface_preferences_dashboard_widget_order_check
    check (cardinality(dashboard_widget_order) <= 20),
  drop constraint if exists user_interface_preferences_dashboard_hidden_widgets_check,
  add constraint user_interface_preferences_dashboard_hidden_widgets_check
    check (cardinality(dashboard_hidden_widgets) <= 20);

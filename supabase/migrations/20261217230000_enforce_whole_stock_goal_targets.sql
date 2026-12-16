-- Stock goals count physical items and therefore require whole-number targets.
do $migration$
declare v_definition text;
begin
  select pg_get_functiondef('public.create_goal(uuid,uuid,text,text,text,numeric,text,date,date,uuid)'::regprocedure)
    into v_definition;
  if position('or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999' in v_definition)=0 then
    raise exception 'create_goal target validation pattern not found';
  end if;
  execute replace(v_definition,
    'or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999',
    'or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999 or (p_goal_type=''stock_quantity'' and p_target_value<>trunc(p_target_value))');

  select pg_get_functiondef('public.create_goal_campaign(uuid,text,text,text,numeric,text,date,date,uuid[],uuid)'::regprocedure)
    into v_definition;
  if position('or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999' in v_definition)=0 then
    raise exception 'create_goal_campaign target validation pattern not found';
  end if;
  execute replace(v_definition,
    'or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999',
    'or p_target_value is null or p_target_value<=0 or p_target_value>99999999999999 or (p_goal_type=''stock_quantity'' and p_target_value<>trunc(p_target_value))');
end
$migration$;

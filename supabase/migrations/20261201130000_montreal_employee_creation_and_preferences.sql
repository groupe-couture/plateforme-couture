-- Create Montreal employee directory rows through a scoped operational-manager RPC.
create or replace function gc_private.create_montreal_employee(p_employee_id text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare clean_data jsonb;
begin
 if auth.uid() is null or not gc_private.can_manage_montreal_operations(auth.uid()) then
  raise exception 'Accès réservé aux responsables des opérations de Montréal Mitsubishi' using errcode='42501';
 end if;
 if p_employee_id is null or length(p_employee_id) not between 1 and 300 then
  raise exception 'Identifiant employé invalide' using errcode='22023';
 end if;
 if jsonb_typeof(p_data)<>'object' then raise exception 'Fiche employé invalide' using errcode='22023'; end if;
 if length(trim(coalesce(p_data->>'name',''))) not between 1 and 200
  or length(trim(coalesce(p_data->>'poste',''))) not between 1 and 200 then
  raise exception 'Le nom et le poste sont obligatoires.' using errcode='22023';
 end if;
 if coalesce(p_data->>'email','')<>'' and (length(p_data->>'email')>320 or (p_data->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then
  raise exception 'Adresse courriel invalide.' using errcode='22023';
 end if;
 if coalesce(p_data->>'department','') not in ('','vente','service','piece','esthetique','administration','direction') then
  raise exception 'Département invalide.' using errcode='22023';
 end if;
 if coalesce(p_data->>'email','')<>'' and exists(select 1 from public.gc_documents
  where dealership_id='montreal-mitsubishi' and collection_name='employees'
  and lower(btrim(data->>'email'))=lower(btrim(p_data->>'email'))) then
  raise exception 'Cette adresse courriel est déjà associée à un employé.' using errcode='23505';
 end if;
 clean_data:=jsonb_build_object(
  'name',trim(p_data->>'name'),'poste',trim(p_data->>'poste'),
  'email',lower(trim(coalesce(p_data->>'email',''))),'department',coalesce(p_data->>'department',''),
  'canDelete',coalesce((p_data->>'canDelete')::boolean,false),
  'lateDelivery',case when p_data->>'lateDelivery' in ('app','email','both') then p_data->>'lateDelivery' else 'off' end,
  'inactivePreparation',case when p_data->>'inactivePreparation' in ('app','email','both') then p_data->>'inactivePreparation' else 'off' end
 );
 insert into public.gc_documents(dealership_id,collection_name,document_id,data)
 values('montreal-mitsubishi','employees',p_employee_id,clean_data);
 return jsonb_build_object('created',true,'id',p_employee_id);
end
$function$;
revoke all on function gc_private.create_montreal_employee(text,jsonb) from public,anon,authenticated;
grant usage on schema gc_private to authenticated;
grant execute on function gc_private.create_montreal_employee(text,jsonb) to authenticated;
create or replace function public.gc_montreal_create_employee(p_employee_id text,p_data jsonb)
returns jsonb language sql security invoker set search_path=''
as $function$ select gc_private.create_montreal_employee(p_employee_id,p_data) $function$;
revoke all on function public.gc_montreal_create_employee(text,jsonb) from public,anon;
grant execute on function public.gc_montreal_create_employee(text,jsonb) to authenticated;

create or replace function gc_private.set_montreal_employee_preferences(p_employee_id text,p_can_delete boolean,p_late_delivery text,p_inactive_preparation text)
returns boolean language plpgsql security definer set search_path=''
as $function$
begin
 if auth.uid() is null or not gc_private.can_manage_montreal_operations(auth.uid()) then
  raise exception 'Accès réservé aux responsables des opérations de Montréal Mitsubishi' using errcode='42501';
 end if;
 if p_late_delivery not in ('off','app','email','both') or p_inactive_preparation not in ('off','app','email','both') then
  raise exception 'Mode de notification invalide.' using errcode='22023';
 end if;
 update public.gc_documents set data=data||jsonb_build_object(
  'canDelete',coalesce(p_can_delete,false),'lateDelivery',p_late_delivery,'inactivePreparation',p_inactive_preparation
 ),updated_at=now()
 where dealership_id='montreal-mitsubishi' and collection_name='employees' and document_id=p_employee_id;
 if not found then raise exception 'Employé introuvable.' using errcode='P0002'; end if;
 return true;
end
$function$;
revoke all on function gc_private.set_montreal_employee_preferences(text,boolean,text,text) from public,anon,authenticated;
grant execute on function gc_private.set_montreal_employee_preferences(text,boolean,text,text) to authenticated;
create or replace function public.gc_montreal_set_employee_preferences(p_employee_id text,p_can_delete boolean,p_late_delivery text,p_inactive_preparation text)
returns boolean language sql security invoker set search_path=''
as $function$ select gc_private.set_montreal_employee_preferences(p_employee_id,p_can_delete,p_late_delivery,p_inactive_preparation) $function$;
revoke all on function public.gc_montreal_set_employee_preferences(text,boolean,text,text) from public,anon;
grant execute on function public.gc_montreal_set_employee_preferences(text,boolean,text,text) to authenticated;

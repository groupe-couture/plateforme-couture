CREATE OR REPLACE FUNCTION public.gc_mtl_mail_link_member(p_actor uuid, p_employee text, p_uid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d public.gc_documents%rowtype;
  pref_can_delete boolean;
  pref_late text;
  pref_inactive text;
  invite_role text := 'employee';
begin
  if not gc_private.can_manage_montreal_operations(p_actor) then return false; end if;
  select * into d
  from public.gc_documents
  where dealership_id='montreal-mitsubishi'
    and collection_name='employees'
    and document_id=p_employee
  for update;
  if not found
     or not exists(
       select 1 from auth.users
       where id=p_uid
         and lower(email)=lower(btrim(d.data->>'email'))
         and deleted_at is null
         and coalesce(banned_until,'-infinity')<=now()
     ) then return false; end if;
  if exists(
    select 1 from public.gc_memberships
    where user_id=p_uid and dealership_id='montreal-mitsubishi' and not active
  ) then return false; end if;

  if d.data->>'accessRole'='dg' then
    if d.data->>'department' is distinct from 'direction' or not exists(select 1 from public.gc_memberships m where m.user_id=p_actor and m.dealership_id='montreal-mitsubishi' and m.active and m.role='admin') then return false; end if;
    invite_role := 'dg';
  end if;
  insert into public.gc_memberships(user_id,dealership_id,role,sections,active,department)
  values(
    p_uid,'montreal-mitsubishi',invite_role,'{}',true,
    case when d.data->>'department' in ('vente','service','piece','esthetique','administration','direction')
      then d.data->>'department' end
  )
  on conflict(user_id,dealership_id) do nothing;

  if not exists(
    select 1 from public.gc_memberships
    where user_id=p_uid and dealership_id='montreal-mitsubishi' and active
  ) then return false; end if;

  pref_can_delete := coalesce(d.data->>'canDelete'='true',false);
  pref_late := case when d.data->>'lateDelivery' in ('app','email','both') then d.data->>'lateDelivery' else 'off' end;
  pref_inactive := case when d.data->>'inactivePreparation' in ('app','email','both') then d.data->>'inactivePreparation' else 'off' end;

  insert into gc_private.montreal_operations_access(user_id,can_delete,late_delivery,inactive_preparation,changed_by)
  values(p_uid,pref_can_delete,pref_late,pref_inactive,p_actor)
  on conflict(user_id) do update set
    can_delete=excluded.can_delete,
    late_delivery=excluded.late_delivery,
    inactive_preparation=excluded.inactive_preparation,
    changed_by=excluded.changed_by,
    changed_at=now();

  update public.gc_documents
  set data=jsonb_set(data, '{uid}',to_jsonb(p_uid::text)),updated_at=now()
  where dealership_id=d.dealership_id
    and collection_name=d.collection_name
    and document_id=d.document_id;
  return true;
end
$function$
;
CREATE OR REPLACE FUNCTION public.gc_mtl_mail_roster(p_actor uuid, p_employee text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('email',lower(btrim(d.data->>'email')), 'name', d.data->>'name',
  'department',d.data->>'department','uid',u.id,'confirmed',u.email_confirmed_at is not null,
  'membershipActive',m.active)
 from public.gc_documents d
 left join auth.users u on lower(u.email)=lower(btrim(d.data->>'email')) and u.deleted_at is null
 left join public.gc_memberships m on m.user_id=u.id and m.dealership_id='montreal-mitsubishi'
 where d.dealership_id='montreal-mitsubishi' and d.collection_name='employees' and d.document_id=p_employee
 and (u.id is null or coalesce(u.banned_until,'-infinity')<=now())
 and gc_private.can_manage_montreal_operations(p_actor)
 and (coalesce(d.data->>'accessRole','')<>'dg' or (d.data->>'department'='direction' and exists(select 1 from public.gc_memberships actor where actor.user_id=p_actor and actor.dealership_id='montreal-mitsubishi' and actor.active and actor.role='admin')))
 and not exists(select 1 from public.gc_documents other where other.dealership_id=d.dealership_id
 and other.collection_name='employees' and other.document_id<>d.document_id
 and lower(btrim(other.data->>'email'))=lower(btrim(d.data->>'email')))
$function$
;
revoke all on function public.gc_mtl_mail_roster(uuid,text),public.gc_mtl_mail_link_member(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.gc_mtl_mail_roster(uuid,text),public.gc_mtl_mail_link_member(uuid,text,uuid) to service_role;

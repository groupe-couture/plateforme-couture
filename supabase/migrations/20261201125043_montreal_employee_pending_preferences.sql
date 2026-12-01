-- Apply the employee's stored operational preferences when their account is linked.
create or replace function public.gc_mtl_mail_link_member(p_actor uuid,p_employee text,p_uid uuid)
returns boolean language plpgsql security definer set search_path to ''
as $function$
declare d public.gc_documents%rowtype; pref_can_delete boolean; pref_late text; pref_inactive text;
begin
 if not gc_private.can_manage_montreal_operations(p_actor) then return false; end if;
 select * into d from public.gc_documents where dealership_id='montreal-mitsubishi'
  and collection_name='employees' and document_id=p_employee for update;
 if not found or not exists(select 1 from auth.users where id=p_uid
  and lower(email)=lower(btrim(d.data->>'email')) and deleted_at is null
  and coalesce(banned_until,'-infinity')<=now()) then return false; end if;
 if exists(select 1 from public.gc_memberships where user_id=p_uid
  and dealership_id='montreal-mitsubishi' and not active) then return false; end if;
 insert into public.gc_memberships(user_id,dealership_id,role,sections,active,department)
 values(p_uid,'montreal-mitsubishi','employee','{}',true,
  case when d.data->>'department' in ('vente','service','piece','esthetique','administration','direction')
  then d.data->>'department' end) on conflict(user_id,dealership_id) do nothing;
 if not exists(select 1 from public.gc_memberships where user_id=p_uid
  and dealership_id='montreal-mitsubishi' and active) then return false; end if;
 pref_can_delete:=coalesce(d.data->>'canDelete'='true',false);
 pref_late:=case when d.data->>'lateDelivery' in ('app','email','both') then d.data->>'lateDelivery' else 'off' end;
 pref_inactive:=case when d.data->>'inactivePreparation' in ('app','email','both') then d.data->>'inactivePreparation' else 'off' end;
 insert into gc_private.montreal_operations_access(user_id,can_delete,late_delivery,inactive_preparation,changed_by)
 values(p_uid,pref_can_delete,pref_late,pref_inactive,p_actor)
 on conflict(user_id) do update set can_delete=excluded.can_delete,late_delivery=excluded.late_delivery,
 inactive_preparation=excluded.inactive_preparation,changed_by=excluded.changed_by,changed_at=now();
 update public.gc_documents set data=jsonb_set(data,'{uid}',to_jsonb(p_uid::text)),updated_at=now()
 where dealership_id=d.dealership_id and collection_name=d.collection_name and document_id=d.document_id;
 return true;
end $function$;
